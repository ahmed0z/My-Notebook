using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using NoteBook.Api.Data;
using NoteBook.Api.DTOs;
using NoteBook.Api.Services;
using Xunit;

namespace NoteBook.Tests;

public class NoteSharesControllerTests {
    private sealed class RecordingEmailSender : IEmailSender {
        public List<(string ToEmail, string RecipientUsername, string SharedByUsername, string NoteTitle, string Permission)> SharedEmails { get; } = new();

        public Task<bool> SendPasswordResetEmailAsync(string toEmail, string resetCode, string username) =>
            Task.FromResult(true);

        public Task<bool> SendNoteSharedEmailAsync(
            string toEmail,
            string recipientUsername,
            string sharedByUsername,
            string noteTitle,
            string permission
        ) {
            SharedEmails.Add((toEmail, recipientUsername, sharedByUsername, noteTitle, permission));
            return Task.FromResult(true);
        }
    }

    private sealed record AuthTokenResponse(string Token);

    private sealed record NoteDto(
        Guid Id,
        string Title,
        string Color,
        int Position,
        bool IsPinned,
        bool IsArchived,
        DateTime CreatedAt,
        DateTime UpdatedAt,
        List<BlockDto>? Blocks,
        Guid? SpaceId,
        bool IsFullWidth,
        string AccessLevel,
        string? OwnerEmail,
        string? OwnerName,
        int ShareCount
    );

    private sealed record BlockDto(
        Guid Id,
        Guid NoteId,
        string Type,
        string ContentJson,
        int Position,
        DateTime CreatedAt,
        DateTime UpdatedAt
    );

    private sealed record ShareDto(
        Guid Id,
        Guid NoteId,
        Guid UserId,
        string Email,
        string Name,
        string Permission,
        DateTime CreatedAt
    );

    private sealed record DueTasksEnvelope(List<DueTaskDto> Items);

    private sealed record DueTaskDto(
        Guid NoteId,
        string NoteTitle,
        Guid BlockId,
        string? NestedBlockId,
        string RowId,
        bool Checked,
        string[] Columns,
        string[] Cells,
        string DueDate
    );

    private static (CustomWebApplicationFactory Factory, RecordingEmailSender EmailSender) CreateFactory() {
        var emailSender = new RecordingEmailSender();
        var baseFactory = new CustomWebApplicationFactory();
        var factory = baseFactory.WithWebHostBuilder(builder => {
            builder.ConfigureTestServices(services => {
                services.RemoveAll<IEmailSender>();
                services.AddSingleton<IEmailSender>(emailSender);
            });
        });
        // Note: WithWebHostBuilder returns a WebApplicationFactory<Program>; we can return (baseFactory, emailSender) or use WebApplicationFactory<Program>.
        return (baseFactory, emailSender);
    }

    private static async Task<(HttpClient OwnerClient, HttpClient RecipientClient, Guid NoteId, RecordingEmailSender EmailSender, Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactory<Program> Factory)> SetupOwnerAndRecipientAsync(
        string? ownerEmail = "owner@example.com",
        string? recipientEmail = "recipient@example.com"
    ) {
        var emailSender = new RecordingEmailSender();
        var factory = new CustomWebApplicationFactory().WithWebHostBuilder(builder => {
            builder.ConfigureTestServices(services => {
                services.RemoveAll<IEmailSender>();
                services.AddSingleton<IEmailSender>(emailSender);
            });
        });

        var ownerClient = factory.CreateClient();
        var regOwner = await ownerClient.PostAsJsonAsync("/api/auth/register", new {
            Username = "owner_" + Guid.NewGuid().ToString("N")[..6],
            Email = ownerEmail,
            Password = "Password123!"
        });
        regOwner.EnsureSuccessStatusCode();
        var ownerAuth = await regOwner.Content.ReadFromJsonAsync<AuthTokenResponse>();
        ownerClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", ownerAuth!.Token);

        var recipientClient = factory.CreateClient();
        var regRecipient = await recipientClient.PostAsJsonAsync("/api/auth/register", new {
            Username = "recipient_" + Guid.NewGuid().ToString("N")[..6],
            Email = recipientEmail,
            Password = "Password123!"
        });
        regRecipient.EnsureSuccessStatusCode();
        var recipientAuth = await regRecipient.Content.ReadFromJsonAsync<AuthTokenResponse>();
        recipientClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", recipientAuth!.Token);

        var createNoteRes = await ownerClient.PostAsJsonAsync("/api/notes", new {
            Title = "Shared Project Plan",
            Color = "#ffffff"
        });
        createNoteRes.EnsureSuccessStatusCode();
        var note = await createNoteRes.Content.ReadFromJsonAsync<NoteDto>();

        return (ownerClient, recipientClient, note!.Id, emailSender, factory);
    }

    [Fact]
    public async Task ShareNote_WithNonExistentEmail_Returns404_AndDoesNotSendEmail() {
        var (ownerClient, _, noteId, emailSender, _) = await SetupOwnerAndRecipientAsync();

        var res = await ownerClient.PostAsJsonAsync($"/api/notes/{noteId}/shares", new {
            Email = "nobody@example.com",
            Permission = "view"
        });

        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
        Assert.Empty(emailSender.SharedEmails);
    }

    [Fact]
    public async Task ShareNote_WithExistingEmail_CreatesShare_SendsEmail_AndExposesMetadataInGetNotes() {
        var (ownerClient, recipientClient, noteId, emailSender, _) = await SetupOwnerAndRecipientAsync(
            ownerEmail: "alice@example.com",
            recipientEmail: "bob@example.com"
        );

        // Self-share returns 400
        var selfRes = await ownerClient.PostAsJsonAsync($"/api/notes/{noteId}/shares", new {
            Email = "alice@example.com",
            Permission = "edit"
        });
        Assert.Equal(HttpStatusCode.BadRequest, selfRes.StatusCode);

        // Share with recipient
        var shareRes = await ownerClient.PostAsJsonAsync($"/api/notes/{noteId}/shares", new {
            Email = "BOB@example.com",
            Permission = "view"
        });
        Assert.True(
            shareRes.StatusCode == HttpStatusCode.Created || shareRes.StatusCode == HttpStatusCode.OK,
            $"Expected 200 or 201, got {shareRes.StatusCode}"
        );

        var share = await shareRes.Content.ReadFromJsonAsync<ShareDto>();
        Assert.NotNull(share);
        Assert.NotEqual(Guid.Empty, share!.UserId);
        Assert.Equal("bob@example.com", share.Email);
        Assert.False(string.IsNullOrWhiteSpace(share.Name));
        Assert.Equal("view", share.Permission);

        Assert.Single(emailSender.SharedEmails);
        Assert.Equal("bob@example.com", emailSender.SharedEmails[0].ToEmail);
        Assert.Equal("Shared Project Plan", emailSender.SharedEmails[0].NoteTitle);
        Assert.Equal("view", emailSender.SharedEmails[0].Permission);

        // Owner sees shareCount = 1 and accessLevel = "owner"
        var ownerNotes = await ownerClient.GetFromJsonAsync<List<NoteDto>>("/api/notes");
        var ownerNote = Assert.Single(ownerNotes!, n => n.Id == noteId);
        Assert.Equal("owner", ownerNote.AccessLevel);
        Assert.Equal(1, ownerNote.ShareCount);

        // Recipient sees shared note with accessLevel = "view" and ownerEmail
        var recipientNotes = await recipientClient.GetFromJsonAsync<List<NoteDto>>("/api/notes");
        var sharedNote = Assert.Single(recipientNotes!, n => n.Id == noteId);
        Assert.Equal("view", sharedNote.AccessLevel);
        Assert.Equal("alice@example.com", sharedNote.OwnerEmail);
        Assert.False(string.IsNullOrWhiteSpace(sharedNote.OwnerName));

        // Owner can list, patch, and delete shares
        var sharesList = await ownerClient.GetFromJsonAsync<List<ShareDto>>($"/api/notes/{noteId}/shares");
        Assert.Single(sharesList!);

        var patchShareRes = await ownerClient.PatchAsJsonAsync($"/api/notes/{noteId}/shares/{share.Id}", new {
            Permission = "edit"
        });
        Assert.Equal(HttpStatusCode.OK, patchShareRes.StatusCode);
        var updatedShare = await patchShareRes.Content.ReadFromJsonAsync<ShareDto>();
        Assert.Equal("edit", updatedShare!.Permission);

        var delShareRes = await ownerClient.DeleteAsync($"/api/notes/{noteId}/shares/{share.Id}");
        Assert.Equal(HttpStatusCode.NoContent, delShareRes.StatusCode);
    }

    [Fact]
    public async Task ViewCollaborator_CanReadNoteAndDueTasks_ButCannotMutateNoteBlocksOrTasks() {
        var (ownerClient, recipientClient, noteId, _, _) = await SetupOwnerAndRecipientAsync();

        var taskJson = JsonSerializer.Serialize(new {
            columns = new[] { "Task" },
            rows = new[] {
                new { id = "r1", @checked = false, cells = new[] { "Review spec" }, dueDate = "2026-12-15" }
            }
        });
        var blockRes = await ownerClient.PostAsJsonAsync($"/api/notes/{noteId}/blocks", new {
            Type = "task_table",
            ContentJson = taskJson,
            Position = 0
        });
        blockRes.EnsureSuccessStatusCode();
        var block = await blockRes.Content.ReadFromJsonAsync<BlockDto>();

        var shareRes = await ownerClient.PostAsJsonAsync($"/api/notes/{noteId}/shares", new {
            Email = "recipient@example.com",
            Permission = "view"
        });
        shareRes.EnsureSuccessStatusCode();

        // Can read note
        var getRes = await recipientClient.GetAsync($"/api/notes/{noteId}");
        Assert.Equal(HttpStatusCode.OK, getRes.StatusCode);

        // Can see due tasks in /api/tasks
        var tasksRes = await recipientClient.GetAsync("/api/tasks?dueDate=2026-12-15");
        Assert.Equal(HttpStatusCode.OK, tasksRes.StatusCode);
        var tasksEnvelope = await tasksRes.Content.ReadFromJsonAsync<DueTasksEnvelope>();
        Assert.Contains(tasksEnvelope!.Items, t => t.NoteId == noteId && t.RowId == "r1");

        // Cannot mutate note, blocks, or tasks
        var putNoteRes = await recipientClient.PutAsJsonAsync($"/api/notes/{noteId}", new { Title = "Hacked" });
        Assert.Equal(HttpStatusCode.Forbidden, putNoteRes.StatusCode);

        var addBlockRes = await recipientClient.PostAsJsonAsync($"/api/notes/{noteId}/blocks", new {
            Type = "text",
            ContentJson = "{\"text\":\"Injected\"}",
            Position = 1
        });
        Assert.Equal(HttpStatusCode.Forbidden, addBlockRes.StatusCode);

        var patchBlockRes = await recipientClient.PatchAsJsonAsync($"/api/blocks/{block!.Id}", new {
            ContentJson = taskJson
        });
        Assert.Equal(HttpStatusCode.Forbidden, patchBlockRes.StatusCode);

        var delBlockRes = await recipientClient.DeleteAsync($"/api/blocks/{block.Id}");
        Assert.Equal(HttpStatusCode.Forbidden, delBlockRes.StatusCode);

        var reorderBlocksRes = await recipientClient.PutAsJsonAsync($"/api/notes/{noteId}/blocks/reorder", new {
            BlockIds = new[] { block.Id }
        });
        Assert.Equal(HttpStatusCode.Forbidden, reorderBlocksRes.StatusCode);

        var patchTaskRes = await recipientClient.PatchAsJsonAsync($"/api/tasks/{noteId}/blocks/{block.Id}/rows/r1", new {
            Checked = true
        });
        Assert.Equal(HttpStatusCode.Forbidden, patchTaskRes.StatusCode);
    }

    [Fact]
    public async Task EditCollaborator_CanEditContentBlocksAndTasks_ButCannotMutateOwnerFieldsDeleteOrManageShares() {
        var (ownerClient, recipientClient, noteId, _, _) = await SetupOwnerAndRecipientAsync();

        var taskJson = JsonSerializer.Serialize(new {
            columns = new[] { "Task" },
            rows = new[] {
                new { id = "r1", @checked = false, cells = new[] { "Draft API" }, dueDate = "2026-12-16" }
            }
        });
        var blockRes = await ownerClient.PostAsJsonAsync($"/api/notes/{noteId}/blocks", new {
            Type = "task_table",
            ContentJson = taskJson,
            Position = 0
        });
        blockRes.EnsureSuccessStatusCode();
        var block = await blockRes.Content.ReadFromJsonAsync<BlockDto>();

        var shareRes = await ownerClient.PostAsJsonAsync($"/api/notes/{noteId}/shares", new {
            Email = "recipient@example.com",
            Permission = "edit"
        });
        shareRes.EnsureSuccessStatusCode();
        var share = await shareRes.Content.ReadFromJsonAsync<ShareDto>();

        // Can edit title, color, isFullWidth
        var updateContentRes = await recipientClient.PutAsJsonAsync($"/api/notes/{noteId}", new {
            Title = "Updated Shared Title",
            Color = "#fff475",
            IsFullWidth = true
        });
        Assert.Equal(HttpStatusCode.OK, updateContentRes.StatusCode);
        var updatedNote = await updateContentRes.Content.ReadFromJsonAsync<NoteDto>();
        Assert.Equal("Updated Shared Title", updatedNote!.Title);
        Assert.Equal("#fff475", updatedNote.Color);
        Assert.True(updatedNote.IsFullWidth);
        Assert.Equal("edit", updatedNote.AccessLevel);
        Assert.Equal("owner@example.com", updatedNote.OwnerEmail);
        Assert.False(string.IsNullOrWhiteSpace(updatedNote.OwnerName));

        // Can add block and patch task
        var addBlockRes = await recipientClient.PostAsJsonAsync($"/api/notes/{noteId}/blocks", new {
            Type = "text",
            ContentJson = "{\"text\":\"Collaborator note\"}",
            Position = 1
        });
        Assert.Equal(HttpStatusCode.Created, addBlockRes.StatusCode);

        var patchTaskRes = await recipientClient.PatchAsJsonAsync($"/api/tasks/{noteId}/blocks/{block!.Id}/rows/r1", new {
            Checked = true
        });
        Assert.Equal(HttpStatusCode.OK, patchTaskRes.StatusCode);

        // Cannot mutate isPinned, isArchived, position, spaceId
        Assert.Equal(HttpStatusCode.Forbidden, (await recipientClient.PutAsJsonAsync($"/api/notes/{noteId}", new { IsPinned = true })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await recipientClient.PutAsJsonAsync($"/api/notes/{noteId}", new { IsArchived = true })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await recipientClient.PutAsJsonAsync($"/api/notes/{noteId}", new { Position = 99 })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await recipientClient.PutAsJsonAsync($"/api/notes/{noteId}", new { SpaceId = Guid.NewGuid() })).StatusCode);

        // Cannot move, delete, or manage shares
        Assert.Equal(HttpStatusCode.Forbidden, (await recipientClient.PutAsJsonAsync($"/api/notes/{noteId}/move", new { SpaceId = (Guid?)null })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await recipientClient.DeleteAsync($"/api/notes/{noteId}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await recipientClient.GetAsync($"/api/notes/{noteId}/shares")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await recipientClient.PostAsJsonAsync($"/api/notes/{noteId}/shares", new { Email = "other@example.com", Permission = "view" })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await recipientClient.PatchAsJsonAsync($"/api/notes/{noteId}/shares/{share!.Id}", new { Permission = "view" })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await recipientClient.DeleteAsync($"/api/notes/{noteId}/shares/{share.Id}")).StatusCode);
    }

    [Fact]
    public async Task OwnerArchivingSharedNote_DeletesAllShares_AndRevokesRecipientAccess() {
        var (ownerClient, recipientClient, noteId, _, factory) = await SetupOwnerAndRecipientAsync();

        var shareRes = await ownerClient.PostAsJsonAsync($"/api/notes/{noteId}/shares", new {
            Email = "recipient@example.com",
            Permission = "edit"
        });
        shareRes.EnsureSuccessStatusCode();

        // Recipient sees the note before archiving
        var beforeNotes = await recipientClient.GetFromJsonAsync<List<NoteDto>>("/api/notes");
        Assert.Contains(beforeNotes!, n => n.Id == noteId);

        // Owner updating a shared note preserves shareCount
        var ownerUpdateRes = await ownerClient.PutAsJsonAsync($"/api/notes/{noteId}", new {
            Title = "Still Shared Title"
        });
        Assert.Equal(HttpStatusCode.OK, ownerUpdateRes.StatusCode);
        var ownerUpdatedNote = await ownerUpdateRes.Content.ReadFromJsonAsync<NoteDto>();
        Assert.Equal("owner", ownerUpdatedNote!.AccessLevel);
        Assert.Equal(1, ownerUpdatedNote.ShareCount);

        // Owner archives the note
        var archiveRes = await ownerClient.PutAsJsonAsync($"/api/notes/{noteId}", new {
            IsArchived = true
        });
        Assert.Equal(HttpStatusCode.OK, archiveRes.StatusCode);
        var archivedNote = await archiveRes.Content.ReadFromJsonAsync<NoteDto>();
        Assert.Equal("owner", archivedNote!.AccessLevel);
        Assert.Equal(0, archivedNote.ShareCount);

        // Recipient no longer sees the note in list or by id
        var afterNotes = await recipientClient.GetFromJsonAsync<List<NoteDto>>("/api/notes");
        Assert.DoesNotContain(afterNotes!, n => n.Id == noteId);

        var getByIdRes = await recipientClient.GetAsync($"/api/notes/{noteId}");
        Assert.Equal(HttpStatusCode.NotFound, getByIdRes.StatusCode);

        // Verify NoteShare rows were deleted in DB
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.False(await db.NoteShares.AnyAsync(s => s.NoteId == noteId));
    }

    [Fact]
    public async Task GlobalSearch_DoesNotReturnSharedNotes() {
        var (ownerClient, recipientClient, noteId, _, _) = await SetupOwnerAndRecipientAsync();

        await ownerClient.PostAsJsonAsync($"/api/notes/{noteId}/blocks", new {
            Type = "text",
            ContentJson = "{\"text\":\"UniqueSharedKeywordXYZ\"}",
            Position = 0
        });

        var shareRes = await ownerClient.PostAsJsonAsync($"/api/notes/{noteId}/shares", new {
            Email = "recipient@example.com",
            Permission = "edit"
        });
        shareRes.EnsureSuccessStatusCode();

        // Owner finds it
        var ownerSearch = await ownerClient.GetFromJsonAsync<List<NoteDto>>("/api/search?q=UniqueSharedKeywordXYZ");
        Assert.Contains(ownerSearch!, n => n.Id == noteId);

        // Recipient does NOT find it via global search
        var recipientSearch = await recipientClient.GetFromJsonAsync<List<NoteDto>>("/api/search?q=UniqueSharedKeywordXYZ");
        Assert.DoesNotContain(recipientSearch!, n => n.Id == noteId);
    }
}
