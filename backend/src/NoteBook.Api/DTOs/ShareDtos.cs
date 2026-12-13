namespace NoteBook.Api.DTOs;

public record CreateNoteShareRequest(string Email, string Permission);
public record UpdateNoteShareRequest(string Permission);
public record NoteShareResponse(
    Guid Id,
    Guid NoteId,
    Guid UserId,
    string Email,
    string Name,
    string Permission,
    DateTime CreatedAt
);
