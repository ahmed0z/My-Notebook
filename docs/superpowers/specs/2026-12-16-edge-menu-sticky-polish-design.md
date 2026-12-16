# Edge Menu & Sticky Note Polish Design

**Date:** 2026-12-16
**Status:** Draft (pending user approval)

## Intent & Why
Refine the desktop Dynamic Island edge menu, its Settings controls, and sticky note windows so they feel cohesive, uncluttered, and native on Windows:
- **Edge Menu:** Direct icon navigation to Notes and Settings, clean hover magnification without scrollbars or outer drop shadows, and an intentional right-click menu for unpinning instead of accidental clicks or a hovering `X` button.
- **Settings:** Vertical placement control above/below screen center plus a live on-screen edge highlight so users can see the exact trigger size and position while adjusting sliders.
- **Sticky Notes:** Native `hiddenInset` window ergonomics (drag, resize, Aero Snap, double-click maximize, minimize) without square corners, a compact title input that leaves the header free to drag, and proportional content scaling so small and maximized sticky windows show roughly the same content.

## Goals
1. **Edge Menu Top Bar:** Place compact `Home` (house icon) and `Settings` (gear icon) buttons side by side on the left of `FloatingPillView` so clicking them focuses the main window and navigates directly to `/notes` (main notes page) or `/settings` (even if a note modal is currently open).
2. **No Hover Scrollbar:** Eliminate vertical/horizontal scrollbars triggered when `DockNoteRow` magnifies (`scale: 1.06`) on hover.
3. **Right-Click Unpin Menu:** Remove the hover `X` button and instant right-click unpin from `DockNoteRow`; instead, open a compact floating context menu on right-click with an **Unpin** action (dismissing on outside click, `Escape`, or drawer collapse).
4. **No Outer Shadow on Edge Menu:** Remove the outer drop shadow from the expanded edge shelf (`.clip`).
5. **Edge Trigger Vertical Offset & Live Settings Indicator:**
   - Add `triggerOffsetYPx` (range `-400` to `400`, default `0`, clamped to work area bounds) to `DesktopPillConfig` and `pillGeometry.ts` so the trigger strip and pill window can sit above or below screen center.
   - Add a vertical position slider in `SettingsPage.tsx`.
   - Whenever edge menu settings (`side`, `triggerWidthPx`, `triggerHeightPx`, `triggerOffsetYPx`) change, broadcast a desktop preview event (`pill-preview`) that lights up the real trigger strip on the screen edge for ~2 seconds (ignoring mouse-leave collapse during the preview flash, and keeping click-through enabled).
6. **Sticky Note Header & `hiddenInset` + Rounded Corners:**
   - Cap the sticky title `<input>` width (e.g., `max-w-[55%]` / shrink-to-fit) with `WebkitAppRegion: 'no-drag'`, leaving the remaining header area draggable (`WebkitAppRegion: 'drag'`) and double-clickable to maximize/restore.
   - Keep `titleBarStyle: "hiddenInset"`, `transparent: true`, and `styleMask: { Borderless: false, Titled: true, Closable: true, Miniaturizable: true, Resizable: true }` in `apps/desktop/src/bun/index.ts`.
   - Apply Win32 DWM attributes via `bun:ffi` (`dwmapi.dll` `DwmSetWindowAttribute` with `DWMWA_WINDOW_CORNER_PREFERENCE = 33`, `DWMWCP_ROUND = 2`, plus `DWMWA_BORDER_COLOR` / `DWMWA_NCRENDERING_POLICY` or `SetWindowRgn` fallback) so no square frame/corners appear behind the `22px` rounded card.
7. **Automatic Proportional Sticky Content Scaling:**
   - Scale sticky note body content proportionally to the window size relative to a `420×480` reference layout (e.g., CSS `zoom` / `--sticky-scale` clamped to `[0.55, 1.85]`) via `ResizeObserver` + `window` `resize`, so shrinking or maximizing a sticky window preserves roughly the same visible content density.

## Non-Goals & Anti-Goals
- **Main App Note Zoom (Point 7):** Do **not** add `Ctrl + scroll wheel` content zoom or modal resizing to notes opened in the main app; keep the main app note view as-is.
- **Anti-Goals:** Do not show an `X` unpin button on pinned rows, do not unpin immediately on right-click without a menu, and do not re-introduce outer shadows on the expanded edge menu.

## Approaches Considered
1. **Approach A (Selected): Native `hiddenInset` + Win32 DWM Rounded Corners + Proportional Scaling**
   - Keep `titleBarStyle: "hiddenInset"` (`Titled: true`, `Resizable: true`) for native OS drag, edge-resize, Aero Snap, minimize, and maximize, and apply Win32 `dwmapi.dll` rounded corners via `bun:ffi` to remove square corners.
   - Chosen because it preserves native Windows window management (`hiddenInset`) while eliminating square corner artifacts.
2. **Approach B: Pure Frameless Transparent Sticky Window (`titleBarStyle: "hidden"`)**
   - Use `Titled: false` + `transparent: true` with JS-only 8-way resize handles and JS drag.
   - Tradeoff: Zero Win32 DWM FFI, but loses native Windows OS resize cursors and Aero Snap.

## Technical Design & Decisions
- **`apps/desktop/src/bun/pillConfig.ts` & `apps/web/src/api/desktop.ts`:**
  - Add `triggerOffsetYPx: number` (default `0`, integer clamped to `[-400, 400]`) to `DesktopPillConfig`, `DEFAULT_PILL_CONFIG`, and `sanitizePillConfig`.
- **`apps/desktop/src/bun/pillGeometry.ts`:**
  - Update `computeFixedPillWindowFrame` and `computeEdgeTriggerRect` to offset `y` by `config.triggerOffsetYPx` (clamped within `workArea.y` .. `workArea.y + workArea.height - height`).
- **`apps/desktop/src/bun/index.ts`:**
  - Add `POST /__desktop/pill-preview` (and/or trigger a 2s preview timer on `PUT /__desktop/pill-config` when geometry/side fields change) that temporarily shows `pillWindow` with `clickThrough = true` and broadcasts `{ type: "pill-preview", active: true/false }` over SSE so `FloatingPillView` renders a glowing edge indicator strip.
  - Add `applyWindowsRoundedCorners(hwnd)` using `dwmapi.dll` `DwmSetWindowAttribute` (`DWMWA_WINDOW_CORNER_PREFERENCE = 33`, `DWMWCP_ROUND = 2`) for `stickyWin`.
  - Ensure `focusMainWindowAndNavigate(target)` works reliably when `mainWindow` is already on a note modal (handled in `App.tsx` / `HomePage.tsx` by closing any open note modal when navigating to `'home'` or `'settings'`).
- **`apps/web/src/components/desktop/FloatingPillView.tsx`:**
  - Top bar left zone: `Home` icon button + `Settings` icon button side by side (`gap-1.5`), removing the `"NoteBook"` text label from the Home button so both icons sit cleanly together.
  - List container: `[&::-webkit-scrollbar]:hidden [scrollbar-width:none]` with `px-2 -mx-2 py-1.5` so `scale: 1.06` hover magnification never produces scrollbars.
  - `DockNoteRow`: remove the `X` button; `onContextMenu` prevents default and sets `contextMenu = { noteId, x, y }`, rendering a compact floating menu with **Unpin**.
  - `.clip`: remove `shadow-[0_24px_64px_-12px_rgba(0,0,0,0.88)]` (no outer shadow).
  - Render the luminous `floating-pill-trigger` highlight when `previewActive` is true.
- **`apps/web/src/components/desktop/StickyNoteView.tsx` & `BlockEditorModal.tsx` & `apps/web/src/index.css`:**
  - `BlockEditorModal.tsx`: constrain the sticky header title `<input>` (e.g., `w-auto max-w-[55%] min-w-[64px]`) so the rest of the header has `WebkitAppRegion: 'drag'` and `onDoubleClick` maximize/restore.
  - `StickyNoteView.tsx` & `index.css`: compute `scale = Math.max(0.55, Math.min(1.85, Math.min(width / 420, height / 480)))` and apply proportional scaling (`zoom` + `--sticky-scale`) to `.sticky-scaled-content` so content scales automatically from compact to maximized windows.

## What's Left to the Builder
- Exact visual styling tokens for the right-click Unpin popover and the 2-second edge trigger highlight strip.
- Exact `size` attribute or CSS `max-w` tuning on the sticky title `<input>` so short titles leave maximum drag space while longer titles truncate cleanly.
- Unit tests covering `triggerOffsetYPx` geometry clamping, `FloatingPillView` Home/Settings buttons + right-click Unpin menu + preview highlight, and `StickyNoteView` proportional scale range.
