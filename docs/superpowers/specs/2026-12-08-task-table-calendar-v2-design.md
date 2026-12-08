# Task Table & iOS Calendar Sidebar Refinements Design

**Date:** 2026-12-08  
**Status:** Proposed (awaiting approval)  
**Approach:** Approach A — Upgrade `TaskTableBlock` with `TableBlock` primitives + Synced Top Rows + Right-side iOS Calendar Sidebar

---

## 1. Overview & Goals

Refine the Task Table and Calendar experience based on live usage feedback:

1. **Right-side iOS Calendar Sidebar (`HomePage`)**: Move `CalendarFilterBar` into a collapsible right sidebar (`320px` on `lg+` screens) with an iOS Calendar aesthetic, displaying the selected day's tasks at the top of the calendar (defaulting to **today**). `My notes` stays **unfiltered** on initial load and only filters when the user clicks a day.
2. **`TaskTableBlock` = Normal `TableBlock` + Checkbox & Date columns**: Match `TableBlock`'s look and interaction (`TableCell`, column-width drag resizing, hover `+` row/column pill handles, `fitToWidth`, `rounded-xl` border, keyboard navigation), differing only in:
   - **First column**: Circular to-do checkbox matching `ChecklistBlock` (`w-[22px] h-[22px] rounded-full`, `bg-[var(--yellow)]` + dark `<Check />` when checked, strikethrough on row text).
   - **Last column**: Single `M/D/YYYY` date display/trigger (no duplicate native date text next to it) opening the date picker cleanly.
3. **Subtle `Due today` highlight**: Replace the `"Due today"` pill badge with a thin subtle accent row tint/left indicator.
4. **Synced tasks as first rows of the Task Table**: Remove the separate `DueTasksPanel` card in daily notes; instead, render incoming synced tasks from other notes as the **first rows** of the daily note's first `TaskTableBlock` (with a compact `"From <noteTitle>"` link), live-synced via `ApiClient.patchTaskRow`.
5. **Date format split**: Keep daily note titles in `D/M/YYYY` (e.g., `"8/12/2026"`), while displaying dates inside `TaskTableBlock` and calendar task previews as `M/D/YYYY` (e.g., `"12/8/2026"`).

---

## 2. Detailed Changes

### 2.1 Shared Date Helper (`packages/shared/src/utils/dailyDate.ts`)
- Keep `formatDailyNoteTitle(isoDate)` returning `D/M/YYYY` (`"8/12/2026"`) for daily note titles.
- Add `formatTaskDate(isoDate: string): string` returning `M/D/YYYY` (`"12/8/2026"`) for Task Table date cells.

### 2.2 `TaskTableBlock` (`apps/web/src/components/editor/blocks/TaskTableBlock.tsx`)
- **Table UX parity**: Reuse `TableCell` for middle columns (`columns` + `row.cells`), support `columnWidths` drag resizing, `fitToWidth`, hover row/column `+` pill handles, and `Delete`/`Backspace` or row-delete hover controls.
- **Checkbox column (col 0)**: Exact circular checkbox button from `ChecklistBlock.tsx` (`w-[22px] h-[22px] rounded-full border-[1.5px]`, `bg-[var(--yellow)] border-[var(--yellow)]` when checked).
- **Date column (last col)**: Single `M/D/YYYY` button (`formatTaskDate(row.dueDate)`) with a visually hidden/overlaid `<input type="date">` triggered on click (via `showPicker?.()` / label-overlay) so only one date string (`12/8/2026`) is ever visible.
- **Thin `Due today` row highlight**: When `highlightDueDate === row.dueDate`, apply a thin accent row tint (`bg-notebook-accent/8 border-l-2 border-l-notebook-accent`) with no extra `"Due today"` text badge.
- **Synced top rows prop**:
  - Optional `syncedRows?: DueTaskItemDto[]`, `onToggleSyncedRow?: (item) => void`, `onRescheduleSyncedRow?: (item, nextDate) => void`, `onEditSyncedRowCells?: (item, cells) => void`, `onOpenSourceNote?: (noteId) => void`.
  - Rendered as the **first rows** inside the table body, followed by local `content.rows`, with a subtle clickable `"From <noteTitle>"` chip.

### 2.3 Daily Note Editor (`apps/web/src/components/editor/BlockEditorModal.tsx`)
- Remove `<DueTasksPanel />` above blocks.
- Pass `syncedDueTasks` (filtered to `item.noteId !== note.id`) into the **first** `TaskTableBlock` in the note (if the daily note has no `task_table` block yet and `syncedDueTasks.length > 0`, render a read-only-structure top `TaskTableBlock` holding those synced rows).
- Keep `handleToggleSyncedTask`, `handleRescheduleSyncedTask`, and add `handleEditSyncedRowCells` calling `ApiClient.patchTaskRow` with per-item rollback.

### 2.4 Right-Side iOS Calendar Sidebar (`CalendarFilterBar.tsx` + `HomePage.tsx`)
- **`HomePage.tsx` layout**:
  - Desktop (`lg+`): 2-column grid `lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-6` (notes grid on the left, collapsible `CalendarFilterBar` sidebar on the right; collapsed state shrinks sidebar column cleanly).
  - Default state: `focusedDateIso = getTodayIsoDate()` (shows today's tasks at the top of the calendar sidebar), `isFilteringByDate = false` (`My notes` shows **all** notes until the user clicks a day to filter).
- **`CalendarFilterBar.tsx` iOS design**:
  - Frosted rounded-2xl card (`bg-notebook-paper/90 backdrop-blur-md border-notebook-line shadow-sm`).
  - **Selected-day tasks section at the top of the sidebar**: Fetches `ApiClient.getDueTasks(focusedDateIso)` and lists tasks for that day with circular yellow-check checkboxes (live-toggled via `ApiClient.patchTaskRow`) and clickable note title to open the note.
  - **Open / Create daily note action** for `focusedDateIso` (`Open "D/M/YYYY"` or `Create "D/M/YYYY"`), plus `Clear filter` when `isFilteringByDate` is active.
  - **iOS Calendar grid** below the tasks: clean month header, 7-column day grid with circular accent pill for the active day, subtle today ring, and tiny dot indicators.
