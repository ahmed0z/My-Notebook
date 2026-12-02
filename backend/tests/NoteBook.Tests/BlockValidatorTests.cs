using System.Text.Json;
using NoteBook.Api.Services;
using Xunit;

namespace NoteBook.Tests;

public class BlockValidatorTests {
    [Fact]
    public void Validate_ValidToggleWithNestedTextTableAndToggle_ReturnsTrue() {
        var json = JsonSerializer.Serialize(new {
            title = "Outer Toggle",
            isOpen = true,
            children = new object[] {
                new {
                    id = "c1",
                    type = "text",
                    content = new { text = "Hello", level = "paragraph" }
                },
                new {
                    id = "c2",
                    type = "table",
                    content = new {
                        columns = new[] { "Col A", "Col B" },
                        rows = new[] { new[] { "1", "2" } }
                    }
                },
                new {
                    id = "c3",
                    type = "toggle",
                    content = new {
                        title = "Inner Toggle",
                        isOpen = false,
                        children = new object[] {
                            new {
                                id = "c4",
                                type = "text",
                                content = new { text = "Inside inner", level = "h2" }
                            }
                        }
                    }
                }
            }
        });

        var result = BlockValidator.Validate("toggle", json);

        Assert.True(result.IsValid, result.Error);
        Assert.Null(result.Error);
    }

    [Theory]
    [InlineData("{\"isOpen\":true,\"children\":[]}")] // missing title
    [InlineData("{\"title\":123,\"isOpen\":true,\"children\":[]}")] // non-string title
    [InlineData("{\"title\":\"T\",\"children\":[]}")] // missing isOpen
    [InlineData("{\"title\":\"T\",\"isOpen\":\"yes\",\"children\":[]}")] // non-bool isOpen
    [InlineData("{\"title\":\"T\",\"isOpen\":true}")] // missing children
    [InlineData("{\"title\":\"T\",\"isOpen\":true,\"children\":{}}")] // non-array children
    public void Validate_InvalidToggleMissingOrWrongFields_ReturnsFalse(string json) {
        var result = BlockValidator.Validate("toggle", json);

        Assert.False(result.IsValid);
        Assert.False(string.IsNullOrWhiteSpace(result.Error));
    }

    [Fact]
    public void Validate_ToggleContainingColumnsChild_ReturnsFalse() {
        var json = JsonSerializer.Serialize(new {
            title = "Toggle",
            isOpen = true,
            children = new object[] {
                new {
                    id = "c1",
                    type = "columns",
                    content = new {
                        leftRatio = 0.5,
                        left = Array.Empty<object>(),
                        right = Array.Empty<object>()
                    }
                }
            }
        });

        var result = BlockValidator.Validate("toggle", json);

        Assert.False(result.IsValid);
        Assert.Contains("columns", result.Error, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Validate_ToggleWithInvalidNestedChildContent_ReturnsFalse() {
        var json = JsonSerializer.Serialize(new {
            title = "Toggle",
            isOpen = true,
            children = new object[] {
                new {
                    id = "c1",
                    type = "table",
                    content = new {
                        columns = new[] { "A", "B" },
                        rows = new[] { new[] { "only-one" } }
                    }
                }
            }
        });

        var result = BlockValidator.Validate("toggle", json);

        Assert.False(result.IsValid);
    }

    [Fact]
    public void Validate_ToggleWithInvalidChildStructure_ReturnsFalse() {
        var missingType = "{\"title\":\"T\",\"isOpen\":true,\"children\":[{\"id\":\"1\",\"content\":{}}]}";
        Assert.False(BlockValidator.Validate("toggle", missingType).IsValid);

        var missingId = "{\"title\":\"T\",\"isOpen\":true,\"children\":[{\"type\":\"text\",\"content\":{}}]}";
        Assert.False(BlockValidator.Validate("toggle", missingId).IsValid);

        var nonObjectContent = "{\"title\":\"T\",\"isOpen\":true,\"children\":[{\"id\":\"1\",\"type\":\"text\",\"content\":\"bad\"}]}";
        Assert.False(BlockValidator.Validate("toggle", nonObjectContent).IsValid);
    }

    [Fact]
    public void Validate_ToggleAtMaxDepth10_ReturnsTrue_AndDepth11_ReturnsFalse() {
        static string BuildNestedToggleJson(int targetDepth) {
            object current = new {
                title = $"Level {targetDepth}",
                isOpen = false,
                children = Array.Empty<object>()
            };

            for (int d = targetDepth - 1; d >= 0; d--) {
                current = new {
                    title = $"Level {d}",
                    isOpen = true,
                    children = new object[] {
                        new {
                            id = $"node-{d + 1}",
                            type = "toggle",
                            content = current
                        }
                    }
                };
            }

            return JsonSerializer.Serialize(current);
        }

        var depth10Json = BuildNestedToggleJson(10);
        var depth10Result = BlockValidator.Validate("toggle", depth10Json);
        Assert.True(depth10Result.IsValid, depth10Result.Error);

        var depth11Json = BuildNestedToggleJson(11);
        var depth11Result = BlockValidator.Validate("toggle", depth11Json);
        Assert.False(depth11Result.IsValid);
        Assert.Contains("depth", depth11Result.Error, StringComparison.OrdinalIgnoreCase);
    }

    [Theory]
    [InlineData(0.2)]
    [InlineData(0.5)]
    [InlineData(0.8)]
    public void Validate_ValidColumnsWithRatioInBounds_ReturnsTrue(double ratio) {
        var json = JsonSerializer.Serialize(new {
            leftRatio = ratio,
            left = new object[] {
                new {
                    id = "l1",
                    type = "text",
                    content = new { text = "Left text", level = "paragraph" }
                }
            },
            right = new object[] {
                new {
                    id = "r1",
                    type = "toggle",
                    content = new {
                        title = "Right toggle",
                        isOpen = false,
                        children = Array.Empty<object>()
                    }
                }
            }
        });

        var result = BlockValidator.Validate("columns", json);

        Assert.True(result.IsValid, result.Error);
        Assert.Null(result.Error);
    }

    [Theory]
    [InlineData(0.19)]
    [InlineData(0.81)]
    [InlineData(0.0)]
    [InlineData(1.0)]
    [InlineData(-0.5)]
    public void Validate_ColumnsWithRatioOutOfBounds_ReturnsFalse(double ratio) {
        var json = JsonSerializer.Serialize(new {
            leftRatio = ratio,
            left = Array.Empty<object>(),
            right = Array.Empty<object>()
        });

        var result = BlockValidator.Validate("columns", json);

        Assert.False(result.IsValid);
        Assert.Contains("leftRatio", result.Error, StringComparison.OrdinalIgnoreCase);
    }

    [Theory]
    [InlineData("{\"left\":[],\"right\":[]}")] // missing leftRatio
    [InlineData("{\"leftRatio\":\"0.5\",\"left\":[],\"right\":[]}")] // non-number leftRatio
    [InlineData("{\"leftRatio\":0.5,\"right\":[]}")] // missing left
    [InlineData("{\"leftRatio\":0.5,\"left\":{},\"right\":[]}")] // non-array left
    [InlineData("{\"leftRatio\":0.5,\"left\":[]}")] // missing right
    [InlineData("{\"leftRatio\":0.5,\"left\":[],\"right\":\"bad\"}")] // non-array right
    public void Validate_ColumnsMissingOrInvalidFields_ReturnsFalse(string json) {
        var result = BlockValidator.Validate("columns", json);

        Assert.False(result.IsValid);
    }

    [Fact]
    public void Validate_ColumnsWithNestedColumnsInLeftOrRight_ReturnsFalse() {
        var nestedColumns = new {
            id = "nested-cols",
            type = "columns",
            content = new {
                leftRatio = 0.5,
                left = Array.Empty<object>(),
                right = Array.Empty<object>()
            }
        };

        var inLeftJson = JsonSerializer.Serialize(new {
            leftRatio = 0.5,
            left = new object[] { nestedColumns },
            right = Array.Empty<object>()
        });
        var leftRes = BlockValidator.Validate("columns", inLeftJson);
        Assert.False(leftRes.IsValid);
        Assert.Contains("columns", leftRes.Error, StringComparison.OrdinalIgnoreCase);

        var inRightJson = JsonSerializer.Serialize(new {
            leftRatio = 0.5,
            left = Array.Empty<object>(),
            right = new object[] { nestedColumns }
        });
        var rightRes = BlockValidator.Validate("columns", inRightJson);
        Assert.False(rightRes.IsValid);
        Assert.Contains("columns", rightRes.Error, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Validate_ColumnsWithInvalidNestedBlockInRight_ReturnsFalse() {
        var json = JsonSerializer.Serialize(new {
            leftRatio = 0.5,
            left = Array.Empty<object>(),
            right = new object[] {
                new {
                    id = "r1",
                    type = "image",
                    content = new { caption = "missing url" }
                }
            }
        });

        var result = BlockValidator.Validate("columns", json);

        Assert.False(result.IsValid);
        Assert.Contains("url", result.Error, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Validate_ColumnsWithToggleExceedingMaxDepth_ReturnsFalse() {
        object current = new {
            title = "Level 11",
            isOpen = false,
            children = Array.Empty<object>()
        };

        for (int d = 10; d >= 1; d--) {
            current = new {
                title = $"Level {d}",
                isOpen = true,
                children = new object[] {
                    new {
                        id = $"node-{d + 1}",
                        type = "toggle",
                        content = current
                    }
                }
            };
        }

        var json = JsonSerializer.Serialize(new {
            leftRatio = 0.5,
            left = new object[] {
                new {
                    id = "root-toggle",
                    type = "toggle",
                    content = current
                }
            },
            right = Array.Empty<object>()
        });

        var result = BlockValidator.Validate("columns", json);

        Assert.False(result.IsValid);
        Assert.Contains("depth", result.Error, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Validate_UnknownTypeTopLevelAndNested_ReturnsFalse() {
        var topLevelResult = BlockValidator.Validate("unknown", "{}");
        Assert.False(topLevelResult.IsValid);
        Assert.Contains("Unknown block type", topLevelResult.Error, StringComparison.OrdinalIgnoreCase);

        var nestedJson = JsonSerializer.Serialize(new {
            title = "Toggle",
            isOpen = true,
            children = new object[] {
                new {
                    id = "c1",
                    type = "unknown",
                    content = new { }
                }
            }
        });
        var nestedResult = BlockValidator.Validate("toggle", nestedJson);
        Assert.False(nestedResult.IsValid);
        Assert.Contains("Unknown block type", nestedResult.Error, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Validate_FormattedTextChecklistAndTable_ReturnsTrue() {
        var textJson = JsonSerializer.Serialize(new {
            text = "Hello world",
            level = "paragraph",
            runs = new object[] {
                new { start = 0, end = 5, bold = true, italic = false, underline = true, size = "lg", color = "blue", bg = "yellow" },
                new { start = 6, end = 11, size = "sm", color = "default", bg = "none" }
            }
        });
        var textResult = BlockValidator.Validate("text", textJson);
        Assert.True(textResult.IsValid, textResult.Error);

        var checklistJson = JsonSerializer.Serialize(new {
            items = new object[] {
                new {
                    id = "1",
                    text = "Buy milk",
                    checked_ = false,
                    runs = new object[] { new { start = 0, end = 3, bold = true, color = "green" } }
                },
                new {
                    id = "2",
                    text = "Call Mom",
                    checked_ = true
                }
            }
        }).Replace("checked_", "checked");
        var checklistResult = BlockValidator.Validate("checklist", checklistJson);
        Assert.True(checklistResult.IsValid, checklistResult.Error);

        var tableJson = JsonSerializer.Serialize(new {
            columns = new[] { "Name", "Role" },
            rows = new[] {
                new[] { "Alice", "Engineer" },
                new[] { "Bob", "Designer" }
            },
            columnRuns = new object?[] {
                new object[] { new { start = 0, end = 4, bold = true } },
                null
            },
            cellRuns = new object?[] {
                new object?[] { null, new object[] { new { start = 0, end = 8, italic = true, bg = "blue" } } },
                null
            },
            cellBackgrounds = new Dictionary<string, string> {
                { "-1,0", "gray" },
                { "0,1", "green" },
                { "1,0", "none" }
            }
        });
        var tableResult = BlockValidator.Validate("table", tableJson);
        Assert.True(tableResult.IsValid, tableResult.Error);
    }

    [Fact]
    public void Validate_LegacyBlocksWithoutFormattingFields_ReturnsTrue() {
        Assert.True(BlockValidator.Validate("text", "{\"text\":\"Plain\",\"level\":\"paragraph\"}").IsValid);
        Assert.True(BlockValidator.Validate("checklist", "{\"items\":[{\"id\":\"1\",\"text\":\"Item\",\"checked\":false}]}").IsValid);
        Assert.True(BlockValidator.Validate("table", "{\"columns\":[\"A\"],\"rows\":[[\"1\"]]}").IsValid);
    }

    [Theory]
    [InlineData("{\"text\":\"Hello\",\"level\":\"paragraph\",\"runs\":\"bad\"}")]
    [InlineData("{\"text\":\"Hello\",\"level\":\"paragraph\",\"runs\":null}")]
    [InlineData("{\"text\":\"Hello\",\"level\":\"paragraph\",\"runs\":[{\"start\":-1,\"end\":2,\"bold\":true}]}")]
    [InlineData("{\"text\":\"Hello\",\"level\":\"paragraph\",\"runs\":[{\"start\":2,\"end\":2,\"bold\":true}]}")]
    [InlineData("{\"text\":\"Hello\",\"level\":\"paragraph\",\"runs\":[{\"start\":3,\"end\":1,\"bold\":true}]}")]
    [InlineData("{\"text\":\"Hello\",\"level\":\"paragraph\",\"runs\":[{\"start\":0,\"end\":6,\"bold\":true}]}")]
    [InlineData("{\"text\":\"Hello\",\"level\":\"paragraph\",\"runs\":[{\"start\":0.5,\"end\":2,\"bold\":true}]}")]
    [InlineData("{\"text\":\"Hello\",\"level\":\"paragraph\",\"runs\":[{\"start\":0,\"end\":2,\"bold\":\"yes\"}]}")]
    [InlineData("{\"text\":\"Hello\",\"level\":\"paragraph\",\"runs\":[{\"start\":0,\"end\":2,\"size\":\"xl\"}]}")]
    [InlineData("{\"text\":\"Hello\",\"level\":\"paragraph\",\"runs\":[{\"start\":0,\"end\":2,\"color\":\"pink\"}]}")]
    [InlineData("{\"text\":\"Hello\",\"level\":\"paragraph\",\"runs\":[{\"start\":0,\"end\":2,\"bg\":\"orange\"}]}")]
    public void Validate_InvalidTextRuns_ReturnsFalse(string json) {
        var result = BlockValidator.Validate("text", json);
        Assert.False(result.IsValid);
        Assert.False(string.IsNullOrWhiteSpace(result.Error));
    }

    [Fact]
    public void Validate_ChecklistWithInvalidRuns_ReturnsFalse() {
        var json = "{\"items\":[{\"id\":\"1\",\"text\":\"Hi\",\"checked\":false,\"runs\":[{\"start\":0,\"end\":3,\"color\":\"blue\"}]}]}";
        var result = BlockValidator.Validate("checklist", json);
        Assert.False(result.IsValid);
    }

    [Theory]
    [InlineData("{\"columns\":[\"A\",\"B\"],\"rows\":[[\"1\",\"2\"]],\"columnRuns\":\"bad\"}")]
    [InlineData("{\"columns\":[\"A\",\"B\"],\"rows\":[[\"1\",\"2\"]],\"columnRuns\":[[]]}")]
    [InlineData("{\"columns\":[\"A\",\"B\"],\"rows\":[[\"1\",\"2\"]],\"columnRuns\":[[{\"start\":0,\"end\":2,\"bold\":true}],null]}")]
    [InlineData("{\"columns\":[\"A\",\"B\"],\"rows\":[[\"1\",\"2\"]],\"cellRuns\":[]}")]
    [InlineData("{\"columns\":[\"A\",\"B\"],\"rows\":[[\"1\",\"2\"]],\"cellRuns\":[[[{\"start\":0,\"end\":1,\"bold\":true}]]]}")]
    [InlineData("{\"columns\":[\"A\",\"B\"],\"rows\":[[\"1\",\"2\"]],\"cellRuns\":[[[{\"start\":0,\"end\":2,\"bold\":true}],null]]}")]
    public void Validate_TableWithInvalidColumnOrCellRuns_ReturnsFalse(string json) {
        var result = BlockValidator.Validate("table", json);
        Assert.False(result.IsValid);
    }

    [Theory]
    [InlineData("{\"columns\":[\"A\"],\"rows\":[[\"1\"]],\"cellBackgrounds\":[\"gray\"]}")]
    [InlineData("{\"columns\":[\"A\"],\"rows\":[[\"1\"]],\"cellBackgrounds\":{\"-2,0\":\"gray\"}}")]
    [InlineData("{\"columns\":[\"A\"],\"rows\":[[\"1\"]],\"cellBackgrounds\":{\"1,0\":\"gray\"}}")]
    [InlineData("{\"columns\":[\"A\"],\"rows\":[[\"1\"]],\"cellBackgrounds\":{\"0,1\":\"gray\"}}")]
    [InlineData("{\"columns\":[\"A\"],\"rows\":[[\"1\"]],\"cellBackgrounds\":{\"01,0\":\"gray\"}}")]
    [InlineData("{\"columns\":[\"A\"],\"rows\":[[\"1\"]],\"cellBackgrounds\":{\"0,0\\n\":\"gray\"}}")]
    [InlineData("{\"columns\":[\"A\"],\"rows\":[[\"1\"]],\"cellBackgrounds\":{\"١,0\":\"gray\"}}")]
    [InlineData("{\"columns\":[\"A\"],\"rows\":[[\"1\"]],\"cellBackgrounds\":{\"0,0\":\"orange\"}}")]
    public void Validate_TableWithInvalidCellBackgrounds_ReturnsFalse(string json) {
        var result = BlockValidator.Validate("table", json);
        Assert.False(result.IsValid);
    }
}
