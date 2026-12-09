using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace NoteBook.Api.Services;

public static class BlockValidator {
    public const int MAX_DEPTH = 10;
    public const double MIN_COLUMNS_LEFT_RATIO = 0.2;
    public const double MAX_COLUMNS_LEFT_RATIO = 0.8;

    private static readonly string[] AllowedTextLevels = { "paragraph", "h1", "h2", "h3" };
    private static readonly HashSet<string> AllowedTextSizes = new(StringComparer.Ordinal) { "sm", "md", "lg" };
    private static readonly HashSet<string> AllowedTextColors = new(StringComparer.Ordinal) {
        "default", "gray", "red", "orange", "green", "blue", "purple"
    };
    private static readonly HashSet<string> AllowedBgColors = new(StringComparer.Ordinal) {
        "none", "gray", "red", "yellow", "green", "blue", "purple"
    };
    private static readonly Regex CellCoordKeyRegex = new(@"\A(-1|0|[1-9][0-9]*),(0|[1-9][0-9]*)\z", RegexOptions.Compiled);
    private static readonly Regex IsoDateRegex = new(@"\A\d{4}-\d{2}-\d{2}\z", RegexOptions.Compiled);

    public static (bool IsValid, string? Error) Validate(string type, string contentJson) {
        if (string.IsNullOrWhiteSpace(contentJson)) {
            return (false, "Content cannot be empty");
        }

        JsonDocument doc;
        try {
            doc = JsonDocument.Parse(contentJson);
        } catch {
            return (false, "Malformed JSON content");
        }

        using (doc) {
            return ValidateElement(type, doc.RootElement, 0);
        }
    }

    public static (bool IsValid, string? Error) ValidateElement(string type, JsonElement root, int depth) {
        if (depth > MAX_DEPTH) {
            return (false, $"Block nesting exceeds maximum depth of {MAX_DEPTH}");
        }

        if (root.ValueKind != JsonValueKind.Object) {
            return (false, "Content must be a JSON object");
        }

        var normalizedType = (type ?? string.Empty).Trim().ToLowerInvariant();
        return normalizedType switch {
            "text" => ValidateText(root),
            "table" => ValidateTable(root),
            "task_table" => ValidateTaskTable(root),
            "checklist" => ValidateChecklist(root),
            "image" => ValidateImage(root),
            "toggle" => ValidateToggle(root, depth),
            "columns" => ValidateColumns(root, depth),
            _ => (false, $"Unknown block type: {type}")
        };
    }

    private static (bool IsValid, string? Error) ValidateText(JsonElement root) {
        if (root.TryGetProperty("level", out var levelProp)) {
            if (levelProp.ValueKind != JsonValueKind.Null && levelProp.ValueKind != JsonValueKind.String) {
                return (false, "Invalid text level");
            }
            var lvl = levelProp.GetString();
            if (lvl != null && !AllowedTextLevels.Contains(lvl)) {
                return (false, $"Invalid text level: {lvl}");
            }
        }
        if (root.TryGetProperty("runs", out var runsProp)) {
            if (!root.TryGetProperty("text", out var textProp) || textProp.ValueKind != JsonValueKind.String) {
                return (false, "Text block requires a string 'text' property when 'runs' is provided");
            }
            var runsResult = ValidateRuns(runsProp, textProp.GetString()!.Length, "Text runs");
            if (!runsResult.IsValid) {
                return runsResult;
            }
        }
        return (true, null);
    }

    private static (bool IsValid, string? Error) ValidateTable(JsonElement root) {
        if (!root.TryGetProperty("columns", out var colsProp) || colsProp.ValueKind != JsonValueKind.Array) {
            return (false, "Table block requires a 'columns' array");
        }
        if (!root.TryGetProperty("rows", out var rowsProp) || rowsProp.ValueKind != JsonValueKind.Array) {
            return (false, "Table block requires a 'rows' array");
        }

        var colLengths = new List<int>();
        foreach (var col in colsProp.EnumerateArray()) {
            colLengths.Add(col.ValueKind == JsonValueKind.String ? col.GetString()!.Length : -1);
        }

        int expectedCols = colLengths.Count;
        var rowCellLengths = new List<int[]>();
        foreach (var row in rowsProp.EnumerateArray()) {
            if (row.ValueKind != JsonValueKind.Array) {
                return (false, "Each table row must be an array");
            }
            if (row.GetArrayLength() != expectedCols) {
                return (false, $"Table row cell count ({row.GetArrayLength()}) does not match columns length ({expectedCols})");
            }
            var cellLengths = new int[expectedCols];
            int ci = 0;
            foreach (var cell in row.EnumerateArray()) {
                cellLengths[ci++] = cell.ValueKind == JsonValueKind.String ? cell.GetString()!.Length : -1;
            }
            rowCellLengths.Add(cellLengths);
        }

        if (root.TryGetProperty("columnRuns", out var colRunsProp)) {
            if (colRunsProp.ValueKind != JsonValueKind.Array) {
                return (false, "Table columnRuns must be an array");
            }
            if (colRunsProp.GetArrayLength() != expectedCols) {
                return (false, $"Table columnRuns length ({colRunsProp.GetArrayLength()}) does not match columns length ({expectedCols})");
            }
            int ci = 0;
            foreach (var entry in colRunsProp.EnumerateArray()) {
                if (entry.ValueKind != JsonValueKind.Null) {
                    if (colLengths[ci] < 0) {
                        return (false, "Table columns must be strings when columnRuns is provided");
                    }
                    var colRunResult = ValidateRuns(entry, colLengths[ci], $"Table columnRuns[{ci}]");
                    if (!colRunResult.IsValid) {
                        return colRunResult;
                    }
                }
                ci++;
            }
        }

        if (root.TryGetProperty("cellRuns", out var cellRunsProp)) {
            if (cellRunsProp.ValueKind != JsonValueKind.Array) {
                return (false, "Table cellRuns must be an array");
            }
            if (cellRunsProp.GetArrayLength() != rowCellLengths.Count) {
                return (false, $"Table cellRuns row count ({cellRunsProp.GetArrayLength()}) does not match rows length ({rowCellLengths.Count})");
            }
            int ri = 0;
            foreach (var rowEntry in cellRunsProp.EnumerateArray()) {
                if (rowEntry.ValueKind != JsonValueKind.Null) {
                    if (rowEntry.ValueKind != JsonValueKind.Array) {
                        return (false, $"Table cellRuns[{ri}] must be an array or null");
                    }
                    if (rowEntry.GetArrayLength() != expectedCols) {
                        return (false, $"Table cellRuns[{ri}] length ({rowEntry.GetArrayLength()}) does not match columns length ({expectedCols})");
                    }
                    int ci = 0;
                    foreach (var cellEntry in rowEntry.EnumerateArray()) {
                        if (cellEntry.ValueKind != JsonValueKind.Null) {
                            if (rowCellLengths[ri][ci] < 0) {
                                return (false, "Table cell values must be strings when cellRuns is provided");
                            }
                            var cellRunResult = ValidateRuns(cellEntry, rowCellLengths[ri][ci], $"Table cellRuns[{ri}][{ci}]");
                            if (!cellRunResult.IsValid) {
                                return cellRunResult;
                            }
                        }
                        ci++;
                    }
                }
                ri++;
            }
        }

        if (root.TryGetProperty("cellBackgrounds", out var cellBgProp)) {
            var bgResult = ValidateCellBackgrounds(cellBgProp, rowCellLengths.Count, expectedCols);
            if (!bgResult.IsValid) {
                return bgResult;
            }
        }

        return (true, null);
    }

    private static (bool IsValid, string? Error) ValidateTaskTable(JsonElement root) {
        if (!root.TryGetProperty("columns", out var colsProp) ||
            colsProp.ValueKind != JsonValueKind.Array ||
            colsProp.GetArrayLength() == 0) {
            return (false, "Task table block requires a non-empty 'columns' array");
        }

        foreach (var col in colsProp.EnumerateArray()) {
            if (col.ValueKind != JsonValueKind.String) {
                return (false, "Task table columns must be strings");
            }
        }

        if (!root.TryGetProperty("rows", out var rowsProp) || rowsProp.ValueKind != JsonValueKind.Array) {
            return (false, "Task table block requires a 'rows' array");
        }

        int expectedCols = colsProp.GetArrayLength();
        int ri = 0;
        foreach (var row in rowsProp.EnumerateArray()) {
            if (row.ValueKind != JsonValueKind.Object) {
                return (false, "Each task table row must be a JSON object");
            }

            if (!row.TryGetProperty("id", out var idProp) ||
                idProp.ValueKind != JsonValueKind.String ||
                string.IsNullOrWhiteSpace(idProp.GetString())) {
                return (false, "Task table row 'id' must be a non-empty string");
            }

            if (!row.TryGetProperty("checked", out var checkedProp) ||
                (checkedProp.ValueKind != JsonValueKind.True && checkedProp.ValueKind != JsonValueKind.False)) {
                return (false, "Task table row 'checked' must be a boolean");
            }

            if (!row.TryGetProperty("cells", out var cellsProp) || cellsProp.ValueKind != JsonValueKind.Array) {
                return (false, "Task table row 'cells' must be an array");
            }

            if (cellsProp.GetArrayLength() != expectedCols) {
                return (false, $"Task table row cells length ({cellsProp.GetArrayLength()}) does not match columns length ({expectedCols})");
            }

            var cellLengths = new int[expectedCols];
            int ci = 0;
            foreach (var cell in cellsProp.EnumerateArray()) {
                if (cell.ValueKind != JsonValueKind.String) {
                    return (false, "Task table cell values must be strings");
                }
                cellLengths[ci++] = cell.GetString()!.Length;
            }

            if (!row.TryGetProperty("dueDate", out var dueDateProp) || dueDateProp.ValueKind != JsonValueKind.String) {
                return (false, "Task table row 'dueDate' must be a valid YYYY-MM-DD date");
            }

            var dueDate = dueDateProp.GetString()!;
            if (!IsoDateRegex.IsMatch(dueDate) ||
                !DateOnly.TryParseExact(dueDate, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _)) {
                return (false, "Task table row 'dueDate' must be a valid YYYY-MM-DD date");
            }

            if (row.TryGetProperty("cellRuns", out var cellRunsProp) && cellRunsProp.ValueKind != JsonValueKind.Null) {
                if (cellRunsProp.ValueKind != JsonValueKind.Array) {
                    return (false, "Task table row 'cellRuns' must be an array");
                }
                if (cellRunsProp.GetArrayLength() != expectedCols) {
                    return (false, $"Task table row cellRuns length ({cellRunsProp.GetArrayLength()}) does not match columns length ({expectedCols})");
                }

                int runColIdx = 0;
                foreach (var cellEntry in cellRunsProp.EnumerateArray()) {
                    if (cellEntry.ValueKind != JsonValueKind.Null) {
                        var cellRunResult = ValidateRuns(cellEntry, cellLengths[runColIdx], $"Task table row[{ri}].cellRuns[{runColIdx}]");
                        if (!cellRunResult.IsValid) {
                            return cellRunResult;
                        }
                    }
                    runColIdx++;
                }
            }

            ri++;
        }

        if (root.TryGetProperty("columnWidths", out var colWidthsProp) && colWidthsProp.ValueKind != JsonValueKind.Null) {
            if (colWidthsProp.ValueKind != JsonValueKind.Array) {
                return (false, "Task table 'columnWidths' must be an array");
            }
            foreach (var wProp in colWidthsProp.EnumerateArray()) {
                if (wProp.ValueKind != JsonValueKind.Number ||
                    !wProp.TryGetDouble(out var w) ||
                    !double.IsFinite(w) ||
                    w <= 0) {
                    return (false, "Task table column widths must be positive numbers");
                }
            }
        }

        foreach (var flag in new[] { "hasHeaderRow", "fitToWidth" }) {
            if (root.TryGetProperty(flag, out var flagProp) &&
                flagProp.ValueKind != JsonValueKind.Null &&
                flagProp.ValueKind != JsonValueKind.True &&
                flagProp.ValueKind != JsonValueKind.False) {
                return (false, $"Task table '{flag}' must be a boolean");
            }
        }

        if (root.TryGetProperty("columnRuns", out var colRunsProp) && colRunsProp.ValueKind != JsonValueKind.Null) {
            if (colRunsProp.ValueKind != JsonValueKind.Array) {
                return (false, "Task table 'columnRuns' must be an array");
            }
            if (colRunsProp.GetArrayLength() != expectedCols) {
                return (false, $"Task table 'columnRuns' length ({colRunsProp.GetArrayLength()}) does not match columns length ({expectedCols})");
            }
            var colLengths = new List<int>(expectedCols);
            foreach (var colProp in colsProp.EnumerateArray()) {
                colLengths.Add(colProp.GetString()!.Length);
            }
            int colIdx = 0;
            foreach (var entry in colRunsProp.EnumerateArray()) {
                if (entry.ValueKind != JsonValueKind.Null) {
                    var runsResult = ValidateRuns(entry, colLengths[colIdx], $"Task table columnRuns[{colIdx}]");
                    if (!runsResult.IsValid) {
                        return runsResult;
                    }
                }
                colIdx++;
            }
        }

        if (root.TryGetProperty("cellBackgrounds", out var cellBgProp) && cellBgProp.ValueKind != JsonValueKind.Null) {
            var bgResult = ValidateCellBackgrounds(cellBgProp, ri, expectedCols);
            if (!bgResult.IsValid) {
                return bgResult;
            }
        }

        return (true, null);
    }

    private static (bool IsValid, string? Error) ValidateChecklist(JsonElement root) {
        if (!root.TryGetProperty("items", out var itemsProp) || itemsProp.ValueKind != JsonValueKind.Array) {
            return (false, "Checklist block requires an 'items' array");
        }
        foreach (var item in itemsProp.EnumerateArray()) {
            if (item.ValueKind != JsonValueKind.Object) {
                return (false, "Checklist item must be an object");
            }
            if (item.TryGetProperty("runs", out var runsProp)) {
                if (!item.TryGetProperty("text", out var textProp) || textProp.ValueKind != JsonValueKind.String) {
                    return (false, "Checklist item requires a string 'text' property when 'runs' is provided");
                }
                var runsResult = ValidateRuns(runsProp, textProp.GetString()!.Length, "Checklist item runs");
                if (!runsResult.IsValid) {
                    return runsResult;
                }
            }
        }
        return (true, null);
    }

    public static (bool IsValid, string? Error) ValidateRuns(JsonElement runsProp, int textLength, string fieldName = "runs") {
        if (runsProp.ValueKind != JsonValueKind.Array) {
            return (false, $"{fieldName} must be an array");
        }

        foreach (var run in runsProp.EnumerateArray()) {
            if (run.ValueKind != JsonValueKind.Object) {
                return (false, $"Each item in {fieldName} must be a JSON object");
            }
            if (!run.TryGetProperty("start", out var startProp) ||
                startProp.ValueKind != JsonValueKind.Number ||
                !startProp.TryGetInt32(out var start) ||
                start < 0) {
                return (false, $"{fieldName} entry start must be a non-negative integer");
            }
            if (!run.TryGetProperty("end", out var endProp) ||
                endProp.ValueKind != JsonValueKind.Number ||
                !endProp.TryGetInt32(out var end) ||
                end <= start ||
                end > textLength) {
                return (false, $"{fieldName} entry end must be an integer with start < end <= {textLength}");
            }

            foreach (var flag in new[] { "bold", "italic", "underline" }) {
                if (run.TryGetProperty(flag, out var flagProp) &&
                    flagProp.ValueKind != JsonValueKind.True &&
                    flagProp.ValueKind != JsonValueKind.False) {
                    return (false, $"{fieldName} entry {flag} must be a boolean");
                }
            }

            if (run.TryGetProperty("size", out var sizeProp)) {
                if (sizeProp.ValueKind != JsonValueKind.String || !AllowedTextSizes.Contains(sizeProp.GetString()!)) {
                    return (false, $"{fieldName} entry has invalid size token");
                }
            }
            if (run.TryGetProperty("color", out var colorProp)) {
                if (colorProp.ValueKind != JsonValueKind.String || !AllowedTextColors.Contains(colorProp.GetString()!)) {
                    return (false, $"{fieldName} entry has invalid color token");
                }
            }
            if (run.TryGetProperty("bg", out var bgProp)) {
                if (bgProp.ValueKind != JsonValueKind.String || !AllowedBgColors.Contains(bgProp.GetString()!)) {
                    return (false, $"{fieldName} entry has invalid bg token");
                }
            }
        }

        return (true, null);
    }

    public static (bool IsValid, string? Error) ValidateCellBackgrounds(JsonElement bgProp, int rowCount, int colCount) {
        if (bgProp.ValueKind != JsonValueKind.Object) {
            return (false, "Table cellBackgrounds must be a JSON object");
        }

        foreach (var entry in bgProp.EnumerateObject()) {
            var match = CellCoordKeyRegex.Match(entry.Name);
            if (!match.Success ||
                !int.TryParse(match.Groups[1].Value, out var row) ||
                !int.TryParse(match.Groups[2].Value, out var col)) {
                return (false, $"Invalid cellBackgrounds key format: {entry.Name}");
            }
            if (row < -1 || row >= rowCount || col < 0 || col >= colCount) {
                return (false, $"cellBackgrounds key out of bounds: {entry.Name}");
            }
            if (entry.Value.ValueKind != JsonValueKind.String || !AllowedBgColors.Contains(entry.Value.GetString()!)) {
                return (false, $"Invalid cellBackgrounds bg token for {entry.Name}");
            }
        }

        return (true, null);
    }

    private static (bool IsValid, string? Error) ValidateImage(JsonElement root) {
        if (!root.TryGetProperty("url", out var urlProp) || urlProp.ValueKind != JsonValueKind.String) {
            return (false, "Image block requires a 'url' string");
        }
        return (true, null);
    }

    private static (bool IsValid, string? Error) ValidateToggle(JsonElement root, int depth) {
        if (!root.TryGetProperty("title", out var titleProp) || titleProp.ValueKind != JsonValueKind.String) {
            return (false, "Toggle block requires a 'title' string");
        }
        if (!root.TryGetProperty("isOpen", out var isOpenProp) ||
            (isOpenProp.ValueKind != JsonValueKind.True && isOpenProp.ValueKind != JsonValueKind.False)) {
            return (false, "Toggle block requires a boolean 'isOpen'");
        }
        if (!root.TryGetProperty("children", out var childrenProp) || childrenProp.ValueKind != JsonValueKind.Array) {
            return (false, "Toggle block requires a 'children' array");
        }

        return ValidateNestedBlockList(childrenProp, "children", depth + 1);
    }

    private static (bool IsValid, string? Error) ValidateColumns(JsonElement root, int depth) {
        if (depth > 0) {
            return (false, "Nested 'columns' blocks are not allowed");
        }
        if (!root.TryGetProperty("leftRatio", out var ratioProp) ||
            ratioProp.ValueKind != JsonValueKind.Number ||
            !ratioProp.TryGetDouble(out var ratio) ||
            !double.IsFinite(ratio) ||
            ratio < MIN_COLUMNS_LEFT_RATIO ||
            ratio > MAX_COLUMNS_LEFT_RATIO) {
            return (false, $"Columns block requires a numeric 'leftRatio' between {MIN_COLUMNS_LEFT_RATIO} and {MAX_COLUMNS_LEFT_RATIO}");
        }
        if (!root.TryGetProperty("left", out var leftProp) || leftProp.ValueKind != JsonValueKind.Array) {
            return (false, "Columns block requires a 'left' array");
        }
        if (!root.TryGetProperty("right", out var rightProp) || rightProp.ValueKind != JsonValueKind.Array) {
            return (false, "Columns block requires a 'right' array");
        }

        var leftResult = ValidateNestedBlockList(leftProp, "left", depth + 1);
        if (!leftResult.IsValid) {
            return leftResult;
        }

        return ValidateNestedBlockList(rightProp, "right", depth + 1);
    }

    private static (bool IsValid, string? Error) ValidateNestedBlockList(JsonElement listProp, string fieldName, int childDepth) {
        foreach (var item in listProp.EnumerateArray()) {
            if (item.ValueKind != JsonValueKind.Object) {
                return (false, $"Each item in '{fieldName}' must be an object");
            }
            if (!item.TryGetProperty("id", out var idProp) || idProp.ValueKind != JsonValueKind.String) {
                return (false, $"Each item in '{fieldName}' requires a string 'id'");
            }
            if (!item.TryGetProperty("type", out var typeProp) ||
                typeProp.ValueKind != JsonValueKind.String ||
                string.IsNullOrWhiteSpace(typeProp.GetString())) {
                return (false, $"Each item in '{fieldName}' requires a non-empty string 'type'");
            }

            var childType = typeProp.GetString()!;
            if (string.Equals(childType, "columns", StringComparison.OrdinalIgnoreCase)) {
                return (false, $"Nested 'columns' block is not allowed inside '{fieldName}'");
            }

            if (!item.TryGetProperty("content", out var contentProp) || contentProp.ValueKind != JsonValueKind.Object) {
                return (false, $"Each item in '{fieldName}' requires an object 'content'");
            }

            var childResult = ValidateElement(childType, contentProp, childDepth);
            if (!childResult.IsValid) {
                return childResult;
            }
        }
        return (true, null);
    }
}
