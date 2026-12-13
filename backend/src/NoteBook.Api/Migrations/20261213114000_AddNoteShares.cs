using System;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using NoteBook.Api.Data;

#nullable disable

namespace NoteBook.Api.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261213114000_AddNoteShares")]
public partial class AddNoteShares : Migration {
    protected override void Up(MigrationBuilder migrationBuilder) {
        migrationBuilder.CreateTable(
            name: "NoteShares",
            columns: table => new {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                NoteId = table.Column<Guid>(type: "uuid", nullable: false),
                SharedWithUserId = table.Column<Guid>(type: "uuid", nullable: false),
                Permission = table.Column<int>(type: "integer", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table => {
                table.PrimaryKey("PK_NoteShares", x => x.Id);
                table.ForeignKey(
                    name: "FK_NoteShares_Notes_NoteId",
                    column: x => x.NoteId,
                    principalTable: "Notes",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
                table.ForeignKey(
                    name: "FK_NoteShares_Users_SharedWithUserId",
                    column: x => x.SharedWithUserId,
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex(
            name: "IX_NoteShares_NoteId_SharedWithUserId",
            table: "NoteShares",
            columns: new[] { "NoteId", "SharedWithUserId" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_NoteShares_SharedWithUserId",
            table: "NoteShares",
            column: "SharedWithUserId");
    }

    protected override void Down(MigrationBuilder migrationBuilder) {
        migrationBuilder.DropTable(name: "NoteShares");
    }
}
