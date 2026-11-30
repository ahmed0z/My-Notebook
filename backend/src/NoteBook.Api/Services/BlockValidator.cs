using System.Text.Json;

namespace NoteBook.Api.Services;

public static class BlockValidator {
    public const int MAX_DEPTH = 10;
    public const double MIN_COLUMNS_LEFT_RATIO = 0.2;
    public const double MAX_COLUMNS_LEFT_RATIO = 0.8;

    private static readonly string[] AllowedTextLevels = { "paragraph", "h1", "h2", "h3" };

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
        return (true, null);
    }

    private static (bool IsValid, string? Error) ValidateTable(JsonElement root) {
        if (!root.TryGetProperty("columns", out var colsProp) || colsProp.ValueKind != JsonValueKind.Array) {
            return (false, "Table block requires a 'columns' array");
        }
        if (!root.TryGetProperty("rows", out var rowsProp) || rowsProp.ValueKind != JsonValueKind.Array) {
            return (false, "Table block requires a 'rows' array");
        }

        int expectedCols = colsProp.GetArrayLength();
        foreach (var row in rowsProp.EnumerateArray()) {
            if (row.ValueKind != JsonValueKind.Array) {
                return (false, "Each table row must be an array");
            }
            if (row.GetArrayLength() != expectedCols) {
                return (false, $"Table row cell count ({row.GetArrayLength()}) does not match columns length ({expectedCols})");
            }
        }
        return (true, null);
    }

    private static (bool IsValid, string? Error) ValidateChecklist(JsonElement root) {
        if (!root.TryGetProperty("items", out var itemsProp) || itemsProp.ValueKind != JsonValueKind.Array) {
            return (false, "Checklist block requires an 'items' array");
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
