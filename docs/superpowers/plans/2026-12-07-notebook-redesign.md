# NoteBook Glass & Pastel Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the entire `@notebook/web` application (and its `@notebook/desktop` web bundle) to match `/workspace/My-NoteBook/notebook-redesign-sample.html` while preserving every existing feature, API contract, keyboard shortcut, and data model.

**Architecture:** Introduce the sample's CSS custom-property token layer (`--bg`, `--panel`, `--solid`, `--line`, `--ink`, `--muted`, `--accent`, `--soft`, `--yellow`, `--shadow`, `--glow`, `--n-*`) and `.glass` surface primitives in `index.css`, wired to `ThemeContext` (including 6 dynamic accent palettes and `data-theme` sync). Then update the shell (`App`, `SideMenu`, `Header`, `MobileTabBar`, `CommandPalette`), home workspace (`HomePage`, `QuickCaptureBar`, `NoteGrid`, `NoteCard`), block editor (`BlockEditorModal`, `BacklinksPanel`, `InNoteSidebar`, `ColorPicker`, all 6 block types, `SlashCommandMenu`, `FormattingBar`, `EditorToolbar`), and secondary pages (`ArchivePage`, `SettingsPage`, `LoginPage`, `SetupPage`) in independent, testable slices.

**Tech Stack:** React 18, TypeScript, Tailwind CSS 3, Lucide React, Vite, Vitest + React Testing Library.

**Spec:** `/workspace/My-NoteBook/notebook-redesign-sample.html`

## Global Constraints

- Preserve all 12 `KEEP_COLORS` hexes (`#ffffff`, `#faafa8`, `#f39f76`, `#fff8b8`, `#e2f6d3`, `#b4ddd3`, `#d4e4ed`, `#aeccdc`, `#d3bfdb`, `#f6e2dd`, `#e9e3d4`, `#efeff1`) and all 12 `DARK_NOTE_COLORS` keys in `apps/web/src/context/ThemeContext.tsx` and `apps/web/src/components/ColorPicker.tsx`.
- Preserve `THEME_STORAGE_KEY = 'notebook_theme'` and `DEFAULT_VIEW_STORAGE_KEY = 'notebook_default_view'` localStorage keys.
- Preserve all existing `ApiClient` calls, `useWebNoteHistory` undo/redo, `useAutosave`, drag-and-drop block reordering/nesting, `[[wiki-link]]` navigation, and `Ctrl+\` sidebar toggle.
- Honor `@media (prefers-reduced-motion: reduce)` by disabling transitions and animations.
- Maintain WCAG AA (>= 4.5:1) text contrast on all light, dark, and colored-note surfaces.

## Review Focus

- **Colored note cards & tinted editor paper in dark mode:** Legacy note hexes (`#fff8b8`, `#faafa8`, etc.) and unmapped hexes must render with readable `--ink` / `--n-ink` contrast in both light and dark themes without mutating `note.color` stored on the server.
- **Ctrl+K / Escape / Ctrl+\ keyboard shortcut collisions:** Opening `CommandPalette` (`Ctrl+K`) while `BlockEditorModal` or `SlashCommandMenu` is open must not trigger unintended block edits, and `Escape` must close only the topmost overlay (`CommandPalette`, `SlashCommandMenu`, or color popover) before closing the editor.
- **Long note titles, space names, and card previews in masonry columns:** Unbroken strings or large tables inside `.grid` (`columns: 3 250px`) must truncate or scroll horizontally inside `.card` without overflowing column boundaries or breaking `break-inside: avoid`.
- **Responsive breakpoint transitions (`<= 1060px` and `<= 820px`):** Hiding `.side2` at `<= 1060px` and `.side` at `<= 820px` must still leave Backlinks, Spaces, Archive, Settings, and `+ New note` accessible via `MobileTabBar` and mobile drawer/accordion controls.
- **Pre-existing test contract drift:** `apps/web/tests/SearchBar.test.tsx` (asserting legacy `dark:bg-stone-800` classes) and `apps/web/tests/colorContract.test.ts` (expecting `getSpaceDotColor` from `SpaceSelector.tsx`) must pass cleanly after the corresponding tasks complete.

---

### Task 1: Design Tokens, Typography, Glassmorphism & Accent System

**Files:**
- Modify: `apps/web/index.html:17-37`
- Modify: `apps/web/src/index.css:1-168`
- Modify: `apps/web/tailwind.config.js:8-36`
- Modify: `apps/web/src/context/ThemeContext.tsx:1-164`
- Modify: `apps/web/src/utils/noteColor.ts:1-22`
- Test: `apps/web/tests/ThemeContext.test.tsx`

**Interfaces:**
- Consumes: Existing `THEME_STORAGE_KEY`, `DARK_NOTE_COLORS`, `getNoteCardColor` in `ThemeContext.tsx`.
- Produces:
  - `export type AccentColor = 'blue' | 'indigo' | 'violet' | 'teal' | 'green' | 'rose'`
  - `export const ACCENT_STORAGE_KEY = 'notebook_accent'`
  - `export const ACCENT_PALETTES: Record<AccentColor, { light: string; dark: string; label: string }>`
  - Extended `ThemeContextValue`: `{ theme, isDark, setTheme, toggleTheme, getNoteCardColor, accent: AccentColor, setAccent: (accent: AccentColor) => void }`
  - CSS variables on `:root` and `.dark` / `:root[data-theme="dark"]`: `--bg`, `--panel`, `--solid`, `--line`, `--ink`, `--muted`, `--accent`, `--on`, `--soft`, `--yellow`, `--shadow`, `--glow`, `--spring`, `--n-ink`, `--n-mute`, `--n-line`, `--n-soft`, `--n-yellow`, `--n-tick`, plus `.glass` utility class.

- [ ] **Step 1: Write the failing test**

Add tests in `apps/web/tests/ThemeContext.test.tsx`:
```tsx
it('provides default blue accent, persists accent changes, and syncs --accent and data-theme on documentElement', () => {
  localStorage.setItem(THEME_STORAGE_KEY, 'dark');
  const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });
  expect(result.current.accent).toBe('blue');
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#0a84ff');

  act(() => {
    result.current.setAccent('violet');
  });
  expect(result.current.accent).toBe('violet');
  expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe('violet');
  expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#bf5af2');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/ThemeContext.test.tsx` (in `apps/web`)
Expected: FAIL because `accent`, `setAccent`, and `ACCENT_STORAGE_KEY` are not defined.

- [ ] **Step 3: Update `apps/web/index.html` and `apps/web/src/index.css`**

In `apps/web/index.html`, load `Inter` (`wght@400;500;600;700`) and sync `document.documentElement.dataset.theme = isDark ? 'dark' : 'light'` in the inline theme bootstrap script.
In `apps/web/src/index.css`, define the sample's `:root` light tokens (`--bg: #f2f2f7`, `--panel: rgba(255,255,255,.74)`, `--solid: #fff`, `--line: rgba(60,60,67,.14)`, `--ink: #1c1c1e`, `--muted: #8a8a8e`, `--accent: #007aff`, `--on: #fff`, `--soft: rgba(118,118,128,.12)`, `--yellow: #ffcc00`, `--shadow: 0 1px 2px rgba(0,0,0,.04),0 8px 24px -12px rgba(0,0,0,.14)`, `--spring: cubic-bezier(.32,.72,0,1)`, `--glow: none`) and `.dark` / `:root[data-theme="dark"]` dark tokens (`--bg: #15171c`, `--solid: rgba(36,39,46,.58)`, `--panel: rgba(22,24,29,.58)`, `--line: rgba(255,255,255,.10)`, `--ink: #f4f5f8`, `--muted: #aab0bd`, `--soft: rgba(255,255,255,.09)`, `--yellow: #ffd60a`, multi-stop `--glow`), map `--notebook-*` aliases to the new tokens, add `.glass` (`background: var(--panel); backdrop-filter: blur(30px) saturate(1.8); -webkit-backdrop-filter: blur(30px) saturate(1.8); border: 1px solid var(--line)`), and update `.masonry-grid` to `columns: 3 250px; column-gap: 16px` with `@media (prefers-reduced-motion: reduce)`.

- [ ] **Step 4: Update `apps/web/tailwind.config.js` and `apps/web/src/context/ThemeContext.tsx`**

In `apps/web/tailwind.config.js`, add `panel: 'var(--panel)'`, `solid: 'var(--solid)'`, `line: 'var(--line)'`, `soft: 'var(--soft)'`, `accent: 'var(--accent)'` under `theme.extend.colors.notebook`, and set `fontFamily.sans` to `['-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', '"SF Pro Display"', 'Inter', '"Segoe UI"', 'system-ui', 'sans-serif']`.
In `apps/web/src/context/ThemeContext.tsx`, export `AccentColor`, `ACCENT_STORAGE_KEY`, `ACCENT_PALETTES` (`blue: ['#007aff','#0a84ff']`, `indigo: ['#5b3df0','#8b7bff']`, `violet: ['#a24bd8','#bf5af2']`, `teal: ['#0a8f94','#3cc8d8']`, `green: ['#1f9d55','#30d158']`, `rose: ['#e0305f','#ff6482']`), persist `accent` in `localStorage`, and sync `document.documentElement.dataset.theme` and `document.documentElement.style.setProperty('--accent', ...)`. Keep all 12 `DARK_NOTE_COLORS` keys unchanged.

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run tests/ThemeContext.test.tsx tests/ReferenceRedesign.test.tsx` (in `apps/web`)
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add apps/web/index.html apps/web/src/index.css apps/web/tailwind.config.js apps/web/src/context/ThemeContext.tsx apps/web/tests/ThemeContext.test.tsx
git commit -m "feat(web): add glassmorphism design tokens, Inter font, and accent system"
```

---

### Task 2: Space Dot Palette, Floating Glass SideMenu & Mobile Tabbar Shell

**Files:**
- Modify: `apps/web/src/components/SpaceSelector.tsx:1-395`
- Modify: `apps/web/src/components/SideMenu.tsx:1-360`
- Create: `apps/web/src/components/MobileTabBar.tsx`
- Modify: `apps/web/src/App.tsx:161-265`
- Test: `apps/web/tests/colorContract.test.ts`
- Test: `apps/web/tests/SideMenu.test.tsx`
- Test: `apps/web/tests/SpaceSelector.test.tsx`
- Test: `apps/web/tests/AuthenticatedShell.test.tsx`

**Interfaces:**
- Consumes: `useTheme().accent`, `useTheme().setAccent`, `ACCENT_PALETTES` from Task 1.
- Produces:
  - `export const SPACE_DOT_PALETTE = ['#FF7A59', '#2BC7A0', '#FFC857', '#6366F1', '#EC4899'] as const`
  - `export function getSpaceDotColor(spaceId: string): string` in `SpaceSelector.tsx`
  - `export const MobileTabBar: React.FC<{ currentPage: 'home' | 'archive' | 'settings'; onNavigate: (page: 'home' | 'archive' | 'settings') => void; onNewNote: () => void }>` in `MobileTabBar.tsx`

- [ ] **Step 1: Write the failing test**

In `apps/web/tests/SideMenu.test.tsx`, add a test verifying the Accent swatches (`aria-label="violet accent"`, etc.) call `setAccent` and space items render colored `.dot` indicators using `getSpaceDotColor`.
In `apps/web/tests/AuthenticatedShell.test.tsx`, add a test verifying `MobileTabBar` renders `Notes`, `New`, and `Archive` actions.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/colorContract.test.ts tests/SideMenu.test.tsx tests/AuthenticatedShell.test.tsx` (in `apps/web`)
Expected: FAIL (`getSpaceDotColor is not a function`, Accent swatches & `MobileTabBar` missing).

- [ ] **Step 3: Implement `getSpaceDotColor` and restyle `SpaceSelector.tsx`**

In `apps/web/src/components/SpaceSelector.tsx`, export `SPACE_DOT_PALETTE` and `getSpaceDotColor(spaceId: string): string` (deterministic hash over `spaceId || ''` indexing `SPACE_DOT_PALETTE`). Replace folder icons on space rows with `10px x 10px` `rounded-[3px]` colored dot indicators (`.dot`) while keeping nested expand/collapse chevrons, inline create (`+ New space`), rename, and delete actions intact.

- [ ] **Step 4: Restyle `SideMenu.tsx`, create `MobileTabBar.tsx`, and wire `App.tsx`**

In `apps/web/src/components/SideMenu.tsx`, style the desktop sidebar as a floating `.glass` rail (`w-[260px] rounded-[22px] p-4 shadow-[var(--shadow)]` inside `p-3` sticky container on `md+`, slide-over drawer on mobile), render the gradient `.mark` + `NoteBook` brand, `Notes`/`Archive`/`Settings` nav with `aria-current="page"` and `--accent` icons, `Spaces` section with `getSpaceDotColor` dots, `Accent` 6-swatch selector from `ACCENT_PALETTES`, and `.me` user footer (`Avatar`, `username`, `${spaces.length} spaces`).
Create `apps/web/src/components/MobileTabBar.tsx` rendering the fixed bottom `.glass` pill (`md:hidden`) with `Notes`, `.fab` (`New` note), and `Archive`.
In `apps/web/src/App.tsx`, update the outer workspace layout to match the floating rail + main canvas grid (`bg-[var(--bg)]`, `backgroundImage: var(--glow)`) and mount `MobileTabBar` when authenticated.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run tests/colorContract.test.ts tests/SideMenu.test.tsx tests/SpaceSelector.test.tsx tests/AuthenticatedShell.test.tsx` (in `apps/web`)
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/components/SpaceSelector.tsx apps/web/src/components/SideMenu.tsx apps/web/src/components/MobileTabBar.tsx apps/web/src/App.tsx apps/web/tests/SideMenu.test.tsx apps/web/tests/AuthenticatedShell.test.tsx
git commit -m "feat(web): redesign floating glass sidebar, space dots, and mobile tabbar"
```

---

### Task 3: Top Bar, SearchBar & Command Palette (`Ctrl+K`)

**Files:**
- Modify: `apps/web/src/components/SearchBar.tsx:1-89`
- Modify: `apps/web/src/components/Header.tsx:1-120`
- Create: `apps/web/src/components/CommandPalette.tsx`
- Modify: `apps/web/src/App.tsx:44-55,200-262`
- Modify: `apps/web/tests/SearchBar.test.tsx:125-140`
- Create: `apps/web/tests/CommandPalette.test.tsx`
- Test: `apps/web/tests/Header.test.tsx`

**Interfaces:**
- Consumes: `NoteDto` from `@notebook/shared`, `useTheme().toggleTheme`.
- Produces:
  - `export const CommandPalette: React.FC<{ isOpen: boolean; onClose: () => void; notes: NoteDto[]; spaces: SpaceDto[]; onSelectNote: (note: NoteDto) => void; onCreateNote: () => void; onToggleTheme: () => void; onNavigate: (page: 'home' | 'archive' | 'settings') => void }>`

- [ ] **Step 1: Write the failing test**

Create `apps/web/tests/CommandPalette.test.tsx` testing:
1. Pressing `Ctrl+K` (or clicking the `Ctrl K` trigger) opens the dialog (`role="dialog"`, `aria-label="Command palette"`).
2. Typing filters notes by title; clicking a note calls `onSelectNote(note)` and `onClose()`.
3. Clicking `New note` calls `onCreateNote()`, clicking `Switch theme` calls `onToggleTheme()`, and pressing `Escape` calls `onClose()`.
Update `apps/web/tests/SearchBar.test.tsx` line 131 to assert the new glass token classes (`bg-notebook-panel`, `border-notebook-line`, `text-notebook-ink`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/CommandPalette.test.tsx tests/SearchBar.test.tsx` (in `apps/web`)
Expected: FAIL (`CommandPalette` not found, `SearchBar` class mismatch).

- [ ] **Step 3: Restyle `SearchBar.tsx` and `Header.tsx`, and implement `CommandPalette.tsx`**

In `apps/web/src/components/SearchBar.tsx`, apply `.glass` surface classes (`rounded-[14px] bg-notebook-panel border border-notebook-line text-notebook-ink placeholder:text-notebook-muted focus:border-notebook-accent`) and show an optional `Ctrl K` `<kbd>` hint button/badge on the right when `query` is empty.
In `apps/web/src/components/Header.tsx`, restyle as a sticky `.top` bar without a heavy bottom border: mobile menu button, optional active-space back chip, `SearchBar` (`max-w-[560px]`), glass theme toggle button (`w-[42px] h-[42px] rounded-[14px] glass`), and sign-out button.
Create `apps/web/src/components/CommandPalette.tsx` implementing `.scrim` + `.pal` dialog with auto-focused search input, filtered note list with space badge, and `New note` (`N`), `Switch theme` (`T`), `Archive`, and `Settings` commands, handling `Escape` and `ArrowUp`/`ArrowDown`/`Enter`.
Wire `Ctrl+K` / `Cmd+K` in `App.tsx` to open `CommandPalette` (preventing default browser focus).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/CommandPalette.test.tsx tests/SearchBar.test.tsx tests/Header.test.tsx` (in `apps/web`)
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/SearchBar.tsx apps/web/src/components/Header.tsx apps/web/src/components/CommandPalette.tsx apps/web/src/App.tsx apps/web/tests/SearchBar.test.tsx apps/web/tests/CommandPalette.test.tsx
git commit -m "feat(web): add CommandPalette (Ctrl+K) and glass top bar"
```

---

### Task 4: Home Page Greeting Hero, Quick Capture Bar, Masonry NoteGrid & NoteCard

**Files:**
- Modify: `apps/web/src/pages/HomePage.tsx:187-295`
- Modify: `apps/web/src/components/QuickCaptureBar.tsx:1-42`
- Modify: `apps/web/src/components/NoteGrid.tsx:1-96`
- Modify: `apps/web/src/components/NoteCard.tsx:1-286`
- Test: `apps/web/tests/NoteCard.test.tsx`
- Test: `apps/web/tests/NoteGrid.test.tsx`
- Test: `apps/web/tests/ReferenceRedesign.test.tsx`

**Interfaces:**
- Consumes: `getSpaceDotColor` from `SpaceSelector.tsx`, `getNoteCardBackgrounds` from `noteColor.ts`.
- Produces: Helper `formatRelativeTime(isoDate: string): string` and `countOpenTasks(notes: NoteDto[]): number` in `HomePage.tsx` / `NoteCard.tsx`.

- [ ] **Step 1: Write the failing test**

In `apps/web/tests/NoteGrid.test.tsx`, add assertions that `HomePage` renders the greeting heading (`Good morning|afternoon|evening, <username>`) and pinned/open-task summary subtitle, and that `NoteCard` renders a `.mini` 2-column table preview when a note contains a `table` block and circular checklist indicators (`rounded-full`) for `checklist` blocks.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/NoteGrid.test.tsx tests/NoteCard.test.tsx tests/ReferenceRedesign.test.tsx` (in `apps/web`)
Expected: FAIL on missing greeting hero and `.mini` table preview.

- [ ] **Step 3: Restyle `HomePage.tsx` and `QuickCaptureBar.tsx`**

In `apps/web/src/pages/HomePage.tsx`, add the greeting hero (`h1` `clamp(30px,4.2vw,40px)` bold tracking-tight: `Good ${timeOfDay}, ${username || 'there'}` and subtitle `You have ${pinnedCount} pinned notes and ${openTasksCount} open tasks.`), restyle Recent Folders cards with glass surfaces and `getSpaceDotColor(space.id)` dots, and keep all search/filter/CRUD handlers unchanged.
In `apps/web/src/components/QuickCaptureBar.tsx`, restyle as `.capture` (`max-w-[660px] rounded-2xl bg-notebook-solid border border-notebook-line p-2 pl-4 focus-within:ring-4 focus-within:ring-notebook-accent/20`), `+` icon in `text-notebook-accent`, placeholder `"Capture a thought, or type [[ to link a note"` (keeping `aria-label="Take a note"`), and primary `.btn` `"Add note"` button (`bg-notebook-accent text-[var(--on)] rounded-[11px]`).

- [ ] **Step 4: Restyle `NoteGrid.tsx` and `NoteCard.tsx`**

In `apps/web/src/components/NoteGrid.tsx`, use `.masonry-grid` (`columns: 3 250px; column-gap: 16px`) for `Pinned` (with `Pin` icon `.lbl`) and `Others` / `All notes`.
In `apps/web/src/components/NoteCard.tsx`, apply `.card` (`masonry-item rounded-[18px] p-[18px] pb-[14px] border border-notebook-line shadow-[var(--shadow)] hover:-translate-y-[3px] active:scale-[0.985]`), circular `.ck` checklist items with `--yellow` checked fill, compact `.mini` 2-column preview for `table` blocks, and `.foot` footer showing the space dot (`getSpaceDotColor`), space name, relative updated timestamp, and pin indicator, while preserving the hover/focus-within action buttons (`Change color`, `Move to space`, `Archive`, `Delete`) and `--notebook-card-light-bg` / `--notebook-card-dark-bg` contrast variables.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run tests/NoteGrid.test.tsx tests/NoteCard.test.tsx tests/ReferenceRedesign.test.tsx` (in `apps/web`)
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/pages/HomePage.tsx apps/web/src/components/QuickCaptureBar.tsx apps/web/src/components/NoteGrid.tsx apps/web/src/components/NoteCard.tsx apps/web/tests/NoteGrid.test.tsx
git commit -m "feat(web): redesign HomePage hero, QuickCaptureBar, and masonry NoteCard"
```

---

### Task 5: Note Editor Shell, Hero Stat Pills, Color Swatches & Backlinks Rail

**Files:**
- Modify: `apps/web/src/components/editor/BlockEditorModal.tsx:2559-2735,3100-3156`
- Modify: `apps/web/src/components/editor/BacklinksPanel.tsx:44-168`
- Modify: `apps/web/src/components/editor/InNoteSidebar.tsx:1-240`
- Modify: `apps/web/src/components/ColorPicker.tsx:1-66`
- Test: `apps/web/tests/BlockEditorModal.test.tsx`
- Test: `apps/web/tests/BacklinksPanel.test.tsx`
- Test: `apps/web/tests/InNoteSidebar.test.tsx`
- Test: `apps/web/tests/ColorPicker.test.tsx`

**Interfaces:**
- Consumes: `getSpaceDotColor` from `SpaceSelector.tsx`, `KEEP_COLORS` from `ColorPicker.tsx`.
- Produces: Live note metrics helper `computeNoteMetrics(blocks: BlockDto[]) -> { doneTasks: number; totalTasks: number; linkCount: number; wordCount: number }` in `BlockEditorModal.tsx`.

- [ ] **Step 1: Write the failing test**

In `apps/web/tests/BlockEditorModal.test.tsx`, add a test verifying the editor `.hero` metadata strip renders live `Tasks X/Y`, `N linked`, and `W words` stat pills computed from the note's blocks, and that the desktop right rail (`.side2`) renders `Linked from` (`BacklinksPanel`) and `Mentions` (`[[...]]` outgoing links).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/BlockEditorModal.test.tsx tests/BacklinksPanel.test.tsx tests/ColorPicker.test.tsx` (in `apps/web`)
Expected: FAIL on missing stat pills and `Mentions` rail.

- [ ] **Step 3: Restyle `BlockEditorModal.tsx` shell, `.paper`, `.hero.tint`, and `.side2` rail**

In `apps/web/src/components/editor/BlockEditorModal.tsx`:
- Style the top bar with `< All notes` back button (`text-notebook-accent`), keeping `PanelLeft` sidebar toggle, `ALargeSmall` formatting toggle, `Pin`, `ColorPicker` trigger, `NoteActionsMenu`, `Fullscreen` toggle, and `Close` (`X`).
- Wrap the editor body in `.edwrap` (`grid-cols-1 lg:grid-cols-[minmax(0,720px)_260px]` when `!isFullWidth`, or single full-width column when `isFullWidth`).
- Style `.paper` (`rounded-[22px] border border-notebook-line shadow-[var(--shadow)]`, tinted via `color-mix(in srgb, ${modalBg} 18%, var(--solid))` in dark mode when colored).
- Add `.hero.tint` inside `.paper` containing the editable title (`aria-label="Note title"`) and `.meta` row: Space `.chip` with `getSpaceDotColor`, Color `.chip` button opening `ColorPicker`, `.stat` pills (`Tasks done/total` + `.pb` progress bar, `linked`, `words`), and `Edited ...`.
- Render `.side2` right rail on desktop (`hidden lg:flex flex-col gap-3`) with `BacklinksPanel` (`Linked from`) and outgoing `Mentions` (`[[...]]` links parsed from blocks), while keeping `BacklinksPanel` accessible below blocks on `< lg` viewports.

- [ ] **Step 4: Restyle `BacklinksPanel.tsx`, `InNoteSidebar.tsx`, and `ColorPicker.tsx`**

Apply `.glass` (`rounded-[18px] border border-notebook-line bg-notebook-panel`) styling to `BacklinksPanel`, `InNoteSidebar`, and `ColorPicker` (keeping all 12 `KEEP_COLORS` hexes and `aria-label` attributes untouched).

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run tests/BlockEditorModal.test.tsx tests/BacklinksPanel.test.tsx tests/InNoteSidebar.test.tsx tests/ColorPicker.test.tsx` (in `apps/web`)
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/components/editor/BlockEditorModal.tsx apps/web/src/components/editor/BacklinksPanel.tsx apps/web/src/components/editor/InNoteSidebar.tsx apps/web/src/components/ColorPicker.tsx apps/web/tests/BlockEditorModal.test.tsx
git commit -m "feat(web): redesign BlockEditorModal paper, hero stat pills, and backlinks rail"
```

---

### Task 6: Editor Blocks, Slash Menu, Formatting Bar & Floating Toolbar

**Files:**
- Modify: `apps/web/src/components/editor/blocks/TextBlock.tsx`
- Modify: `apps/web/src/components/editor/blocks/ChecklistBlock.tsx:69-114`
- Modify: `apps/web/src/components/editor/blocks/TableBlock.tsx`
- Modify: `apps/web/src/components/editor/blocks/ToggleBlock.tsx`
- Modify: `apps/web/src/components/editor/blocks/ImageBlock.tsx`
- Modify: `apps/web/src/components/editor/blocks/ColumnsBlock.tsx`
- Modify: `apps/web/src/components/editor/SlashCommandMenu.tsx`
- Modify: `apps/web/src/components/editor/FormattingBar.tsx`
- Modify: `apps/web/src/components/editor/EditorToolbar.tsx:22-111`
- Test: `apps/web/tests/TextBlock.test.tsx`
- Test: `apps/web/tests/ChecklistBlock.test.tsx`
- Test: `apps/web/tests/TableBlock.test.tsx`
- Test: `apps/web/tests/ToggleBlock.test.tsx`
- Test: `apps/web/tests/FormattingBar.test.tsx`

**Interfaces:**
- Consumes: CSS tokens `--soft`, `--line`, `--solid`, `--accent`, `--yellow`, `--ink`, `--muted` from Task 1.
- Produces: Updated visual classes across all 6 block components and toolbars with zero prop/callback signature changes.

- [ ] **Step 1: Write the failing test**

In `apps/web/tests/ChecklistBlock.test.tsx`, add an assertion that checklist rows render with rounded card/row styling (`rounded-[14px]`) and circular checkbox buttons (`rounded-full`).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/ChecklistBlock.test.tsx` (in `apps/web`)
Expected: FAIL (`rounded-full` not present on checklist checkbox button).

- [ ] **Step 3: Restyle `TextBlock.tsx`, `ChecklistBlock.tsx`, `TableBlock.tsx`, `ToggleBlock.tsx`, `ImageBlock.tsx`, `ColumnsBlock.tsx`**

- `TextBlock.tsx`: Apply `.blk` typography (`16.5px` / `leading-[1.6]`), `h1`/`h2`/`h3` tracking-tight, and `.wl` `[[wiki-link]]` styling (`text-notebook-accent underline decoration-notebook-accent/35 underline-offset-[3px]`).
- `ChecklistBlock.tsx`: Style each `.todo` row with `rounded-[14px] bg-notebook-soft px-3.5 py-2.5` and circular `rounded-full` `.ck` checkbox (`bg-[var(--yellow)] border-[var(--yellow)]` when checked).
- `TableBlock.tsx`: Wrap table in `.tbl-wrap` (`rounded-[18px] border border-notebook-line bg-notebook-solid overflow-auto`), style cell focus with `inset 0 0 0 2px var(--accent)`, and restyle `+ Row` / `+ Column` / `− Row` / `− Column` buttons as `.tbtools` pills (`rounded-full bg-notebook-soft text-notebook-muted`).
- `ToggleBlock.tsx`, `ImageBlock.tsx`, `ColumnsBlock.tsx`: Update borders, surfaces, and focus rings to `border-notebook-line`, `bg-notebook-soft`, and `var(--accent)`.

- [ ] **Step 4: Restyle `SlashCommandMenu.tsx`, `FormattingBar.tsx`, and `EditorToolbar.tsx`**

- `SlashCommandMenu.tsx`: `.glass` `rounded-[18px] w-[250px] p-1.5 shadow-2xl`, `--accent` icons, and `bg-notebook-accent/15` active `.sel` row.
- `FormattingBar.tsx` & `EditorToolbar.tsx`: `.glass` floating pill (`rounded-2xl shadow-[var(--shadow)]`) with `text-notebook-muted hover:bg-notebook-soft hover:text-notebook-ink` buttons, preserving `save-status-indicator`, `retry-sync-btn`, and all formatting controls.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run tests/TextBlock.test.tsx tests/ChecklistBlock.test.tsx tests/TableBlock.test.tsx tests/ToggleBlock.test.tsx tests/FormattingBar.test.tsx tests/ColumnsBlock.test.tsx tests/ImageBlock.test.tsx` (in `apps/web`)
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/components/editor/blocks/ apps/web/src/components/editor/SlashCommandMenu.tsx apps/web/src/components/editor/FormattingBar.tsx apps/web/src/components/editor/EditorToolbar.tsx apps/web/tests/ChecklistBlock.test.tsx
git commit -m "feat(web): restyle editor blocks, slash menu, and floating toolbars"
```

---

### Task 7: Secondary Pages (Archive, Settings, Login, Setup) & Full Verification

**Files:**
- Modify: `apps/web/src/pages/ArchivePage.tsx:120-218`
- Modify: `apps/web/src/pages/SettingsPage.tsx:120-649`
- Modify: `apps/web/src/pages/LoginPage.tsx:120-640`
- Modify: `apps/web/src/pages/SetupPage.tsx:29-87`
- Test: `apps/web/tests/ArchivePage.test.tsx`
- Test: `apps/web/tests/SettingsPage.test.tsx`
- Test: `apps/web/tests/LoginPage.test.tsx`

**Interfaces:**
- Consumes: `useTheme().accent`, `useTheme().setAccent`, `ACCENT_PALETTES` from Task 1; `NoteGrid` from Task 4.
- Produces: Consistent glass & pastel aesthetic across all unauthenticated and secondary authenticated pages.

- [ ] **Step 1: Write the failing test**

In `apps/web/tests/SettingsPage.test.tsx`, add a test verifying the Appearance section renders the 6 accent color buttons (`blue`, `indigo`, `violet`, `teal`, `green`, `rose`) and clicking one updates `useTheme().accent`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/SettingsPage.test.tsx` (in `apps/web`)
Expected: FAIL on missing accent buttons in `SettingsPage`.

- [ ] **Step 3: Restyle `ArchivePage.tsx`, `SettingsPage.tsx`, `LoginPage.tsx`, and `SetupPage.tsx`**

- `ArchivePage.tsx`: Use the `.top` glass header, `Archive` hero heading (`clamp(30px,4.2vw,40px)`), and masonry `NoteGrid` (`showArchived={true}`).
- `SettingsPage.tsx`: Style all sections (`Appearance`, `Editor Layout`, `Profile`, `Security`, `Account`) as `.glass` `rounded-[22px]` cards with `--line` borders, add the 6-swatch Accent picker in `Appearance`, and use `--accent` primary buttons.
- `LoginPage.tsx` & `SetupPage.tsx`: Center a `.glass` `rounded-[22px]` card (`shadow-[var(--shadow)]`) over `--bg` + `--glow`, with `.mark` / `/logo.png` brand header, `--soft` segmented mode tabs (`Sign In` / `Create Account`), `--soft` inputs with `--accent` focus ring, and `--accent` submit buttons.

- [ ] **Step 4: Run full workspace tests and builds**

Run: `npm test -- --run` (at repo root)
Expected: All `@notebook/shared`, `@notebook/mobile`, and `@notebook/web` test suites PASS (0 failed).
Run: `npm run build` (at repo root) and `node apps/desktop/scripts/prepare-web.mjs`
Expected: TypeScript + Vite build succeeds and copies `apps/web/dist` to `apps/desktop/web-dist` with exit code 0.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/pages/ArchivePage.tsx apps/web/src/pages/SettingsPage.tsx apps/web/src/pages/LoginPage.tsx apps/web/src/pages/SetupPage.tsx apps/web/tests/SettingsPage.test.tsx
git commit -m "feat(web): restyle Archive, Settings, Login, and Setup pages to match redesign"
```
