# Edge Menu & Sticky Note Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Polish the desktop Dynamic Island edge menu (side-by-side Home/Settings icons, no hover scrollbar, right-click Unpin menu, no outer shadow, vertical offset setting + live screen-edge preview) and sticky note windows (Win32 DWM rounded corners with `hiddenInset`, compact title input for full header drag/double-click, and proportional `zoom` content scaling).

**Architecture:** Extend `DesktopPillConfig` and `pillGeometry.ts` with `triggerOffsetYPx` and add a 2-second `pill-preview` SSE flash in `apps/desktop/src/bun/index.ts` whenever edge settings change. Update `FloatingPillView.tsx` for the compact icon bar, hidden scrollbars, right-click Unpin menu, shadowless `.clip`, and preview highlight. Apply `dwmapi.dll` `DwmSetWindowAttribute` rounded corners to `stickyWin`, shrink the sticky title `<input>` in `BlockEditorModal.tsx`, and use proportional CSS `zoom` in `StickyNoteView.tsx`.

**Tech Stack:** TypeScript, React 18, Tailwind CSS, Framer Motion, Vitest, Testing Library, Electrobun (`BrowserWindow`, `bun:ffi`).

**Spec:** [docs/superpowers/specs/2026-12-16-edge-menu-sticky-polish-design.md](../specs/2026-12-16-edge-menu-sticky-polish-design.md)

## Global Constraints
- Keep opened notes in the main app as-is (no `Ctrl + scroll wheel` zoom or modal resize).
- Do not show an `X` unpin button on pinned rows in `FloatingPillView`.
- Do not unpin immediately on right-click; always open a menu with **Unpin**.
- Do not render outer drop shadows on the expanded edge menu (`.clip`).
- Keep `titleBarStyle: "hiddenInset"`, `transparent: true`, and `styleMask: { Borderless: false, Titled: true, Closable: true, Miniaturizable: true, Resizable: true }` on `stickyWin`.
- Clamp `triggerOffsetYPx` to `[-400, 400]` and sticky content scale to `[0.55, 1.85]`.

## Review Focus
- `triggerOffsetYPx` pushing the pill window or trigger rect above `workArea.y` or below `workArea.y + workArea.height` on small monitors -> clamped inside `computeFixedPillWindowFrame` and `computeEdgeTriggerRect`.
- `pill-preview` SSE flashing while the edge drawer is already expanded or firing rapidly as the user drags a slider -> preview timer resets cleanly on each update without collapsing an already-expanded drawer, and keeps `clickThrough = true` when collapsed.
- Right-click context menu in `FloatingPillView` positioned near the bottom/right edge of the drawer or left open when `Escape` / outside click / drawer collapse occurs -> closes on outside `pointerdown`, `Escape`, and `expanded === false`.
- Sticky header title `<input>` with empty or very long title -> `size` clamped between `8` and `28` with `max-w-[55%]` so short titles leave maximum drag space and long titles truncate without hiding header controls.
- `dwmapi.dll` unavailable or non-win32 platform -> `applyWindowsRoundedCorners` safely no-ops outside `win32` and catches FFI errors.

---

### Task 1: Vertical Offset Config, Geometry Clamping & Live Edge Trigger Preview

**Files:**
- Modify: `apps/desktop/src/bun/pillConfig.ts:4-65`
- Modify: `apps/desktop/src/bun/pillGeometry.ts:17-55`
- Modify: `apps/desktop/src/bun/index.ts:550-585,670-685`
- Modify: `apps/web/src/api/desktop.ts:4-25`
- Modify: `apps/web/src/pages/SettingsPage.tsx:535-560`
- Test: `apps/desktop/src/bun/__tests__/pillConfig.test.ts`, `apps/desktop/src/bun/__tests__/pillGeometry.test.ts`

**Interfaces:**
- Produces `DesktopPillConfig.triggerOffsetYPx: number` (default `0`, clamped `[-400, 400]`) in both `pillConfig.ts` and `apps/web/src/api/desktop.ts`.
- Produces `DesktopEvent` variant `{ type: 'pill-preview'; active: boolean }` in `apps/web/src/api/desktop.ts` and `apps/desktop/src/bun/index.ts`.

- [ ] **Step 1: Write failing tests for `triggerOffsetYPx` in `pillConfig.test.ts` and `pillGeometry.test.ts`**

Add tests asserting:
- `sanitizePillConfig({ triggerOffsetYPx: 999 })` clamps to `400`, `sanitizePillConfig({ triggerOffsetYPx: -999 })` clamps to `-400`, and `DEFAULT_PILL_CONFIG.triggerOffsetYPx === 0`.
- `computeFixedPillWindowFrame({ ...config, triggerOffsetYPx: -120 }, workArea)` shifts `y` up by `120px` and clamps to `[workArea.y, workArea.y + workArea.height - height]`.
- `computeEdgeTriggerRect({ ...config, triggerOffsetYPx: 150 }, windowRect)` shifts trigger `y` relative to `windowRect` center (scaled by `getWindowScale(windowRect)`) and clamps within `windowRect`.

- [ ] **Step 2: Run desktop tests to verify they fail**

Run: `npx vitest run apps/desktop/src/bun/__tests__/pillConfig.test.ts apps/desktop/src/bun/__tests__/pillGeometry.test.ts`
Expected: FAIL (`triggerOffsetYPx` undefined / assertions fail).

- [ ] **Step 3: Implement `triggerOffsetYPx` in `pillConfig.ts`, `pillGeometry.ts`, `desktop.ts`, `SettingsPage.tsx`, and `pill-preview` in `index.ts`**

1. In `apps/desktop/src/bun/pillConfig.ts` and `apps/web/src/api/desktop.ts`: add `triggerOffsetYPx: number` (`0` default, `clampInt(..., -400, 400, ...)`). Add `{ type: 'pill-preview'; active: boolean }` to `DesktopEvent` in `desktop.ts`.
2. In `apps/desktop/src/bun/pillGeometry.ts`:
   - In `computeFixedPillWindowFrame`: compute `rawY = Math.round(workArea.y + (workArea.height - height) / 2 + config.triggerOffsetYPx)` and clamp between `workArea.y` and `workArea.y + workArea.height - height`.
   - In `computeEdgeTriggerRect`: compute `rawY = Math.round(windowRect.y + (windowRect.height - height) / 2 + config.triggerOffsetYPx * scale)` and clamp between `windowRect.y` and `windowRect.y + windowRect.height - height`.
3. In `apps/desktop/src/bun/index.ts`:
   - Add `let pillPreviewTimer: ReturnType<typeof setTimeout> | null = null;` and `triggerPillPreview(durationMs = 2000)`: clears any existing timer, broadcasts `{ type: "pill-preview", active: true }`, ensures `pillWindow.showInactive()` + `pillWindow.setAlwaysOnTop(true)` + `setWindowClickThrough(pillWindow.ptr, !pillExpanded)`, and after `durationMs` broadcasts `{ type: "pill-preview", active: false }` and restores `syncPillWindow()` visibility when `!pillExpanded`.
   - In `PUT /__desktop/pill-config`: if `side`, `triggerWidthPx`, `triggerHeightPx`, or `triggerOffsetYPx` changed and `pillConfig.enabled` is true, call `triggerPillPreview(2000)`.
4. In `apps/web/src/pages/SettingsPage.tsx`: add a "Vertical Position" range slider (`id="pill-trigger-offset-y"`, `min={-400}`, `max={400}`, `step={10}`, displaying `${pillConfig.triggerOffsetYPx}px`).

- [ ] **Step 4: Run tests and typecheck to verify Task 1 passes**

Run: `npx vitest run apps/desktop/src/bun/__tests__/pillConfig.test.ts apps/desktop/src/bun/__tests__/pillGeometry.test.ts && npx tsc -p apps/desktop/tsconfig.json --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit Task 1**

```bash
git add apps/desktop/src/bun/pillConfig.ts apps/desktop/src/bun/pillGeometry.ts apps/desktop/src/bun/index.ts apps/desktop/src/bun/__tests__/pillConfig.test.ts apps/desktop/src/bun/__tests__/pillGeometry.test.ts apps/web/src/api/desktop.ts apps/web/src/pages/SettingsPage.tsx
git commit -m "feat(desktop): add edge menu vertical offset setting and live trigger preview"
```

---

### Task 2: Edge Menu Icons, No-Scrollbar Hover, Right-Click Unpin Menu, Shadowless `.clip` & Preview Strip

**Files:**
- Modify: `apps/web/src/components/desktop/FloatingPillView.tsx`
- Test: `apps/web/src/components/desktop/__tests__/FloatingPillView.test.tsx`

**Interfaces:**
- Consumes `DesktopPillConfig.triggerOffsetYPx` and `DesktopEvent` (`{ type: 'pill-preview'; active: boolean }`) from Task 1.

- [ ] **Step 1: Write failing tests in `FloatingPillView.test.tsx`**

Update/add tests verifying:
- Top bar renders `Home` (`aria-label="Home"`) and `Settings` (`aria-label="Settings"`) icon buttons side by side in the same left group, calling `DesktopApi.focusHome()` and `DesktopApi.openSettings()`.
- `DockNoteRow` has no `Unpin ...` `X` button; right-clicking (`contextmenu`) opens a `role="menu"` with an `Unpin` `role="menuitem"`, and clicking `Unpin` calls `DesktopApi.updatePillConfig({ pinnedNoteIds: [...] })`.
- Pressing `Escape` or clicking outside dismisses the right-click menu without unpinning.
- `nova-glass-clip` has no `shadow-` class.
- Pinned list container includes `scrollbar-width:none` / `[&::-webkit-scrollbar]:hidden` so hover magnification shows no scrollbar.
- Receiving `{ type: 'pill-preview', active: true }` SSE applies a visible highlight (`data-preview="true"`) on `floating-pill-trigger` and positions it using `triggerOffsetYPx`.

- [ ] **Step 2: Run web test to verify it fails**

Run: `npm --workspace=@notebook/web run test -- src/components/desktop/__tests__/FloatingPillView.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement updates in `FloatingPillView.tsx`**

1. Import `Home` from `lucide-react`. Replace the `"NoteBook"` pill + right-side `Settings` button with a side-by-side left pair (`data-testid="edge-top-actions"`): `Home` icon button (`aria-label="Home"`, `title="Notes"`) and `Settings` icon button (`aria-label="Settings"`, `title="Settings"`). Keep the segmented `Pinned` / `Due` tabs in the center and live clock/date on the right.
2. Remove `shadow-[0_24px_64px_-12px_rgba(0,0,0,0.88)]` from `data-testid="nova-glass-clip"`.
3. On both list containers (`pinned` and `due`), add `[&::-webkit-scrollbar]:hidden [scrollbar-width:none] px-2 -mx-2 py-1.5` so magnified rows (`1.06x`) never trigger scrollbars.
4. Remove the `X` unpin button from `DockNoteRow` and change `pr-8` to `pr-3`. On `onContextMenu`, call `e.preventDefault()` and pass `(e, note.id)` to open `contextMenu` state `{ noteId, x, y }`.
5. Render a compact floating menu (`role="menu"`, `data-testid="edge-note-context-menu"`) with an `Unpin` `menuitem` button; close it on outside `pointerdown`, `Escape`, or when `expanded` becomes `false`.
6. Track `previewActive` from `pill-preview` SSE events. On `floating-pill-trigger`, compute `top: calc(50% + ${config.triggerOffsetYPx}px)`, set `data-preview={previewActive ? 'true' : 'false'}`, and when `previewActive` is true render a crisp glowing accent pill (`bg-sky-400/50 border border-sky-300/80 shadow-[0_0_16px_rgba(56,189,248,0.65)]`) so the user sees the exact trigger size and vertical position.

- [ ] **Step 4: Run `FloatingPillView.test.tsx` to verify it passes**

Run: `npm --workspace=@notebook/web run test -- src/components/desktop/__tests__/FloatingPillView.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit Task 2**

```bash
git add apps/web/src/components/desktop/FloatingPillView.tsx apps/web/src/components/desktop/__tests__/FloatingPillView.test.tsx
git commit -m "feat(edge-menu): side-by-side home/settings icons, right-click unpin menu, shadowless shelf"
```

---

### Task 3: Sticky Window DWM Rounded Corners (`hiddenInset`) & Compact Draggable Title Header

**Files:**
- Modify: `apps/desktop/src/bun/index.ts:108-140,605-645`
- Modify: `apps/web/src/components/editor/BlockEditorModal.tsx:3055-3078`
- Test: `apps/web/src/components/desktop/__tests__/StickyNoteView.test.tsx`

- [ ] **Step 1: Write failing test in `StickyNoteView.test.tsx`**

Add a test asserting that the sticky title `<input>` (`aria-label="Sticky note title"`) does not use `flex-1` (uses `max-w-[55%]` / `w-auto`) so the rest of `note-editor-header` remains open for dragging and double-clicking to maximize.

- [ ] **Step 2: Run `StickyNoteView.test.tsx` to verify it fails**

Run: `npm --workspace=@notebook/web run test -- src/components/desktop/__tests__/StickyNoteView.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement Win32 DWM rounded corners in `index.ts` and compact title input in `BlockEditorModal.tsx`**

1. In `apps/desktop/src/bun/index.ts`:
   - Add `applyWindowsRoundedCorners(hwnd: Pointer | null): void`: on `win32`, `dlopen("dwmapi.dll", { DwmSetWindowAttribute: { args: [FFIType.ptr, FFIType.u32, FFIType.ptr, FFIType.u32], returns: FFIType.i32 } })` and call `DwmSetWindowAttribute` with `DWMWA_WINDOW_CORNER_PREFERENCE = 33` (`DWMWCP_ROUND = 2`) and `DWMWA_BORDER_COLOR = 34` (`0xFFFFFFFE` `DWMWA_COLOR_NONE`) inside a `try/catch`.
   - Call `applyWindowsRoundedCorners(stickyWin.ptr)` right after creating `stickyWin` (and on a short `100ms` timer so DWM applies it after the window handle finishes initializing).
2. In `apps/web/src/components/editor/BlockEditorModal.tsx`:
   - Change the sticky title `<input>` from `flex-1 min-w-0` to `w-auto max-w-[55%] min-w-[60px]` with `size={Math.max(8, Math.min(28, (note.title || 'Untitled').length + 1))}` while keeping `WebkitAppRegion: 'no-drag'`, and remove `flex-1` from its immediate wrapper if needed or keep the outer left container `flex-1` (without `no-drag`) so the empty space to the right of the title text drags and double-clicks natively.

- [ ] **Step 4: Run tests and desktop typecheck**

Run: `npm --workspace=@notebook/web run test -- src/components/desktop/__tests__/StickyNoteView.test.tsx && npx tsc -p apps/desktop/tsconfig.json --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit Task 3**

```bash
git add apps/desktop/src/bun/index.ts apps/web/src/components/editor/BlockEditorModal.tsx apps/web/src/components/desktop/__tests__/StickyNoteView.test.tsx
git commit -m "fix(sticky): DWM rounded corners for hiddenInset and compact draggable title area"
```

---

### Task 4: Automatic Proportional Sticky Content Scaling

**Files:**
- Modify: `apps/web/src/components/desktop/StickyNoteView.tsx:25-30,195-215`
- Modify: `apps/web/src/index.css:108-156`
- Test: `apps/web/src/components/desktop/__tests__/StickyNoteView.test.tsx`

- [ ] **Step 1: Write failing tests in `StickyNoteView.test.tsx`**

Update/add tests verifying:
- At `300×340`, `data-sticky-scale` scales proportionally down (`0.71`, within `[0.55, 1.85]`).
- At `840×960` (large/maximized), `data-sticky-scale` scales proportionally up (`1.85` capped), and `.sticky-scaled-content` applies `zoom` matching `scale`.

- [ ] **Step 2: Run `StickyNoteView.test.tsx` to verify it fails**

Run: `npm --workspace=@notebook/web run test -- src/components/desktop/__tests__/StickyNoteView.test.tsx`
Expected: FAIL (currently clamped at `[0.72, 1.12]` and no `zoom` style).

- [ ] **Step 3: Implement proportional `zoom` scaling in `StickyNoteView.tsx` and `index.css`**

1. In `apps/web/src/components/desktop/StickyNoteView.tsx`:
   - Update `computeStickyScale(width, height)` to `Math.max(0.55, Math.min(1.85, Number.isFinite(ratio) ? ratio : 1))` where `ratio = Math.min(width / 420, height / 480)`.
   - On `data-testid="sticky-scaled-content"`, set `style={{ '--sticky-scale': scale.toFixed(2), zoom: scale.toFixed(2) } as React.CSSProperties}`.
2. In `apps/web/src/index.css`:
   - Remove the redundant `calc(... * var(--sticky-scale, 1))` font-size overrides inside `.sticky-scaled-content` that would double-scale when CSS `zoom` is active, keeping clean padding rules so `zoom` scales the entire note content uniformly.

- [ ] **Step 4: Run full verification suite**

Run:
- `npx vitest run apps/desktop/src/bun/__tests__/pillGeometry.test.ts apps/desktop/src/bun/__tests__/pillConfig.test.ts`
- `npx tsc -p apps/desktop/tsconfig.json --noEmit`
- `npx tsc -p apps/web/tsconfig.json --noEmit`
- `npm --workspace=@notebook/web run test -- src/components/desktop/__tests__/FloatingPillView.test.tsx src/components/desktop/__tests__/StickyNoteView.test.tsx src/api/__tests__/desktop.test.ts`
- `npm --workspace=@notebook/desktop run prepare-web`
Expected: All tests pass, zero type errors, desktop web bundle builds cleanly.

- [ ] **Step 5: Commit Task 4**

```bash
git add apps/web/src/components/desktop/StickyNoteView.tsx apps/web/src/index.css apps/web/src/components/desktop/__tests__/StickyNoteView.test.tsx
git commit -m "feat(sticky): automatic proportional zoom scaling with window size"
```
