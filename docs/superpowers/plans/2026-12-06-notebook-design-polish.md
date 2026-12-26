# NoteBook Design Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply NoteBook's selected design polish — shared rounded corner radii, rounded to-do row cards with a derived `X of Y` progress bar, `20px` curved tables with horizontal row dividers, and Space-derived tag pills/dots — across `apps/web` and `apps/mobile` while keeping the current stone neutrals, 12 Keep note colors, dark mode, and all data/API contracts intact.

**Architecture:** First define shared radius tokens in `apps/web` (`tailwind.config.js`, `index.css`) and `apps/mobile` (`ThemeContext.tsx`) along with a deterministic `getSpaceDotColor(spaceId)` helper. Then update web surfaces (shell/sidebar/search/cards, checklist/table/editor/menus, auth/settings/archive) and mobile screens/components (`NotesGridScreen`, `MobileNoteCard`, `MobileSideMenu`, `MobileChecklistBlock`, `MobileTableBlock`, `BlockToolbar`, auth/settings) in small, independently testable tasks.

**Tech Stack:** React 18, TypeScript, Tailwind CSS 3, Vite, Vitest (`apps/web`), React Native / Expo 51 (`apps/mobile`).

**Spec:** `/workspace/My-NoteBook/docs/superpowers/specs/2026-12-06-notebook-design-polish-design.md`

## Global Constraints

- **Zero backend/DB/shared-type changes:** Do not modify `backend/` or `packages/shared/`.
- **Preserve color & storage contracts:** Keep all 12 `KEEP_COLORS` hexes, `DARK_NOTE_COLORS` keys, `localStorage` keys, `aria-label`s, `title`s, `role`s, and test-asserted Tailwind classes (`max-w-4xl`, `max-w-full`, `rounded-2xl`, `rounded-none`, `z-30`, `translate-x-0`, `font-semibold`, `animate-menu-enter`, `w-[72px]`).
- **Fixed-position menu safety:** Never add `transform`, `filter`, or `backdrop-filter` to ancestors of `position:fixed` menus (`BlockActionsMenu`, `TableContextMenus`, `SideMenu`, `NoteCard` pickers).
- **Sticky & slash-menu safety:** Never add `overflow:hidden` or `overflow:auto` to ancestors of `position:sticky` headers or around `SlashCommandMenu`.
- **Drag-and-drop safety:** Never animate margins or transforms on editor block rows or `.masonry-item` wrappers.

## Review Focus

- **Table resize, selection & context menus:** Removing vertical cell borders and adding `rounded-[20px]` directly on `<table>` must not break `w-[72px]`, `selectedRange` box-shadow, resize handles, or `TableContextMenus` positioning.
- **Checklist keyboard & inline runs:** Wrapping each checklist item in a rounded row card (`16px`) must preserve `role="checkbox"`, `StyleRun` rendering, Enter/Backspace item creation/deletion, and undo/redo history.
- **Space tag dots with missing/null `spaceId`:** `getSpaceDotColor` must handle empty or unknown IDs safely without throwing, and notes without a Space must render cleanly without an empty pill.
- **Dark mode contrast:** All new row card backgrounds (`bg-stone-50/90 dark:bg-stone-800/60`), table borders (`border-stone-200/90 dark:border-stone-700/80`), and Space pill badges (`bg-white/75 dark:bg-stone-900/60`) must remain legible in both light and dark modes.
- **Mobile `THEME_RADII` backward compatibility:** Exporting `THEME_RADII` from `apps/mobile/src/context/ThemeContext.tsx` must not alter `lightThemeColors` or `darkThemeColors` hex values asserted by `ThemeContext.test.ts`.

---

## File Structure

- **Web Tokens & Helpers:** `apps/web/tailwind.config.js`, `apps/web/src/components/SpaceSelector.tsx` (`getSpaceDotColor`), `apps/web/tests/colorContract.test.ts`
- **Web Shell, Cards & Secondary Pages:** `apps/web/src/components/SideMenu.tsx`, `apps/web/src/components/SearchBar.tsx`, `apps/web/src/components/QuickCaptureBar.tsx`, `apps/web/src/components/NoteCard.tsx`, `apps/web/src/pages/LoginPage.tsx`, `apps/web/src/pages/SetupPage.tsx`, `apps/web/src/pages/SettingsPage.tsx`, `apps/web/src/pages/ArchivePage.tsx`
- **Web Checklist, Table & Editor Corners:** `apps/web/src/components/editor/blocks/ChecklistBlock.tsx`, `apps/web/src/components/editor/blocks/TableBlock.tsx`, `apps/web/src/components/editor/SlashCommandMenu.tsx`, `apps/web/src/components/editor/BlockActionsMenu.tsx`, `apps/web/src/components/editor/NoteActionsMenu.tsx`, `apps/web/src/components/editor/FormattingBar.tsx`, `apps/web/src/components/editor/EditorToolbar.tsx`
- **Mobile Tokens, Home, Note Detail & Blocks:** `apps/mobile/src/context/ThemeContext.tsx`, `apps/mobile/src/components/MobileSpaceSelector.tsx` (`getSpaceDotColor`), `apps/mobile/src/components/MobileSideMenu.tsx`, `apps/mobile/src/components/MobileNoteCard.tsx`, `apps/mobile/src/components/MobileSearchBar.tsx`, `apps/mobile/src/screens/NotesGridScreen.tsx`, `apps/mobile/src/screens/NoteDetailScreen.tsx`, `apps/mobile/src/screens/LoginScreen.tsx`, `apps/mobile/src/screens/SettingsScreen.tsx`, `apps/mobile/src/components/editor/MobileChecklistBlock.tsx`, `apps/mobile/src/components/editor/MobileTableBlock.tsx`, `apps/mobile/src/components/editor/BlockToolbar.tsx`

---

### Task 1: Web Radius Tokens, `getSpaceDotColor` & Color Contract Guard

**Files:**
- Modify: `apps/web/tailwind.config.js`
- Modify: `apps/web/src/components/SpaceSelector.tsx`
- Create: `apps/web/tests/colorContract.test.ts`

**Interfaces:**
- Produces: `borderRadius` tokens (`nav: '14px'`, `row: '16px'`, `table: '20px'`, `card: '24px'`, `panel: '28px'`) in `tailwind.config.js`, and `export function getSpaceDotColor(spaceId: string): string` in `SpaceSelector.tsx`.

- [ ] **Step 1: Write failing test in `apps/web/tests/colorContract.test.ts`**

Assert that `KEEP_COLORS` (from `ColorPicker.tsx`) has all 12 original hexes, `DARK_NOTE_COLORS` (from `ThemeContext.tsx`) has all 12 keys, and `getSpaceDotColor('space-1')` returns a deterministic hex from `['#FF7A59', '#2BC7A0', '#FFC857', '#6366F1', '#EC4899']`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --workspace=@notebook/web test -- tests/colorContract.test.ts`
Expected: FAIL with `getSpaceDotColor` not defined.

- [ ] **Step 3: Add radius tokens in `tailwind.config.js` and `getSpaceDotColor` in `SpaceSelector.tsx`**

- [ ] **Step 4: Run test to verify it passes**

Run: `npm --workspace=@notebook/web test -- tests/colorContract.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/tailwind.config.js apps/web/src/components/SpaceSelector.tsx apps/web/tests/colorContract.test.ts
git commit -m "feat(web): add shared radius tokens, getSpaceDotColor, and color contract test"
```

---

### Task 2: Web Checklist To-Do Cards & Progress Bar

**Files:**
- Modify: `apps/web/src/components/editor/blocks/ChecklistBlock.tsx`
- Test: `apps/web/tests/ChecklistBlock.test.tsx`

**Interfaces:**
- Consumes: `rounded-row` (`16px`) token from Task 1.
- Produces: Progress header (`{doneCount} of {items.length}` + `h-2 rounded-full` track/fill) and rounded row cards (`rounded-row bg-stone-50/90 dark:bg-stone-800/60 px-3.5 py-2.5`) preserving `role="checkbox"`, `StyleRun` formatting, and keyboard handlers.

- [ ] **Step 1: Write failing test in `apps/web/tests/ChecklistBlock.test.tsx`**

Assert that rendering a 3-item checklist with 1 checked item displays `1 of 3` and a progress bar fill with `width: 33%`, and that checklist rows have `rounded-row` (`rounded-[16px]`).

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --workspace=@notebook/web test -- tests/ChecklistBlock.test.tsx`
Expected: FAIL on missing progress bar / `1 of 3` text.

- [ ] **Step 3: Implement progress bar and rounded row cards in `ChecklistBlock.tsx`**

- [ ] **Step 4: Run test to verify it passes**

Run: `npm --workspace=@notebook/web test -- tests/ChecklistBlock.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/editor/blocks/ChecklistBlock.tsx apps/web/tests/ChecklistBlock.test.tsx
git commit -m "feat(web): restyle ChecklistBlock with rounded row cards and progress bar"
```

---

### Task 3: Web Curved Tables (`20px` Border & Horizontal Row Dividers)

**Files:**
- Modify: `apps/web/src/components/editor/blocks/TableBlock.tsx`
- Test: `apps/web/tests/TableBlock.test.tsx`

**Interfaces:**
- Produces: `<table>` with `border-separate border-spacing-0 rounded-[20px] border border-stone-200/90 dark:border-stone-700/80 overflow-hidden`, horizontal row dividers (`border-t border-stone-200/80 dark:border-stone-700/70`) without vertical cell gridlines, and uppercase `text-xs tracking-[0.06em]` header styling — while keeping `w-[72px]`, resize dividers, drag handles, and `TableContextMenus` intact.

- [ ] **Step 1: Write failing test in `apps/web/tests/TableBlock.test.tsx`**

Assert that `container.querySelector('table')` has `rounded-[20px]` and `border-separate` while `.overflow-x-auto` remains unbordered.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --workspace=@notebook/web test -- tests/TableBlock.test.tsx`
Expected: FAIL on `rounded-[20px]` on `<table>`.

- [ ] **Step 3: Update `TableBlock.tsx` table border, horizontal dividers, and header styling**

Update any existing `border-stone-200/90` cell assertion in `TableBlock.test.tsx` if needed in the same commit.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm --workspace=@notebook/web test -- tests/TableBlock.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/editor/blocks/TableBlock.tsx apps/web/tests/TableBlock.test.tsx
git commit -m "feat(web): apply curved 20px table border and horizontal row dividers"
```

---

### Task 4: Web Space Tag Pills, Rounded Corners on Shell, Cards, Menus & Secondary Pages

**Files:**
- Modify: `apps/web/src/components/SideMenu.tsx`
- Modify: `apps/web/src/components/NoteCard.tsx`
- Modify: `apps/web/src/components/SearchBar.tsx`
- Modify: `apps/web/src/components/QuickCaptureBar.tsx`
- Modify: `apps/web/src/components/editor/SlashCommandMenu.tsx`
- Modify: `apps/web/src/components/editor/BlockActionsMenu.tsx`
- Modify: `apps/web/src/components/editor/NoteActionsMenu.tsx`
- Modify: `apps/web/src/components/editor/FormattingBar.tsx`
- Modify: `apps/web/src/components/editor/EditorToolbar.tsx`
- Modify: `apps/web/src/pages/LoginPage.tsx`
- Modify: `apps/web/src/pages/SetupPage.tsx`
- Modify: `apps/web/src/pages/SettingsPage.tsx`
- Modify: `apps/web/src/pages/ArchivePage.tsx`
- Test: `apps/web/tests/NoteCard.test.tsx`, `apps/web/tests/SideMenu.test.tsx`, `apps/web/tests/SearchBar.test.tsx`, `apps/web/tests/LoginPage.test.tsx`, `apps/web/tests/SettingsPage.test.tsx`, `apps/web/tests/ArchivePage.test.tsx`

**Interfaces:**
- Consumes: `getSpaceDotColor(spaceId)` and `rounded-nav`, `rounded-row`, `rounded-table`, `rounded-card`, `rounded-panel` from Task 1.
- Produces: Space colored dots in `SideMenu`, Space tag pill badges in `NoteCard`, pill `SearchBar`, and consistent rounded corners across editor menus, toolbars, and auth/settings/archive pages (keeping all asserted classes & labels intact).

- [ ] **Step 1: Add failing test in `apps/web/tests/NoteCard.test.tsx` for Space tag pill with colored dot**

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --workspace=@notebook/web test -- tests/NoteCard.test.tsx`
Expected: FAIL on missing Space tag pill / dot element.

- [ ] **Step 3: Apply Space dot/pill styling and rounded corners across listed web components & pages**

- [ ] **Step 4: Run affected web tests**

Run: `npm --workspace=@notebook/web test -- tests/NoteCard.test.tsx tests/SideMenu.test.tsx tests/SearchBar.test.tsx tests/LoginPage.test.tsx tests/SettingsPage.test.tsx tests/ArchivePage.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/ apps/web/tests/NoteCard.test.tsx
git commit -m "feat(web): add Space tag pills/dots and rounded corners across web UI"
```

---

### Task 5: Mobile Radius Tokens, Space Tags, Checklist Cards, Curved Tables & Rounded Corners

**Files:**
- Modify: `apps/mobile/src/context/ThemeContext.tsx`
- Modify: `apps/mobile/src/components/MobileSpaceSelector.tsx`
- Modify: `apps/mobile/src/components/MobileSideMenu.tsx`
- Modify: `apps/mobile/src/components/MobileNoteCard.tsx`
- Modify: `apps/mobile/src/components/MobileSearchBar.tsx`
- Modify: `apps/mobile/src/screens/NotesGridScreen.tsx`
- Modify: `apps/mobile/src/screens/NoteDetailScreen.tsx`
- Modify: `apps/mobile/src/screens/LoginScreen.tsx`
- Modify: `apps/mobile/src/screens/SettingsScreen.tsx`
- Modify: `apps/mobile/src/components/editor/MobileChecklistBlock.tsx`
- Modify: `apps/mobile/src/components/editor/MobileTableBlock.tsx`
- Modify: `apps/mobile/src/components/editor/BlockToolbar.tsx`
- Test: `apps/mobile/tests/ThemeContext.test.ts`, `apps/mobile/tests/NotesGridScreen.test.ts`, `apps/mobile/tests/MobileSearchBar.test.ts`, `apps/mobile/tests/MobileSideMenu.test.ts`, `apps/mobile/tests/MobileChecklist.test.ts`

**Interfaces:**
- Produces: `THEME_RADII` (`{ nav: 14, row: 16, table: 20, card: 24, panel: 28, pill: 999 }`) in `ThemeContext.tsx`, `getSpaceDotColor(spaceId)` in `MobileSpaceSelector.tsx`, `MobileChecklistBlock` rounded row cards + `X of Y` progress bar, `MobileTableBlock` `borderRadius: 20` + horizontal dividers, Space pill badges on `MobileNoteCard`, and rounded corners on mobile screens/toolbars.

- [ ] **Step 1: Write failing test in `apps/mobile/tests/ThemeContext.test.ts` for `THEME_RADII`**

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --workspace=@notebook/mobile test -- tests/ThemeContext.test.ts`
Expected: FAIL on `THEME_RADII` undefined.

- [ ] **Step 3: Implement `THEME_RADII`, `getSpaceDotColor`, checklist progress/cards, curved table, Space pills, and rounded corners across `apps/mobile`**

- [ ] **Step 4: Run mobile tests**

Run: `npm --workspace=@notebook/mobile test -- tests/ThemeContext.test.ts tests/NotesGridScreen.test.ts tests/MobileSearchBar.test.ts tests/MobileSideMenu.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/src/ apps/mobile/tests/ThemeContext.test.ts
git commit -m "feat(mobile): add THEME_RADII, checklist progress, curved tables, and Space tags"
```

---

### Task 6: Full Gate Verification

**Files:**
- Verify: `packages/shared`, `apps/web`, `apps/mobile`

- [ ] **Step 1: Build `@notebook/shared` and `@notebook/web`**

Run: `npm --prefix packages/shared run build && npm --prefix apps/web run build`
Expected: 0 TypeScript or Vite errors.

- [ ] **Step 2: Run full `@notebook/web` test suite**

Run: `npx vitest run --root apps/web`
Expected: All 35 test files pass (370+ tests).

- [ ] **Step 3: Run `@notebook/mobile` test suite**

Run: `npm --workspace=@notebook/mobile test`
Expected: Verify all mobile test files.
