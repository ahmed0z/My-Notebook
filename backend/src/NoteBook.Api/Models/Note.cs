namespace NoteBook.Api.Models;

public class Note {
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public User? User { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Color { get; set; } = "#ffffff";
    public int Position { get; set; }
    public bool IsPinned { get; set; }
    public bool IsArchived { get; set; }
    public bool IsFullWidth { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public Guid? SpaceId { get; set; }
    public Space? Space { get; set; }
    public List<Block> Blocks { get; set; } = new();
    public List<NoteShare> Shares { get; set; } = new();
}
