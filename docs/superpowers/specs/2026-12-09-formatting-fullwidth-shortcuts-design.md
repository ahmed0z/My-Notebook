# Formatting Parity, Full-Width Sync & Layout-Independent Shortcuts Design

**Date:** 2026-12-09  
**Status:** Proposed (awaiting approval)  
**Approach:** Approach A — Full `TableBlock` Formatting Parity + DB `IsFullWidth` + `e.code` Shortcuts

---

## 1. Overview

Resolve three cross-cutting usability issues:
1. **Formatting across every block type (especially `TaskTableBlock` cells & headers)**: Audit formatting across `TextBlock`, `ChecklistBlock`, `TableBlock`, `TaskTableBlock`, `ToggleBlock`, and `ColumnsBlock`, and give `TaskTableBlock` full `useFormatting()` parity with `TableBlock` (single-cell inline `StyleRun`s, multi-cell range formatting, `columnRuns`, and `cellBackgrounds`).
2. **Per-note full-width / maximize sync across apps & sessions**: Persist `isFullWidth` on the `Note` entity in `NoteBook.Api` (`Note.IsFullWidth`) instead of only `localStorage`, so web and desktop apps stay synced across sessions.
3. **Layout-independent `Ctrl+C` (and editor Ctrl/Cmd shortcuts)**: Match physical key codes (`e.code === 'KeyC'`, etc., with `e.key` fallback for synthetic events) so copying and formatting/undo shortcuts work even when typing in non-English layouts (e.g., Arabic).

---

## 2. Design Details

### 2.1 `task_table` Formatting Schema (`packages/shared` & `BlockValidator.cs`)
- Extend `TaskTableBlockContent` (`packages/shared/src/types/block.ts`) with:
  - `columnRuns?: (StyleRun[] | undefined)[]`
  - `cellBackgrounds?: Record<string, BgColorToken>`
- Update `validateTaskTableBlock` (`packages/shared/src/validation/blockValidator.ts`) and `ValidateTaskTable` (`backend/src/NoteBook.Api/Services/BlockValidator.cs`) to validate optional `columnRuns` (length matching `columns.length`, each entry validated via `validateRuns`) and optional `cellBackgrounds` (coordinate keys `(-1|0..rows-1),(0..cols-1)` and valid `BgColorToken`).

### 2.2 Formatting Audit & `TaskTableBlock` Registration (`apps/web`)
- **`TaskTableBlock.tsx`**:
  - Register a target (`task-table:${blockId}` or unique `useId()`) with `useFormatting().registerTarget(...)`, supporting:
    - Single-cell inline `StyleRun` formatting via `TableCellHandle` (`applyInlineStyle`, `clearInlineFormatting`, `getActiveInlineState`, `clearPendingStyle`) when editing inside a `TableCell`.
    - Multi-cell range formatting (`applyStyleToRange`, `applyCellBackgroundToRange`, `clearFormattingInTableRange`) when `selectedRange` is active.
  - Wire `columnRuns={content.columnRuns?.[colIndex]}` and `content.cellBackgrounds` (`-1,${colIndex}` and `${rowIndex},${colIndex}`), plus `onFocusCell`, `onBlurCell`, `onSelectionStateChange`, and `onEscapeToSelect` on every `TableCell`.
- **Audit across other block types**:
  - Verify `TextBlock`, `ChecklistBlock`, `TableBlock`, `ToggleBlock` (nested children), and `ColumnsBlock` (left/right pane children) all propagate `FormattingBar` actions cleanly.
  - Verify `BlockEditorModal.tsx` `FormattingBar` preserves cell focus/selection when clicking formatting buttons (`onMouseDown={(e) => e.preventDefault()}`).

### 2.3 Per-Note `IsFullWidth` Sync (`NoteBook.Api`, `packages/shared`, `apps/web`)
- **Backend (`NoteBook.Api`)**:
  - `Models/Note.cs`: add `public bool IsFullWidth { get; set; } = false;`.
  - `Program.cs`: add `ALTER TABLE "Notes" ADD COLUMN IF NOT EXISTS "IsFullWidth" boolean NOT NULL DEFAULT false;` in startup schema sync.
  - `DTOs/NoteDtos.cs` & `Controllers/NotesController.cs`: include `IsFullWidth` in `NoteResponse`, `CreateNoteRequest` (optional `bool? IsFullWidth`), and `UpdateNoteRequest` (`bool? IsFullWidth`).
- **Shared & Web**:
  - `packages/shared/src/types/note.ts`: add `isFullWidth?: boolean;` to `NoteDto`.
  - `apps/web/src/api/client.ts`: allow `isFullWidth` in `updateNote`.
  - `apps/web/src/components/editor/BlockEditorModal.tsx`: initialize `isFullWidth` from `note.isFullWidth ?? false` (syncing when `note.id` / `note.isFullWidth` changes), and when toggled call `saveNoteMeta({ isFullWidth: next })` (which calls `ApiClient.updateNote` + `onNoteUpdated`).

### 2.4 Layout-Independent `Ctrl+C` & Shortcuts (`apps/web`)
- Add a tiny helper `matchesShortcutKey(e: { code?: string; key?: string }, code: string, fallbackKey: string): boolean`:
  - Returns `true` if `e.code === code` (e.g., `'KeyC'`, `'KeyX'`, `'KeyV'`, `'KeyZ'`, `'KeyY'`, `'KeyB'`, `'KeyI'`, `'KeyU'`), OR when `e.code` is empty/unset (synthetic test events) and `e.key?.toLowerCase() === fallbackKey`.
- Apply across `TaskTableBlock.tsx`, `TableBlock.tsx`, and `BlockEditorModal.tsx` so `Ctrl+C` (and `Ctrl+Z`/`Ctrl+Y`/`Ctrl+B`/`Ctrl+I`/`Ctrl+U`) works in Arabic and all other keyboard layouts.
