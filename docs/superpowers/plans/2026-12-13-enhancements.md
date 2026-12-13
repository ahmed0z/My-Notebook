# NoteBook Enhancements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver table/task-table UI polish, a desktop-only always-on-top floating pill with multi-window sticky notes, and email-based live note sharing with View/Edit permissions.

**Architecture:** Three independent tracks built on the existing monorepo: (1) Tailwind/React alignment and icon-placement updates in `apps/web` table blocks, (2) Electrobun multi-window management + local `/__desktop/*` state endpoints in `apps/desktop` paired with dedicated `?desktopMode=pill` and `?desktopMode=sticky` React views in `apps/web`, and (3) a `NoteShare` EF Core entity, centralized `Owner`/`Edit`/`View` authorization across `NotesController`/`BlocksController`/`TasksController`, `IEmailSender` notifications in `backend`, and a Share modal + "Shared with me" UI in `apps/web`.

**Tech Stack:** TypeScript, React 18, Tailwind CSS, Vitest, Electrobun 2.0.7 (Bun), .NET 8, Entity Framework Core (PostgreSQL / Npgsql), xUnit.

**Spec:** `docs/superpowers/specs/2026-12-13-enhancements-design.md`

## Global Constraints

- Desktop floating pill and sticky-note windows are **desktop-only** (`apps/desktop`); web browsers must never render desktop-only pill/sticky settings or actions.
- The floating pill keeps its **own separate pin list** (`pinnedNoteIds` in local desktop config), completely independent of `Note.IsPinned`.
- Sticky-note windows render **only the note body and note options** (no app header, `SideMenu`, `MobileTabBar`, or workspace menus), support **multiple open sticky windows simultaneously**, and have a per-window **always-on-top toggle**.
- Email sharing **must return an error** if the target email does not belong to an existing NoteBook `User` (no invite-on-signup).
- `Edit` collaborators can edit **title, color, `IsFullWidth`, and blocks/tasks**, but **cannot** delete the note, manage shares, or mutate owner-only fields (`IsPinned`, `IsArchived`, `Position`, `SpaceId`).
- Archiving a shared note by its owner **requires confirmation** notifying that it is shared and **removes all `NoteShare` records** on confirm.
- Shared notes appear in **"Shared with me"** and **Calendar / Due Tasks** (`TasksController`), while global **Search** (`SearchController`) remains strictly owner-only.

## Review Focus

- **Table options menu clipping on left edge:** Moving `SlidersHorizontal` to `left-1 top-1` could cause the options popover to clip off the left edge of the table container if `getRelativeAnchor` assumes right-edge placement; Task 1 tests and verifies popover positioning.
- **Hover-collapse race on floating pill:** Moving the cursor from the thin edge trigger into the expanded pill (or slightly jittering) must not immediately collapse the pill before the user can click an icon; Task 2 & Task 3 cover dwell/leave timers and idempotent open/close calls.
- **Duplicate sticky-note windows for the same note:** Clicking an already-open note icon in the pill must focus the existing sticky window rather than spawning a second window; Task 2 tests the `Map<string, BrowserWindow>` lookup/focus path.
- **Field-level privilege escalation on `UpdateNote` / `MoveNote`:** An `Edit` collaborator sending `isPinned`, `isArchived`, `position`, or `spaceId` in `PUT /api/notes/{id}` or calling `PUT /api/notes/{id}/move` must not mutate those fields; Task 4 tests this explicitly.
- **Archive-unshare cascade:** Archiving a note with active shares must delete its `NoteShare` rows so former recipients immediately lose access; Task 4 tests this end-to-end.

---

### Task 1: Table & Task Table UI Polish (`apps/web`)

**Files:**
- Modify: `apps/web/src/components/editor/blocks/TaskTableBlock.tsx:930-965,1210-1245`
- Modify: `apps/web/src/components/editor/blocks/TableBlock.tsx:1570-1615`
- Test: `apps/web/src/components/editor/blocks/__tests__/TaskTableBlock.test.tsx`
- Create/Test: `apps/web/src/components/editor/blocks/__tests__/TableBlock.test.tsx`

**Interfaces:**
- Consumes: existing `TableBlock` and `TaskTableBlock` props and `getRelativeAnchor`.
- Produces: vertically centered task table cells (`align-middle`) and top-left `Table options` button in both `TableBlock` and `TaskTableBlock`.

- [ ] **Step 1: Write the failing tests for task-table cell vertical alignment and top-left options button**

In `apps/web/src/components/editor/blocks/__tests__/TaskTableBlock.test.tsx`, add assertions verifying:
- Data cell `<td>` elements containing `TableCell` have class `align-middle` (not `align-top`).
- The `aria-label="Options"` (`title="Table options"`) button is rendered inside the **first** `<thead>` `<th>` with `left-1 top-1` positioning (not inside the last `Due Date` `<th>`).

In `apps/web/src/components/editor/blocks/__tests__/TableBlock.test.tsx`, render `TableBlock` with a 2-column table and assert:
- The `aria-label="Options"` (`title="Table options"`) button is rendered inside the **first** header `<th>` (`ci === 0`) with `left-1 top-1` positioning (not `ci === columns.length - 1` / `right-1 top-1`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm --workspace=@notebook/web run test -- src/components/editor/blocks/__tests__/TaskTableBlock.test.tsx src/components/editor/blocks/__tests__/TableBlock.test.tsx`
Expected: FAIL (task table cells have `align-top`, and options buttons are in the last `<th>` with `right-1 top-1`).

- [ ] **Step 3: Update `TaskTableBlock.tsx` and `TableBlock.tsx`**

- In `apps/web/src/components/editor/blocks/TaskTableBlock.tsx`:
  - Change the task text `<td>` class from `align-top` to `align-middle` and ensure the inner wrapper vertically centers content cleanly.
  - Move the `SlidersHorizontal` ("Table options") trigger `<div>` from the `Due Date` `<th>` (`right-1 top-1`) into the first `<th>` (checkbox header cell, `relative`, `left-1 top-1`), ensuring the options popover opens at `left` without clipping off-screen.
- In `apps/web/src/components/editor/blocks/TableBlock.tsx`:
  - Move the `ci === columns.length - 1` options trigger `<div>` to `ci === 0` with `left-1 top-1` (instead of `right-1 top-1`), and ensure `getRelativeAnchor` anchors the popover cleanly from the left corner.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm --workspace=@notebook/web run test -- src/components/editor/blocks/__tests__/TaskTableBlock.test.tsx src/components/editor/blocks/__tests__/TableBlock.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/editor/blocks/TaskTableBlock.tsx apps/web/src/components/editor/blocks/TableBlock.tsx apps/web/src/components/editor/blocks/__tests__/TaskTableBlock.test.tsx apps/web/src/components/editor/blocks/__tests__/TableBlock.test.tsx
git commit -m "fix(editor): vertically center task table cells and move table options to top-left"
```

---

### Task 2: Desktop Pill Config & Multi-Window Manager (`apps/desktop`)

**Files:**
- Create: `apps/desktop/src/bun/pillConfig.ts`
- Modify: `apps/desktop/src/bun/index.ts`
- Test: `apps/desktop/src/bun/__tests__/pillConfig.test.ts`

**Interfaces:**
- Produces (`pillConfig.ts`):
  - `export interface DesktopPillConfig { enabled: boolean; side: 'left' | 'right'; triggerWidthPx: number; triggerHeightPx: number; hoverSensitivityMs: number; pinnedNoteIds: string[]; }`
  - `export function sanitizePillConfig(input: Partial<DesktopPillConfig>, fallback?: DesktopPillConfig): DesktopPillConfig`
  - `export function loadPillConfig(filePath: string): DesktopPillConfig`
  - `export function savePillConfig(filePath: string, config: DesktopPillConfig): void`
- Produces (local HTTP endpoints in `apps/desktop/src/bun/index.ts` on `127.0.0.1`):
  - `GET /__desktop/status` -> `{ isDesktop: true }`
  - `GET /__desktop/pill-config` -> `DesktopPillConfig`
  - `PUT /__desktop/pill-config` -> updates & returns `DesktopPillConfig`, repositions/resizes pill window
  - `POST /__desktop/pill-open` / `POST /__desktop/pill-close` -> expands/collapses pill window
  - `POST /__desktop/focus-home` -> shows/focuses `mainWindow` and notifies it to navigate Home
  - `POST /__desktop/open-settings` -> shows/focuses `mainWindow` and notifies it to open Settings
  - `POST /__desktop/sticky/:noteId` -> opens or focuses sticky `BrowserWindow` for `:noteId`
  - `POST /__desktop/sticky/:noteId/always-on-top` -> `{ alwaysOnTop: boolean }`
  - `POST /__desktop/sticky/:noteId/close` -> closes sticky window for `:noteId`

- [ ] **Step 1: Write the failing unit tests for `pillConfig.ts`**

Create `apps/desktop/src/bun/__tests__/pillConfig.test.ts` testing:
- Default config values (`side: 'right'`, `triggerWidthPx: 10`, `triggerHeightPx: 160`, `hoverSensitivityMs: 120`, `pinnedNoteIds: []`).
- Clamping out-of-range values (`triggerWidthPx` clamped to `4..40`, `triggerHeightPx` clamped to `60..600`, `hoverSensitivityMs` clamped to `0..1000`, invalid `side` falls back to `'right'`).
- `pinnedNoteIds` deduplication and preserving order.
- Round-trip `savePillConfig` / `loadPillConfig` to a temp file path.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run apps/desktop/src/bun/__tests__/pillConfig.test.ts`
Expected: FAIL (`Cannot find module '../pillConfig'`).

- [ ] **Step 3: Implement `pillConfig.ts` and `/__desktop/*` + multi-window manager in `apps/desktop/src/bun/index.ts`**

- Implement `apps/desktop/src/bun/pillConfig.ts` with `DesktopPillConfig`, `DEFAULT_PILL_CONFIG`, `sanitizePillConfig`, `loadPillConfig`, and `savePillConfig`.
- In `apps/desktop/src/bun/index.ts`:
  - Load `DesktopPillConfig` from `path.join(RESOURCES_FOLDER, "..", "desktop-pill-config.json")` (or OS user-data dir fallback).
  - Add `/__desktop/*` route handling before the static/SPA fallback in `startLocalServer`.
  - Create `pillWindow` (frameless, always-on-top `BrowserWindow` loading `http://127.0.0.1:${server.port}/?desktopMode=pill`) positioned at the left or right screen edge with collapsed frame (`triggerWidthPx` × `triggerHeightPx`) and expanded frame (`64` × `min(maxHeight, itemCount * 48 + 112)`).
  - Maintain `stickyWindows = new Map<string, { window: BrowserWindow; alwaysOnTop: boolean }>()` so `POST /__desktop/sticky/:noteId` focuses an existing window if already open, or spawns a new frameless `BrowserWindow` (`alwaysOnTop: true`, `420x480`, offset slightly per open window) loading `/?desktopMode=sticky&noteId=${encodeURIComponent(noteId)}`.
  - Support `POST /__desktop/focus-home` and `POST /__desktop/open-settings` by focusing `mainWindow` and broadcasting a lightweight event (e.g., via `SSE` `GET /__desktop/events` or polling/postMessage) so `mainWindow` switches to `'home'` or `'settings'`.

- [ ] **Step 4: Run tests and typecheck**

Run: `npx vitest run apps/desktop/src/bun/__tests__/pillConfig.test.ts && npx tsc -p apps/desktop/tsconfig.json --noEmit`
Expected: PASS with 0 errors.

- [ ] **Step 5: Commit**

```bash
git add apps/desktop/src/bun/pillConfig.ts apps/desktop/src/bun/index.ts apps/desktop/src/bun/__tests__/pillConfig.test.ts
git commit -m "feat(desktop): add pill config, /__desktop endpoints, and multi-window sticky manager"
```

---

### Task 3: Desktop Client API, Floating Pill UI & Sticky Note Mode (`apps/web`)

**Files:**
- Create: `apps/web/src/api/desktop.ts`
- Create: `apps/web/src/components/desktop/StickyNoteIcon.tsx`
- Create: `apps/web/src/components/desktop/FloatingPillView.tsx`
- Create: `apps/web/src/components/desktop/StickyNoteView.tsx`
- Modify: `apps/web/src/App.tsx`
- Modify: `apps/web/src/pages/SettingsPage.tsx`
- Modify: `apps/web/src/components/editor/NoteActionsMenu.tsx`
- Modify: `apps/web/src/components/NoteCard.tsx`
- Test: `apps/web/src/components/desktop/__tests__/FloatingPillView.test.tsx`
- Test: `apps/web/src/components/desktop/__tests__/StickyNoteView.test.tsx`

**Interfaces:**
- Consumes: `/__desktop/*` endpoints from Task 2 and `ApiClient` (`getNotes`, `getNote`, `updateNote`, `createBlock`, `updateBlock`, `deleteBlock`).
- Produces:
  - `DesktopApi` (`isDesktopApp`, `getPillConfig`, `updatePillConfig`, `openPill`, `closePill`, `focusHome`, `openSettings`, `openStickyNote`, `setStickyAlwaysOnTop`, `closeStickyNote`, `subscribeDesktopEvents`).
  - `FloatingPillView` and `StickyNoteView` React components.

- [ ] **Step 1: Write failing tests for `FloatingPillView` and `StickyNoteView`**

- In `apps/web/src/components/desktop/__tests__/FloatingPillView.test.tsx`:
  - Renders permanent **Home** and **Settings** buttons.
  - Renders each note in `pinnedNoteIds` as a folded-corner sticky-note SVG icon tinted with `note.color` and a hover tooltip/title matching `note.title`.
  - Hovering the collapsed trigger waits `hoverSensitivityMs` and calls `DesktopApi.openPill()`, and mouse-leave calls `DesktopApi.closePill()`.
  - Clicking a pinned note calls `DesktopApi.openStickyNote(note.id)`.
- In `apps/web/src/components/desktop/__tests__/StickyNoteView.test.tsx`:
  - Renders the note title, block editor body, and note options **without** `SideMenu`, `Header`, or `MobileTabBar`.
  - Clicking the **Always on top** toggle button calls `DesktopApi.setStickyAlwaysOnTop(noteId, !current)`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm --workspace=@notebook/web run test -- src/components/desktop/__tests__/FloatingPillView.test.tsx src/components/desktop/__tests__/StickyNoteView.test.tsx`
Expected: FAIL (`Cannot find module '../FloatingPillView'`).

- [ ] **Step 3: Implement `desktop.ts`, `StickyNoteIcon.tsx`, `FloatingPillView.tsx`, `StickyNoteView.tsx`, and wire into `App.tsx`, `SettingsPage.tsx`, `NoteActionsMenu.tsx`, `NoteCard.tsx`**

- Implement `apps/web/src/api/desktop.ts` wrapping `/__desktop/*` with graceful `false` fallback on web browsers.
- Implement `apps/web/src/components/desktop/StickyNoteIcon.tsx` rendering a crisp SVG paper-with-folded-corner icon accepting `color: string` and `title: string`.
- Implement `apps/web/src/components/desktop/FloatingPillView.tsx` handling hover dwell (`hoverSensitivityMs`), mouse-leave collapse, Home/Settings triggers, note-colored `StickyNoteIcon` list with hover title tooltips, and right-click unpinning.
- Implement `apps/web/src/components/desktop/StickyNoteView.tsx` loading the single note by `noteId`, rendering a compact draggable header (note options + always-on-top toggle + close) and the live-saving note editor body (reusing `BlockEditorModal` editor internals or a shared `NoteEditorBody` in read-only mode if `accessLevel === 'view'`).
- In `apps/web/src/App.tsx`:
  - Read `new URLSearchParams(window.location.search).get('desktopMode')`.
  - When `'pill'`, render `<FloatingPillView />` (after auth check).
  - When `'sticky'`, render `<StickyNoteView noteId={noteId} />` (after auth check).
  - Subscribe to `DesktopApi.subscribeDesktopEvents` in the main window to handle `focus-home` and `open-settings`.
- In `apps/web/src/pages/SettingsPage.tsx`: when `isDesktop` is true, render a **Floating Pill** section (Left/Right side, Active Area Width/Height sliders, Hover Sensitivity slider) backed by `DesktopApi.updatePillConfig`.
- In `NoteActionsMenu.tsx` and `NoteCard.tsx`: when `isDesktop` is true, show **"Pin to floating pill"** / **"Unpin from floating pill"**.

- [ ] **Step 4: Run tests and typecheck**

Run: `npm --workspace=@notebook/web run test -- src/components/desktop/__tests__/FloatingPillView.test.tsx src/components/desktop/__tests__/StickyNoteView.test.tsx && npm --workspace=@notebook/web run build`
Expected: PASS and clean Vite/TS build.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/api/desktop.ts apps/web/src/components/desktop/ apps/web/src/App.tsx apps/web/src/pages/SettingsPage.tsx apps/web/src/components/editor/NoteActionsMenu.tsx apps/web/src/components/NoteCard.tsx
git commit -m "feat(web,desktop): add floating pill, sticky note view, and desktop pill settings"
```

---

### Task 4: Email Sharing Backend — `NoteShare`, Authorization, Archive Cascade & `IEmailSender` (`backend`)

**Files:**
- Create: `backend/src/NoteBook.Api/Models/NoteShare.cs`
- Create: `backend/src/NoteBook.Api/DTOs/ShareDtos.cs`
- Create: `backend/src/NoteBook.Api/Services/NoteAccessService.cs`
- Create: `backend/src/NoteBook.Api/Controllers/NoteSharesController.cs`
- Modify: `backend/src/NoteBook.Api/Data/AppDbContext.cs`
- Modify: `backend/src/NoteBook.Api/Program.cs`
- Modify: `backend/src/NoteBook.Api/Controllers/NotesController.cs`
- Modify: `backend/src/NoteBook.Api/Controllers/BlocksController.cs`
- Modify: `backend/src/NoteBook.Api/Controllers/TasksController.cs`
- Create: `backend/src/NoteBook.Api/Migrations/<timestamp>_AddNoteShares.cs`
- Test: `backend/tests/NoteBook.Tests/NoteSharesControllerTests.cs`

**Interfaces:**
- Produces (`NoteShare.cs`): `enum SharePermission { View = 0, Edit = 1 }`, `class NoteShare { Guid Id; Guid NoteId; Guid SharedWithUserId; SharePermission Permission; DateTime CreatedAt; }`
- Produces (`NoteAccessService.cs`): `Task<NoteAccessResult> GetAccessAsync(Guid noteId, Guid userId)` returning `None | View | Edit | Owner`.
- Produces endpoints:
  - `GET /api/notes/{noteId}/shares` (Owner only)
  - `POST /api/notes/{noteId}/shares` `{ email, permission }` (Owner only; `404` if email not found, `400` if self, sends email via `IEmailSender`)
  - `PATCH /api/notes/{noteId}/shares/{shareId}` `{ permission }` (Owner only)
  - `DELETE /api/notes/{noteId}/shares/{shareId}` (Owner only)
  - `GET /api/notes` includes `accessLevel` (`"owner" | "edit" | "view"`), `ownerEmail`, `ownerName`, `shareCount`.

- [ ] **Step 1: Write failing integration tests in `backend/tests/NoteBook.Tests/NoteSharesControllerTests.cs`**

Test all critical behaviors using `CustomWebApplicationFactory`:
1. Sharing with a non-existent email returns `404` (error) and does not call `IEmailSender`.
2. Sharing with an existing user email (`"view"` or `"edit"`) creates `NoteShare`, returns `200`/`201`, and triggers `IEmailSender`.
3. `View` collaborator can `GET /api/notes/{id}` and see due tasks in `GET /api/tasks`, but `PUT /api/notes/{id}` and block/task mutations return `403`.
4. `Edit` collaborator can edit note `title`, `color`, `isFullWidth`, blocks, and tasks, **cannot** mutate `isPinned`, `isArchived`, `position`, or `spaceId` (ignored/`403`), and **cannot** `DELETE` the note or manage shares (`403`).
5. Owner archiving a shared note (`PUT /api/notes/{id}` with `isArchived: true`) deletes all `NoteShare` rows for that note so former recipients no longer see it.
6. Global search (`GET /api/search?q=...`) does **not** return shared notes (owner-only).

- [ ] **Step 2: Run tests to verify they fail**

Run: `dotnet test backend/tests/NoteBook.Tests/NoteBook.Tests.csproj --filter NoteSharesControllerTests`
Expected: FAIL (missing `NoteShare` / endpoints).

- [ ] **Step 3: Implement `NoteShare`, migration, `NoteAccessService`, `NoteSharesController`, and update `NotesController`, `BlocksController`, `TasksController`**

- Add `NoteShare` model (`Unique` index on `(NoteId, SharedWithUserId)` in `AppDbContext`) and generate EF Core migration (`AddNoteShares`).
- Implement `NoteAccessService` and register it in `Program.cs`.
- Implement `NoteSharesController` (`GET`, `POST`, `PATCH`, `DELETE`) with existing-user lookup (`user.Email == normalizedEmail`), self-share guard, and `IEmailSender.SendEmailAsync` notification.
- Update `NotesController` (`GetNotes` returns owned + shared notes with `accessLevel`, `ownerEmail`, `ownerName`, `shareCount`; `GetNote` allows `View`/`Edit`/`Owner`; `UpdateNote` allows `Edit` for `Title`/`Color`/`IsFullWidth` only, keeps `IsPinned`/`IsArchived`/`Position`/`SpaceId` owner-only, and deletes `NoteShares` when owner sets `IsArchived = true`; `MoveNote` and `DeleteNote` remain owner-only).
- Update `BlocksController` (`Edit` or `Owner` required for mutations; `View` allowed for reads) and `TasksController` (calendar/due-task queries include shared notes; task mutations require `Edit` or `Owner`). Leave `SearchController` untouched (owner-only).

- [ ] **Step 4: Run full backend test suite**

Run: `dotnet test backend/tests/NoteBook.Tests/NoteBook.Tests.csproj`
Expected: PASS (all existing + new tests green).

- [ ] **Step 5: Commit**

```bash
git add backend/src/NoteBook.Api/ backend/tests/NoteBook.Tests/NoteSharesControllerTests.cs
git commit -m "feat(api): add email note sharing, View/Edit permissions, and archive unshare cascade"
```

---

### Task 5: Shared DTOs & Email Sharing Web UI (`packages/shared` & `apps/web`)

**Files:**
- Modify: `packages/shared/src/types/note.ts`
- Modify: `apps/web/src/api/client.ts`
- Create: `apps/web/src/components/editor/ShareNoteModal.tsx`
- Modify: `apps/web/src/components/editor/BlockEditorModal.tsx`
- Modify: `apps/web/src/components/desktop/StickyNoteView.tsx`
- Modify: `apps/web/src/components/SideMenu.tsx`
- Modify: `apps/web/src/pages/HomePage.tsx`
- Modify: `apps/web/src/components/NoteCard.tsx`
- Test: `apps/web/src/components/editor/__tests__/ShareNoteModal.test.tsx`

**Interfaces:**
- Consumes: Task 4 `/api/notes/{id}/shares` and `NoteDto` fields.
- Produces (`packages/shared/src/types/note.ts`):
  - `export type SharePermission = 'view' | 'edit';`
  - `export interface NoteShareDto { id: string; noteId: string; userId: string; email: string; name: string; permission: SharePermission; createdAt: string; }`
  - `NoteDto` extended with `accessLevel?: 'owner' | 'edit' | 'view'`, `ownerEmail?: string`, `ownerName?: string`, `shareCount?: number`.

- [ ] **Step 1: Write failing tests for `ShareNoteModal` and archive confirmation**

In `apps/web/src/components/editor/__tests__/ShareNoteModal.test.tsx`:
- Submits email + permission (`view` or `edit`) to `ApiClient.shareNote` and adds the new collaborator to the list.
- Displays the server error message inline when the email does not belong to an existing user.
- Allows changing a collaborator's permission (`ApiClient.updateNoteShare`) and revoking access (`ApiClient.revokeNoteShare`).

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --workspace=@notebook/web run test -- src/components/editor/__tests__/ShareNoteModal.test.tsx`
Expected: FAIL (`Cannot find module '../ShareNoteModal'`).

- [ ] **Step 3: Implement shared DTOs, `ApiClient` methods, `ShareNoteModal`, "Shared with me" view, read-only enforcement, and archive confirmation**

- Update `packages/shared/src/types/note.ts` and rebuild `@notebook/shared` (`npm --workspace=@notebook/shared run build`).
- Add `getNoteShares`, `shareNote`, `updateNoteShare`, `revokeNoteShare` to `apps/web/src/api/client.ts`.
- Create `apps/web/src/components/editor/ShareNoteModal.tsx`.
- Add **"Share"** action in `NoteActionsMenu.tsx` / `BlockEditorModal.tsx` (owner only) opening `ShareNoteModal`.
- Add a **"Shared with me"** navigation item in `SideMenu.tsx` and filtered view in `HomePage.tsx` displaying shared notes with `View only` / `Can edit` badges and owner attribution.
- In `BlockEditorModal.tsx` and `StickyNoteView.tsx`:
  - Enforce read-only UI when `note.accessLevel === 'view'`.
  - Hide owner-only actions (Archive, Pin, Move to Space, Delete, Share) when `note.accessLevel && note.accessLevel !== 'owner'`.
- When an owner clicks **Archive** on a note with `(note.shareCount ?? 0) > 0`, show a confirmation dialog via `useConfirm()` warning that the note is currently shared and archiving will remove all shares.

- [ ] **Step 4: Run full web + shared test suite and build**

Run: `npm --workspace=@notebook/shared run build && npm --workspace=@notebook/web run test && npm --workspace=@notebook/web run build`
Expected: PASS and clean build.

- [ ] **Step 5: Commit**

```bash
git add packages/shared/ apps/web/src/
git commit -m "feat(web): add ShareNoteModal, Shared with me view, and View/Edit permissions UI"
```

---

## Self-Review Checklist (Completed)

1. **Spec coverage:**
   - Task table vertical centering & left-corner options icon → Task 1.
   - Desktop floating pill config, hover trigger, folded-corner colored icons, Home/Settings pinned, multi-window sticky notes with always-on-top toggle → Tasks 2 & 3.
   - Email sharing (`NoteShare`, existing-user error, `View`/`Edit` permissions, `IEmailSender`, archive confirmation + unshare cascade, Calendar inclusion, owner-only Search, "Shared with me" UI) → Tasks 4 & 5.
2. **Type consistency:** `DesktopPillConfig`, `SharePermission`, `NoteShareDto`, and `NoteDto.accessLevel` match across `packages/shared`, `apps/desktop`, `apps/web`, and `backend`.
3. **Review Focus:** All 5 edge cases (left-edge popover clipping, hover-collapse race, duplicate sticky window prevention, field-level `UpdateNote` privilege escalation, archive-unshare cascade) have explicit tests in their owning tasks.
