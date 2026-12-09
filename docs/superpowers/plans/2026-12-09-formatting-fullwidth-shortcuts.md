# Formatting Parity, Full-Width Sync & Layout-Independent Shortcuts Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire full `useFormatting()` support into `TaskTableBlock` (and audit all block types), sync per-note `isFullWidth` in the `.NET 8` backend database, and make `Ctrl+C` (and editor Ctrl/Cmd shortcuts) work in non-English keyboard layouts via `e.code`.

**Architecture:** `packages/shared` adds `columnRuns` and `cellBackgrounds` to `TaskTableBlockContent` + `isFullWidth` to `NoteDto`. `NoteBook.Api` adds `Note.IsFullWidth` (with startup `ALTER TABLE`), DTO/controller support, and `columnRuns`/`cellBackgrounds` validation in `BlockValidator.cs`. `apps/web` adds `matchesShortcutKey` (`e.code` + `e.key` fallback), full `useFormatting().registerTarget` parity in `TaskTableBlock.tsx`, and DB-synced `isFullWidth` in `BlockEditorModal.tsx`.

**Tech Stack:** TypeScript, React 18, Vitest + Testing Library (`packages/shared`, `apps/web`), ASP.NET Core 8 + EF Core + xUnit (`backend/src/NoteBook.Api`, `backend/tests/NoteBook.Tests`).

**Spec:** [2026-12-09-formatting-fullwidth-shortcuts-design.md](../specs/2026-12-09-formatting-fullwidth-shortcuts-design.md)

---

### Task 1: Shared Schema (`TaskTableBlockContent` formatting fields & `NoteDto.isFullWidth`)

**Files:**
- Modify: `packages/shared/src/types/block.ts`
- Modify: `packages/shared/src/types/note.ts`
- Modify: `packages/shared/src/validation/blockValidator.ts`
- Test: `packages/shared/src/__tests__/taskTableAndDate.test.ts`

- [ ] **Step 1: Add failing validation test in `taskTableAndDate.test.ts`** for `task_table` with `columnRuns` and `cellBackgrounds` (valid & invalid bounds).
- [ ] **Step 2: Run `npm --workspace=@notebook/shared test`** to verify it fails.
- [ ] **Step 3: Update `block.ts`, `note.ts`, and `blockValidator.ts`** (`columnRuns`, `cellBackgrounds` on `TaskTableBlockContent`; `isFullWidth?: boolean` on `NoteDto`; validate `columnRuns` and `cellBackgrounds` in `validateTaskTableBlock`).
- [ ] **Step 4: Run `npm --workspace=@notebook/shared test && npm --workspace=@notebook/shared run build`** and verify pass.
- [ ] **Step 5: Commit.**

---

### Task 2: Backend `Note.IsFullWidth` Sync & `BlockValidator.cs` `task_table` Formatting Validation

**Files:**
- Modify: `backend/src/NoteBook.Api/Models/Note.cs`
- Modify: `backend/src/NoteBook.Api/Program.cs`
- Modify: `backend/src/NoteBook.Api/DTOs/NoteDtos.cs`
- Modify: `backend/src/NoteBook.Api/Controllers/NotesController.cs`
- Modify: `backend/src/NoteBook.Api/Services/BlockValidator.cs`
- Test: `backend/tests/NoteBook.Tests/TasksControllerTests.cs` (plus `IsFullWidth` persistence test)

- [ ] **Step 1: Add xUnit tests** for `BlockValidator` (`task_table` `columnRuns` & `cellBackgrounds`) and `NotesController` (`UpdateNote` persisting `IsFullWidth` across `GET /api/notes/{id}`).
- [ ] **Step 2: Implement `Note.IsFullWidth`, `Program.cs` `ALTER TABLE`, `NoteDtos.cs`, `NotesController.cs`, and `BlockValidator.cs`**.
- [ ] **Step 3: Run `dotnet test backend/NoteBook.sln`** to verify all C# tests pass.
- [ ] **Step 4: Commit.**

---

### Task 3: Layout-Independent `Ctrl+C` & Shortcuts + `BlockEditorModal` `isFullWidth` DB Sync

**Files:**
- Create: `apps/web/src/components/editor/utils/keyboardShortcuts.ts`
- Modify: `apps/web/src/api/client.ts`
- Modify: `apps/web/src/components/editor/BlockEditorModal.tsx`
- Modify: `apps/web/src/components/editor/blocks/TableBlock.tsx`
- Modify: `apps/web/src/components/editor/blocks/TaskTableBlock.tsx`
- Test: `apps/web/tests/BlockEditorModal.test.tsx` (or dedicated test file)

- [ ] **Step 1: Write tests** verifying `matchesShortcutKey` matches `{ key: 'ؤ', code: 'KeyC' }` and `{ key: 'c', code: '' }`, and `BlockEditorModal` initializes `isFullWidth` from `note.isFullWidth` and persists via `ApiClient.updateNote`.
- [ ] **Step 2: Implement `keyboardShortcuts.ts` and update `TableBlock.tsx`, `TaskTableBlock.tsx`, `BlockEditorModal.tsx`, and `client.ts`**.
- [ ] **Step 3: Run `npm --workspace=@notebook/web test -- --no-file-parallelism`**.
- [ ] **Step 4: Commit.**

---

### Task 4: Wire Full `useFormatting()` Parity into `TaskTableBlock` & Audit All Block Types

**Files:**
- Modify: `apps/web/src/components/editor/blocks/TaskTableBlock.tsx`
- Test: `apps/web/src/components/editor/blocks/__tests__/TaskTableBlock.test.tsx`

- [ ] **Step 1: Write failing tests in `TaskTableBlock.test.tsx`** verifying:
  - Focusing a middle cell or header and applying Bold / Color / Highlight via `FormattingBar` (or `useFormatting()`) updates `row.cellRuns` / `content.columnRuns`.
  - Selecting a multi-cell range and applying Bold / Background color updates all cells in the range (`cellRuns` / `cellBackgrounds`).
- [ ] **Step 2: Wire `useFormatting().registerTarget(...)`, `onFocusCell`, `onBlurCell`, `onSelectionStateChange`, `onEscapeToSelect`, `columnRuns`, and `cellBackgrounds` into `TaskTableBlock.tsx`**.
- [ ] **Step 3: Run full `shared`, `web`, and `dotnet` test suites + builds**.
- [ ] **Step 4: Commit, push `master`, and deploy to MonsterASP.**
