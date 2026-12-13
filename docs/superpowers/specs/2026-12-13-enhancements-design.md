# NoteBook Enhancements Design: Table Polish, Desktop Floating Pill & Sticky Notes, and Email Sharing

**Date:** 2026-12-13  
**Status:** Ready for user approval

---

## 1. Intent & Why

Three sets of enhancements to make NoteBook faster to scan, always reachable on desktop, and collaborative across users:

1. **Table & Task Table Polish:** Vertically center text inside task table cells so it aligns with checkboxes and due dates, and move the table options icon (`SlidersHorizontal`) from the top-right to the top-left corner in both regular tables and task tables.
2. **Desktop Floating Pill & Sticky Notes (Desktop Only):** Give desktop users an always-on-top screen-edge pill (left or right) that opens on hover, holds a dedicated list of pinned notes as color-matched folded-corner sticky-note icons (plus permanent Home and Settings icons), and opens any pinned note in its own stripped-down, live-editing sticky-note window with an always-on-top toggle.
3. **Share Notes by Email:** Let note owners share live notes with other existing NoteBook users by email with **View only** or **Can edit** permissions, receive email notifications, and manage or revoke access.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Table polish:** Consistent vertical alignment in `TaskTableBlock` cells and top-left placement of table options in `TableBlock` and `TaskTableBlock`.
- **Desktop floating pill:** Always-on-top edge trigger on left or right screen edge; user-configurable active trigger area size, hover sensitivity, and screen side in App Settings; dedicated pill pin list separate from `Note.IsPinned`; classic folded-corner sticky-note icons colored to match each note's color with hover title tooltips; permanent Home and Settings icons.
- **Sticky note windows:** Multiple simultaneous sticky-note windows; stripped-down UI (note body + note options only, no app bars/menus/sidebar); full live editing & saving; per-window always-on-top toggle.
- **Email sharing:** Validate recipient email against existing `User` accounts (return an error if not found); support `View` and `Edit` permissions; notify recipient via existing `IEmailSender` (`SmtpEmailSender`); allow owner to list, update permission, and revoke shares; surface shared notes to recipients in a "Shared with me" view.

### Non-Goals
- Real-time character-by-character CRDT/SignalR co-editing (saves remain standard REST saves).
- Sharing with unregistered users via invite-on-signup (explicitly out of scope: non-existent emails return an error).
- Floating pill / multi-window sticky notes on web or mobile (desktop Electrobun app only).

### Anti-Goals
- Do not reuse `Note.IsPinned` for the floating pill's pin list; pinning a note in the main workspace must not automatically clutter the desktop pill, and vice versa.
- Do not render the full application header, sidebar, or navigation chrome inside sticky-note windows.
- Do not allow `View`-only shared users to mutate note title, color, blocks, or shares, and do not allow `Edit` shared users to delete the note, manage sharing, or mutate owner-only organization fields (`IsPinned`, `IsArchived`, `Position`, `SpaceId`).

---

## 3. Constraints

- **Monorepo structure:**
  - `packages/shared`: TypeScript DTOs and validators shared by `apps/web` and `apps/desktop`.
  - `apps/web`: React + TypeScript + Tailwind CSS frontend (`App.tsx` uses client-side state/routing, `ApiClient` talks to `/api/*`).
  - `apps/desktop`: Electrobun (`2.0.7`) app bundling `apps/web` (`web-dist`) and serving it from a local `Bun.serve` server on `127.0.0.1` while proxying `/api/*` and `/uploads/*` to `UPSTREAM_URL`.
  - `backend/src/NoteBook.Api`: .NET 8 Web API with Entity Framework Core (PostgreSQL / Npgsql) and `IEmailSender` (`SmtpEmailSender`).
- **Desktop runtime:** Electrobun `BrowserWindow` manages OS windows in `apps/desktop/src/bun/index.ts`. All desktop-only windowing, always-on-top flags, and screen-edge positioning must be driven by the Bun main process.
- **Auth & ownership today:** `NotesController` and `BlocksController` currently filter strictly by `n.UserId == userId`.

---

## 4. Approaches Considered & Chosen

### Part 1: Table & Task Table Polish
Single straightforward approach: update `TaskTableBlock.tsx` cell alignment (`align-top` → `align-middle` and vertical centering on the editable wrapper) and move the `SlidersHorizontal` options button from the last header cell's top-right (`right-1 top-1`) to the first header cell's top-left (`left-1 top-1`) in both `TableBlock.tsx` and `TaskTableBlock.tsx`.

### Part 2: Desktop Floating Pill & Sticky Notes
- **Chosen — Approach A: Native multi-window Electrobun + local Bun state endpoints**
  - Spawn a dedicated frameless, always-on-top `BrowserWindow` for the edge pill/trigger and separate frameless `BrowserWindow` instances for each open sticky note, all loading routes from the local `Bun.serve` server (e.g., `/?mode=pill` and `/?mode=sticky&noteId=<id>`).
  - Persist pill config (side, active area size, sensitivity, pinned note IDs/metadata) in a local desktop config file managed by `apps/desktop/src/bun/index.ts` and exposed via local `/__desktop/*` endpoints on `127.0.0.1` so the main window, pill window, and sticky windows share state immediately.
  - *Why:* True OS-level always-on-top behavior even when the main NoteBook window is minimized, and genuine independent sticky-note windows.
- **Rejected — Approach B: Single full-screen transparent overlay window**
  - Brittle click-through behavior across OSes and no independent OS windows for multiple sticky notes.

### Part 3: Share Notes by Email
- **Chosen — Approach A: `NoteShare` entity + REST authorization + `IEmailSender`**
  - Add a `NoteShare` table (`NoteId`, `SharedWithUserId`, `Permission`, `CreatedAt`), generalize note/block authorization via a shared access helper, add `/api/notes/{id}/shares` endpoints, send email notifications via `IEmailSender`, and add a Share modal + "Shared with me" view in `apps/web`.
  - *Why:* Cleanly extends the existing EF Core + REST architecture with minimal complexity; real-time SignalR can be layered on later if needed.
- **Rejected — Approach B: `NoteShare` + SignalR real-time hub**
  - Disproportionate complexity for current requirements.

---

## 5. Detailed Design

### 5.1 Table & Task Table Polish (`apps/web`)
1. **Task table vertical centering (`apps/web/src/components/editor/blocks/TaskTableBlock.tsx`):**
   - Change text cell `<td>` from `align-top` to `align-middle`.
   - Ensure `TableCell` inside task table cells centers its text vertically within the row height (matching the checkbox and due-date cells).
2. **Table options icon placement (`TableBlock.tsx` and `TaskTableBlock.tsx`):**
   - Move the `SlidersHorizontal` ("Table options") trigger container from the rightmost header `<th>` (`right-1 top-1`) to the leftmost header `<th>` (`left-1 top-1`).
   - Update `getRelativeAnchor` / menu positioning if needed so the options popover opens cleanly without clipping on the left edge.

### 5.2 Desktop Floating Pill & Sticky Notes (`apps/desktop` & `apps/web`)

#### Desktop Main Process (`apps/desktop/src/bun/index.ts`)
1. **Local Desktop State & `/__desktop/*` HTTP API (served on `127.0.0.1` alongside `web-dist`):**
   - Persist desktop pill state in the user's app data directory (e.g., `desktop-pill-config.json`):
     - `enabled: boolean` (default `true`)
     - `side: 'left' | 'right'` (default `'right'`)
     - `triggerWidthPx: number` (resizable active area width, e.g., `6`–`32` px)
     - `triggerHeightPx: number` (resizable active area height, e.g., `80`–`400` px)
     - `hoverSensitivityMs: number` (hover dwell delay before opening, e.g., `0`–`600` ms)
     - `pinnedNoteIds: string[]` (ordered list of note IDs pinned to the pill, independent of `Note.IsPinned`)
   - Local endpoints (only registered in `apps/desktop`'s `Bun.serve` handler, never proxied upstream):
     - `GET /__desktop/status` → `{ isDesktop: true }`
     - `GET /__desktop/pill-config` / `PUT /__desktop/pill-config` → read/update side, trigger dimensions, sensitivity, and `pinnedNoteIds` (and reposition/resize the pill window immediately on update).
     - `POST /__desktop/pill-open` / `POST /__desktop/pill-close` → expand pill window from the thin edge trigger to the full pill width/height on hover, and collapse back to the configured active trigger area on mouse-leave.
     - `POST /__desktop/focus-home` → show/focus `mainWindow` and navigate/reset to Home.
     - `POST /__desktop/open-settings` → show/focus `mainWindow` and open `SettingsPage`.
     - `POST /__desktop/sticky/:noteId` → open (or focus if already open) a sticky-note `BrowserWindow` for `:noteId`.
     - `POST /__desktop/sticky/:noteId/always-on-top` → toggle `alwaysOnTop` on that sticky window (`{ alwaysOnTop: boolean }`).
     - `POST /__desktop/sticky/:noteId/close` → close that sticky window.
2. **Pill `BrowserWindow`:**
   - Frameless, always-on-top `BrowserWindow` docked vertically centered (or at configured edge) on `side` (`left` or `right`).
   - Collapsed state: sized to `triggerWidthPx` × `triggerHeightPx` at the screen edge so it doesn't block normal desktop clicks.
   - Expanded state (after `hoverSensitivityMs` dwell): resizes smoothly to show the pill UI (`~56px` wide, height fitted to contents).
   - Loads `http://127.0.0.1:${server.port}/?desktopMode=pill`.
3. **Sticky Note `BrowserWindow`s:**
   - Tracked in a `Map<string, BrowserWindow>` keyed by `noteId` so multiple sticky notes can be open simultaneously and clicking an already-open note focuses it.
   - Frameless window (default size e.g. `420x480`, user-resizable/movable) with `alwaysOnTop` toggleable per window (default `true` when opened from the pill, toggleable on/off via a pin/always-on-top button in the sticky note header).
   - Loads `http://127.0.0.1:${server.port}/?desktopMode=sticky&noteId=${noteId}`.
   - When `mainWindow` closes, decide lifecycle cleanly (either closing `mainWindow` exits app as today, or closing `mainWindow` minimizes/hides if desired — keep `exitOnLastWindowClosed: true` or explicit quit so the user isn't stranded).

#### Web UI (`apps/web`)
1. **Desktop Detection & Client Helper (`apps/web/src/api/desktop.ts`):**
   - Detect desktop mode via `GET /__desktop/status` (cached) and URL query param `desktopMode` (`pill` | `sticky`). Web browsers never see desktop-only UI.
2. **Floating Pill View (`?desktopMode=pill`):**
   - Compact vertical pill showing:
     - **Home icon** (always pinned) → calls `POST /__desktop/focus-home`.
     - **Pinned note icons** → fetched from `ApiClient.getNotes()` filtered/ordered by `pinnedNoteIds`. Each note renders as a **classic folded-corner paper (sticky-note) icon** tinted to match `note.color`, with the note's title shown in a tooltip on hover. Clicking opens/focuses the sticky note (`POST /__desktop/sticky/:noteId`). Right-clicking (or small unpin action) removes it from `pinnedNoteIds`.
     - **Settings icon** (always pinned) → calls `POST /__desktop/open-settings`.
   - Handles hover dwell (`hoverSensitivityMs`) to trigger `pill-open` and mouse-leave to trigger `pill-close`.
3. **Sticky Note View (`?desktopMode=sticky&noteId=...`):**
   - Renders only the note editor body + note options (title, blocks/rich editing, color/note options, and an **Always on top** toggle button + close/drag handle) without `SideMenu`, `Header`, `MobileTabBar`, or workspace navigation.
   - Uses the same `ApiClient` & editor components so edits save live to the backend just like the main app.
4. **Main App Integration (`apps/web`):**
   - In note card / editor options (when running on desktop), add **"Pin to floating pill" / "Unpin from floating pill"** toggling the note ID in `/__desktop/pill-config`.
   - In `SettingsPage.tsx` (when running on desktop), add a **Floating Pill** settings section:
     - Screen side (`Left` / `Right`)
     - Active hover area size (width & height sliders/inputs)
     - Hover sensitivity (delay slider/input)

### 5.3 Share Notes by Email (`backend`, `packages/shared`, `apps/web`)

#### Backend (`backend/src/NoteBook.Api`)
1. **Data Model & Migration:**
   - Add `NoteShare` model:
     - `Id` (`Guid`)
     - `NoteId` (`Guid`, FK → `Note`, cascade delete)
     - `SharedWithUserId` (`Guid`, FK → `User`, cascade delete)
     - `Permission` (`enum SharePermission { View = 0, Edit = 1 }`)
     - `CreatedAt` (`DateTime`)
   - Unique index on `(NoteId, SharedWithUserId)` so a note isn't shared twice with the same user.
   - Add `DbSet<NoteShare> NoteShares` to `AppDbContext`.
2. **Authorization & Field-Level Rules:**
   - Centralize note access checks:
     - **Owner:** `note.UserId == currentUserId` → full access (view, edit, archive, delete, pin, move space, manage shares).
     - **Shared Edit:** `NoteShare` exists with `Permission == Edit` → can view and edit note **title, color, `IsFullWidth`, and blocks/tasks**; cannot delete note, manage shares, or change owner-only fields (`IsPinned`, `IsArchived`, `Position`, `SpaceId`—ignored or `403` on `UpdateNote`/`MoveNote`, and hidden in the UI).
     - **Shared View:** `NoteShare` exists with `Permission == View` → read-only (`GET` allowed, all mutations return `403 Forbidden`).
   - **Archiving a shared note (owner):** When an owner archives a note that has active `NoteShare` records, the UI prompts for confirmation notifying them that the note is shared and archiving will remove all shares. On confirmation (backend `UpdateNote` when `IsArchived` transitions to `true`), delete all `NoteShare` rows for that note.
   - Update `NotesController` (`GetNotes`, `GetNote`, `UpdateNote`, `GetBacklinks`, etc.), `BlocksController` (`CreateBlock`, `UpdateBlock`, `DeleteBlock`, `ReorderBlocks`), and `TasksController` (calendar/due-task queries include shared notes, and task mutations require `Owner` or `Edit` permission). `SearchController` remains strictly owner-only.
   - `GetNotes` returns owned notes plus a flag/collection (or separate `GET /api/notes/shared` endpoint) indicating shared notes and their `permission` (`"owner" | "edit" | "view"`).
3. **Share Endpoints (`NotesController` or `SharesController`):**
   - `GET /api/notes/{id}/shares` (owner only) → list current shares (`id`, `userId`, `email`, `name`, `permission`, `createdAt`).
   - `POST /api/notes/{id}/shares` (owner only) → body `{ email, permission: "view" | "edit" }`:
     - Look up `User` by normalized email (`email.Trim().ToLowerInvariant()`).
     - If not found → return `404` / `400` with clear message (e.g., `"No user found with that email address."`).
     - If sharing with self → return `400`.
     - Create (or update if already shared) `NoteShare`, save, and send an email notification via `IEmailSender` with the sharer's name/email, note title, and permission level.
   - `PATCH /api/notes/{id}/shares/{shareId}` (owner only) → update `permission` (`"view" | "edit"`).
   - `DELETE /api/notes/{id}/shares/{shareId}` (owner only) → revoke access.

#### Shared Types & Web UI (`packages/shared` & `apps/web`)
1. **Shared DTOs (`packages/shared`):**
   - `SharePermission = 'view' | 'edit'`
   - `NoteShareDto` (`id`, `noteId`, `userId`, `email`, `name`, `permission`, `createdAt`)
   - Extend `NoteDto` with optional `accessLevel?: 'owner' | 'edit' | 'view'` and `ownerEmail?: string` / `ownerName?: string`.
2. **Share Modal & "Shared with me" UI (`apps/web`):**
   - Add a **Share** action in the note options menu (visible to the owner) opening a Share modal:
     - Email input + `View only` / `Can edit` selector + Share button.
     - Inline error display when email is not an existing user.
     - List of current shared users with permission dropdown and Revoke button.
   - Add a **"Shared with me"** view/filter in `SideMenu` / `HomePage` showing shared notes with a badge (`View only` or `Can edit`).
   - In `BlockEditorModal` (and sticky note view), enforce read-only mode when `accessLevel === 'view'` (disable block editing, title editing, and destructive options), and hide owner-only actions (Archive, Pin, Move to Space, Delete, Share) for non-owners (`accessLevel !== 'owner'`).
  - When an owner clicks **Archive** on a note with active shares, show a confirmation dialog noting that the note is shared and archiving will unshare it with all recipients.

---

## 6. Left to the Builder

- Exact Tailwind classes, icon SVGs (folded-corner sticky-note icon), tooltip styling, and animation timing for the floating pill.
- Electrobun `BrowserWindow` platform-specific flags (e.g., `titleBarStyle`, transparent background, `setAlwaysOnTop` / `setPosition` / `setSize` APIs in `electrobun` 2.0.7) and screen-bounds clamping.
- EF Core migration generation and HTML email template formatting for `IEmailSender`.
- Unit and component tests for table alignment/options placement, desktop pill config endpoints, and backend share authorization/validation.
