namespace NoteBook.Api.DTOs;

public record CreateNoteRequest(string Title, string? Color = null, Guid? SpaceId = null, bool? IsFullWidth = null);
public record UpdateNoteRequest(string? Title, string? Color, int? Position, bool? IsPinned, bool? IsArchived, Guid? SpaceId = null, bool? IsFullWidth = null);
public record NoteResponse(
    Guid Id,
    string Title,
    string Color,
    int Position,
    bool IsPinned,
    bool IsArchived,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    List<BlockResponse>? Blocks,
    Guid? SpaceId = null,
    bool IsFullWidth = false,
    string AccessLevel = "owner",
    string? OwnerEmail = null,
    string? OwnerName = null,
    int ShareCount = 0
) {
    public NoteResponse(
        Guid id,
        string title,
        string color,
        int position,
        bool isPinned,
        bool isArchived,
        DateTime createdAt,
        DateTime updatedAt,
        List<BlockResponse>? blocks,
        Guid? spaceId,
        bool isFullWidth
    ) : this(id, title, color, position, isPinned, isArchived, createdAt, updatedAt, blocks, spaceId, isFullWidth, "owner", null, null, 0) { }
}
public record ReorderBlocksRequest(Guid[] BlockIds);
public record ReorderNotesRequest(Guid[] NoteIds);
