# NoteBook Design Polish & Selected Elements Migration

**Date:** 2026-12-06
**Status:** Draft (pending builder check & user approval)
**Baseline Commit:** `81e6a00`
**Scope:** `apps/web` and `apps/mobile` UI-only. Zero backend, database, or API changes.

---

## 1. Intent & Why

Keep **NoteBook’s** existing app structure, stone neutral palette, 12 Keep note colors, and light/dark/system themes intact, while bringing in the four highest-impact visual elements from the reference design:

1. **To-do cards (`ChecklistBlock` / `MobileChecklistBlock`):** Rounded row cards with a derived `X of Y` completion progress bar.
2. **Curved tables (`TableBlock` / `MobileTableBlock`):** `20px` rounded outer table border with clean horizontal row dividers and no vertical cell gridlines, preserving all existing table interactions (resize, drag reorder, range selection, TSV/CSV paste, context menus).
3. **Rounded corners app-wide:** Consistent, softer corner radii across cards, search bar, sidebar items, editor modal, menus, and secondary pages (Login, Setup, Settings, Archive) on both web and mobile.
4. **Tags mapped to Spaces:** Pill badges and sidebar dot indicators derived deterministically from existing `SpaceDto` items on the client (no DB schema or API changes).

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Define shared radius tokens in `apps/web/tailwind.config.js` / `apps/web/src/index.css` and `apps/mobile/src/context/ThemeContext.tsx` (or `tokens.ts`).
- Apply rounded corners uniformly across `apps/web` (home, archive, settings, login, setup, sidebar, header, cards, editor, menus) and `apps/mobile` (grid, cards, search, side menu, note detail, editor blocks, toolbars).
- Restyle checklists on web and mobile with rounded row cards and a live `X of Y` progress bar computed from `items.filter(i => i.checked).length / items.length`.
- Restyle tables on web and mobile with `rounded-[20px]` directly on `<table>` (web) / table container (mobile), soft outer border, and horizontal row dividers (`border-t`) without vertical cell borders.
- Render Space-derived tag pills on `NoteCard` / `MobileNoteCard` and colored dots on `SideMenu` / `MobileSideMenu` using a deterministic client-side palette (`['#FF7A59', '#2BC7A0', '#FFC857', '#6366F1', '#EC4899']` hashed by `space.id`).

### Non-Goals
- No changes to `packages/shared` types, validators, or `formatting/colors.ts`.
- No changes to `backend/` (.NET API, EF Core models, PostgreSQL schema).
- No replacement of the stone neutral palette, 12 `KEEP_COLORS`, or `DARK_NOTE_COLORS`.
- No AI ("Ask AI") or collaboration ("Share" / avatars) placeholder buttons.
- No routing changes (keep state-based navigation in `App.tsx`).

### Anti-Goals
- Never add `transform`, `filter`, or `backdrop-filter` to ancestors of `position:fixed` menus (`BlockActionsMenu`, `TableContextMenus`, `SideMenu`, `NoteCard` pickers).
- Never add `overflow:hidden` or `overflow:auto` to ancestors of `position:sticky` headers (`Header`, `ArchivePage`, `SettingsPage`) or around `SlashCommandMenu`.
- Never animate margins or transforms on editor block rows (breaks `dragState` midpoint calculations) or `masonry-item` wrappers.
- Never remove or rename test-asserted Tailwind classes (`max-w-4xl`, `max-w-full`, `rounded-2xl`, `rounded-none`, `z-30`, `translate-x-0`, `font-semibold`, `animate-menu-enter`, `w-[72px]`), `aria-label`s, `title`s, `role`s, or `localStorage` keys.

---

## 3. Approaches Considered

### Approach 1 — Targeted Component Polish
Update only `ChecklistBlock`, `TableBlock`, Space tag pills, and corner radii on main home/editor surfaces, leaving Login, Setup, Settings, and Archive untouched.
- **Pros:** Smaller diff, fewer files touched.
- **Cons:** Corner radius language feels inconsistent when navigating to Settings, Archive, or Login/Setup.

### Approach 2 — App-Wide Radius Pass + Component Polish + Mobile (Selected)
1. Add shared radius tokens (`nav: 14px`, `row: 16px`, `table: 20px`, `card: 24px`, `modal: 28px`, `pill: 9999px`) in `apps/web` and `apps/mobile`.
2. Apply rounded corners across all web pages (Home, Archive, Settings, Login, Setup, SideMenu, Header, Editor, Menus) and mobile screens (`NotesGridScreen`, `NoteDetailScreen`, `ArchiveScreen`, `SettingsScreen`, `LoginScreen`, `MobileSideMenu`).
3. Implement the to-do row cards + derived progress bar, curved `20px` tables, and Space-derived tag pills on both web and mobile.
- **Why chosen:** Gives the entire app (web + mobile) a cohesive, modern rounded feel while keeping the current colors, dark mode, and architecture 100% intact.

---

## 4. Detailed Design

### 4.1 Shared Radius & Surface Tokens
- **Web (`apps/web/tailwind.config.js`):**
  - `borderRadius.nav`: `'14px'`
  - `borderRadius.row`: `'16px'`
  - `borderRadius.table`: `'20px'`
  - `borderRadius.card`: `'24px'`
  - `borderRadius.panel`: `'28px'`
  - Preserve existing `rounded-2xl` / `rounded-none` wherever tests assert them (add new radii on inner surfaces or non-asserted elements).
- **Mobile (`apps/mobile/src/context/ThemeContext.tsx`):**
  - Export `THEME_RADII = { nav: 14, row: 16, table: 20, card: 24, panel: 28, pill: 999 }` alongside `lightThemeColors` / `darkThemeColors` (keeping existing color hexes unchanged).

### 4.2 To-Do Cards & Progress Bar (`ChecklistBlock` & `MobileChecklistBlock`)
- **Progress Header:** When `items.length > 0`, render a compact progress bar above the checklist items:
  - Label: `{doneCount} of {items.length}` (tabular/bold muted text).
  - Track: `h-2 rounded-full bg-stone-200/80 dark:bg-stone-800 overflow-hidden`.
  - Fill: `h-full rounded-full bg-stone-800 dark:bg-stone-200 transition-all duration-300` (width `${Math.round((doneCount / items.length) * 100)}%`; respects `prefers-reduced-motion`).
- **Row Cards:** Each checklist item renders as a rounded row (`rounded-row` / `16px`, `bg-stone-50/90 dark:bg-stone-800/60`, `px-3.5 py-2.5`) with rounded checkbox (`rounded-[7px]` when checked, `rounded-[6px]` when open) while keeping `<input type="checkbox">` / `role="checkbox"` and existing keyboard/paste/run handlers untouched.

### 4.3 Curved Tables (`TableBlock` & `MobileTableBlock`)
- **Web (`TableBlock.tsx`):**
  - Keep `.overflow-x-auto` wrapper unbordered so horizontal scrolling and context menus are never clipped.
  - Style `<table>` with `border-separate border-spacing-0 rounded-[20px] border border-stone-200/90 dark:border-stone-700/80 overflow-hidden`.
  - Replace full-box cell borders with horizontal row dividers (`border-t border-stone-200/80 dark:border-stone-700/70`) on cells; no vertical cell gridlines.
  - Header row: uppercase `text-xs tracking-[0.06em] text-stone-500 dark:text-stone-400`.
  - Row hover: subtle `hover:bg-stone-100/70 dark:hover:bg-stone-800/50`.
  - Preserve all `w-[72px]`, column resize dividers, drag handles, `selectedRange` box-shadow, and `TableContextMenus`.
- **Mobile (`MobileTableBlock.tsx`):**
  - Wrap horizontal `ScrollView` table in `borderRadius: 20`, `borderWidth: 1`, `borderColor: colors.border`, `overflow: 'hidden'`, with horizontal row dividers (`borderTopWidth: 1`) and no vertical cell borders.

### 4.4 Space-Derived Tags & Colored Dots
- Add a pure helper `getSpaceDotColor(spaceId: string): string` (in `apps/web/src/components/SpaceSelector.tsx` or a small UI helper, and mirrored in `apps/mobile`) that hashes `spaceId` into `['#FF7A59', '#2BC7A0', '#FFC857', '#6366F1', '#EC4899']`.
- **Sidebar (`SideMenu` & `MobileSideMenu`):** Show the 8–10px colored dot next to each Space item.
- **Cards (`NoteCard` & `MobileNoteCard`):** Render the note's Space as a rounded-full pill badge (`bg-white/75 dark:bg-stone-900/60 px-2.5 py-1 rounded-full text-xs font-semibold`) with its colored dot.

### 4.5 Rounded Corners App-Wide
- **Web:** `NoteCard` (`rounded-[24px]`), `SearchBar` (`rounded-full`), `QuickCaptureBar` (`rounded-[24px]`), `SideMenu` nav items (`rounded-[14px]`), `SlashCommandMenu` (`rounded-[20px]`), `BlockActionsMenu` / `NoteActionsMenu` (`rounded-[16px]`), `FormattingBar` / `EditorToolbar` (`rounded-full` / `rounded-[20px]`), `LoginPage` / `SetupPage` / `SettingsPage` cards (`rounded-[28px]`) & inputs/buttons (`rounded-[14px]` / `rounded-full`).
- **Mobile:** `MobileNoteCard` (`borderRadius: 24`), `MobileSearchBar` (`borderRadius: 999`), `NotesGridScreen` filter chips & FAB (`borderRadius: 999`), `BlockToolbar` (`borderTopLeftRadius: 24, borderTopRightRadius: 24`, button `borderRadius: 14`), `LoginScreen` / `SettingsScreen` cards (`borderRadius: 24`).

---

## 5. Verification Plan
- `npm --prefix packages/shared run build && npm --prefix packages/shared test`
- `npm --prefix apps/web run build && npm --prefix apps/web test` (all 34+ test files green)
- `npm --prefix apps/mobile test` (all 17 test files checked)
- Manual light/dark visual check on Home, Archive, Settings, Login, Note Editor (checklist, table, slash menu, drag-and-drop).
