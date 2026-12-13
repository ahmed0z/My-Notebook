# Edge-Drop Dynamic Island Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the desktop floating menu into a flicker-free, Edge-Drop-style macOS Dynamic Island using a fixed-size transparent `BrowserWindow`, native Windows `GetCursorPos` + `WS_EX_TRANSPARENT` toggling, and GPU-composited spring morphing with dock-style cursor magnification.

**Architecture:** `apps/desktop` keeps `pillWindow` permanently at its expanded `240px` footprint (never resizing on hover), toggles `WS_EX_TRANSPARENT` when idle, and runs a `32ms` `GetCursorPos` loop in Bun (`user32.dll`) against `pillGeometry.ts` hit-test helpers to broadcast `{ type: "pill-state", expanded }` via SSE. `apps/web`'s `FloatingPillView.tsx` renders an obsidian Dynamic Island (`#0a0b0f`) with a compact **Home + Settings** top row, color-matched folded-corner `StickyNoteIcon` + small 1-line title rows, and smooth cursor-hover magnification.

**Tech Stack:** TypeScript, React 18, Tailwind CSS, Vitest, Electrobun 2.0.7 (Bun + `bun:ffi` `user32.dll`).

**Spec:** `docs/superpowers/specs/2026-12-13-edge-drop-dynamic-island-design.md`

## Global Constraints

- Never call `pillWindow.setFrame()` during hover open/collapse (only on startup or when `Settings` changes `side`, `pinnedNoteIds`, or `enabled`).
- When collapsed/idle, `pillWindow` must be 100% invisible and click-through (`WS_EX_TRANSPARENT` on Windows; `passthrough: true` on non-Windows) and never steal focus (`activate: false`, `WS_EX_TOOLWINDOW`, `WS_EX_NOACTIVATE`).
- Top row keeps **Home** and **Settings** side-by-side in one compact row; each pinned note shows its color-matched folded-corner `StickyNoteIcon` with its small single-line title beside it and cursor zoom magnification.

## Review Focus

- **DPI scaling mismatch between `GetCursorPos` and `workArea`:** On Windows high-DPI displays, `GetCursorPos` returns physical pixels unless DPI-aware or scaled; Task 1 uses `GetWindowRect(pillWindow.ptr)` (same coordinate space as `GetCursorPos`) for exact trigger & island hit-testing.
- **Premature collapse before CSS exit finishes:** Re-applying `WS_EX_TRANSPARENT` too early doesn't break visual exit, and waiting `160ms` grace on cursor exit before starting the `220ms` exit transition prevents accidental collapses when moving between the edge trigger and the island.
- **Non-Windows fallback:** On non-`win32`, `FloatingPillView` still supports `mouseenter`/`mouseleave` on the edge trigger strip + island without calling `setFrame()`.

---

### Task 1: Fixed-Size `pillWindow`, `pillGeometry.ts` & Native `GetCursorPos` / `WS_EX_TRANSPARENT` (`apps/desktop`)

**Files:**
- Create: `apps/desktop/src/bun/pillGeometry.ts`
- Create: `apps/desktop/src/bun/__tests__/pillGeometry.test.ts`
- Modify: `apps/desktop/src/bun/index.ts`

**Interfaces:**
- Produces (`pillGeometry.ts`):
  - `export interface Rect { x: number; y: number; width: number; height: number }`
  - `export function computeFixedPillWindowFrame(config: DesktopPillConfig, workArea: Rect): Rect` (fixed `width: 240`, docked to `left` or `right` edge)
  - `export function computeEdgeTriggerRect(config: DesktopPillConfig, windowRect: Rect): Rect`
  - `export function computeExpandedIslandRect(config: DesktopPillConfig, windowRect: Rect): Rect`
  - `export function isPointInRect(x: number, y: number, rect: Rect, margin?: number): boolean`
- Produces (SSE event in `apps/desktop/src/bun/index.ts`):
  - `{ type: "pill-state", expanded: boolean }`

- [ ] **Step 1: Write failing unit tests in `apps/desktop/src/bun/__tests__/pillGeometry.test.ts`**

Test `computeFixedPillWindowFrame`, `computeEdgeTriggerRect`, `computeExpandedIslandRect`, and `isPointInRect` for both `side: 'right'` and `side: 'left'`, verifying:
- `computeFixedPillWindowFrame` always returns `width: 240` regardless of expanded state.
- `computeEdgeTriggerRect` places a `triggerWidthPx` × `triggerHeightPx` strip flush against the left or right edge of `windowRect`, vertically centered.
- `computeExpandedIslandRect` covers the `208px` island capsule + `12px` edge inset inside `windowRect`.
- `isPointInRect` respects optional `margin` hysteresis.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run apps/desktop/src/bun/__tests__/pillGeometry.test.ts`
Expected: FAIL (`Cannot find module '../pillGeometry'`).

- [ ] **Step 3: Implement `pillGeometry.ts` and update `apps/desktop/src/bun/index.ts`**

- Implement `apps/desktop/src/bun/pillGeometry.ts`.
- In `apps/desktop/src/bun/index.ts`:
  - Replace `computePillFrame` with `computeFixedPillWindowFrame(pillConfig, getWorkArea())` so `pillWindow` never changes width on hover/collapse.
  - Create `pillWindow` with `transparent: true`, `passthrough: true`, `activate: false`, `titleBarStyle: "hidden"`.
  - Add Windows `user32.dll` helpers: `setWindowClickThrough(hwnd, clickThrough)` (toggling `WS_EX_TRANSPARENT` + `WS_EX_NOACTIVATE` + `WS_EX_TOOLWINDOW`), `getCursorPos()` (`GetCursorPos`), and `getWindowRect(hwnd)` (`GetWindowRect`, falling back to `computeFixedPillWindowFrame` if unavailable).
  - Run a `32ms` native cursor-polling loop on `win32` (when `pillConfig.enabled`):
    - Collapsed: if `isPointInRect(cx, cy, triggerRect)` for `hoverSensitivityMs` dwell, set `pillExpanded = true`, `setWindowClickThrough(pillWindow.ptr, false)`, and `broadcastDesktopEvent({ type: "pill-state", expanded: true })`.
    - Expanded: if cursor leaves `computeExpandedIslandRect` (with `12px` margin) for `160ms`, set `pillExpanded = false`, `broadcastDesktopEvent({ type: "pill-state", expanded: false })`, and after `220ms` call `setWindowClickThrough(pillWindow.ptr, true)`.
  - Clean up the polling interval + timers on `mainWindow.on("close")`.
  - Keep `POST /__desktop/pill-open` and `POST /__desktop/pill-close` updating `pillExpanded`, `setWindowClickThrough`, and broadcasting `pill-state` (for non-`win32` fallback), without ever calling `pillWindow.setFrame()`.

- [ ] **Step 4: Run desktop tests and `tsc`**

Run: `npx vitest run apps/desktop/src/bun/__tests__/pillGeometry.test.ts apps/desktop/src/bun/__tests__/pillConfig.test.ts && npx tsc -p apps/desktop/tsconfig.json --noEmit`
Expected: PASS (0 errors).

---

### Task 2: Rebuild `FloatingPillView.tsx` as Dynamic Island with Cursor Zoom (`apps/web`)

**Files:**
- Modify: `apps/web/src/api/desktop.ts`
- Rewrite: `apps/web/src/components/desktop/FloatingPillView.tsx`
- Modify: `apps/web/src/components/desktop/__tests__/FloatingPillView.test.tsx`

**Interfaces:**
- Consumes: `DesktopEvent` `{ type: 'pill-state'; expanded: boolean }` from Task 1.
- Produces: Rebuilt `FloatingPillView` Dynamic Island component with moderate width (`204px`), 1-row compact **Home + Settings** header, color-matched `StickyNoteIcon` + small 1-line note title rows, and dock-style cursor zoom magnification.

- [ ] **Step 1: Update `FloatingPillView.test.tsx` with Dynamic Island & cursor-zoom tests**

Test:
- Renders collapsed state (`opacity-0 pointer-events-none`) until `pill-state` `{ expanded: true }` SSE (or edge-trigger hover fallback) arrives.
- Renders compact 1-row **Home** and **Settings** buttons.
- Renders each pinned note with its color-matched `StickyNoteIcon` (`fill={note.color}`) AND its small single-line title beside the icon.
- Hovering/moving cursor over a note row applies magnification (`scale` > 1 on hovered item) and resets on mouse leave.
- Clicking a note calls `DesktopApi.openStickyNote(note.id)`; right-clicking unpins with rollback on failure.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --workspace=@notebook/web run test -- src/components/desktop/__tests__/FloatingPillView.test.tsx`
Expected: FAIL (note titles not rendered beside icons / `pill-state` SSE not handled).

- [ ] **Step 3: Update `desktop.ts` and rebuild `FloatingPillView.tsx` from scratch**

- In `apps/web/src/api/desktop.ts`: add `{ type: 'pill-state'; expanded: boolean }` to `DesktopEvent` union.
- In `apps/web/src/components/desktop/FloatingPillView.tsx`:
  - Subscribe to `pill-state` SSE events to drive `expanded` (plus keep edge-trigger `mouseenter`/`mouseleave` fallback for non-`win32` & unit tests, calling `openPill`/`closePill`).
  - Render an invisible edge-trigger strip (`width: config.triggerWidthPx`, `height: config.triggerHeightPx`, `rgba(0,0,0,0.01)`) flush to `side` for non-`win32` fallback.
  - Render the obsidian **Dynamic Island** capsule (`w-[204px]`, `rounded-[26px]`, `bg-[#0a0b0f]/[0.94]`, `backdrop-blur-2xl`, `border border-white/[0.14]`, `shadow-[0_22px_54px_-10px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.16)]`) with pure GPU-composited `transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.32,0.72,0,1)]` (`scale-[0.86] opacity-0` → `scale-100 opacity-100`).
  - Top row: **Home** and **Settings** side-by-side in one compact pill (`bg-white/[0.08] rounded-full p-0.5`, `24x24px` buttons).
  - Notes list: each row renders `<StickyNoteIcon color={note.color} />` + small single-line truncated title (`text-[12px] font-medium text-zinc-100 truncate`), with macOS Dock-style cursor magnification (`scale(1.07)` on hovered index, `scale(1.02)` on `|i - hoveredIndex| === 1`, `scale(1)` otherwise, `transition-transform duration-150 ease-[cubic-bezier(0.32,0.72,0,1)]`).

- [ ] **Step 4: Run full web + desktop tests, build, and `prepare-web`**

Run: `npm --workspace=@notebook/web run test && npm --workspace=@notebook/web run build && npm --workspace=@notebook/desktop run prepare-web && npx tsc -p apps/desktop/tsconfig.json --noEmit`
Expected: PASS (0 errors).
