using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using NoteBook.Api.Controllers;
using NoteBook.Api.Services;
using Xunit;

namespace NoteBook.Tests;

public class TasksControllerTests {
    private static async Task<HttpClient> GetAuthenticatedClientAsync() {
        var factory = new CustomWebApplicationFactory();
        var client = factory.CreateClient();

        var username = "user_" + Guid.NewGuid().ToString("N")[..8];
        var setupRes = await client.PostAsJsonAsync("/api/auth/setup", new { Username = username, Password = "Password123!" });
        setupRes.EnsureSuccessStatusCode();
        var auth = await setupRes.Content.ReadFromJsonAsync<AuthTokenResponse>();

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth!.Token);
        return client;
    }

    [Fact]
    public void BlockValidator_ValidTaskTable_ReturnsTrue() {
        var json = JsonSerializer.Serialize(new {
            columns = new[] { "Task", "Owner" },
            rows = new[] {
                new {
                    id = "r1",
                    @checked = false,
                    cells = new[] { "Buy milk", "Alex" },
                    dueDate = "2026-12-08",
                    cellRuns = new object?[] {
                        new[] { new { start = 0, end = 3, bold = true } },
                        null
                    }
                }
            },
            columnWidths = new[] { 200.0, 140.0 },
            hasHeaderRow = true,
            fitToWidth = true
        });

        var result = BlockValidator.Validate("task_table", json);
        Assert.True(result.IsValid, result.Error);
        Assert.Null(result.Error);
    }

    [Fact]
    public void BlockValidator_TaskTableNestedInToggleAndColumns_ReturnsTrue() {
        var toggleJson = JsonSerializer.Serialize(new {
            title = "Sprint Tasks",
            isOpen = true,
            children = new object[] {
                new {
                    id = "nested-tt-1",
                    type = "task_table",
                    content = new {
                        columns = new[] { "Task" },
                        rows = new[] {
                            new { id = "r1", @checked = false, cells = new[] { "Ship API" }, dueDate = "2026-12-10" }
                        }
                    }
                }
            }
        });
        Assert.True(BlockValidator.Validate("toggle", toggleJson).IsValid);

        var columnsJson = JsonSerializer.Serialize(new {
            leftRatio = 0.5,
            left = new object[] {
                new {
                    id = "col-tt-1",
                    type = "task_table",
                    content = new {
                        columns = new[] { "Task" },
                        rows = new[] {
                            new { id = "r2", @checked = true, cells = new[] { "Review PR" }, dueDate = "2026-12-10" }
                        }
                    }
                }
            },
            right = Array.Empty<object>()
        });
        Assert.True(BlockValidator.Validate("columns", columnsJson).IsValid);
    }

    [Theory]
    [InlineData("{\"columns\":[],\"rows\":[]}")] // empty columns
    [InlineData("{\"columns\":[\"Task\",\"Owner\"],\"rows\":[{\"id\":\"r1\",\"checked\":false,\"cells\":[\"Only one\"],\"dueDate\":\"2026-12-08\"}]}")] // mismatched cells
    [InlineData("{\"columns\":[\"Task\"],\"rows\":[{\"id\":\"r1\",\"checked\":false,\"cells\":[\"Task\"],\"dueDate\":\"08-12-2026\"}]}")] // non-YYYY-MM-DD
    [InlineData("{\"columns\":[\"Task\"],\"rows\":[{\"id\":\"r1\",\"checked\":false,\"cells\":[\"Task\"],\"dueDate\":\"2026-02-30\"}]}")] // invalid calendar date
    [InlineData("{\"columns\":[\"Task\"],\"rows\":[{\"id\":\"   \",\"checked\":false,\"cells\":[\"Task\"],\"dueDate\":\"2026-12-08\"}]}")] // blank id
    [InlineData("{\"columns\":[\"Task\"],\"rows\":[{\"id\":\"r1\",\"checked\":\"no\",\"cells\":[\"Task\"],\"dueDate\":\"2026-12-08\"}]}")] // non-bool checked
    public void BlockValidator_InvalidTaskTable_ReturnsFalse(string json) {
        var result = BlockValidator.Validate("task_table", json);
        Assert.False(result.IsValid);
        Assert.False(string.IsNullOrWhiteSpace(result.Error));
    }

    [Fact]
    public async Task GetDueTasks_IncludesTopLevelAndNestedBlocks_ExcludesArchivedNotes() {
        var client = await GetAuthenticatedClientAsync();

        // Active note with top-level, toggle-nested, and columns-nested task_table blocks
        var activeNoteRes = await client.PostAsJsonAsync("/api/notes", new { Title = "8/12/2026", Color = "#ffffff" });
        activeNoteRes.EnsureSuccessStatusCode();
        var activeNote = await activeNoteRes.Content.ReadFromJsonAsync<NoteDto>();

        var topLevelJson = JsonSerializer.Serialize(new {
            columns = new[] { "Task" },
            rows = new[] {
                new { id = "top-r1", @checked = false, cells = new[] { "Top level due" }, dueDate = "2026-12-10" },
                new { id = "top-r2", @checked = false, cells = new[] { "Other day" }, dueDate = "2026-12-11" }
            }
        });
        var topBlockRes = await client.PostAsJsonAsync($"/api/notes/{activeNote!.Id}/blocks", new {
            Type = "task_table",
            ContentJson = topLevelJson,
            Position = 0
        });
        topBlockRes.EnsureSuccessStatusCode();
        var topBlock = await topBlockRes.Content.ReadFromJsonAsync<BlockDto>();

        var toggleJson = JsonSerializer.Serialize(new {
            title = "Group",
            isOpen = true,
            children = new object[] {
                new {
                    id = "nested-toggle-tt",
                    type = "task_table",
                    content = new {
                        columns = new[] { "Task", "Area" },
                        rows = new[] {
                            new { id = "tog-r1", @checked = true, cells = new[] { "Toggle due", "API" }, dueDate = "2026-12-10" }
                        }
                    }
                }
            }
        });
        var toggleBlockRes = await client.PostAsJsonAsync($"/api/notes/{activeNote.Id}/blocks", new {
            Type = "toggle",
            ContentJson = toggleJson,
            Position = 1
        });
        toggleBlockRes.EnsureSuccessStatusCode();

        var columnsJson = JsonSerializer.Serialize(new {
            leftRatio = 0.5,
            left = new object[] {
                new {
                    id = "nested-col-tt",
                    type = "task_table",
                    content = new {
                        columns = new[] { "Task" },
                        rows = new[] {
                            new { id = "col-r1", @checked = false, cells = new[] { "Columns due" }, dueDate = "2026-12-10" }
                        }
                    }
                }
            },
            right = Array.Empty<object>()
        });
        var columnsBlockRes = await client.PostAsJsonAsync($"/api/notes/{activeNote.Id}/blocks", new {
            Type = "columns",
            ContentJson = columnsJson,
            Position = 2
        });
        columnsBlockRes.EnsureSuccessStatusCode();

        // Archived note with matching dueDate must be excluded
        var archivedNoteRes = await client.PostAsJsonAsync("/api/notes", new { Title = "Archived Note", Color = "#ffffff" });
        archivedNoteRes.EnsureSuccessStatusCode();
        var archivedNote = await archivedNoteRes.Content.ReadFromJsonAsync<NoteDto>();
        await client.PostAsJsonAsync($"/api/notes/{archivedNote!.Id}/blocks", new {
            Type = "task_table",
            ContentJson = JsonSerializer.Serialize(new {
                columns = new[] { "Task" },
                rows = new[] {
                    new { id = "arch-r1", @checked = false, cells = new[] { "Should not appear" }, dueDate = "2026-12-10" }
                }
            }),
            Position = 0
        });
        var archiveRes = await client.PutAsJsonAsync($"/api/notes/{archivedNote.Id}", new { IsArchived = true });
        archiveRes.EnsureSuccessStatusCode();

        var res = await client.GetAsync("/api/tasks?dueDate=2026-12-10");
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);

        var payload = await res.Content.ReadFromJsonAsync<DueTasksResponse>();
        Assert.NotNull(payload);
        Assert.Equal(3, payload.Items.Count);

        var topItem = Assert.Single(payload.Items, i => i.RowId == "top-r1");
        Assert.Equal(topBlock!.Id, topItem.BlockId);
        Assert.Null(topItem.NestedBlockId);
        Assert.Equal("8/12/2026", topItem.NoteTitle);

        var toggleItem = Assert.Single(payload.Items, i => i.RowId == "tog-r1");
        Assert.Equal("nested-toggle-tt", toggleItem.NestedBlockId);
        Assert.True(toggleItem.Checked);

        var colItem = Assert.Single(payload.Items, i => i.RowId == "col-r1");
        Assert.Equal("nested-col-tt", colItem.NestedBlockId);
        Assert.False(colItem.Checked);

        // Invalid dueDate returns 400
        var badRes = await client.GetAsync("/api/tasks?dueDate=2026-02-30");
        Assert.Equal(HttpStatusCode.BadRequest, badRes.StatusCode);
    }

    [Fact]
    public async Task GetCalendarSummary_DetectsDailyNotesAndCountsDueAndOpenTasks() {
        var client = await GetAuthenticatedClientAsync();

        var dailyRes = await client.PostAsJsonAsync("/api/notes", new { Title = " 8/12/2026 ", Color = "#ffffff" });
        dailyRes.EnsureSuccessStatusCode();

        var invalidTitleRes = await client.PostAsJsonAsync("/api/notes", new { Title = "31/2/2026", Color = "#ffffff" });
        invalidTitleRes.EnsureSuccessStatusCode();

        var projectRes = await client.PostAsJsonAsync("/api/notes", new { Title = "Project Plan", Color = "#ffffff" });
        projectRes.EnsureSuccessStatusCode();
        var projectNote = await projectRes.Content.ReadFromJsonAsync<NoteDto>();

        await client.PostAsJsonAsync($"/api/notes/{projectNote!.Id}/blocks", new {
            Type = "task_table",
            ContentJson = JsonSerializer.Serialize(new {
                columns = new[] { "Task" },
                rows = new[] {
                    new { id = "r1", @checked = false, cells = new[] { "Open task" }, dueDate = "2026-12-10" },
                    new { id = "r2", @checked = true, cells = new[] { "Done task" }, dueDate = "2026-12-10" },
                    new { id = "r3", @checked = false, cells = new[] { "Next month" }, dueDate = "2027-01-05" }
                }
            }),
            Position = 0
        });

        var res = await client.GetAsync("/api/tasks/calendar-summary?month=2026-12");
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);

        var summary = await res.Content.ReadFromJsonAsync<CalendarSummaryResponseDto>();
        Assert.NotNull(summary);
        Assert.Equal("2026-12", summary.Month);

        var dec8 = Assert.Single(summary.Days, d => d.Date == "2026-12-08");
        Assert.True(dec8.HasDailyNote);
        Assert.Equal(0, dec8.DueTaskCount);
        Assert.Equal(0, dec8.OpenTaskCount);

        var dec10 = Assert.Single(summary.Days, d => d.Date == "2026-12-10");
        Assert.False(dec10.HasDailyNote);
        Assert.Equal(2, dec10.DueTaskCount);
        Assert.Equal(1, dec10.OpenTaskCount);

        var badRes = await client.GetAsync("/api/tasks/calendar-summary?month=2026-13");
        Assert.Equal(HttpStatusCode.BadRequest, badRes.StatusCode);
    }

    [Fact]
    public async Task PatchTaskRow_UpdatesTopLevelAndNestedRows_WithoutClobberingOtherRows() {
        var client = await GetAuthenticatedClientAsync();

        var noteRes = await client.PostAsJsonAsync("/api/notes", new { Title = "8/12/2026", Color = "#ffffff" });
        noteRes.EnsureSuccessStatusCode();
        var note = await noteRes.Content.ReadFromJsonAsync<NoteDto>();
        var initialUpdatedAt = note!.UpdatedAt;

        var topBlockRes = await client.PostAsJsonAsync($"/api/notes/{note.Id}/blocks", new {
            Type = "task_table",
            ContentJson = JsonSerializer.Serialize(new {
                columns = new[] { "Task", "Owner" },
                rows = new[] {
                    new { id = "r1", @checked = false, cells = new[] { "Draft spec", "Sam" }, dueDate = "2026-12-10" },
                    new { id = "r2", @checked = false, cells = new[] { "Keep me", "Pat" }, dueDate = "2026-12-10" }
                }
            }),
            Position = 0
        });
        topBlockRes.EnsureSuccessStatusCode();
        var topBlock = await topBlockRes.Content.ReadFromJsonAsync<BlockDto>();

        var nestedBlockRes = await client.PostAsJsonAsync($"/api/notes/{note.Id}/blocks", new {
            Type = "toggle",
            ContentJson = JsonSerializer.Serialize(new {
                title = "Nested",
                isOpen = true,
                children = new object[] {
                    new {
                        id = "nt-1",
                        type = "task_table",
                        content = new {
                            columns = new[] { "Task" },
                            rows = new[] {
                                new { id = "nr1", @checked = false, cells = new[] { "Nested task" }, dueDate = "2026-12-10" }
                            }
                        }
                    }
                }
            }),
            Position = 1
        });
        nestedBlockRes.EnsureSuccessStatusCode();
        var nestedBlock = await nestedBlockRes.Content.ReadFromJsonAsync<BlockDto>();

        // 1. Patch top-level row r1
        var patchTopRes = await client.PatchAsJsonAsync(
            $"/api/tasks/{note.Id}/blocks/{topBlock!.Id}/rows/r1",
            new { Checked = true, DueDate = "2026-12-12", Cells = new[] { "Final spec", "Sam" } }
        );
        Assert.Equal(HttpStatusCode.OK, patchTopRes.StatusCode);

        var patchedTop = await patchTopRes.Content.ReadFromJsonAsync<DueTaskItemDto>();
        Assert.NotNull(patchedTop);
        Assert.True(patchedTop.Checked);
        Assert.Equal("2026-12-12", patchedTop.DueDate);
        Assert.Equal(new[] { "Final spec", "Sam" }, patchedTop.Cells);
        Assert.Null(patchedTop.NestedBlockId);

        // Verify r2 is still on 2026-12-10 untouched
        var due10 = await client.GetFromJsonAsync<DueTasksResponse>("/api/tasks?dueDate=2026-12-10");
        Assert.NotNull(due10);
        Assert.Contains(due10.Items, i => i.RowId == "r2" && i.Cells[0] == "Keep me" && !i.Checked);
        Assert.DoesNotContain(due10.Items, i => i.RowId == "r1");

        // 2. Patch nested row nr1
        var patchNestedRes = await client.PatchAsJsonAsync(
            $"/api/tasks/{note.Id}/blocks/{nestedBlock!.Id}/rows/nr1",
            new { Checked = true }
        );
        Assert.Equal(HttpStatusCode.OK, patchNestedRes.StatusCode);

        var patchedNested = await patchNestedRes.Content.ReadFromJsonAsync<DueTaskItemDto>();
        Assert.NotNull(patchedNested);
        Assert.True(patchedNested.Checked);
        Assert.Equal("nt-1", patchedNested.NestedBlockId);
        Assert.Equal("2026-12-10", patchedNested.DueDate);

        // Verify note.UpdatedAt advanced
        var updatedNote = await client.GetFromJsonAsync<NoteDto>($"/api/notes/{note.Id}");
        Assert.NotNull(updatedNote);
        Assert.True(updatedNote.UpdatedAt >= initialUpdatedAt);

        // Missing row returns 404
        var missingRes = await client.PatchAsJsonAsync(
            $"/api/tasks/{note.Id}/blocks/{topBlock.Id}/rows/missing-row",
            new { Checked = true }
        );
        Assert.Equal(HttpStatusCode.NotFound, missingRes.StatusCode);
    }

    [Fact]
    public void BlockValidator_TaskTable_ValidatesColumnRunsAndCellBackgrounds() {
        var validJson = JsonSerializer.Serialize(new {
            columns = new[] { "Task" },
            rows = new[] { new { id = "r1", @checked = false, cells = new[] { "Do it" }, dueDate = "2026-12-09" } },
            columnRuns = new[] { new[] { new { start = 0, end = 4, bold = true } } },
            cellBackgrounds = new Dictionary<string, string> { ["-1,0"] = "blue", ["0,0"] = "yellow" }
        });
        Assert.True(BlockValidator.Validate("task_table", validJson).IsValid);

        var outOfBoundsBg = JsonSerializer.Serialize(new {
            columns = new[] { "Task" },
            rows = new[] { new { id = "r1", @checked = false, cells = new[] { "Do it" }, dueDate = "2026-12-09" } },
            cellBackgrounds = new Dictionary<string, string> { ["3,0"] = "blue" }
        });
        Assert.False(BlockValidator.Validate("task_table", outOfBoundsBg).IsValid);
    }

    [Fact]
    public async Task Notes_UpdateIsFullWidth_PersistsAcrossSessions() {
        var client = await GetAuthenticatedClientAsync();

        var createRes = await client.PostAsJsonAsync("/api/notes", new { Title = "Wide Note" });
        createRes.EnsureSuccessStatusCode();
        var created = await createRes.Content.ReadFromJsonAsync<NoteDto>();
        Assert.NotNull(created);
        Assert.False(created.IsFullWidth);

        var updateRes = await client.PutAsJsonAsync($"/api/notes/{created.Id}", new { IsFullWidth = true });
        updateRes.EnsureSuccessStatusCode();
        var updated = await updateRes.Content.ReadFromJsonAsync<NoteDto>();
        Assert.NotNull(updated);
        Assert.True(updated.IsFullWidth);

        var fetched = await client.GetFromJsonAsync<NoteDto>($"/api/notes/{created.Id}");
        Assert.NotNull(fetched);
        Assert.True(fetched.IsFullWidth);
    }

    [Fact]
    public async Task Notes_Reorder_UpdatesPositionsReturnedByGetNotes() {
        var client = await GetAuthenticatedClientAsync();

        var n1Res = await client.PostAsJsonAsync("/api/notes", new { Title = "First" });
        var n2Res = await client.PostAsJsonAsync("/api/notes", new { Title = "Second" });
        var n3Res = await client.PostAsJsonAsync("/api/notes", new { Title = "Third" });
        var n1 = await n1Res.Content.ReadFromJsonAsync<NoteDto>();
        var n2 = await n2Res.Content.ReadFromJsonAsync<NoteDto>();
        var n3 = await n3Res.Content.ReadFromJsonAsync<NoteDto>();
        Assert.NotNull(n1);
        Assert.NotNull(n2);
        Assert.NotNull(n3);

        var reorderRes = await client.PutAsJsonAsync("/api/notes/reorder", new { NoteIds = new[] { n3.Id, n1.Id, n2.Id } });
        reorderRes.EnsureSuccessStatusCode();

        var list = await client.GetFromJsonAsync<List<NoteDto>>("/api/notes");
        Assert.NotNull(list);
        var orderedIds = list.Where(n => n.Id == n1.Id || n.Id == n2.Id || n.Id == n3.Id).Select(n => n.Id).ToArray();
        Assert.Equal(new[] { n3.Id, n1.Id, n2.Id }, orderedIds);
    }

    private record AuthTokenResponse(string Token, string Username);
    private record NoteDto(Guid Id, string Title, string Color, int Position, bool IsPinned, bool IsArchived, DateTime CreatedAt, DateTime UpdatedAt, List<BlockDto>? Blocks, Guid? SpaceId = null, bool IsFullWidth = false);
    private record BlockDto(Guid Id, Guid NoteId, string Type, string ContentJson, int Position, DateTime CreatedAt, DateTime UpdatedAt);
    private record DueTasksResponse(List<DueTaskItemDto> Items);
    private record CalendarSummaryResponseDto(string Month, List<CalendarDaySummaryDto> Days);
}
