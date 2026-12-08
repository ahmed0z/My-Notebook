# Task Table & Collapsible Daily Calendar Design

**Date:** 2026-12-08  
**Status:** Proposed (awaiting approval)  
**Approach:** Approach B — First-class `task_table` block type + dedicated backend `/api/tasks` endpoints

---

## 1. Overview

Add two connected planning features to My-NoteBook:

1. **Task Table (`task_table`) block type**: A structured table block where the first column is always checkboxes (marking the whole row complete with strikethrough), middle columns are editable text (starting with 1 `"Task"` column, with users able to add/remove middle columns and rows), and the last column is always a **Due Date** column defaulting to today's date (`YYYY-MM-DD`) and editable via a date picker. The existing `checklist` block remains unchanged.
2. **Collapsible Calendar & Daily Notes on `HomePage`**: A collapsible monthly calendar on the main page that filters notes by selected day and prompts to **Open** (if `"D/M/YYYY"` exists) or **Create** (if it does not) a daily planning note titled `"D/M/YYYY"` (e.g., `"8/12/2026"`, `"10/12/2026"`). When viewing a daily note, tasks from any `task_table` across other notes whose due date matches that day appear in a highlighted, **live-synced** `"Due on D/M/YYYY"` section inside the daily note.

---

## 2. Data Model & Date Conventions

### 2.1 Date Format Helpers (`packages/shared/src/utils/dailyDate.ts`)
- **Storage format (Due Date):** ISO `YYYY-MM-DD` (e.g., `"2026-12-10"`).
- **Daily Note title format:** `D/M/YYYY` without zero-padding (e.g., `"8/12/2026"`, `"10/12/2026"`).
- Shared helpers:
  - `formatDailyNoteTitle(isoDate: string): string` -> `"8/12/2026"`
  - `parseDailyNoteTitle(title: string): string | null` -> trims whitespace and parses `D/M/YYYY` to `"YYYY-MM-DD"`, returning `null` for non-date titles or invalid dates (e.g., `31/2/2026`).
  - `getTodayIsoDate(): string` -> local today in `YYYY-MM-DD`.

### 2.2 `task_table` Block Type (`packages/shared/src/types/block.ts`)
Add `'task_table'` to `BlockType` (and `NestedBlockType`, so Task Tables also work inside `toggle` and `columns` split view).

```ts
export interface TaskTableRow {
  id: string;
  checked: boolean;
  cells: string[]; // length === columns.length
  dueDate: string; // 'YYYY-MM-DD'
  cellRuns?: (StyleRun[] | undefined)[];
}

export interface TaskTableBlockContent {
  columns: string[]; // middle text column headers, default ['Task']
  rows: TaskTableRow[];
  columnWidths?: number[];
  hasHeaderRow?: boolean;
  fitToWidth?: boolean;
}
```

- First UI column is always `[✓]` (checkbox bound to `row.checked`).
- Middle UI columns correspond to `columns[i]` and `row.cells[i]`.
- Last UI column is always `Due Date` (bound to `row.dueDate`).

### 2.3 Validation (`packages/shared` & `backend/src/NoteBook.Api/Services/BlockValidator.cs`)
- Add `'task_table'` validation to both TypeScript `blockValidator.ts` and C# `BlockValidator.cs`:
  - `columns`: non-empty array of strings.
  - `rows`: array of objects, each requiring `id` (non-empty string), `checked` (boolean), `cells` (string array with length `== columns.length`), `dueDate` (`^\d{4}-\d{2}-\d{2}$`), and optional `cellRuns` validated against each cell's string length.

---

## 3. Backend API (`NoteBook.Api`)

Create `TasksController.cs` under `/api/tasks` (authenticated, scoped to `UserId` and non-archived notes):

1. **`GET /api/tasks?dueDate=YYYY-MM-DD`**
   - Queries non-archived notes for the current user and scans `task_table` blocks (including nested inside `toggle` and `columns` blocks).
   - Returns all rows where `row.dueDate == dueDate`:
     ```ts
     export interface DueTaskItemDto {
       noteId: string;
       noteTitle: string;
       blockId: string;
       nestedBlockId?: string | null;
       rowId: string;
       checked: boolean;
       columns: string[];
       cells: string[];
       dueDate: string;
     }
     ```
2. **`GET /api/tasks/calendar-summary?month=YYYY-MM`**
   - Returns per-day counts for the requested month:
     - Days that have a daily note (`parseDailyNoteTitle(note.Title)` in that month).
     - Count of open/total `task_table` tasks due on each day of that month.
3. **`PATCH /api/tasks/{noteId}/blocks/{blockId}/rows/{rowId}`**
   - Atomically updates `{ checked?: boolean, dueDate?: string, cells?: string[] }` on the matching row inside the source note's `task_table` block (supporting top-level or nested blocks) and updates `UpdatedAt`, avoiding full-block race conditions.

---

## 4. Web UI (`apps/web`)

### 4.1 Task Table Block (`apps/web/src/components/editor/blocks/TaskTableBlock.tsx`)
- Added to `SlashCommandMenu.tsx` (`"Task Table"`, icon, keywords `task`, `todo`, `table`, `due`) and `EditorToolbar.tsx`.
- Default block on creation: `columns: ['Task']`, 1 empty row `{ id, checked: false, cells: [''], dueDate: getTodayIsoDate() }`.
- **Row behavior**:
  - Checking column 0 toggles `checked` and applies strikethrough + muted text across the row.
  - `+ Add task` button at the bottom appends a new row with `dueDate = getTodayIsoDate()`.
  - Row hover pill allows deleting a row.
- **Column behavior**:
  - `+` column button inserts a new middle column *before* `Due Date` (keeping Checkbox first and Due Date last).
  - Middle columns can be renamed or deleted (while keeping at least 1 middle column).
- **Date column**:
  - Displays formatted date (e.g. `8/12/2026`) and opens an inline `<input type="date">` picker on click to change `dueDate`.
  - When inside a daily note whose date matches `row.dueDate`, highlights the due date pill (`Due today`).

### 4.2 Collapsible Calendar (`apps/web/src/components/notes/CalendarFilterBar.tsx` + `HomePage.tsx`)
- Collapsible bar at the top of `HomePage` (persists collapsed state in `localStorage`).
- Header shows `"Calendar"`, selected date badge (if any), and collapse/expand chevron.
- Expanded view shows month navigation (`< Month YYYY >`), 7-column day grid, and subtle dot indicators on days with a daily note or due tasks.
- Clicking a day selects it (`selectedDateIso`):
  - Filters `HomePage` notes to show:
    1. The daily note for that day (if it exists),
    2. Notes created/updated that day, and
    3. Notes containing tasks due that day.
  - Shows an action bar for the selected day:
    - If daily note `"D/M/YYYY"` exists: **Open "10/12/2026"** button.
    - If not: **Create "10/12/2026"** button (creates the note in the active space with an initial `Task Table` block whose first row defaults to that day's date, then opens it).
    - **Clear** button to exit day filtering.

### 4.3 Live-Synced "Due Today" Section in Daily Notes (`BlockEditorModal.tsx`)
- When opening a note whose title parses to a date (`dailyIsoDate = parseDailyNoteTitle(note.title)`):
  - Fetches `GET /api/tasks?dueDate=${dailyIsoDate}`.
  - Filters out rows belonging to the currently opened note (since those are already rendered in-place and highlighted).
  - If there are matching tasks from other notes, renders a highlighted **"Due on D/M/YYYY"** synced panel above the note's blocks:
    - Each row shows: checkbox (toggling patches the source note via `PATCH /api/tasks/...` and updates UI immediately), task text, source note chip (e.g. `From 8/12/2026` — clickable to open that source note), and a date picker to reschedule if needed.
    - Highlighted with an accent border/tint (`Due today`) so incoming tasks stand out clearly.

---

## 5. Verification Plan

- **Shared (`packages/shared`)**: Unit tests for `dailyDate.ts` (`formatDailyNoteTitle`, `parseDailyNoteTitle`) and `blockValidator.ts` (`task_table` valid/invalid payloads).
- **Web (`apps/web`)**: TypeScript check (`npm run build` / `tsc`), component/unit tests for `TaskTableBlock` (checkbox row completion, adding columns between checkbox and date, date picker default/change), `CalendarFilterBar` (collapse, day filter, open/create prompt), and synced due-task patching in `BlockEditorModal`.
- **Backend (`NoteBook.Api`)**: C# unit/integration tests for `BlockValidator` (`task_table`) and `TasksController` (`dueDate` query, `calendar-summary`, atomic `PATCH` row sync). *(Note: `dotnet` CLI is not installed in this Linux container, so backend C# compilation/tests and deployment will be verified in an environment with `.NET 8 SDK`.)*
