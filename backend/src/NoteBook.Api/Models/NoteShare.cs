namespace NoteBook.Api.Models;

public enum SharePermission {
    View = 0,
    Edit = 1
}

public class NoteShare {
    public Guid Id { get; set; }
    public Guid NoteId { get; set; }
    public Note? Note { get; set; }
    public Guid SharedWithUserId { get; set; }
    public User? SharedWithUser { get; set; }
    public SharePermission Permission { get; set; }
    public DateTime CreatedAt { get; set; }
}
