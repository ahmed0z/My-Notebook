namespace NoteBook.Api.DTOs;

public record CreateNoteRequest(string Title, string? Color = null, Guid? SpaceId = null, bool? IsFullWidth = null);
public record UpdateNoteRequest(string? Title, string? Color, int? Position, bool? IsPinned, bool? IsArchived, Guid? SpaceId = null, bool? IsFullWidth = null);
public record NoteResponse(Guid Id, string Title, string Color, int Position, bool IsPinned, bool IsArchived, DateTime CreatedAt, DateTime UpdatedAt, List<BlockResponse>? Blocks, Guid? SpaceId = null, bool IsFullWidth = false);
public record ReorderBlocksRequest(Guid[] BlockIds);
public record ReorderNotesRequest(Guid[] NoteIds);
