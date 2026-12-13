namespace NoteBook.Api.Services;

public interface IEmailSender {
    Task<bool> SendPasswordResetEmailAsync(string toEmail, string resetCode, string username);
    Task<bool> SendNoteSharedEmailAsync(string toEmail, string recipientUsername, string sharedByUsername, string noteTitle, string permission);
}
