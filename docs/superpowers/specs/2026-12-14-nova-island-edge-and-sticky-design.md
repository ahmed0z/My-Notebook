# Nova Island-Inspired Edge Menu & Sticky Note Design

**Date:** 2026-12-14  
**Status:** Ready for user approval

---

## 1. Intent & Why

Bring the exact visual craft, spatial hierarchy, and tactile motion of `nova-tech-kit/nova-island` to NoteBook's desktop **Side Edge Menu** and **Sticky Note** windows:
- **Edge Menu:** Anchored to the left or right screen edge (invisible & click-through when idle), morphing with Nova Island's 4-layer glass stack, blur-to-sharp layer transitions, 3-zone top bar (**Home** status pill, **Pinned / Due** segmented pill tabs, **Settings + live Clock/Date**), and translucent sub-cards with dock cursor zoom.
- **Sticky Note:** Uses the same Nova Island obsidian + note-tint `.glow` shell, moves the **editable note title into the compact header bar** to save vertical space, and **scales down inner typography, block spacing, and padding** when resized small so more data fits cleanly in compact sticky windows.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Side-edge Nova Island geometry:** `FloatingPillView` remains docked to the left or right screen edge (`--tl: 0; --bl: 0` on left, `--tr: 0; --br: 0` on right, `rounded-[28px]` on inner corners), inside a fixed-size `436px`-wide transparent `pillWindow` (`408px` island + shadow clearance) with `WS_EX_TRANSPARENT` + OS-hidden idle state on `win32`.
- **Nova Island 4-layer glass stack:**
  1. `.clip` (`overflow: hidden; isolation: isolate` + diffused elevation shadow)
  2. `.tint` (`rgba(10, 10, 16, .88)` + `backdrop-filter: blur(28px) saturate(1.8)`)
  3. `.glow` (dual radial gradient tinted by the hovered/active note color or due-task accent)
  4. `.sheen` (`linear-gradient(180deg, rgba(255,255,255,.06), transparent 45%)` + `inset 0 0 0 1px rgba(255,255,255,.15)`)
- **Blur-to-sharp spring morph:** Content layers transition from `opacity: 0; filter: blur(6px); scale(0.92)` to sharp with Framer Motion spring physics (`stiffness: 420, damping: 28`), respecting `prefers-reduced-motion`.
- **3-Zone Top Bar:**
  - *Left:* **Home** status pill (`• NoteBook`, clicking focuses Home).
  - *Center:* **Segmented pill tabs** — **Pinned** (active tab expands to icon + label) and **Due** (compact icon with notification dot when tasks are due today, expanding to `"Due"` when active).
  - *Right:* **Settings** gear button + live **Clock & Date** (`10:24 AM` / `Mon, Dec 14`).
- **Tab Content:**
  - *Pinned tab:* Translucent `rgba(255,255,255,.06)` sub-cards (`1px solid rgba(255,255,255,.08)`), color-tinted squircle `StickyNoteIcon`, note title + relative timestamp, Framer Motion dock cursor zoom (`1.06x` / `1.02x`) + shared `layoutId` hover pill, and hover `×` unpin.
  - *Due tab:* Fetches today's due tasks via `ApiClient.getDueTasks(getTodayIsoDate())` and renders compact translucent task rows (task text, parent note title, checkbox/open-sticky action).
- **Sticky Note Header Title, Dark Obsidian Shell & Compact Scaling:**
  - `StickyNoteView` + `BlockEditorModal` (`isStickyMode`):
    - Always apply Nova Island's dark obsidian glass shell (`#0b0d14`, subtle radial `.glow` matching `note.color`, crisp `1px` inner rim) and force dark-mode text/editor tokens (`dark` class on the sticky container) regardless of the main app's theme so text is always high-contrast.
    - Simplify the compact draggable header bar to **`[Color dot] [Editable Title] [3-dots] [Close]`**, moving extra note actions (Formatting bar toggle, Color picker, Share, Always-on-top, Pin-to-edge) cleanly inside `NoteActionsMenu`, and hide the duplicate body title input when `isStickyMode` is true.
    - Scale inner content smoothly down to `0.72x` when resized small (`260px–360px` width) and up to `1.10x` when enlarged (`>480px`), driving CSS custom properties (`--sticky-scale`) for block font-size, line-height, vertical gaps, and padding so significantly more content fits in small sticky windows without clipping.

### Non-Goals
- Top-edge docking or replacing the main NoteBook app's light/dark theme.
- Porting Nova Island's native Rust/DX11 screen-capture shader (`#bd` canvas).

### Anti-Goals
- Never call `pillWindow.setFrame()` during hover expand/collapse.
- Never show a duplicate title input in the sticky note body when the title is already in the header bar.
- Never allow `View`-only shared notes to be edited via the sticky header title input.

---

## 3. Architecture & Key Changes

1. **Desktop Geometry (`apps/desktop/src/bun/pillGeometry.ts`):**
   - Widen `PILL_WINDOW_WIDTH_PX` to `436` and `EXPANDED_ISLAND_WIDTH_PX` to `408` (`EXPANDED_ISLAND_EDGE_INSET_PX = 0` for flush bezel docking), keeping HiDPI `scale` math intact.
   - Increase default `desiredHeight` (`Math.max(config.triggerHeightPx + 56, config.pinnedNoteIds.length * 56 + 164, 300)`) so the 3-zone header + sub-cards + footer fit cleanly.
2. **Edge Menu UI (`apps/web/src/components/desktop/FloatingPillView.tsx`):**
   - Implement the Nova Island 4-layer glass stack, blur-to-sharp Framer Motion layer transitions, 3-zone top bar with live clock (`setInterval` every 30s), **Pinned** / **Due** segmented tabs (`layoutId` active tab pill), and rich sub-cards.
3. **Sticky Note Header Title & Compact Scaling (`apps/web/src/components/desktop/StickyNoteView.tsx`, `BlockEditorModal.tsx`, `apps/web/src/index.css`):**
   - Add `stickyTitle` / `onStickyTitleChange` or render the editable title `<input>` inside `BlockEditorModal`'s `isStickyMode` header bar (respecting `isViewOnly`), hiding the body title `<input>` in `isStickyMode`.
   - Compute `stickyScale = clamp(0.72, min(width / 420, height / 480), 1.12)` in `StickyNoteView.tsx` and apply `.sticky-compact` / `--sticky-scale` CSS rules in `index.css` to scale `.sticky-scaled-content` typography, block spacing, and padding cleanly without breaking `100%` container box math.

---

## 4. Left to the Builder

- Exact Tailwind/CSS values for Nova Island's 4-layer glass `.clip`/`.tint`/`.glow`/`.sheen` classes and due-task row interactions.
- Unit tests in `pillGeometry.test.ts`, `FloatingPillView.test.tsx`, and `StickyNoteView.test.tsx`.
