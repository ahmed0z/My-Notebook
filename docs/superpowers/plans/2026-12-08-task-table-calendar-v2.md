# Task Table & iOS Calendar Sidebar Refinements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refine the Task Table to match `TableBlock` UX with `ChecklistBlock` circular checkboxes, single `M/D/YYYY` dates, thin `due today` row highlights, synced tasks rendered as the first rows inside daily-note Task Tables, and move the collapsible calendar into a right-side iOS-styled sidebar showing today's tasks on top without filtering `My notes` until a day is clicked.

**Architecture:** `packages/shared` adds `formatTaskDate` (`M/D/YYYY`) alongside `formatDailyNoteTitle` (`D/M/YYYY`). `TaskTableBlock` adopts `TableCell`, column-width resizing, `fitToWidth`, and pill handles from `TableBlock`, adds circular checkboxes and single-date picker triggers, and renders optional `syncedRows` at the top of the table body. `BlockEditorModal` passes synced due tasks into the first `TaskTableBlock` instead of rendering a separate `DueTasksPanel`. `HomePage` places `CalendarFilterBar` in a collapsible right sidebar (`320px` on `lg+`) defaulting to today's tasks on top while keeping `My notes` unfiltered until a day is clicked.

**Tech Stack:** TypeScript, React 18, Tailwind CSS, Vitest + Testing Library (`packages/shared`, `apps/web`).

**Spec:** [2026-12-08-task-table-calendar-v2-design.md](../specs/2026-12-08-task-table-calendar-v2-design.md)

## Global Constraints

- Daily note titles remain `D/M/YYYY` (`"8/12/2026"`).
- Task Table date cells and sidebar task dates display `M/D/YYYY` (`"12/8/2026"`) with **no** duplicate native date string alongside it.
- Checkboxes in `TaskTableBlock` and the calendar sidebar match `ChecklistBlock`'s circular yellow-check style (`w-[22px] h-[22px] rounded-full`).
- `My notes` on `HomePage` remains unfiltered on initial load; clicking a day in the calendar activates day filtering.

---

### Task 1: Add `formatTaskDate` (`M/D/YYYY`) in `@notebook/shared`

**Files:**
- Modify: `packages/shared/src/utils/dailyDate.ts`
- Test: `packages/shared/src/__tests__/taskTableAndDate.test.ts`

- [ ] **Step 1: Write failing test for `formatTaskDate`**
  Assert `formatTaskDate('2026-12-08') === '12/8/2026'` and `formatTaskDate('2026-01-15') === '1/15/2026'`, while `formatDailyNoteTitle('2026-12-08') === '8/12/2026'`.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npm --workspace=@notebook/shared test`
- [ ] **Step 3: Implement `formatTaskDate(isoDate: string): string` in `packages/shared/src/utils/dailyDate.ts`**
  Parse `YYYY-MM-DD` and return `${Number(month)}/${Number(day)}/${year}`.
- [ ] **Step 4: Run tests & build**
  Run: `npm --workspace=@notebook/shared test && npm --workspace=@notebook/shared run build`
- [ ] **Step 5: Commit**
  `git commit -m "feat(shared): add formatTaskDate M/D/YYYY helper"`

---

### Task 2: Upgrade `TaskTableBlock` to `TableBlock` UX + Circular Checkboxes + Single `M/D/YYYY` Date + Synced Top Rows

**Files:**
- Modify: `apps/web/src/components/editor/blocks/TaskTableBlock.tsx`
- Modify: `apps/web/src/components/editor/blocks/__tests__/TaskTableBlock.test.tsx`

- [ ] **Step 1: Write/update tests in `TaskTableBlock.test.tsx`**
  Cover:
  - Circular yellow checkbox button (`role="checkbox"`, `rounded-full`) toggling completion with strikethrough.
  - Single `M/D/YYYY` date display (`12/8/2026`, no duplicate date text) and `<input type="date">` change updating `dueDate`.
  - Thin row highlight class when `highlightDueDate === row.dueDate` without `"Due today"` text badge.
  - `syncedRows` rendered as the **first rows** before local rows, with `"From 8/12/2026"` clickable chip, checkbox toggle calling `onToggleSyncedRow`, and date change calling `onRescheduleSyncedRow`.
  - Middle columns rendered via `TableCell`, `+` column/row pill handles, column resize handle, and at least 1 middle column enforced.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npm --workspace=@notebook/web test -- TaskTableBlock.test.tsx`
- [ ] **Step 3: Refactor `TaskTableBlock.tsx`**
  - Reuse `TableCell` for middle columns (`columns` headers & `row.cells`), `columnWidths` drag resizing, `fitToWidth`, and hover `+` row/column pill handles matching `TableBlock.tsx`.
  - Column 0: `ChecklistBlock` circular checkbox (`w-[22px] h-[22px] rounded-full border-[1.5px]`, `bg-[var(--yellow)] border-[var(--yellow)]` + `<Check className="w-3 h-3 text-[#1c1c1e]" strokeWidth={3} />`).
  - Last column: single `M/D/YYYY` button (`formatTaskDate(row.dueDate)`) with an invisible overlaid/triggered `<input type="date">` (`sr-only` or `opacity-0 absolute inset-0` + `showPicker?.()` on click) so only `12/8/2026` is visible.
  - Thin highlight on rows due on `highlightDueDate`: `bg-notebook-accent/8 border-l-2 border-l-notebook-accent` (no `"Due today"` badge).
  - Render `syncedRows` as the first `<tr>` rows in `<tbody>`, followed by `content.rows`.
- [ ] **Step 4: Run test & build**
  Run: `npm --workspace=@notebook/web test -- TaskTableBlock.test.tsx && npm --workspace=@notebook/web run build`
- [ ] **Step 5: Commit**
  `git commit -m "feat(web): align TaskTableBlock with TableBlock UX, circular checkboxes, M/D/Y date, and synced top rows"`

---

### Task 3: Render Synced Due Tasks Inside Daily Note's First `TaskTableBlock` (`BlockEditorModal.tsx`)

**Files:**
- Modify: `apps/web/src/components/editor/BlockEditorModal.tsx`
- Modify: `apps/web/src/components/editor/__tests__/BlockEditorModalDueTasks.test.tsx`
- Remove unused `<DueTasksPanel />` import/usage from `BlockEditorModal.tsx` (keep `DueTasksPanel.tsx` removed or deprecated cleanly).

- [ ] **Step 1: Update `BlockEditorModalDueTasks.test.tsx`**
  Verify:
  - Opening `"10/12/2026"` with a `task_table` renders synced tasks from `"8/12/2026"` as the **first rows** inside the `TaskTableBlock` (not a separate `"Due on ..."` panel), followed by local rows.
  - Opening `"10/12/2026"` without a `task_table` still renders synced tasks inside a top `TaskTableBlock` when `syncedDueTasks.length > 0`.
  - Toggling a synced row calls `ApiClient.patchTaskRow` and rolls back per-item on failure.
  - Clicking `"From 8/12/2026"` calls `onOpenNote`.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npm --workspace=@notebook/web test -- BlockEditorModalDueTasks.test.tsx`
- [ ] **Step 3: Update `BlockEditorModal.tsx`**
  - Remove `<DueTasksPanel />` rendering above blocks.
  - Find `firstTaskTableIndex = blocks.findIndex((b) => b.type === 'task_table')`.
  - Pass `syncedRows={idx === firstTaskTableIndex ? dueTasks : undefined}` and synced callbacks (`onToggleSyncedRow`, `onRescheduleSyncedRow`, `onEditSyncedRowCells`, `onOpenSourceNote`) to that first `TaskTableBlock`.
  - If `firstTaskTableIndex === -1 && dueTasks.length > 0`, render a virtual synced-only `TaskTableBlock` above blocks so incoming due tasks are still visible in daily notes without a local `task_table`.
- [ ] **Step 4: Run tests & build**
  Run: `npm --workspace=@notebook/web test -- BlockEditorModalDueTasks.test.tsx && npm --workspace=@notebook/web run build`
- [ ] **Step 5: Commit**
  `git commit -m "feat(web): render synced due tasks as first rows of daily note TaskTableBlock"`

---

### Task 4: Right-Side iOS Calendar Sidebar with Top Selected-Day Tasks (`CalendarFilterBar.tsx` + `HomePage.tsx`)

**Files:**
- Modify: `apps/web/src/components/notes/CalendarFilterBar.tsx`
- Modify: `apps/web/src/components/notes/__tests__/CalendarFilterBar.test.tsx`
- Modify: `apps/web/src/pages/HomePage.tsx`

- [ ] **Step 1: Update `CalendarFilterBar.test.tsx`**
  Verify:
  - Selected day's tasks (`tasks` prop) render **at the top** of the calendar sidebar with circular checkboxes calling `onToggleTask`.
  - Clicking a day calls `onSelectDate('2026-12-10')`.
  - Shows `Open "D/M/YYYY"` / `Create "D/M/YYYY"`, and shows `Clear filter` when `isFilteringByDate` is true.
  - Collapse/expand persists to `localStorage`.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npm --workspace=@notebook/web test -- CalendarFilterBar.test.tsx`
- [ ] **Step 3: Update `CalendarFilterBar.tsx` and `HomePage.tsx`**
  - **`CalendarFilterBar.tsx`**: iOS-styled frosted card (`rounded-2xl bg-notebook-paper/90 backdrop-blur-md border-notebook-line shadow-sm`), compact **Tasks for M/D/YYYY** section at the top (circular checkboxes + clickable source note title), **Open / Create "D/M/YYYY"** button + `Clear filter` when filtering, and iOS-styled month calendar grid below.
  - **`HomePage.tsx`**:
    - Responsive 2-column `<main>`: `lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-6` (and adjusts cleanly when calendar is collapsed).
    - Default `focusedDateIso = getTodayIsoDate()` and `isFilteringByDate = false`.
    - Fetch `ApiClient.getDueTasks(focusedDateIso)` for the sidebar task list; toggling a task in the sidebar patches via `ApiClient.patchTaskRow`.
    - Only filter `My notes` when `isFilteringByDate` is `true` (set `true` on day click, `false` on `Clear filter`).
- [ ] **Step 4: Run full test suites and build**
  Run: `npm --workspace=@notebook/shared test && npm --workspace=@notebook/web test -- --no-file-parallelism && npm --workspace=@notebook/web run build`
- [ ] **Step 5: Commit**
  `git commit -m "feat(web): move calendar to right-side iOS sidebar with top daily tasks"`
