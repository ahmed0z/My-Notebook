# Edge-Drop Dynamic Island Floating Menu Design

**Date:** 2026-12-13  
**Status:** Ready for user approval

---

## 1. Intent & Why

Rebuild the desktop floating edge menu (`apps/desktop` + `FloatingPillView.tsx`) from scratch using production **Edge-Drop** windowing mechanics and a **macOS Dynamic Island** look, animation, and interaction model:
- **Zero visible idle area:** Completely invisible and click-through when not hovered.
- **Zero resize flicker:** Never resize the OS `BrowserWindow` on hover/collapse.
- **Dynamic Island + Edge Drop UX:** Smooth GPU-composited spring morph into a moderate-width obsidian Dynamic Island showing compact **Home + Settings** in one top row, each pinned note's **color-matched folded-corner icon + small single-line title**, and **cursor-driven zoom magnification** across the notes list.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- Fixed-size transparent `pillWindow` anchored to the configured screen edge (`left` or `right`), hidden from the Windows taskbar (`WS_EX_TOOLWINDOW`) and non-focus-stealing (`WS_EX_NOACTIVATE` / `activate: false`).
- Idle click-through (`WS_EX_TRANSPARENT` + `passthrough: true`) across 100% of the window when collapsed.
- Native `user32.dll` `GetCursorPos` polling (`~32ms`) in `apps/desktop/src/bun/index.ts` checking the configured trigger rect (`side`, `triggerWidthPx`, `triggerHeightPx`) with `hoverSensitivityMs` dwell, and checking the expanded island bounds + brief hysteresis before collapsing.
- Smooth GPU-composited Dynamic Island spring morph (`transform` + `opacity`, `cubic-bezier(0.32, 0.72, 0, 1)`) in `FloatingPillView.tsx`.
- Moderate-width (`~204px` capsule inside a `240px` fixed transparent window) obsidian Dynamic Island (`#0a0b0f` / `94%` opacity, `backdrop-blur-2xl`, `1px` rim highlight, deep shadow):
  - Top row: compact **Home** and **Settings** buttons side-by-side in one small pill.
  - Notes list: color-matched folded-corner `StickyNoteIcon` + small single-line truncated note title beside it.
  - **Cursor zoom animation:** Moving the cursor across note rows smoothly scales/magnifies the hovered note (with subtle falloff on adjacent items).

### Non-Goals
- Changing sticky-note windows, App Settings controls (`side`, `triggerWidthPx`, `triggerHeightPx`, `hoverSensitivityMs`, `enabled`), or email sharing.
- Replacing `Electrobun` with Electron.

### Anti-Goals
- Never call `pillWindow.setFrame()` during hover open/close (only on startup or when `Settings` changes `side` / `pinnedNoteIds` / `enabled`).
- Never rely on `alpha: 0.01` WebView2 hit-testing for the collapsed edge trigger on Windows.

---

## 3. Constraints & Chosen Approach

- **Chosen — Approach A: Fixed-Size Transparent `BrowserWindow` + Native OS Cursor Polling (`GetCursorPos`) & `WS_EX_TRANSPARENT` Toggle**
  - `pillWindow` is created once at its expanded bounding box (`width: 240`, `height: min(workArea.height - 48, max(220, pinnedNoteIds.length * 42 + 96))`, docked to `side`).
  - When `pillExpanded === false`, `WS_EX_TRANSPARENT` is set on `pillWindow.ptr` so mouse clicks and hovers pass straight through to underlying windows.
  - A `32ms` `setInterval` in Bun calls `user32.dll` `GetCursorPos` (and `GetWindowRect` / `computePillFrame` bounds, accounting for DPI scale if needed—let's verify `GetCursorPos` vs `Screen.getPrimaryDisplay()` DIP/physical coordinates!):
    - **Collapsed:** If cursor is inside the configured edge trigger strip (`triggerWidthPx` × `triggerHeightPx` centered vertically on `side`), start/advance dwell timer (`hoverSensitivityMs`). Once dwell completes, clear `WS_EX_TRANSPARENT`, set `pillExpanded = true`, and broadcast `{ type: "pill-state", expanded: true }` via SSE.
    - **Expanded:** While cursor is inside the expanded island rect (+ `12px` grace margin), keep open. Once cursor exits for `160ms`, set `pillExpanded = false`, broadcast `{ type: "pill-state", expanded: false }`, and after `220ms` (once CSS exit finishes) re-apply `WS_EX_TRANSPARENT`.
  - **Non-Windows fallback (builder call):** On non-`win32` platforms (macOS/Linux), keep `pillWindow` at the same fixed `240px` footprint with Electrobun's `passthrough: true` (which passes through 0-alpha pixels while still capturing `rgba(0,0,0,0.01)` on the narrow `triggerWidthPx` strip) and use `mouseenter`/`mouseleave` on the trigger strip + island capsule so `setFrame()` is never called on hover on any platform.
  - **Pure logic extraction:** Extract `hitTestEdgeTrigger` and `hitTestIslandBounds` into `apps/desktop/src/bun/pillGeometry.ts` so they are unit-tested with Vitest.

---

## 4. Left to the Builder

- Exact Tailwind/CSS spring curves and dock-style magnification math (`scale(1.06)`–`scale(1.10)` on hovered row, `scale(1.02)` on neighbors, `transition: transform 160ms cubic-bezier(0.32, 0.72, 0, 1)`).
- DPI-aware coordinate handling between `GetCursorPos` (physical pixels on Windows unless process is DPI-aware) and `Screen.getPrimaryDisplay().workArea`.
- Unit tests for `pillGeometry.ts` and `FloatingPillView.test.tsx`.
