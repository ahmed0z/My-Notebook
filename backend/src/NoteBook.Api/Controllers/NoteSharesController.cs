using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NoteBook.Api.Data;
using NoteBook.Api.DTOs;
using NoteBook.Api.Models;
using NoteBook.Api.Services;

namespace NoteBook.Api.Controllers;

[ApiController]
[Route("api/notes/{noteId:guid}/shares")]
[Authorize]
public class NoteSharesController : ControllerBase {
    private readonly AppDbContext _context;
    private readonly NoteAccessService _noteAccessService;
    private readonly IEmailSender _emailSender;

    public NoteSharesController(
        AppDbContext context,
        NoteAccessService noteAccessService,
        IEmailSender emailSender
    ) {
        _context = context;
        _noteAccessService = noteAccessService;
        _emailSender = emailSender;
    }

    private Guid GetCurrentUserId() {
        var idStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        return Guid.TryParse(idStr, out var id) ? id : Guid.Empty;
    }

    private static bool TryParsePermission(string? raw, out SharePermission permission) {
        if (string.Equals(raw?.Trim(), "view", StringComparison.OrdinalIgnoreCase)) {
            permission = SharePermission.View;
            return true;
        }
        if (string.Equals(raw?.Trim(), "edit", StringComparison.OrdinalIgnoreCase)) {
            permission = SharePermission.Edit;
            return true;
        }
        permission = SharePermission.View;
        return false;
    }

    private static string ToPermissionString(SharePermission permission) =>
        permission == SharePermission.Edit ? "edit" : "view";

    private static NoteShareResponse ToResponse(NoteShare share, User user) => new(
        share.Id,
        share.NoteId,
        share.SharedWithUserId,
        user.Email ?? string.Empty,
        user.Username,
        ToPermissionString(share.Permission),
        share.CreatedAt
    );

    [HttpGet]
    public async Task<IActionResult> GetShares(Guid noteId) {
        var userId = GetCurrentUserId();
        var access = await _noteAccessService.GetAccessAsync(noteId, userId);
        if (access.Level == NoteAccessLevel.None) {
            return NotFound(new { error = "Note not found" });
        }
        if (!access.IsOwner) {
            return StatusCode(403, new { error = "Only the note owner can manage shares" });
        }

        var shares = await _context.NoteShares
            .AsNoTracking()
            .Where(s => s.NoteId == noteId)
            .Include(s => s.SharedWithUser)
            .OrderBy(s => s.CreatedAt)
            .Select(s => new NoteShareResponse(
                s.Id,
                s.NoteId,
                s.SharedWithUserId,
                s.SharedWithUser != null ? (s.SharedWithUser.Email ?? string.Empty) : string.Empty,
                s.SharedWithUser != null ? s.SharedWithUser.Username : string.Empty,
                s.Permission == SharePermission.Edit ? "edit" : "view",
                s.CreatedAt
            ))
            .ToListAsync();

        return Ok(shares);
    }

    [HttpPost]
    public async Task<IActionResult> CreateShare(Guid noteId, [FromBody] CreateNoteShareRequest request) {
        var userId = GetCurrentUserId();
        var access = await _noteAccessService.GetAccessAsync(noteId, userId);
        if (access.Level == NoteAccessLevel.None) {
            return NotFound(new { error = "Note not found" });
        }
        if (!access.IsOwner) {
            return StatusCode(403, new { error = "Only the note owner can manage shares" });
        }

        if (access.Note!.IsArchived) {
            return BadRequest(new { error = "Cannot share an archived note" });
        }

        if (string.IsNullOrWhiteSpace(request.Email)) {
            return BadRequest(new { error = "Email is required" });
        }

        if (!TryParsePermission(request.Permission, out var permission)) {
            return BadRequest(new { error = "Permission must be 'view' or 'edit'" });
        }

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var targetUser = await _context.Users
            .FirstOrDefaultAsync(u => u.Email != null && u.Email.ToLower() == normalizedEmail);

        if (targetUser == null) {
            return NotFound(new { error = "No user found with that email address" });
        }

        if (targetUser.Id == userId) {
            return BadRequest(new { error = "Cannot share a note with yourself" });
        }

        var alreadyShared = await _context.NoteShares
            .AnyAsync(s => s.NoteId == noteId && s.SharedWithUserId == targetUser.Id);
        if (alreadyShared) {
            return Conflict(new { error = "Note is already shared with this user" });
        }

        var share = new NoteShare {
            Id = Guid.NewGuid(),
            NoteId = noteId,
            SharedWithUserId = targetUser.Id,
            Permission = permission,
            CreatedAt = DateTime.UtcNow
        };

        _context.NoteShares.Add(share);
        await _context.SaveChangesAsync();

        var ownerName = await _context.Users
            .Where(u => u.Id == userId)
            .Select(u => u.Username)
            .FirstOrDefaultAsync() ?? "A NoteBook user";

        await _emailSender.SendNoteSharedEmailAsync(
            targetUser.Email!,
            targetUser.Username,
            ownerName,
            access.Note.Title,
            ToPermissionString(permission)
        );

        return CreatedAtAction(nameof(GetShares), new { noteId }, ToResponse(share, targetUser));
    }

    [HttpPatch("{shareId:guid}")]
    public async Task<IActionResult> UpdateShare(Guid noteId, Guid shareId, [FromBody] UpdateNoteShareRequest request) {
        var userId = GetCurrentUserId();
        var access = await _noteAccessService.GetAccessAsync(noteId, userId);
        if (access.Level == NoteAccessLevel.None) {
            return NotFound(new { error = "Note not found" });
        }
        if (!access.IsOwner) {
            return StatusCode(403, new { error = "Only the note owner can manage shares" });
        }

        if (!TryParsePermission(request.Permission, out var permission)) {
            return BadRequest(new { error = "Permission must be 'view' or 'edit'" });
        }

        var share = await _context.NoteShares
            .Include(s => s.SharedWithUser)
            .FirstOrDefaultAsync(s => s.Id == shareId && s.NoteId == noteId);

        if (share == null || share.SharedWithUser == null) {
            return NotFound(new { error = "Share not found" });
        }

        share.Permission = permission;
        await _context.SaveChangesAsync();

        return Ok(ToResponse(share, share.SharedWithUser));
    }

    [HttpDelete("{shareId:guid}")]
    public async Task<IActionResult> DeleteShare(Guid noteId, Guid shareId) {
        var userId = GetCurrentUserId();
        var access = await _noteAccessService.GetAccessAsync(noteId, userId);
        if (access.Level == NoteAccessLevel.None) {
            return NotFound(new { error = "Note not found" });
        }
        if (!access.IsOwner) {
            return StatusCode(403, new { error = "Only the note owner can manage shares" });
        }

        var share = await _context.NoteShares
            .FirstOrDefaultAsync(s => s.Id == shareId && s.NoteId == noteId);
        if (share == null) {
            return NotFound(new { error = "Share not found" });
        }

        _context.NoteShares.Remove(share);
        await _context.SaveChangesAsync();

        return NoContent();
    }
}
