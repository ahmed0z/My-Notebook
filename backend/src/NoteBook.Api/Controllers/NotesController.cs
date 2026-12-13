using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using NoteBook.Api.Data;
using NoteBook.Api.DTOs;
using NoteBook.Api.Models;
using NoteBook.Api.Services;

namespace NoteBook.Api.Controllers;

[ApiController]
[Route("api/notes")]
[Authorize]
public class NotesController : ControllerBase {
    private readonly AppDbContext _context;
    private readonly ILinkParserService _linkParserService;
    private readonly NoteAccessService _noteAccessService;
    private readonly ILogger<NotesController>? _logger;

    public NotesController(
        AppDbContext context,
        ILinkParserService linkParserService,
        NoteAccessService noteAccessService,
        ILogger<NotesController>? logger = null
    ) {
        _context = context;
        _linkParserService = linkParserService;
        _noteAccessService = noteAccessService;
        _logger = logger;
    }

    private Guid GetCurrentUserId() {
        var idStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        return Guid.TryParse(idStr, out var id) ? id : Guid.Empty;
    }

    [HttpGet]
    public async Task<IActionResult> GetNotes([FromQuery] Guid? spaceId = null) {
        var userId = GetCurrentUserId();
        IQueryable<Note> query;

        if (spaceId.HasValue) {
            query = spaceId.Value == Guid.Empty
                ? _context.Notes.Where(n => n.UserId == userId && n.SpaceId == null)
                : _context.Notes.Where(n => n.UserId == userId && n.SpaceId == spaceId.Value);
        } else {
            query = _context.Notes.Where(n =>
                n.UserId == userId ||
                (!n.IsArchived && n.Shares.Any(s => s.SharedWithUserId == userId)));
        }

        var notes = await query
            .Include(n => n.User)
            .Include(n => n.Shares)
            .Include(n => n.Blocks.OrderBy(b => b.Position))
            .OrderByDescending(n => n.IsPinned)
            .ThenBy(n => n.Position)
            .ThenByDescending(n => n.UpdatedAt)
            .ToListAsync();

        var response = notes.Select(n => {
            var accessLevel = n.UserId == userId
                ? "owner"
                : (n.Shares.FirstOrDefault(s => s.SharedWithUserId == userId)?.Permission == SharePermission.Edit
                    ? "edit"
                    : "view");

            return new NoteResponse(
                n.Id,
                n.Title,
                n.Color,
                n.Position,
                n.IsPinned,
                n.IsArchived,
                n.CreatedAt,
                n.UpdatedAt,
                n.Blocks.OrderBy(b => b.Position).Take(3).Select(b => new BlockResponse(b.Id, b.NoteId, b.Type, b.ContentJson, b.Position, b.CreatedAt, b.UpdatedAt)).ToList(),
                n.SpaceId,
                n.IsFullWidth,
                accessLevel,
                n.User?.Email,
                n.User?.Username,
                n.Shares.Count
            );
        }).ToList();

        return Ok(response);
    }

    [HttpPost]
    public async Task<IActionResult> CreateNote([FromBody] CreateNoteRequest request) {
        var userId = GetCurrentUserId();

        Guid? targetSpaceId = null;
        if (request.SpaceId.HasValue && request.SpaceId.Value != Guid.Empty) {
            var spaceExists = await _context.Spaces
                .AnyAsync(s => s.Id == request.SpaceId.Value && s.UserId == userId);
            if (!spaceExists) {
                return BadRequest(new { error = "Target space not found" });
            }
            targetSpaceId = request.SpaceId.Value;
        }

        var maxPosition = await _context.Notes
            .Where(n => n.UserId == userId)
            .MaxAsync(n => (int?)n.Position) ?? -1;
        var note = new Note {
            Id = Guid.NewGuid(),
            UserId = userId,
            Title = request.Title?.Trim() ?? string.Empty,
            Color = string.IsNullOrWhiteSpace(request.Color) ? "#ffffff" : request.Color,
            Position = maxPosition + 1,
            IsPinned = false,
            IsArchived = false,
            IsFullWidth = request.IsFullWidth ?? false,
            SpaceId = targetSpaceId,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        _context.Notes.Add(note);
        await _context.SaveChangesAsync();

        await _linkParserService.ResolveTargetLinksForNoteAsync(note.Id, note.Title);

        var response = new NoteResponse(
            note.Id,
            note.Title,
            note.Color,
            note.Position,
            note.IsPinned,
            note.IsArchived,
            note.CreatedAt,
            note.UpdatedAt,
            new List<BlockResponse>(),
            note.SpaceId,
            note.IsFullWidth
        );

        return CreatedAtAction(nameof(GetNoteById), new { id = note.Id }, response);
    }

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetNoteById(Guid id) {
        var userId = GetCurrentUserId();
        var access = await _noteAccessService.GetAccessAsync(id, userId);
        if (!access.CanView) {
            return NotFound(new { error = "Note not found" });
        }

        var note = await _context.Notes
            .Include(n => n.User)
            .Include(n => n.Shares)
            .Include(n => n.Blocks.OrderBy(b => b.Position))
            .FirstOrDefaultAsync(n => n.Id == id);

        if (note == null) {
            return NotFound(new { error = "Note not found" });
        }

        var accessLevel = access.Level switch {
            NoteAccessLevel.Owner => "owner",
            NoteAccessLevel.Edit => "edit",
            _ => "view"
        };

        var response = new NoteResponse(
            note.Id,
            note.Title,
            note.Color,
            note.Position,
            note.IsPinned,
            note.IsArchived,
            note.CreatedAt,
            note.UpdatedAt,
            note.Blocks.Select(b => new BlockResponse(b.Id, b.NoteId, b.Type, b.ContentJson, b.Position, b.CreatedAt, b.UpdatedAt)).ToList(),
            note.SpaceId,
            note.IsFullWidth,
            accessLevel,
            note.User?.Email,
            note.User?.Username,
            note.Shares.Count
        );

        return Ok(response);
    }

    [HttpGet("{id:guid}/backlinks")]
    public async Task<IActionResult> GetBacklinks(Guid id) {
        var userId = GetCurrentUserId();
        var access = await _noteAccessService.GetAccessAsync(id, userId);
        if (!access.CanView) {
            return NotFound(new { error = "Note not found" });
        }

        var sourceNoteIds = await _context.NoteLinks
            .Where(nl => nl.TargetNoteId == id)
            .Select(nl => nl.SourceNoteId)
            .Distinct()
            .ToListAsync();

        if (sourceNoteIds.Count == 0) {
            return Ok(Array.Empty<NoteResponse>());
        }

        var referencingNotes = await _context.Notes
            .Where(n => sourceNoteIds.Contains(n.Id) && n.UserId == userId)
            .OrderByDescending(n => n.UpdatedAt)
            .Select(n => new NoteResponse(
                n.Id,
                n.Title,
                n.Color,
                n.Position,
                n.IsPinned,
                n.IsArchived,
                n.CreatedAt,
                n.UpdatedAt,
                n.Blocks.OrderBy(b => b.Position).Take(3).Select(b => new BlockResponse(b.Id, b.NoteId, b.Type, b.ContentJson, b.Position, b.CreatedAt, b.UpdatedAt)).ToList(),
                n.SpaceId,
                n.IsFullWidth,
                "owner",
                null,
                null,
                0
            ))
            .ToListAsync();

        return Ok(referencingNotes);
    }

    private async Task<NoteResponse> BuildNoteMetadataResponseAsync(Note note, NoteAccessResult access) {
        var owner = await _context.Users
            .AsNoTracking()
            .Where(u => u.Id == note.UserId)
            .Select(u => new { u.Email, u.Username })
            .FirstOrDefaultAsync();
        var shareCount = note.IsArchived
            ? 0
            : await _context.NoteShares.CountAsync(s => s.NoteId == note.Id);
        var accessLevel = access.IsOwner ? "owner" : "edit";

        return new NoteResponse(
            note.Id,
            note.Title,
            note.Color,
            note.Position,
            note.IsPinned,
            note.IsArchived,
            note.CreatedAt,
            note.UpdatedAt,
            null,
            note.SpaceId,
            note.IsFullWidth,
            accessLevel,
            owner?.Email,
            owner?.Username,
            shareCount
        );
    }

    [HttpPut("{id:guid}/move")]
    public async Task<IActionResult> MoveNote(Guid id, [FromBody] MoveNoteRequest request) {
        var userId = GetCurrentUserId();
        var access = await _noteAccessService.GetAccessAsync(id, userId);
        if (access.Level == NoteAccessLevel.None) {
            return NotFound(new { error = "Note not found" });
        }
        if (!access.IsOwner) {
            return StatusCode(403, new { error = "Only the note owner can move this note" });
        }
        var note = access.Note!;

        if (request.SpaceId.HasValue && request.SpaceId.Value != Guid.Empty) {
            var spaceExists = await _context.Spaces
                .AnyAsync(s => s.Id == request.SpaceId.Value && s.UserId == userId);
            if (!spaceExists) {
                return BadRequest(new { error = "Target space not found" });
            }
            note.SpaceId = request.SpaceId.Value;
        } else {
            note.SpaceId = null;
        }

        note.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();

        return Ok(await BuildNoteMetadataResponseAsync(note, access));
    }

    [HttpPut("{id:guid}")]
    public async Task<IActionResult> UpdateNote(Guid id, [FromBody] UpdateNoteRequest request) {
        var userId = GetCurrentUserId();
        var access = await _noteAccessService.GetAccessAsync(id, userId);
        if (access.Level == NoteAccessLevel.None) {
            return NotFound(new { error = "Note not found" });
        }
        if (!access.CanEdit) {
            return StatusCode(403, new { error = "You do not have permission to edit this note" });
        }

        var note = access.Note!;
        if (!access.IsOwner && (request.IsPinned.HasValue || request.IsArchived.HasValue || request.Position.HasValue || request.SpaceId.HasValue)) {
            return StatusCode(403, new { error = "Collaborators cannot change pin, archive, position, or space" });
        }

        if (access.IsOwner && request.SpaceId.HasValue) {
            if (request.SpaceId.Value == Guid.Empty) {
                note.SpaceId = null;
            } else {
                var spaceExists = await _context.Spaces
                    .AnyAsync(s => s.Id == request.SpaceId.Value && s.UserId == userId);
                if (!spaceExists) {
                    return BadRequest(new { error = "Target space not found" });
                }
                note.SpaceId = request.SpaceId.Value;
            }
        }

        var oldTitle = note.Title;
        if (request.Title != null) note.Title = request.Title.Trim();
        if (request.Color != null) note.Color = request.Color;
        if (request.IsFullWidth.HasValue) note.IsFullWidth = request.IsFullWidth.Value;

        if (access.IsOwner) {
            if (request.Position.HasValue) note.Position = request.Position.Value;
            if (request.IsPinned.HasValue) note.IsPinned = request.IsPinned.Value;
            if (request.IsArchived.HasValue) {
                note.IsArchived = request.IsArchived.Value;
                if (request.IsArchived.Value) {
                    var sharesToRemove = await _context.NoteShares
                        .Where(s => s.NoteId == note.Id)
                        .ToListAsync();
                    if (sharesToRemove.Count > 0) {
                        _context.NoteShares.RemoveRange(sharesToRemove);
                    }
                }
            }
        }

        note.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();

        if (request.Title != null && !string.Equals(oldTitle, note.Title, StringComparison.OrdinalIgnoreCase)) {
            // Detach links that were pointing to this note under its old title (scoped to note owner)
            var staleLinks = await _context.NoteLinks
                .Include(nl => nl.SourceNote)
                .Where(nl => nl.TargetNoteId == note.Id && nl.LinkTitle.ToLower() != note.Title.ToLower() && nl.SourceNote != null && nl.SourceNote.UserId == note.UserId)
                .ToListAsync();

            if (staleLinks.Count > 0) {
                foreach (var stale in staleLinks) {
                    stale.TargetNoteId = null;
                }
                await _context.SaveChangesAsync();
            }

            // Resolve any unlinked links matching the new title
            await _linkParserService.ResolveTargetLinksForNoteAsync(note.Id, note.Title);
        }

        return Ok(await BuildNoteMetadataResponseAsync(note, access));
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> DeleteNote(Guid id) {
        var userId = GetCurrentUserId();
        var access = await _noteAccessService.GetAccessAsync(id, userId);
        if (access.Level == NoteAccessLevel.None) {
            return NotFound(new { error = "Note not found" });
        }
        if (!access.IsOwner) {
            return StatusCode(403, new { error = "Only the note owner can delete this note" });
        }
        var note = access.Note!;

        try {
            // Detach incoming links and remove outgoing links belonging to this user
            var relatedLinks = await _context.NoteLinks
                .Include(nl => nl.SourceNote)
                .Where(nl => (nl.TargetNoteId == id && nl.SourceNote != null && nl.SourceNote.UserId == userId) || nl.SourceNoteId == id)
                .ToListAsync();
            foreach (var link in relatedLinks) {
                if (link.TargetNoteId == id) {
                    link.TargetNoteId = null;
                }
                if (link.SourceNoteId == id) {
                    _context.NoteLinks.Remove(link);
                }
            }
            await _context.SaveChangesAsync();
        } catch (Exception ex) {
            _logger?.LogWarning(ex, "NoteLinks cleanup ignored on delete note {Id}", id);
        }

        try {
            // Explicitly remove all blocks for this note to guarantee no foreign key constraint violations
            var blocks = await _context.Blocks.Where(b => b.NoteId == id).ToListAsync();
            if (blocks.Count > 0) {
                _context.Blocks.RemoveRange(blocks);
                await _context.SaveChangesAsync();
            }
        } catch (Exception ex) {
            _logger?.LogWarning(ex, "Blocks cleanup error on delete note {Id}", id);
        }

        _context.Notes.Remove(note);
        await _context.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("{id:guid}/blocks")]
    public async Task<IActionResult> AddBlock(Guid id, [FromBody] CreateBlockRequest request) {
        var userId = GetCurrentUserId();
        var access = await _noteAccessService.GetAccessAsync(id, userId);
        if (access.Level == NoteAccessLevel.None) {
            return NotFound(new { error = "Note not found" });
        }
        if (!access.CanEdit) {
            return StatusCode(403, new { error = "You do not have permission to edit this note" });
        }
        var note = access.Note!;

        var contentJson = string.IsNullOrWhiteSpace(request.ContentJson) ? "{}" : request.ContentJson;
        var validation = BlockValidator.Validate(request.Type, contentJson);
        if (!validation.IsValid) {
            return BadRequest(new { error = validation.Error });
        }

        var block = new Block {
            Id = Guid.NewGuid(),
            NoteId = id,
            Type = request.Type,
            ContentJson = contentJson,
            Position = request.Position,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        _context.Blocks.Add(block);
        note.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();

        await _linkParserService.SyncNoteLinksAsync(id);

        var response = new BlockResponse(block.Id, block.NoteId, block.Type, block.ContentJson, block.Position, block.CreatedAt, block.UpdatedAt);
        return Created($"/api/blocks/{block.Id}", response);
    }

    [HttpPut("{id:guid}/blocks/reorder")]
    public async Task<IActionResult> ReorderBlocks(Guid id, [FromBody] ReorderBlocksRequest request) {
        var userId = GetCurrentUserId();
        var access = await _noteAccessService.GetAccessAsync(id, userId);
        if (access.Level == NoteAccessLevel.None) {
            return NotFound(new { error = "Note not found" });
        }
        if (!access.CanEdit) {
            return StatusCode(403, new { error = "You do not have permission to edit this note" });
        }

        var blocks = await _context.Blocks.Where(b => b.NoteId == id).ToListAsync();
        if (request.BlockIds == null || request.BlockIds.Length == 0) {
            return BadRequest(new { error = "BlockIds array is required" });
        }

        for (int i = 0; i < request.BlockIds.Length; i++) {
            var blockId = request.BlockIds[i];
            var block = blocks.FirstOrDefault(b => b.Id == blockId);
            if (block != null) {
                block.Position = i;
                block.UpdatedAt = DateTime.UtcNow;
            }
        }

        await _context.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpPut("reorder")]
    public async Task<IActionResult> ReorderNotes([FromBody] ReorderNotesRequest request) {
        var userId = GetCurrentUserId();
        if (request.NoteIds == null || request.NoteIds.Length == 0) {
            return BadRequest(new { error = "NoteIds array is required" });
        }

        var noteIds = request.NoteIds.Distinct().ToArray();
        var notes = await _context.Notes
            .Where(n => n.UserId == userId && noteIds.Contains(n.Id))
            .ToListAsync();

        for (int i = 0; i < request.NoteIds.Length; i++) {
            var noteId = request.NoteIds[i];
            var note = notes.FirstOrDefault(n => n.Id == noteId);
            if (note != null) {
                note.Position = i;
            }
        }

        await _context.SaveChangesAsync();
        return Ok(new { success = true });
    }
}
