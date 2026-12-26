# NoteBook Design Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate NoteBook's web (`apps/web`) and mobile (`apps/mobile`) UI to the calm, lavender-and-violet design system in `/workspace/My-NoteBook/new design.json` while preserving the **NoteBook** name, existing interactive features, and dark mode support.

**Architecture:** Introduce the new design tokens (CSS custom properties, Tailwind theme extension, pastel 160deg card gradients, animation keyframes, and reduced-motion rules) in `apps/web` and `ThemeContext` tokens in `apps/mobile`. Then update the shell/navigation, home grid/cards, and inside-a-note editor/blocks across web and mobile in incremental, independently testable tasks, finishing with full workspace test & build verification (including `apps/desktop`).

**Tech Stack:** React 18, TypeScript, Tailwind CSS 3, Vite, Vitest (`apps/web`), React Native / Expo 51 (`apps/mobile`), Electrobun (`apps/desktop`).

**Spec:** `/workspace/My-NoteBook/new design.json`

## Global Constraints

- **Brand Name:** Keep **NoteBook** everywhere (`<title>`, wordmark, logo alt, manifest, mobile headers) — do NOT rename to "Plume".
- **Typography:** Load `Plus Jakarta Sans` weights `500;700;800` with fallback `system-ui, sans-serif`.
- **Light Theme Ground & Ink:** Page background `#F7F6FB`, surface `#FFFFFF`, primary ink `#1B1740`, body text `#3A3566`, muted text `#5B5780`, soft border `#EEEAFB`, todo row `#FAF9FF`, callout/row hover `#F4F1FF`, secondary button `#F1EEFF`.
- **Brand Violet & WCAG AA Fix:** Accent `#5B3FF0`, progress end `#9A82FF`, tint-100 `#ECE8FF`, tint-200 `#E6DFFF`, blob `#CFC4FF`. For `.sheen` primary buttons with white text, use `#6F52F5` (or darker) for the highlight stop instead of `#7C5CFF` so contrast stays ≥ 4.5:1 (fixing the `4.35:1` gap noted in `new design.json`).
- **Pastel Card Gradients (160deg):** Lilac `#EFEAFF → #DCD2FF`, Peach `#FFEBE3 → #FFD3C2`, Mint `#E2FAF1 → #BFEFE0`, Butter `#FFF6D9 → #FFE7A0`. Map existing NoteBook hex colors cleanly so persisted notes continue rendering without data migration, and retain dark-mode fallbacks in `ThemeContext`.
- **Motion & Accessibility:** Minimum 44px touch targets on interactive pills/toolbar buttons; `aria-hidden="true"` on decorative blobs and SVGs; `aria-label` on icon-only buttons; `@media (prefers-reduced-motion: reduce)` disables all animations/transitions and forces `.rise` elements to `opacity: 1`.
- **Preserve Functionality:** Keep Auth, Spaces/Folders, Search, Pin, Archive, Settings, Backlinks, Undo/Redo, Autosave, and all Block types (Text, Checklist, Table, Image, Toggle, Columns, Slash Menu).

## Review Focus

- **Existing persisted note colors:** Notes saved with legacy Keep hexes (e.g. `#faafa8`, `#fff8b8`, `#ffffff`) must map cleanly to the new pastel gradients in light mode and dark surfaces in dark mode without losing color picker selection.
- **Reduced motion & initial visibility:** Elements using `.rise` (`opacity: 0` start state) must become `opacity: 1` immediately when `prefers-reduced-motion: reduce` is active or in JSDOM/test environments.
- **Interactive state vs. decorative animations:** Checklist items and table progress bars must reflect real note data (checked count / total count) rather than hardcoded `2 of 5` or `40%` demo values.
- **Mobile & Web narrow viewports:** Fluid web sidebar + main panes (`flex-wrap`, `min-width: 0`) and `overflow-x: auto` table wrappers must never cause horizontal page overflow; mobile floating bottom nav must not obscure the last card in `FlatList`.
- **Test compatibility:** Existing Vitest suites (`apps/web/tests`, `apps/mobile/tests`, `packages/shared/tests`) rely on `ThemeContext`, `getNoteCardColor`, and accessible roles/labels — keep exported helper signatures backward-compatible.

---

## File Structure

- **Web Tokens & Base Styles:** `apps/web/index.html`, `apps/web/tailwind.config.js`, `apps/web/src/index.css`, `apps/web/src/context/ThemeContext.tsx`
- **Web Shell & Navigation:** `apps/web/src/App.tsx`, `apps/web/src/components/SideMenu.tsx`, `apps/web/src/components/Header.tsx`, `apps/web/src/components/SearchBar.tsx`, `apps/web/src/components/Avatar.tsx`
- **Web Home & Cards:** `apps/web/src/pages/HomePage.tsx`, `apps/web/src/pages/ArchivePage.tsx`, `apps/web/src/components/NoteGrid.tsx`, `apps/web/src/components/NoteCard.tsx`, `apps/web/src/components/ColorPicker.tsx`, `apps/web/src/components/QuickCaptureBar.tsx`
- **Web Note Editor & Blocks:** `apps/web/src/components/editor/BlockEditorModal.tsx`, `apps/web/src/components/editor/InNoteSidebar.tsx`, `apps/web/src/components/editor/EditorToolbar.tsx`, `apps/web/src/components/editor/SlashCommandMenu.tsx`, `apps/web/src/components/editor/blocks/ChecklistBlock.tsx`, `apps/web/src/components/editor/blocks/TableBlock.tsx`, `apps/web/src/components/editor/blocks/TextBlock.tsx`
- **Web Auth & Settings Pages:** `apps/web/src/pages/LoginPage.tsx`, `apps/web/src/pages/SetupPage.tsx`, `apps/web/src/pages/SettingsPage.tsx`
- **Mobile Tokens & Screens:** `apps/mobile/src/context/ThemeContext.tsx`, `apps/mobile/src/screens/NotesGridScreen.tsx`, `apps/mobile/src/components/MobileNoteCard.tsx`, `apps/mobile/src/components/MobileSearchBar.tsx`, `apps/mobile/src/components/MobileAvatar.tsx`, `apps/mobile/src/screens/NoteDetailScreen.tsx`, `apps/mobile/src/components/editor/MobileBlockEditor.tsx`, `apps/mobile/src/components/editor/MobileChecklistBlock.tsx`, `apps/mobile/src/components/editor/MobileTableBlock.tsx`, `apps/mobile/src/components/editor/BlockToolbar.tsx`

---

### Task 1: Web Design Tokens, Typography & Keyframes

**Files:**
- Modify: `apps/web/index.html`
- Modify: `apps/web/tailwind.config.js`
- Modify: `apps/web/src/index.css`
- Modify: `apps/web/src/context/ThemeContext.tsx`
- Test: `apps/web/tests/ThemeContext.test.tsx`

**Interfaces:**
- Produces: CSS custom properties (`--bg`, `--surface`, `--ink`, `--text`, `--muted`, `--accent`, `--accent-hi`, `--tint`, `--tint-2`, `--line`, `--coral`, `--mint`, `--sun`, `--r-card`, `--r-pill`, `--ease-out`, `--ease-pop`, `--shadow-hover`), utility classes (`.rise`, `.blob`, `.sheen`, `.bob`, `.lift`, `.nav`, `.tr`, `.tb`, `.grow`, `.pop`, `.cover`, `.live`, `.tick1`, `.caret`), and `getNoteCardGradient(color, isDark)` alongside `getNoteCardColor(color, isDark)`.

- [ ] **Step 1: Write failing tests for pastel gradient mapping & theme tokens**

In `apps/web/tests/ThemeContext.test.tsx`, add assertions verifying that `getNoteCardColor` / `getNoteCardGradient` map the new pastel keys (`lilac`, `peach`, `mint`, `butter`) and legacy Keep hexes to the expected light gradients (`#EFEAFF`/`#DCD2FF`, `#FFEBE3`/`#FFD3C2`, `#E2FAF1`/`#BFEFE0`, `#FFF6D9`/`#FFE7A0`) and preserve dark-mode surface fallbacks.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --workspace=@notebook/web test -- tests/ThemeContext.test.tsx`
Expected: FAIL on missing new pastel gradient mappings.

- [ ] **Step 3: Update `index.html`, `tailwind.config.js`, `index.css`, and `ThemeContext.tsx`**

1. `apps/web/index.html`: Load `Plus Jakarta Sans:wght@500;700;800`, keep `<title>NoteBook</title>`, update `<meta name="theme-color" content="#5B3FF0" />`, and set default body ground/ink (`bg-[#F7F6FB] text-[#1B1740] dark:bg-stone-950 dark:text-stone-100`).
2. `apps/web/tailwind.config.js`: Add `fontFamily.sans`, `colors` (`bg`, `ink`, `body`, `muted`, `accent`, `tint`, `coral`, `mint`, `sun`), `borderRadius` (`card: '24px'`, `editor: '28px'`, `article: '32px'`), and `transitionTimingFunction` (`out-soft`, `pop`) from `new design.json` while keeping `keep` colors for backward compatibility.
3. `apps/web/src/index.css`: Add `:root` custom properties, `@keyframes` (`rise`, `drift`, `blink`, `sheen`, `bob`, `grow`, `pop`, `hue`, `tick1`, `dot`), hover/transition helper classes (`.lift`, `.nav`, `.tr`, `.tb`), and `@media (prefers-reduced-motion: reduce)` rule disabling animations/transitions and forcing `.rise { opacity: 1; }`. Use `#6F52F5` as the `.sheen` highlight stop for WCAG AA contrast.
4. `apps/web/src/context/ThemeContext.tsx`: Add `PASTEL_GRADIENTS` (`lilac`, `peach`, `mint`, `butter`) and `getNoteCardGradient(color, isDark)` while keeping `getNoteCardColor` working for all existing callers/tests.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm --workspace=@notebook/web test -- tests/ThemeContext.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/index.html apps/web/tailwind.config.js apps/web/src/index.css apps/web/src/context/ThemeContext.tsx apps/web/tests/ThemeContext.test.tsx
git commit -m "feat(web): add lavender-violet design tokens, typography, and keyframes"
```

---

### Task 2: Web Shell, Ambient Blobs, Sidebar & Header

**Files:**
- Modify: `apps/web/src/App.tsx`
- Modify: `apps/web/src/components/SideMenu.tsx`
- Modify: `apps/web/src/components/Header.tsx`
- Modify: `apps/web/src/components/SearchBar.tsx`
- Modify: `apps/web/src/components/Avatar.tsx`
- Test: `apps/web/tests/SideMenu.test.tsx`, `apps/web/tests/Header.test.tsx`, `apps/web/tests/SearchBar.test.tsx`

**Interfaces:**
- Consumes: CSS classes (`.blob`, `.sheen`, `.bob`, `.nav`, `.rise`) and tokens from Task 1.
- Produces: Ambient two-blob background layer (`aria-hidden="true"`), updated `SideMenu` with `NoteBook` logo mark (`40x40`, `rounded-[14px]`, `#5B3FF0` + bobbing icon/mark), `.sheen` "New note" button (`rounded-[16px]`), nav items with right-aligned counts (`rounded-[14px]`, active `#ECE8FF`), and `Tags` / `Spaces` section with colored dots (`#FF7A59`, `#2BC7A0`, `#FFC857`); pill `SearchBar` (`rounded-full`, `bg-white`, `shadow-[0_4px_16px_rgba(60,40,160,0.08)]`).

- [ ] **Step 1: Write/update tests for `SideMenu`, `Header`, and `SearchBar`**

Update `apps/web/tests/SideMenu.test.tsx`, `apps/web/tests/Header.test.tsx`, and `apps/web/tests/SearchBar.test.tsx` to assert:
- **NoteBook** brand name is rendered (not "Plume").
- Nav items display note counts (`All notes`, `Archive`, `Settings`) and active item uses `#ECE8FF` / active styling.
- SearchBar renders with `aria-label="Search notes"` and pill styling.

- [ ] **Step 2: Run tests to verify current state / failures**

Run: `npm --workspace=@notebook/web test -- tests/SideMenu.test.tsx tests/Header.test.tsx tests/SearchBar.test.tsx`
Expected: FAIL on new count/label/style assertions.

- [ ] **Step 3: Implement ambient blobs, `SideMenu`, `Header`, `SearchBar`, and `Avatar` updates**

- `apps/web/src/App.tsx`: Wrap main shell in `relative overflow-x-hidden bg-[#F7F6FB] dark:bg-stone-950` and render 2 `aria-hidden="true"` ambient `.blob` divs (`#CFC4FF` `420px` top-right, `#FFD3C2` `340px` bottom-left, `blur-[70px]`, staggered `animation-delay: -6s`).
- `apps/web/src/components/SideMenu.tsx`: Style sidebar (`w-[260px]` / fluid `flex 1 1 240px max-w-[280px]`), `NoteBook` 40x40 `#5B3FF0` logo mark + `NoteBook` `22px font-extrabold`, `.sheen` "New note" button (`rounded-[16px]`, `min-h-[44px]`), nav items with counts (`rounded-[14px]`, `.nav` hover), and Spaces/Tags section with colored indicator dots.
- `apps/web/src/components/Header.tsx` & `SearchBar.tsx`: Apply greeting header (`Good morning/afternoon/evening, <username>` + edited/total note subtitle on Home), white pill `SearchBar` (`min-w-[240px] rounded-full shadow-[0_4px_16px_rgba(60,40,160,0.08)]`), and `Avatar` stack/ring styling.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm --workspace=@notebook/web test -- tests/SideMenu.test.tsx tests/Header.test.tsx tests/SearchBar.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/App.tsx apps/web/src/components/SideMenu.tsx apps/web/src/components/Header.tsx apps/web/src/components/SearchBar.tsx apps/web/src/components/Avatar.tsx apps/web/tests/SideMenu.test.tsx apps/web/tests/Header.test.tsx apps/web/tests/SearchBar.test.tsx
git commit -m "feat(web): restyle app shell, ambient blobs, sidebar, header, and search pill"
```

---

### Task 3: Web Home Grid, Pastel Note Cards & Color Picker

**Files:**
- Modify: `apps/web/src/pages/HomePage.tsx`
- Modify: `apps/web/src/pages/ArchivePage.tsx`
- Modify: `apps/web/src/components/NoteGrid.tsx`
- Modify: `apps/web/src/components/NoteCard.tsx`
- Modify: `apps/web/src/components/ColorPicker.tsx`
- Modify: `apps/web/src/components/QuickCaptureBar.tsx`
- Test: `apps/web/tests/NoteCard.test.tsx`, `apps/web/tests/NoteGrid.test.tsx`, `apps/web/tests/ColorPicker.test.tsx`, `apps/web/tests/ArchivePage.test.tsx`

**Interfaces:**
- Consumes: `getNoteCardGradient(note.color, isDark)` from `ThemeContext`, `.rise` & `.lift` classes from `index.css`.
- Produces: 2-column responsive note card grid (`grid-cols-1 sm:grid-cols-2 gap-4` or adaptive panes), pastel `rounded-[24px]` cards with `160deg` gradients, `17px font-extrabold` title, `14px #3A3566` excerpt, `bg-white/70 rounded-full text-[12px] font-bold` tag/space pill, staggered `.rise` entrance (`0.2s + 0.08s * index`), `.lift` hover, and updated `ColorPicker` swatches for Lilac, Peach, Mint, Butter, and White.

- [ ] **Step 1: Write failing tests for pastel gradient cards and updated color swatches**

In `apps/web/tests/NoteCard.test.tsx` and `apps/web/tests/ColorPicker.test.tsx`, add tests verifying:
- `NoteCard` renders with `rounded-[24px]` (`rounded-card`), `160deg` gradient background for pastel colors, and tag/space pill styling.
- `ColorPicker` offers the 4 pastel swatches (Lilac `#EFEAFF`, Peach `#FFEBE3`, Mint `#E2FAF1`, Butter `#FFF6D9`) plus White (`#FFFFFF`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm --workspace=@notebook/web test -- tests/NoteCard.test.tsx tests/NoteGrid.test.tsx tests/ColorPicker.test.tsx tests/ArchivePage.test.tsx`
Expected: FAIL on new card gradient/swatch assertions.

- [ ] **Step 3: Update `HomePage`, `ArchivePage`, `NoteGrid`, `NoteCard`, `ColorPicker`, and `QuickCaptureBar`**

- `NoteCard.tsx`: Apply `rounded-[24px] p-5`, `background: getNoteCardGradient(note.color, isDark)`, `.lift` hover, `.rise` staggered delay, `17px font-extrabold text-[#1B1740]`, `14px text-[#3A3566]` excerpt, and `bg-white/70 text-[#1B1740] rounded-full px-2.5 py-1 text-xs font-bold` space/tag pill.
- `NoteGrid.tsx` & `HomePage.tsx`: Use clean 2-column grid (`grid-cols-1 sm:grid-cols-2 gap-4`) with optional quick-capture pill bar (`QuickCaptureBar.tsx` styled with `rounded-[28px] bg-white shadow-[0_20px_50px_rgba(60,40,160,0.12)]`).
- `ColorPicker.tsx`: Update swatches to Lilac, Peach, Mint, Butter, and White while preserving color selection callbacks.
- `ArchivePage.tsx`: Align ground, header, and card grid with `HomePage`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm --workspace=@notebook/web test -- tests/NoteCard.test.tsx tests/NoteGrid.test.tsx tests/ColorPicker.test.tsx tests/ArchivePage.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/pages/HomePage.tsx apps/web/src/pages/ArchivePage.tsx apps/web/src/components/NoteGrid.tsx apps/web/src/components/NoteCard.tsx apps/web/src/components/ColorPicker.tsx apps/web/src/components/QuickCaptureBar.tsx apps/web/tests/NoteCard.test.tsx apps/web/tests/NoteGrid.test.tsx apps/web/tests/ColorPicker.test.tsx apps/web/tests/ArchivePage.test.tsx
git commit -m "feat(web): migrate note grid, pastel gradient cards, and color picker"
```

---

### Task 4: Web Inside-a-Note View (Article Card, Cover Banner, Outline, Floating Toolbar & Blocks)

**Files:**
- Modify: `apps/web/src/components/editor/BlockEditorModal.tsx`
- Modify: `apps/web/src/components/editor/InNoteSidebar.tsx`
- Modify: `apps/web/src/components/editor/EditorToolbar.tsx`
- Modify: `apps/web/src/components/editor/SlashCommandMenu.tsx`
- Modify: `apps/web/src/components/editor/blocks/ChecklistBlock.tsx`
- Modify: `apps/web/src/components/editor/blocks/TableBlock.tsx`
- Modify: `apps/web/src/components/editor/blocks/TextBlock.tsx`
- Test: `apps/web/tests/BlockEditorModal.test.tsx`, `apps/web/tests/InNoteSidebar.test.tsx`, `apps/web/tests/ChecklistBlock.test.tsx`, `apps/web/tests/TableBlock.test.tsx`

**Interfaces:**
- Consumes: `.cover`, `.live`, `.pop`, `.grow`, `.tick1`, `.tr`, `.tb`, `.sheen` from `index.css`.
- Produces: Inside-a-note layout matching `Note.dc.html`:
  - Top bar: white `All notes` back pill (`min-h-[44px]`), `Saved just now` with pulsing `#2BC7A0` `.live` dot, avatar stack, and `#F1EEFF` secondary pill actions.
  - Body: `InNoteSidebar` outline (`flex 0 1 200px`, active `#ECE8FF`) + `article` card (`max-w-[820px] rounded-[32px] bg-white shadow-[0_24px_60px_rgba(60,40,160,0.12)] overflow-hidden`) with `120px` animated `.cover` gradient banner, `44px font-extrabold` note title, `#F4F1FF` callout styling, `#FAF9FF` checklist rows with live `X of Y` progress bar (`.grow`), `#EEEAFB` bordered tables (`rounded-[20px]`, `.tr` `#F4F1FF` row hover), `270px` `rounded-[20px]` `SlashCommandMenu`, and sticky `#1B1740` dark floating toolbar (`rounded-full`, 44px icon buttons + `.sheen` action pill).

- [ ] **Step 1: Write failing tests for inside-a-note header, checklist progress, and table styling**

In `apps/web/tests/BlockEditorModal.test.tsx`, `apps/web/tests/ChecklistBlock.test.tsx`, and `apps/web/tests/TableBlock.test.tsx`, add assertions for:
- Back/close pill button (`All notes`) and `Saved` status indicator dot.
- `ChecklistBlock` displaying dynamic `X of Y` progress count and progress bar width matching checked items.
- `TableBlock` wrapped in `overflow-x-auto rounded-[20px]` container with `#EEEAFB` border.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm --workspace=@notebook/web test -- tests/BlockEditorModal.test.tsx tests/InNoteSidebar.test.tsx tests/ChecklistBlock.test.tsx tests/TableBlock.test.tsx`
Expected: FAIL on new progress/layout assertions.

- [ ] **Step 3: Implement inside-a-note UI migration**

Update `BlockEditorModal.tsx`, `InNoteSidebar.tsx`, `EditorToolbar.tsx`, `SlashCommandMenu.tsx`, `ChecklistBlock.tsx`, `TableBlock.tsx`, and `TextBlock.tsx` with the exact tokens, radii, progress bar calculation (`checkedCount / totalCount * 100%`), and sticky `#1B1740` floating toolbar while keeping all existing block editing, drag-and-drop, undo/redo, and autosave behavior intact.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm --workspace=@notebook/web test -- tests/BlockEditorModal.test.tsx tests/InNoteSidebar.test.tsx tests/ChecklistBlock.test.tsx tests/TableBlock.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/editor/ apps/web/tests/BlockEditorModal.test.tsx apps/web/tests/InNoteSidebar.test.tsx apps/web/tests/ChecklistBlock.test.tsx apps/web/tests/TableBlock.test.tsx
git commit -m "feat(web): migrate note editor article card, cover banner, checklist progress, and floating toolbar"
```

---

### Task 5: Web Auth & Settings Pages Alignment

**Files:**
- Modify: `apps/web/src/pages/LoginPage.tsx`
- Modify: `apps/web/src/pages/SetupPage.tsx`
- Modify: `apps/web/src/pages/SettingsPage.tsx`
- Test: `apps/web/tests/LoginPage.test.tsx`, `apps/web/tests/SettingsPage.test.tsx`

**Interfaces:**
- Consumes: Design tokens (`#F7F6FB`, `#1B1740`, `#5B3FF0`, `.sheen`, `rounded-[28px]` cards) from Task 1.
- Produces: Consistent lavender-and-violet cards, inputs, and `.sheen` primary buttons on Login, Setup, and Settings pages, keeping **NoteBook** branding.

- [ ] **Step 1: Update `LoginPage`, `SetupPage`, and `SettingsPage` styling**

Apply `#F7F6FB` ground, `rounded-[28px]` white surface cards with `shadow-[0_20px_50px_rgba(60,40,160,0.12)]`, `#5B3FF0` `.sheen` submit buttons, and `#1B1740` / `#5B5780` typography.

- [ ] **Step 2: Run auth & settings tests**

Run: `npm --workspace=@notebook/web test -- tests/LoginPage.test.tsx tests/SettingsPage.test.tsx`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/pages/LoginPage.tsx apps/web/src/pages/SetupPage.tsx apps/web/src/pages/SettingsPage.tsx
git commit -m "feat(web): align login, setup, and settings pages with new design tokens"
```

---

### Task 6: Mobile Theme Tokens, Home Screen, Cards & Floating Bottom Nav

**Files:**
- Modify: `apps/mobile/src/context/ThemeContext.tsx`
- Modify: `apps/mobile/src/screens/NotesGridScreen.tsx`
- Modify: `apps/mobile/src/components/MobileNoteCard.tsx`
- Modify: `apps/mobile/src/components/MobileSearchBar.tsx`
- Modify: `apps/mobile/src/components/MobileAvatar.tsx`
- Test: `apps/mobile/tests/ThemeContext.test.ts`, `apps/mobile/tests/NotesGridScreen.test.ts`, `apps/mobile/tests/MobileSearchBar.test.ts`

**Interfaces:**
- Produces: Updated `lightThemeColors` (`background: '#F7F6FB'`, `surface: '#FFFFFF'`, `text: '#1B1740'`, `textSecondary: '#3A3566'`, `textMuted: '#5B5780'`, `border: '#EEEAFB'`, `accent: '#5B3FF0'`, `buttonBg: '#5B3FF0'`), `PASTEL_NOTE_COLORS` mapping (`lilac` `#EFEAFF`, `peach` `#FFEBE3`, `mint` `#E2FAF1`, `butter` `#FFF6D9` + legacy Keep colors), and backward-compatible `getNoteCardColor`.

- [ ] **Step 1: Write failing tests for mobile theme tokens and pastel card colors**

In `apps/mobile/tests/ThemeContext.test.ts` and `apps/mobile/tests/NotesGridScreen.test.ts`, assert `lightThemeColors.background === '#F7F6FB'`, `lightThemeColors.accent === '#5B3FF0'`, and pastel color mapping.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm --workspace=@notebook/mobile test -- tests/ThemeContext.test.ts tests/NotesGridScreen.test.ts`
Expected: FAIL on updated hex values.

- [ ] **Step 3: Implement mobile theme tokens, `NotesGridScreen`, `MobileNoteCard`, `MobileSearchBar`, and `MobileAvatar`**

- `ThemeContext.tsx`: Update `lightThemeColors` and `getNoteCardColor` (keeping `darkThemeColors` intact).
- `NotesGridScreen.tsx`: Add greeting header (`Good morning/afternoon/evening` + `Your notes` `30px` bold + `44px` avatar), pill `MobileSearchBar`, horizontal filter chips (`All` active `#1B1740`/white, spaces `#FFFFFF`/`#1B1740`, `minHeight: 44`, `borderRadius: 99`), 2-column `MobileNoteCard` grid (`borderRadius: 24`, `padding: 20`, `gap: 12`, `paddingBottom: 112` so cards clear the bottom nav), and floating bottom nav (`height: 68`, `borderRadius: 34`, `rgba(255,255,255,0.9)`, notes button, raised `56px` `#5B3FF0` `+` FAB, archive/settings button).

- [ ] **Step 4: Run mobile tests to verify they pass**

Run: `npm --workspace=@notebook/mobile test -- tests/ThemeContext.test.ts tests/NotesGridScreen.test.ts tests/MobileSearchBar.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/src/context/ThemeContext.tsx apps/mobile/src/screens/NotesGridScreen.tsx apps/mobile/src/components/MobileNoteCard.tsx apps/mobile/src/components/MobileSearchBar.tsx apps/mobile/src/components/MobileAvatar.tsx apps/mobile/tests/ThemeContext.test.ts apps/mobile/tests/NotesGridScreen.test.ts
git commit -m "feat(mobile): migrate theme tokens, home grid, pastel cards, and floating nav"
```

---

### Task 7: Mobile Inside-a-Note Screen & Editor Blocks

**Files:**
- Modify: `apps/mobile/src/screens/NoteDetailScreen.tsx`
- Modify: `apps/mobile/src/components/editor/MobileBlockEditor.tsx`
- Modify: `apps/mobile/src/components/editor/MobileChecklistBlock.tsx`
- Modify: `apps/mobile/src/components/editor/MobileTableBlock.tsx`
- Modify: `apps/mobile/src/components/editor/BlockToolbar.tsx`
- Test: `apps/mobile/tests/MobileBlockEditor.test.ts`, `apps/mobile/tests/MobileChecklist.test.ts`

**Interfaces:**
- Consumes: `ThemeContext` tokens from Task 6.
- Produces: Mobile note detail view with `44px` white circle back button, `Saved` indicator with `#2BC7A0` dot, `...` circle menu button, `72px` `rounded-[24px]` gradient cover banner, `32px` bold title, white callout/cards, `#FAF9FF` checklist rows with `X of Y` progress bar, compact scrollable table (`rounded-[20px]`, `#EEEAFB` border), and docked bottom editing toolbar (`height: 68`, `borderTopLeftRadius: 24`, `borderTopRightRadius: 24`, `48x48` `borderRadius: 14` icon buttons).

- [ ] **Step 1: Update `NoteDetailScreen`, `MobileBlockEditor`, `MobileChecklistBlock`, `MobileTableBlock`, and `BlockToolbar`**

Apply the mobile note screen layout, radii, colors, and dynamic checklist progress bar while keeping all existing editing, undo/redo, and backlink modal interactions.

- [ ] **Step 2: Run mobile editor tests**

Run: `npm --workspace=@notebook/mobile test -- tests/MobileBlockEditor.test.ts tests/MobileChecklist.test.ts`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add apps/mobile/src/screens/NoteDetailScreen.tsx apps/mobile/src/components/editor/
git commit -m "feat(mobile): migrate note detail screen, checklist progress, and bottom toolbar"
```

---

### Task 8: Full Workspace Verification & Desktop Check

**Files:**
- Verify: `packages/shared`, `apps/web`, `apps/mobile`, `apps/desktop`

- [ ] **Step 1: Run all unit tests across the monorepo**

Run: `npm test`
Expected: All test suites in `@notebook/shared`, `@notebook/web`, and `@notebook/mobile` pass with 0 failures.

- [ ] **Step 2: Run production builds**

Run: `npm run build`
Expected: TypeScript compilation and Vite/workspace builds succeed cleanly with 0 errors.

- [ ] **Step 3: Verify `apps/desktop` web bundle preparation**

Run: `npm --workspace=apps/desktop run prepare-web` (or `node apps/desktop/scripts/prepare-web.mjs`)
Expected: Desktop bundle copies updated `apps/web/dist` without error.
