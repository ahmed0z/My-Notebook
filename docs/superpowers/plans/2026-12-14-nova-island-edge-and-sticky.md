# Nova Island Edge Menu & Sticky Note Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild NoteBook's side Edge Menu and Sticky Note windows using `nova-tech-kit/nova-island`'s 4-layer obsidian glass stack, blur-to-sharp spring morphing, 3-zone top bar, header-integrated sticky title, and responsive compact scaling.

**Architecture:** Three sequential tasks: (1) widen `pillGeometry.ts` to `436px` fixed transparent window / `408px` flush side-edge island (`EXPANDED_ISLAND_EDGE_INSET_PX = 0`) with HiDPI scaling tests, (2) rebuild `FloatingPillView.tsx` with Nova Island's `.clip`/`.tint`/`.glow`/`.sheen` stack, 3-zone header (**Home** status pill, **Pinned / Due** segmented tabs, **Settings + Clock/Date**), and rich sub-cards, and (3) upgrade `StickyNoteView.tsx`, `BlockEditorModal.tsx`, `NoteActionsMenu.tsx`, and `index.css` to Nova Island's forced-dark obsidian + note-tint `.glow` shell, `[Color dot] [Editable Title] [3-dots] [Close]` header bar, and `--sticky-scale` (`0.72–1.12`) compact content scaling.

**Tech Stack:** TypeScript, React 18, Framer Motion, Tailwind CSS, Vitest, Electrobun 2.0.7.

**Spec:** `docs/superpowers/specs/2026-12-14-nova-island-edge-and-sticky-design.md`

## Global Constraints

- Side-edge anchored ONLY (left or right screen edge; never top edge).
- Never call `pillWindow.setFrame()` on hover open/collapse (`pillWindow` stays fixed `436px` wide and OS-hidden + `WS_EX_TRANSPARENT` when idle on `win32`).
- Sticky Note windows ALWAYS use Nova Island's dark obsidian glass (`#0b0d14`) with forced `.dark` CSS tokens regardless of main app light/dark theme.
- Sticky Note header simplifies to `[Color dot] [Editable Title] [3-dots] [Close]` with no duplicate title input in the editor body, and respects `accessLevel === 'view'` (`readOnly` title & hidden edit actions).
- Sticky content scales smoothly down to `0.72x` when resized small (`260px`+) without clipping or breaking `100%` container box layout.

## Review Focus

- **Header drag vs title editing conflict in Sticky Note:** Putting an `<input>` inside a `WebkitAppRegion: 'drag'` header will prevent clicking/selecting text unless the `<input>` itself has `WebkitAppRegion: 'no-drag'`; Task 3 explicitly isolates drag vs no-drag regions.
- **View-only enforcement on sticky header title:** A `View`-only shared note opened as a sticky note must set `readOnly={isViewOnly}` on the header title `<input>` and omit Formatting/Color options from `NoteActionsMenu`; Task 3 tests this directly.
- **Due tasks error/empty resilience in Edge Menu:** If `ApiClient.getDueTasks` fails or returns 0 tasks, the **Due** tab badge dot stays off and the **Due** tab renders a clean empty state without crashing the Pinned notes shelf; Task 2 tests this.
- **HiDPI physical pixel bounds for wider `436px` / `408px` shelf:** `pillGeometry.ts` must scale `436px` / `408px` cleanly at 150% DPI (`windowRect.width = 654`); Task 1 tests this.

---

### Task 1: Widen Edge Menu Geometry (`apps/desktop`)

**Files:**
- Modify: `apps/desktop/src/bun/pillGeometry.ts`
- Modify: `apps/desktop/src/bun/__tests__/pillGeometry.test.ts`

**Interfaces:**
- Produces (`pillGeometry.ts`):
  - `PILL_WINDOW_WIDTH_PX = 436`
  - `EXPANDED_ISLAND_WIDTH_PX = 408`
  - `EXPANDED_ISLAND_EDGE_INSET_PX = 0`
  - `computeFixedPillWindowFrame(config, workArea)` with `desiredHeight = Math.max(config.triggerHeightPx + 56, config.pinnedNoteIds.length * 56 + 164, 300)`

- [ ] **Step 1: Update `pillGeometry.test.ts` expectations for `436px` window / `408px` flush island and 150% DPI (`windowRect.width = 654`)**
- [ ] **Step 2: Run tests to verify failure**
Run: `npx vitest run apps/desktop/src/bun/__tests__/pillGeometry.test.ts`
Expected: FAIL (`expected 272 to be 436`).
- [ ] **Step 3: Update constants & `desiredHeight` in `apps/desktop/src/bun/pillGeometry.ts`**
- [ ] **Step 4: Run desktop tests & `tsc`**
Run: `npx vitest run apps/desktop/src/bun/__tests__/pillGeometry.test.ts apps/desktop/src/bun/__tests__/pillConfig.test.ts && npx tsc -p apps/desktop/tsconfig.json --noEmit`
Expected: PASS (18 tests, 0 TS errors).

---

### Task 2: Rebuild Side Edge Menu with Nova Island 4-Layer Glass, 3-Zone Top Bar & Due Tab (`apps/web`)

**Files:**
- Modify: `apps/web/src/components/desktop/FloatingPillView.tsx`
- Modify: `apps/web/src/components/desktop/__tests__/FloatingPillView.test.tsx`

**Interfaces:**
- Consumes: `DesktopApi`, `ApiClient.getNotes()`, `ApiClient.getDueTasks(getTodayIsoDate())`, `getTodayIsoDate()`, `StickyNoteIcon`, `formatRelativeTime`.
- Produces: Nova Island side-edge `FloatingPillView` (`w-[408px]`) with 4-layer glass stack (`.clip`/`.tint`/`.glow`/`.sheen`), blur-to-sharp Framer Motion morph, 3-zone top bar (**Home** pill, **Pinned / Due** segmented tabs, **Settings + Clock/Date**), dock-zoom pinned note sub-cards, and Due Today task cards.

- [ ] **Step 1: Update `FloatingPillView.test.tsx` with tests for 3-zone top bar (Home pill, Pinned/Due tabs, Settings + clock), Due Today tab rendering + badge dot, and blur-to-sharp island shell**
- [ ] **Step 2: Run test to verify failure**
Run: `npm --workspace=@notebook/web run test -- src/components/desktop/__tests__/FloatingPillView.test.tsx`
Expected: FAIL (missing `Due` tab / live clock / `NoteBook` Home pill).
- [ ] **Step 3: Rebuild `FloatingPillView.tsx` using Nova Island's 4-layer glass stack, Framer Motion blur-to-sharp layer transitions, 3-zone header, and Pinned + Due tabs**
- [ ] **Step 4: Run tests and build**
Run: `npm --workspace=@notebook/web run test -- src/components/desktop/__tests__/FloatingPillView.test.tsx src/api/__tests__/desktop.test.ts && npm --workspace=@notebook/web run build`
Expected: PASS and clean Vite build.

---

### Task 3: Nova Island Sticky Note Shell, Header Title & Compact Content Scaling (`apps/web`)

**Files:**
- Modify: `apps/web/src/index.css`
- Modify: `apps/web/src/components/desktop/StickyNoteView.tsx`
- Modify: `apps/web/src/components/editor/NoteActionsMenu.tsx`
- Modify: `apps/web/src/components/editor/BlockEditorModal.tsx`
- Modify: `apps/web/src/components/desktop/__tests__/StickyNoteView.test.tsx`

**Interfaces:**
- Consumes (`NoteActionsMenuProps`): optional `onToggleFormattingBar?: () => void`, `isFormattingBarOpen?: boolean`, `onSelectColor?: (hex: string) => void`, `selectedColor?: string`, `isStickyMode`, `alwaysOnTop`, `onToggleAlwaysOnTop`, `onShare`.
- Produces:
  - Sticky Note forced-dark Nova Island obsidian shell (`#0b0d14` + `.glow` tinted by `note.color` + `dark` class).
  - Compact sticky header `[Color dot] [Editable Title <input>] [3-dots NoteActionsMenu] [Close]` (`no-drag` on input & buttons), with body title `<input>` omitted in `isStickyMode`.
  - `--sticky-scale` (`clamp(0.72, min(width / 420, height / 480), 1.12)`) and `.sticky-scaled-content` responsive CSS scaling in `apps/web/src/index.css`.

- [ ] **Step 1: Update `StickyNoteView.test.tsx` to verify:**
  - Header contains editable note title input (`aria-label="Sticky note title"`), color dot, 3-dots `Note options` menu (with Formatting, Color palette, Pin to edge bar, Always on top, Share), and Close button—while the body has NO duplicate `Note title` input.
  - Editing the header title triggers `ApiClient.updateNote` (and stays `readOnly` when `accessLevel === 'view'`).
  - Resizing window smaller (`300x340`) updates `--sticky-scale` down toward `0.72` on `sticky-scaled-content` and applies `.dark` class even when ThemeProvider is light.
- [ ] **Step 2: Run test to verify failure**
Run: `npm --workspace=@notebook/web run test -- src/components/desktop/__tests__/StickyNoteView.test.tsx`
Expected: FAIL (missing `Sticky note title` in header / duplicate body title still rendered / scale floor is `0.84` instead of `0.72`).
- [ ] **Step 3: Implement `.sticky-scaled-content` CSS rules in `index.css`, update `NoteActionsMenu.tsx` (Formatting + Color swatches in sticky mode), update `BlockEditorModal.tsx` (Nova Island obsidian shell + forced dark + compact sticky header title + omitted body title), and update `StickyNoteView.tsx` (`0.72–1.12` scale + `.dark` shell)**
- [ ] **Step 4: Run full web + desktop test suite, build, and `prepare-web`**
Run: `npm --workspace=@notebook/web run test && npm --workspace=@notebook/desktop run prepare-web && npx tsc -p apps/desktop/tsconfig.json --noEmit`
Expected: PASS (all tests green, 0 TS errors).
