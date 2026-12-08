# Task Table & Collapsible Daily Calendar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a first-class `task_table` block type (checkbox first column, expandable middle text columns, date-picker due-date last column) and a collapsible `HomePage` calendar that filters by day, opens/creates `"D/M/YYYY"` daily notes, and displays live-synced due tasks from other notes.

**Architecture:** `packages/shared` defines `TaskTableBlockContent`, `TaskTableRow`, `DueTaskItemDto`, `dailyDate` helpers, and validation rules. `NoteBook.Api` validates `task_table` in `BlockValidator.cs` and exposes `GET /api/tasks`, `GET /api/tasks/calendar-summary`, and `PATCH /api/tasks/{noteId}/blocks/{blockId}/rows/{rowId}` in `TasksController.cs` (scanning top-level, `toggle`, and `columns` nested blocks). `apps/web` implements `TaskTableBlock`, `CalendarFilterBar`, and `DueTasksPanel` integrated into `HomePage` and `BlockEditorModal`.

**Tech Stack:** TypeScript, React 18, Tailwind CSS, Vitest + Testing Library (`packages/shared`, `apps/web`), ASP.NET Core 8 + EF Core + xUnit (`backend/src/NoteBook.Api`, `backend/tests/NoteBook.Tests`).

**Spec:** [2026-12-08-task-table-calendar-design.md](../specs/2026-12-08-task-table-calendar-design.md)

## Global Constraints

- Daily note title format is `D/M/YYYY` without zero-padding (e.g., `"8/12/2026"`, `"10/12/2026"`).
- Due date storage format is ISO `YYYY-MM-DD` (e.g., `"2026-12-10"`).
- Keep the existing `checklist` block type unchanged alongside `task_table`.
- In `task_table`, the checkbox column is always first and the `Due Date` column is always last; newly added columns insert between them, keeping at least 1 middle text column.
- `dotnet` CLI is not installed in this Linux container; backend C# files and xUnit tests must be written cleanly and verified via code inspection here, then built/tested in a `.NET 8 SDK` environment.

## Review Focus

- Invalid calendar dates in note titles (e.g., `"31/2/2026"`, `"0/12/2026"`, `"10/13/2026"`, `" 8/12/2026 "`) must be rejected or trimmed properly by `parseDailyNoteTitle`.
- Nested `task_table` blocks inside `toggle` or `columns` (split view) must be scanned by `GET /api/tasks` and updated by `PATCH /api/tasks/...` just like top-level blocks.
- Deleting the last middle column in `TaskTableBlock` must be prevented so `columns.length >= 1` invariant holds.
- Synced edits from `DueTasksPanel` (checking/unchecking or rescheduling a task in `10/12/2026`) must patch the source note's block without overwriting unrelated cells or rows.
- Archived notes must be excluded from `GET /api/tasks` and `GET /api/tasks/calendar-summary`.

---

### Task 1: Shared Date Helpers, `task_table` Types & Validator

**Files:**
- Create: `packages/shared/src/utils/dailyDate.ts`
- Create: `packages/shared/src/types/task.ts`
- Modify: `packages/shared/src/types/block.ts`
- Modify: `packages/shared/src/validation/blockValidator.ts`
- Modify: `packages/shared/src/index.ts`
- Test: `packages/shared/src/__tests__/taskTableAndDate.test.ts`

**Interfaces:**
- Produces:
  - `formatDailyNoteTitle(isoDate: string): string`
  - `parseDailyNoteTitle(title: string): string | null`
  - `getTodayIsoDate(): string`
  - `TaskTableRow`, `TaskTableBlockContent`, `'task_table'` in `BlockType` & `NestedBlockType`
  - `DueTaskItemDto`, `CalendarDaySummaryDto`, `CalendarSummaryResponse`, `PatchTaskRowRequest`
  - `validateBlockContent('task_table', content)`

- [ ] **Step 1: Write the failing test**

Create `packages/shared/src/__tests__/taskTableAndDate.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  formatDailyNoteTitle,
  parseDailyNoteTitle,
  validateBlockContent,
} from '../index.js';

describe('dailyDate helpers', () => {
  it('formats ISO date to D/M/YYYY without zero padding', () => {
    expect(formatDailyNoteTitle('2026-12-08')).toBe('8/12/2026');
    expect(formatDailyNoteTitle('2026-01-15')).toBe('15/1/2026');
  });

  it('parses valid D/M/YYYY titles with optional whitespace and rejects invalid dates', () => {
    expect(parseDailyNoteTitle('8/12/2026')).toBe('2026-12-08');
    expect(parseDailyNoteTitle(' 10/12/2026 ')).toBe('2026-12-10');
    expect(parseDailyNoteTitle('31/2/2026')).toBeNull();
    expect(parseDailyNoteTitle('10/13/2026')).toBeNull();
    expect(parseDailyNoteTitle('Project Notes')).toBeNull();
  });
});

describe('task_table validation', () => {
  it('accepts a valid task_table block', () => {
    const res = validateBlockContent('task_table', {
      columns: ['Task'],
      rows: [{ id: 'r1', checked: false, cells: ['Buy milk'], dueDate: '2026-12-08' }],
    });
    expect(res.valid).toBe(true);
  });

  it('rejects task_table with empty columns, mismatched cells, or bad dueDate', () => {
    expect(validateBlockContent('task_table', { columns: [], rows: [] }).valid).toBe(false);
    expect(
      validateBlockContent('task_table', {
        columns: ['Task', 'Owner'],
        rows: [{ id: 'r1', checked: false, cells: ['Only one'], dueDate: '2026-12-08' }],
      }).valid
    ).toBe(false);
    expect(
      validateBlockContent('task_table', {
        columns: ['Task'],
        rows: [{ id: 'r1', checked: false, cells: ['Task'], dueDate: '08-12-2026' }],
      }).valid
    ).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --workspace=@notebook/shared test`
Expected: FAIL (missing `formatDailyNoteTitle`, `parseDailyNoteTitle`, `'task_table'` validation).

- [ ] **Step 3: Implement `dailyDate.ts`, `task.ts`, `block.ts`, `blockValidator.ts`, and `index.ts`**

1. `packages/shared/src/utils/dailyDate.ts`:
   - `formatDailyNoteTitle(isoDate: string): string`: parses `YYYY-MM-DD` and returns `${Number(day)}/${Number(month)}/${year}`.
   - `parseDailyNoteTitle(title: string): string | null`: trims `title`, matches `/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/`, checks calendar validity via `Date.UTC(year, month - 1, day)` round-trip (`getUTCFullYear() === year && getUTCMonth() === month - 1 && getUTCDate() === day`), returns `YYYY-MM-DD`.
   - `getTodayIsoDate(): string`: returns local `YYYY-MM-DD`.
2. `packages/shared/src/types/task.ts`: define `DueTaskItemDto`, `CalendarDaySummaryDto`, `CalendarSummaryResponse`, `PatchTaskRowRequest`.
3. `packages/shared/src/types/block.ts`: add `'task_table'` to `BlockType`, add `TaskTableRow` & `TaskTableBlockContent`, and include `TaskTableBlockContent` in `NestedBlockContent`.
4. `packages/shared/src/validation/blockValidator.ts`: add `validateTaskTableBlock` and `'task_table'` case in `validateNestedBlock` / `validateBlockContent`.
5. `packages/shared/src/index.ts`: export `./types/task.js` and `./utils/dailyDate.js`.

- [ ] **Step 4: Run tests and build `@notebook/shared`**

Run: `npm --workspace=@notebook/shared test && npm --workspace=@notebook/shared run build`
Expected: PASS, 0 TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add packages/shared
git commit -m "feat(shared): add task_table block types, validator, and dailyDate helpers"
```

---

### Task 2: Backend `BlockValidator` & `TasksController`

**Files:**
- Modify: `backend/src/NoteBook.Api/Services/BlockValidator.cs`
- Create: `backend/src/NoteBook.Api/Controllers/TasksController.cs`
- Test: `backend/tests/NoteBook.Tests/TasksControllerTests.cs`

**Interfaces:**
- Consumes: `Block` & `Note` EF models, `NoteBookDbContext`
- Produces:
  - `BlockValidator.ValidateElement("task_table", ...)`
  - `GET /api/tasks?dueDate=YYYY-MM-DD` -> `{ items: DueTaskItemDto[] }`
  - `GET /api/tasks/calendar-summary?month=YYYY-MM` -> `{ month, days: CalendarDaySummaryDto[] }`
  - `PATCH /api/tasks/{noteId}/blocks/{blockId}/rows/{rowId}` -> updated `DueTaskItemDto`

- [ ] **Step 1: Write xUnit tests in `backend/tests/NoteBook.Tests/TasksControllerTests.cs`**

Cover:
- `BlockValidator.Validate("task_table", ...)` accepts valid `task_table` JSON and rejects empty `columns`, mismatched `cells`, or non-`YYYY-MM-DD` `dueDate`.
- `TasksController.GetDueTasks` returns matching `task_table` rows from top-level blocks AND nested inside `toggle` / `columns`, while excluding archived notes.
- `TasksController.PatchTaskRow` updates `checked`, `dueDate`, and `cells` atomically on the matching row (top-level or nested) and updates `note.UpdatedAt`.

- [ ] **Step 2: Add `"task_table" => ValidateTaskTable(root)` in `backend/src/NoteBook.Api/Services/BlockValidator.cs`**

Validate `columns` (non-empty array of strings), `rows` (array of objects with non-empty `id`, boolean `checked`, `cells` string array of length `columns.Count`, `dueDate` matching `^\d{4}-\d{2}-\d{2}$`, optional `cellRuns`).

- [ ] **Step 3: Create `backend/src/NoteBook.Api/Controllers/TasksController.cs`**

- `[ApiController]`, `[Route("api/tasks")]`, `[Authorize]`.
- Recursive helper to walk `Block.ContentJson` for `task_table` at top level and nested inside `toggle.children` and `columns.left` / `columns.right`.
- Implement `GetDueTasks([FromQuery] string dueDate)`, `GetCalendarSummary([FromQuery] string month)`, and `PatchTaskRow(Guid noteId, Guid blockId, string rowId, [FromBody] PatchTaskRowRequest request)` using `System.Text.Json.Nodes.JsonNode` to mutate only the targeted row and persist via EF Core.

- [ ] **Step 4: Commit**

```bash
git add backend/src/NoteBook.Api/Services/BlockValidator.cs backend/src/NoteBook.Api/Controllers/TasksController.cs backend/tests/NoteBook.Tests/TasksControllerTests.cs
git commit -m "feat(api): add task_table validation and /api/tasks endpoints"
```

---

### Task 3: Web API Client & `TaskTableBlock` Component

**Files:**
- Modify: `apps/web/src/api/client.ts`
- Create: `apps/web/src/components/editor/blocks/TaskTableBlock.tsx`
- Test: `apps/web/src/components/editor/blocks/__tests__/TaskTableBlock.test.tsx`

**Interfaces:**
- Consumes: `TaskTableBlockContent`, `TaskTableRow`, `formatDailyNoteTitle`, `getTodayIsoDate`, `DueTaskItemDto`, `CalendarSummaryResponse`, `PatchTaskRowRequest` from `@notebook/shared`
- Produces:
  - `ApiClient.getDueTasks(dueDate: string): Promise<DueTaskItemDto[]>`
  - `ApiClient.getCalendarSummary(month: string): Promise<CalendarSummaryResponse>`
  - `ApiClient.patchTaskRow(noteId: string, blockId: string, rowId: string, payload: PatchTaskRowRequest): Promise<DueTaskItemDto>`
  - `TaskTableBlock` React component (`content`, `onChange`, `highlightDueDate?: string | null`)

- [ ] **Step 1: Write the failing test**

Create `apps/web/src/components/editor/blocks/__tests__/TaskTableBlock.test.tsx`:
- Renders `[✓]` checkbox column first, middle `Task` column, and `Due Date` column last.
- Clicking row checkbox calls `onChange` with `checked: true` and applies strikethrough class to the row.
- Clicking `+ Add column` inserts a new middle column *before* `Due Date` (keeping checkbox first and `Due Date` last).
- Clicking `+ Add task` appends a row whose `dueDate` defaults to `getTodayIsoDate()`.
- Changing the date input updates `row.dueDate`.
- When `highlightDueDate` matches `row.dueDate`, renders a `"Due today"` badge on that row.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --workspace=@notebook/web test -- TaskTableBlock.test.tsx`
Expected: FAIL (cannot find module `TaskTableBlock`).

- [ ] **Step 3: Add task endpoints to `apps/web/src/api/client.ts` and implement `TaskTableBlock.tsx`**

- Add `getDueTasks`, `getCalendarSummary`, and `patchTaskRow` to `ApiClient`.
- Implement `TaskTableBlock.tsx` matching `TableBlock` visual styling (rounded borders, subtle header row, clean hover controls), with:
  - Column 0: Checkbox button (`checked` toggles row completion + strikethrough).
  - Middle columns `0..columns.length - 1`: Editable header & cell inputs, `+` button to add a middle column, delete column button disabled when `columns.length === 1`.
  - Last column: `Due Date` formatted as `formatDailyNoteTitle(row.dueDate)` with inline `<input type="date">` picker and `"Due today"` highlight pill when `highlightDueDate === row.dueDate`.
  - Bottom `+ Add task` button.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm --workspace=@notebook/web test -- TaskTableBlock.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/api/client.ts apps/web/src/components/editor/blocks/TaskTableBlock.tsx apps/web/src/components/editor/blocks/__tests__/TaskTableBlock.test.tsx
git commit -m "feat(web): add TaskTableBlock component and task API client methods"
```

---

### Task 4: Wire `task_table` into Editor (`SlashCommandMenu`, `EditorToolbar`, `NestedBlockList`, `BlockEditorModal`)

**Files:**
- Modify: `apps/web/src/components/editor/SlashCommandMenu.tsx`
- Modify: `apps/web/src/components/editor/EditorToolbar.tsx`
- Modify: `apps/web/src/components/editor/blocks/NestedBlockList.tsx`
- Modify: `apps/web/src/components/editor/BlockEditorModal.tsx`
- Test: `apps/web/src/components/editor/__tests__/SlashCommandMenu.test.tsx`

**Interfaces:**
- Consumes: `TaskTableBlock`, `TaskTableBlockContent`, `getTodayIsoDate`, `parseDailyNoteTitle`
- Produces: `"Task Table"` (`'task_table'`) selectable from `/` menu & toolbar, and rendered in top-level blocks, `toggle`, and `columns`.

- [ ] **Step 1: Write the failing test**

Add test in `apps/web/src/components/editor/__tests__/SlashCommandMenu.test.tsx` verifying `"Task Table"` appears in `SLASH_COMMANDS` alongside `"Checklist"` and `"Table"` and filters when typing `"task"`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --workspace=@notebook/web test -- SlashCommandMenu.test.tsx`
Expected: FAIL (`"Task Table"` not found).

- [ ] **Step 3: Wire `'task_table'` into `SlashCommandMenu.tsx`, `EditorToolbar.tsx`, `NestedBlockList.tsx`, and `BlockEditorModal.tsx`**

- Add `{ type: 'task_table', label: 'Task Table', description: 'Checklist table with due dates', ... }` to `SlashCommandMenu.tsx` and toolbar button in `EditorToolbar.tsx`.
- Add `case 'task_table':` in `NestedBlockList.tsx` and `BlockEditorModal.tsx` rendering `<TaskTableBlock highlightDueDate={dailyIsoDate} ... />`.
- When creating a new `'task_table'` block, default `columns: ['Task']` and 1 row `{ id: crypto.randomUUID(), checked: false, cells: [''], dueDate: dailyIsoDate ?? getTodayIsoDate() }`.

- [ ] **Step 4: Run test & web build**

Run: `npm --workspace=@notebook/web test -- SlashCommandMenu.test.tsx && npm --workspace=@notebook/web run build`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/editor
git commit -m "feat(web): wire task_table into slash menu, toolbar, and block editor"
```

---

### Task 5: Collapsible Calendar & Day Filtering on `HomePage`

**Files:**
- Create: `apps/web/src/components/notes/CalendarFilterBar.tsx`
- Modify: `apps/web/src/pages/HomePage.tsx`
- Test: `apps/web/src/components/notes/__tests__/CalendarFilterBar.test.tsx`

**Interfaces:**
- Consumes: `formatDailyNoteTitle`, `parseDailyNoteTitle`, `getTodayIsoDate`, `ApiClient.getCalendarSummary`, `ApiClient.getDueTasks`
- Produces: `CalendarFilterBar` component + day-filtered note grid & **Open** / **Create** daily note flow in `HomePage.tsx`.

- [ ] **Step 1: Write the failing test**

Create `apps/web/src/components/notes/__tests__/CalendarFilterBar.test.tsx`:
- Toggles collapsed/expanded state and persists to `localStorage`.
- Clicking a day calls `onSelectDate('2026-12-10')`.
- When `existingDailyNote` is provided, renders `Open "10/12/2026"` button; when `null`, renders `Create "10/12/2026"` button.
- Clicking `Clear` calls `onSelectDate(null)`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --workspace=@notebook/web test -- CalendarFilterBar.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `CalendarFilterBar.tsx` and integrate into `HomePage.tsx`**

- Build `CalendarFilterBar.tsx`: collapsible card, month `< >` controls, 7-col grid, dot indicators from `CalendarSummaryResponse` (`hasDailyNote`, `dueTaskCount`), selected-day action bar (`Open "D/M/YYYY"` / `Create "D/M/YYYY"` / `Clear`).
- Update `HomePage.tsx`:
  - Track `selectedDateIso: string | null`, `dueTaskNoteIds: Set<string>`, and `calendarSummary`.
  - When `selectedDateIso` is set, fetch `ApiClient.getDueTasks(selectedDateIso)` and filter notes to: daily note matching `formatDailyNoteTitle(selectedDateIso)`, notes created/updated on `selectedDateIso`, or notes in `dueTaskNoteIds`.
  - Implement `handleOpenOrCreateDailyNote(isoDate)`: opens existing daily note if found, otherwise creates note titled `formatDailyNoteTitle(isoDate)` in `activeSpaceId`, adds an initial `task_table` block with `dueDate: isoDate`, and opens it in `BlockEditorModal`.

- [ ] **Step 4: Run tests & web build**

Run: `npm --workspace=@notebook/web test -- CalendarFilterBar.test.tsx && npm --workspace=@notebook/web run build`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/notes/CalendarFilterBar.tsx apps/web/src/components/notes/__tests__/CalendarFilterBar.test.tsx apps/web/src/pages/HomePage.tsx
git commit -m "feat(web): add collapsible calendar filter and daily note open/create on HomePage"
```

---

### Task 6: Live-Synced "Due on D/M/YYYY" Section in Daily Notes

**Files:**
- Create: `apps/web/src/components/editor/DueTasksPanel.tsx`
- Modify: `apps/web/src/components/editor/BlockEditorModal.tsx`
- Modify: `apps/web/src/pages/HomePage.tsx` (pass `onOpenNoteById` so clicking `"From 8/12/2026"` opens that source note)
- Test: `apps/web/src/components/editor/__tests__/DueTasksPanel.test.tsx`

**Interfaces:**
- Consumes: `DueTaskItemDto`, `formatDailyNoteTitle`, `parseDailyNoteTitle`, `ApiClient.getDueTasks`, `ApiClient.patchTaskRow`
- Produces: `DueTasksPanel` component rendered inside `BlockEditorModal` for daily notes.

- [ ] **Step 1: Write the failing test**

Create `apps/web/src/components/editor/__tests__/DueTasksPanel.test.tsx`:
- Renders incoming due tasks with `"Due today"` highlight and `"From 8/12/2026"` source note chip.
- Toggling checkbox calls `onToggleTask(item)` and shows checked/strikethrough state.
- Changing date picker calls `onRescheduleTask(item, newDate)`.
- Clicking source note chip calls `onOpenSourceNote(item.noteId)`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --workspace=@notebook/web test -- DueTasksPanel.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `DueTasksPanel.tsx` and integrate into `BlockEditorModal.tsx`**

- Implement `DueTasksPanel.tsx` with highlighted container, `"Due on D/M/YYYY"` header, task rows with checkbox, primary text, `"Due today"` pill, date picker, and clickable `"From <noteTitle>"` badge.
- In `BlockEditorModal.tsx`:
  - Compute `dailyIsoDate = parseDailyNoteTitle(note.title)`.
  - When `dailyIsoDate` is non-null, fetch `ApiClient.getDueTasks(dailyIsoDate)` and filter out items where `item.noteId === note.id`.
  - On toggle or reschedule, optimistically update state and call `ApiClient.patchTaskRow(item.noteId, item.blockId, item.rowId, ...)`.

- [ ] **Step 4: Run full shared + web test suite and build**

Run: `npm --workspace=@notebook/shared test && npm --workspace=@notebook/web test && npm --workspace=@notebook/web run build`
Expected: All tests PASS, production build succeeds.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/editor/DueTasksPanel.tsx apps/web/src/components/editor/__tests__/DueTasksPanel.test.tsx apps/web/src/components/editor/BlockEditorModal.tsx apps/web/src/pages/HomePage.tsx
git commit -m "feat(web): add live-synced DueTasksPanel inside daily notes"
```
