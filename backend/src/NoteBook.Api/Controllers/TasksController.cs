using System.Globalization;
using System.Security.Claims;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NoteBook.Api.Data;
using NoteBook.Api.Services;

namespace NoteBook.Api.Controllers;

public record DueTaskItemDto(
    Guid NoteId,
    string NoteTitle,
    Guid BlockId,
    string? NestedBlockId,
    string RowId,
    bool Checked,
    string[] Columns,
    string[] Cells,
    string DueDate
);

public record CalendarDaySummaryDto(
    string Date,
    bool HasDailyNote,
    int DueTaskCount,
    int OpenTaskCount
);

public record PatchTaskRowRequest(
    bool? Checked,
    string? DueDate,
    string[]? Cells
);

[ApiController]
[Route("api/tasks")]
[Authorize]
public class TasksController : ControllerBase {
    private static readonly Regex IsoDateRegex = new(@"\A\d{4}-\d{2}-\d{2}\z", RegexOptions.Compiled);
    private static readonly Regex IsoMonthRegex = new(@"\A\d{4}-\d{2}\z", RegexOptions.Compiled);
    private static readonly Regex DailyNoteTitleRegex = new(@"\A(\d{1,2})/(\d{1,2})/(\d{4})\z", RegexOptions.Compiled);

    private readonly AppDbContext _context;
    private readonly NoteAccessService _noteAccessService;

    public TasksController(AppDbContext context, NoteAccessService noteAccessService) {
        _context = context;
        _noteAccessService = noteAccessService;
    }

    private Guid GetCurrentUserId() {
        var idStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        return Guid.TryParse(idStr, out var id) ? id : Guid.Empty;
    }

    [HttpGet]
    public async Task<IActionResult> GetDueTasks([FromQuery] string? dueDate) {
        if (string.IsNullOrWhiteSpace(dueDate) || !IsValidIsoDate(dueDate)) {
            return BadRequest(new { error = "dueDate must be a valid YYYY-MM-DD date" });
        }

        var userId = GetCurrentUserId();
        var notes = await _context.Notes
            .AsNoTracking()
            .Where(n => (n.UserId == userId || n.Shares.Any(s => s.SharedWithUserId == userId)) && !n.IsArchived)
            .Include(n => n.Blocks.OrderBy(b => b.Position))
            .ToListAsync();

        var items = new List<DueTaskItemDto>();

        foreach (var note in notes) {
            foreach (var block in note.Blocks.OrderBy(b => b.Position)) {
                if (string.IsNullOrWhiteSpace(block.ContentJson)) {
                    continue;
                }

                JsonDocument doc;
                try {
                    doc = JsonDocument.Parse(block.ContentJson);
                } catch (JsonException) {
                    continue;
                }

                using (doc) {
                    CollectDueTasksFromElement(
                        block.Type,
                        doc.RootElement,
                        null,
                        note.Id,
                        note.Title,
                        block.Id,
                        dueDate,
                        items
                    );
                }
            }
        }

        return Ok(new { items });
    }

    [HttpGet("calendar-summary")]
    public async Task<IActionResult> GetCalendarSummary([FromQuery] string? month) {
        if (string.IsNullOrWhiteSpace(month) ||
            !IsoMonthRegex.IsMatch(month) ||
            !DateOnly.TryParseExact(month + "-01", "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _)) {
            return BadRequest(new { error = "month must be a valid YYYY-MM month" });
        }

        var userId = GetCurrentUserId();
        var notes = await _context.Notes
            .AsNoTracking()
            .Where(n => (n.UserId == userId || n.Shares.Any(s => s.SharedWithUserId == userId)) && !n.IsArchived)
            .Include(n => n.Blocks)
            .ToListAsync();

        var monthPrefix = month + "-";
        var dayMap = new Dictionary<string, DayAccumulator>(StringComparer.Ordinal);

        DayAccumulator GetOrCreateDay(string date) {
            if (!dayMap.TryGetValue(date, out var acc)) {
                acc = new DayAccumulator();
                dayMap[date] = acc;
            }
            return acc;
        }

        foreach (var note in notes) {
            var dailyIso = ParseDailyNoteTitle(note.Title);
            if (dailyIso != null && dailyIso.StartsWith(monthPrefix, StringComparison.Ordinal)) {
                GetOrCreateDay(dailyIso).HasDailyNote = true;
            }

            foreach (var block in note.Blocks) {
                if (string.IsNullOrWhiteSpace(block.ContentJson)) {
                    continue;
                }

                JsonDocument doc;
                try {
                    doc = JsonDocument.Parse(block.ContentJson);
                } catch (JsonException) {
                    continue;
                }

                using (doc) {
                    AccumulateMonthTasksFromElement(block.Type, doc.RootElement, monthPrefix, GetOrCreateDay);
                }
            }
        }

        var days = dayMap
            .OrderBy(kvp => kvp.Key, StringComparer.Ordinal)
            .Select(kvp => new CalendarDaySummaryDto(
                kvp.Key,
                kvp.Value.HasDailyNote,
                kvp.Value.DueTaskCount,
                kvp.Value.OpenTaskCount
            ))
            .ToList();

        return Ok(new { month, days });
    }

    [HttpPatch("{noteId:guid}/blocks/{blockId:guid}/rows/{rowId}")]
    public async Task<IActionResult> PatchTaskRow(
        Guid noteId,
        Guid blockId,
        string rowId,
        [FromBody] PatchTaskRowRequest request
    ) {
        if (string.IsNullOrWhiteSpace(rowId)) {
            return BadRequest(new { error = "rowId is required" });
        }

        if (request.DueDate != null && !IsValidIsoDate(request.DueDate)) {
            return BadRequest(new { error = "dueDate must be a valid YYYY-MM-DD date" });
        }

        var userId = GetCurrentUserId();
        var access = await _noteAccessService.GetAccessAsync(noteId, userId);
        if (access.Level == NoteAccessLevel.None) {
            return NotFound(new { error = "Note not found" });
        }
        if (!access.CanEdit) {
            return StatusCode(403, new { error = "You do not have permission to edit this note" });
        }
        var note = access.Note!;

        var block = await _context.Blocks
            .FirstOrDefaultAsync(b => b.Id == blockId && b.NoteId == noteId);
        if (block == null) {
            return NotFound(new { error = "Block not found" });
        }

        JsonNode? rootNode;
        try {
            rootNode = JsonNode.Parse(block.ContentJson);
        } catch (JsonException) {
            return BadRequest(new { error = "Malformed block content" });
        }

        if (rootNode == null) {
            return BadRequest(new { error = "Malformed block content" });
        }

        var match = FindTaskRowNode(block.Type, rootNode, null, rowId);
        if (match == null) {
            return NotFound(new { error = "Task row not found" });
        }

        var (tableObj, rowObj, nestedBlockId) = match.Value;
        var columns = ExtractColumns(tableObj);

        if (request.Cells != null) {
            if (request.Cells.Length != columns.Length) {
                return BadRequest(new {
                    error = $"cells length ({request.Cells.Length}) does not match columns length ({columns.Length})"
                });
            }

            var cellsArray = new JsonArray();
            foreach (var cell in request.Cells) {
                cellsArray.Add(JsonValue.Create(cell ?? string.Empty));
            }
            rowObj["cells"] = cellsArray;
        }

        if (request.Checked.HasValue) {
            rowObj["checked"] = JsonValue.Create(request.Checked.Value);
        }

        if (request.DueDate != null) {
            rowObj["dueDate"] = JsonValue.Create(request.DueDate);
        }

        var now = DateTime.UtcNow;
        block.ContentJson = rootNode.ToJsonString();
        block.UpdatedAt = now;
        note.UpdatedAt = now;

        await _context.SaveChangesAsync();

        var updatedChecked = rowObj["checked"] is JsonValue chkVal && chkVal.TryGetValue<bool>(out var chk) && chk;
        var updatedDueDate = rowObj["dueDate"] is JsonValue dueVal && dueVal.TryGetValue<string>(out var due)
            ? due
            : string.Empty;
        var updatedCells = ExtractCells(rowObj);

        return Ok(new DueTaskItemDto(
            note.Id,
            note.Title,
            block.Id,
            nestedBlockId,
            rowId,
            updatedChecked,
            columns,
            updatedCells,
            updatedDueDate
        ));
    }

    private static bool IsValidIsoDate(string value) {
        return IsoDateRegex.IsMatch(value) &&
               DateOnly.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _);
    }

    private static string? ParseDailyNoteTitle(string? title) {
        if (string.IsNullOrWhiteSpace(title)) {
            return null;
        }

        var match = DailyNoteTitleRegex.Match(title.Trim());
        if (!match.Success) {
            return null;
        }

        if (!int.TryParse(match.Groups[1].Value, out var day) ||
            !int.TryParse(match.Groups[2].Value, out var month) ||
            !int.TryParse(match.Groups[3].Value, out var year)) {
            return null;
        }

        if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1 || day > DateTime.DaysInMonth(year, month)) {
            return null;
        }

        return $"{year:D4}-{month:D2}-{day:D2}";
    }

    private static void CollectDueTasksFromElement(
        string blockType,
        JsonElement element,
        string? nestedBlockId,
        Guid noteId,
        string noteTitle,
        Guid blockId,
        string targetDueDate,
        List<DueTaskItemDto> items
    ) {
        if (element.ValueKind != JsonValueKind.Object) {
            return;
        }

        var normalizedType = (blockType ?? string.Empty).Trim().ToLowerInvariant();
        if (normalizedType == "task_table") {
            var columns = ExtractColumns(element);
            if (!element.TryGetProperty("rows", out var rowsProp) || rowsProp.ValueKind != JsonValueKind.Array) {
                return;
            }

            foreach (var row in rowsProp.EnumerateArray()) {
                if (row.ValueKind != JsonValueKind.Object) {
                    continue;
                }
                if (!row.TryGetProperty("dueDate", out var dueProp) || dueProp.ValueKind != JsonValueKind.String) {
                    continue;
                }
                var rowDueDate = dueProp.GetString();
                if (!string.Equals(rowDueDate, targetDueDate, StringComparison.Ordinal)) {
                    continue;
                }

                var rowId = row.TryGetProperty("id", out var idProp) && idProp.ValueKind == JsonValueKind.String
                    ? idProp.GetString() ?? string.Empty
                    : string.Empty;
                var isChecked = row.TryGetProperty("checked", out var checkedProp) &&
                                checkedProp.ValueKind == JsonValueKind.True;
                var cells = ExtractCells(row);

                items.Add(new DueTaskItemDto(
                    noteId,
                    noteTitle,
                    blockId,
                    nestedBlockId,
                    rowId,
                    isChecked,
                    columns,
                    cells,
                    rowDueDate!
                ));
            }
            return;
        }

        if (normalizedType == "toggle") {
            if (element.TryGetProperty("children", out var childrenProp) && childrenProp.ValueKind == JsonValueKind.Array) {
                foreach (var child in childrenProp.EnumerateArray()) {
                    TraverseNestedItem(child, (childId, childType, childContent) =>
                        CollectDueTasksFromElement(childType, childContent, childId, noteId, noteTitle, blockId, targetDueDate, items));
                }
            }
            return;
        }

        if (normalizedType == "columns") {
            foreach (var side in new[] { "left", "right" }) {
                if (element.TryGetProperty(side, out var sideProp) && sideProp.ValueKind == JsonValueKind.Array) {
                    foreach (var child in sideProp.EnumerateArray()) {
                        TraverseNestedItem(child, (childId, childType, childContent) =>
                            CollectDueTasksFromElement(childType, childContent, childId, noteId, noteTitle, blockId, targetDueDate, items));
                    }
                }
            }
        }
    }

    private static void AccumulateMonthTasksFromElement(
        string blockType,
        JsonElement element,
        string monthPrefix,
        Func<string, DayAccumulator> getOrCreateDay
    ) {
        if (element.ValueKind != JsonValueKind.Object) {
            return;
        }

        var normalizedType = (blockType ?? string.Empty).Trim().ToLowerInvariant();
        if (normalizedType == "task_table") {
            if (!element.TryGetProperty("rows", out var rowsProp) || rowsProp.ValueKind != JsonValueKind.Array) {
                return;
            }

            foreach (var row in rowsProp.EnumerateArray()) {
                if (row.ValueKind != JsonValueKind.Object) {
                    continue;
                }
                if (!row.TryGetProperty("dueDate", out var dueProp) || dueProp.ValueKind != JsonValueKind.String) {
                    continue;
                }
                var rowDueDate = dueProp.GetString();
                if (rowDueDate == null ||
                    !rowDueDate.StartsWith(monthPrefix, StringComparison.Ordinal) ||
                    !IsValidIsoDate(rowDueDate)) {
                    continue;
                }

                var isChecked = row.TryGetProperty("checked", out var checkedProp) &&
                                checkedProp.ValueKind == JsonValueKind.True;
                var acc = getOrCreateDay(rowDueDate);
                acc.DueTaskCount++;
                if (!isChecked) {
                    acc.OpenTaskCount++;
                }
            }
            return;
        }

        if (normalizedType == "toggle") {
            if (element.TryGetProperty("children", out var childrenProp) && childrenProp.ValueKind == JsonValueKind.Array) {
                foreach (var child in childrenProp.EnumerateArray()) {
                    TraverseNestedItem(child, (_, childType, childContent) =>
                        AccumulateMonthTasksFromElement(childType, childContent, monthPrefix, getOrCreateDay));
                }
            }
            return;
        }

        if (normalizedType == "columns") {
            foreach (var side in new[] { "left", "right" }) {
                if (element.TryGetProperty(side, out var sideProp) && sideProp.ValueKind == JsonValueKind.Array) {
                    foreach (var child in sideProp.EnumerateArray()) {
                        TraverseNestedItem(child, (_, childType, childContent) =>
                            AccumulateMonthTasksFromElement(childType, childContent, monthPrefix, getOrCreateDay));
                    }
                }
            }
        }
    }

    private static void TraverseNestedItem(JsonElement item, Action<string, string, JsonElement> onChild) {
        if (item.ValueKind != JsonValueKind.Object) {
            return;
        }
        if (!item.TryGetProperty("id", out var idProp) || idProp.ValueKind != JsonValueKind.String) {
            return;
        }
        if (!item.TryGetProperty("type", out var typeProp) || typeProp.ValueKind != JsonValueKind.String) {
            return;
        }
        if (!item.TryGetProperty("content", out var contentProp) || contentProp.ValueKind != JsonValueKind.Object) {
            return;
        }

        var childId = idProp.GetString() ?? string.Empty;
        var childType = typeProp.GetString() ?? string.Empty;
        onChild(childId, childType, contentProp);
    }

    private static (JsonObject TableObj, JsonObject RowObj, string? NestedBlockId)? FindTaskRowNode(
        string blockType,
        JsonNode node,
        string? nestedBlockId,
        string targetRowId
    ) {
        if (node is not JsonObject obj) {
            return null;
        }

        var normalizedType = (blockType ?? string.Empty).Trim().ToLowerInvariant();
        if (normalizedType == "task_table") {
            if (obj["rows"] is JsonArray rowsArray) {
                foreach (var rowNode in rowsArray) {
                    if (rowNode is JsonObject rowObj &&
                        rowObj["id"] is JsonValue idVal &&
                        idVal.TryGetValue<string>(out var rId) &&
                        string.Equals(rId, targetRowId, StringComparison.Ordinal)) {
                        return (obj, rowObj, nestedBlockId);
                    }
                }
            }
            return null;
        }

        if (normalizedType == "toggle") {
            if (obj["children"] is JsonArray childrenArray) {
                foreach (var childNode in childrenArray) {
                    var found = FindInNestedItemNode(childNode, targetRowId);
                    if (found != null) {
                        return found;
                    }
                }
            }
            return null;
        }

        if (normalizedType == "columns") {
            foreach (var side in new[] { "left", "right" }) {
                if (obj[side] is JsonArray sideArray) {
                    foreach (var childNode in sideArray) {
                        var found = FindInNestedItemNode(childNode, targetRowId);
                        if (found != null) {
                            return found;
                        }
                    }
                }
            }
        }

        return null;
    }

    private static (JsonObject TableObj, JsonObject RowObj, string? NestedBlockId)? FindInNestedItemNode(
        JsonNode? childNode,
        string targetRowId
    ) {
        if (childNode is not JsonObject childObj) {
            return null;
        }
        if (childObj["id"] is not JsonValue idVal || !idVal.TryGetValue<string>(out var childId)) {
            return null;
        }
        if (childObj["type"] is not JsonValue typeVal || !typeVal.TryGetValue<string>(out var childType)) {
            return null;
        }
        if (childObj["content"] is not JsonObject contentObj) {
            return null;
        }

        return FindTaskRowNode(childType, contentObj, childId, targetRowId);
    }

    private static string[] ExtractColumns(JsonElement tableElement) {
        if (!tableElement.TryGetProperty("columns", out var colsProp) || colsProp.ValueKind != JsonValueKind.Array) {
            return Array.Empty<string>();
        }
        var cols = new List<string>();
        foreach (var col in colsProp.EnumerateArray()) {
            cols.Add(col.ValueKind == JsonValueKind.String ? col.GetString() ?? string.Empty : string.Empty);
        }
        return cols.ToArray();
    }

    private static string[] ExtractCells(JsonElement rowElement) {
        if (!rowElement.TryGetProperty("cells", out var cellsProp) || cellsProp.ValueKind != JsonValueKind.Array) {
            return Array.Empty<string>();
        }
        var cells = new List<string>();
        foreach (var cell in cellsProp.EnumerateArray()) {
            cells.Add(cell.ValueKind == JsonValueKind.String ? cell.GetString() ?? string.Empty : string.Empty);
        }
        return cells.ToArray();
    }

    private static string[] ExtractColumns(JsonObject tableObj) {
        if (tableObj["columns"] is not JsonArray colsArray) {
            return Array.Empty<string>();
        }
        var cols = new List<string>();
        foreach (var colNode in colsArray) {
            cols.Add(colNode is JsonValue cv && cv.TryGetValue<string>(out var cs) ? cs : string.Empty);
        }
        return cols.ToArray();
    }

    private static string[] ExtractCells(JsonObject rowObj) {
        if (rowObj["cells"] is not JsonArray cellsArray) {
            return Array.Empty<string>();
        }
        var cells = new List<string>();
        foreach (var cellNode in cellsArray) {
            cells.Add(cellNode is JsonValue cv && cv.TryGetValue<string>(out var cs) ? cs : string.Empty);
        }
        return cells.ToArray();
    }

    private sealed class DayAccumulator {
        public bool HasDailyNote { get; set; }
        public int DueTaskCount { get; set; }
        public int OpenTaskCount { get; set; }
    }
}
