using Microsoft.EntityFrameworkCore;
using NoteBook.Api.Data;
using NoteBook.Api.Models;

namespace NoteBook.Api.Services;

public enum NoteAccessLevel {
    None = 0,
    View = 1,
    Edit = 2,
    Owner = 3
}

public record NoteAccessResult(NoteAccessLevel Level, Note? Note = null) {
    public bool CanView => Level >= NoteAccessLevel.View;
    public bool CanEdit => Level >= NoteAccessLevel.Edit;
    public bool IsOwner => Level == NoteAccessLevel.Owner;
}

public class NoteAccessService {
    private readonly AppDbContext _context;

    public NoteAccessService(AppDbContext context) {
        _context = context;
    }

    public async Task<NoteAccessResult> GetAccessAsync(Guid noteId, Guid userId) {
        var note = await _context.Notes.FirstOrDefaultAsync(n => n.Id == noteId);
        if (note == null) {
            return new NoteAccessResult(NoteAccessLevel.None);
        }

        if (note.UserId == userId) {
            return new NoteAccessResult(NoteAccessLevel.Owner, note);
        }

        if (note.IsArchived) {
            return new NoteAccessResult(NoteAccessLevel.None);
        }

        var share = await _context.NoteShares
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.NoteId == noteId && s.SharedWithUserId == userId);

        if (share == null) {
            return new NoteAccessResult(NoteAccessLevel.None);
        }

        var level = share.Permission == SharePermission.Edit
            ? NoteAccessLevel.Edit
            : NoteAccessLevel.View;

        return new NoteAccessResult(level, note);
    }
}
