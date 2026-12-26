# Anchor Design Migration — Design Document

**Date:** 2026-12-24
**Status:** Ready for user approval (builder check resolved)
**Reference Design:** [ZhFahim/anchor](https://github.com/ZhFahim/anchor) (`design/tokens/*.tokens.json` + web & mobile UI screenshots)
**Scope:** Cross-platform visual & layout redesign (`@notebook/shared`, `apps/web`, `apps/desktop`, `apps/mobile`)

---

## 1. Intent & Why

My-NoteBook currently splits three conflicting visual languages:
- **Web (`apps/web`)**: iOS-inspired frosted glass (`#f2f2f7` / `#15171c` with heavy `backdrop-filter` blur and blue `#007aff` accents).
- **Desktop sub-windows (`apps/desktop` hosting `?desktopMode=sticky` and `?desktopMode=pill`)**: Hardcoded dark obsidian glass (`#0b0d14` / `#121726` / `#38bdf8` cyan) forced via `ForcedThemeProvider mode="dark"`.
- **Mobile (`apps/mobile`)**: A separate teal/navy palette (`#e5f1f5` / `#0b1020` / `#5eead4`).

The goal is to rebuild **every visual element and navigation layout** across **web, desktop, and mobile** from scratch to match **ZhFahim/anchor**'s crisp, matte, flat-bordered aesthetic, color palette, typography, and layout organization—while preserving **100% of existing product functionality** (floating sticky notes, edge pill/island, full-width notes, rich block editor, nested toggles, 2-column splits, drag-and-drop, spaces tree, sharing, backlinks, daily notes/calendar, command palette, archive, auth, and desktop settings).

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Unified visual system** powered by a single source of truth in `@notebook/shared` (`packages/shared/src/theme/`) consumed by web, desktop, and mobile.
- **Exact Anchor palette & surface feel**: cool cloud/slate light mode (`#f0f4f8` page, `#e9eef3` sidebar, `#ffffff` cards, `#d8dee6` hairline borders, `#2d3142` ink) and true night/dusk dark mode (`#111214` page, `#0a0b0c` sidebar, `#1c1d21` cards, `#34353a` hairline borders, `#eaeaea` ink).
- **Theme-matched desktop sub-windows**: Sticky Notes and the Floating Pill/Island follow the app's light/dark mode and selected accent instead of being hardcoded dark obsidian glass.
- **Reorganized chrome matching Anchor**:
  - **Web**: Permanent collapsible left sidebar (expanded drawer + 64px folded icon rail on desktop; overlay drawer on narrow viewports), clean top workspace bar (section/space title + count, `Search notes ⌘K` pill, quick actions), matte bordered masonry note cards.
  - **Mobile**: Playfair Display `Notes` header (with space selector dropdown chevron) + view/menu action on top right, 2-column note grid, floating bottom `Search notes` pill + inverse `+` FAB, full-bleed colored note detail screen with clean top action bar.
- **Keep the 6-option accent picker in Settings**, defaulting to Anchor's coral-orange (`#cc5f2d` light / `#ef8354` dark), with the other 5 accents retuned into harmonious matte shades for the Anchor palette.
- **Zero database or backend API schema changes**: Existing saved note colors (Keep hexes) continue to work seamlessly by mapping them to Anchor's 13 matched `{ bg, border, muted, surface }` note palettes in both light and dark modes.
- **Typography parity**: `DM Sans` (UI & body), `JetBrains Mono` (code), and `Playfair Display` (mobile/display headings) on both web and mobile.

### Non-Goals
- No new backend features or database migrations.
- No Anchor-only features that My-NoteBook does not have (e.g., Trash bin workflow, OIDC, AI apps, reminders engine, note background pattern persistence in DB).
- No migration of Tailwind v3 → v4 or replacing React Navigation / Expo / Electrobun / Vite.
- No rewriting of block editor state machines, drag-and-drop math, autosave, undo/redo history, API clients, or Electrobun native window geometry logic.

### Anti-Goals (Failure Conditions)
- Breaking any existing functional behavior: small floating sticky notes (drag, 8-way resize, maximize/minimize, always-on-top, proportional scale), edge-hover Floating Pill/Island (Pinned/Due tabs, dock zoom, clock, context menu unpin), per-note Full Width mode, nested toggles, 2-column splits, drag-and-drop, spaces CRUD, backlinks, or sharing.
- Leaving frosted glass (`backdrop-filter: blur(...)` heavy tinted panels), neon cyan/blue highlights, or legacy teal/navy mobile surfaces on primary UI chrome.
- Losing contrast/readability on colored note cards in either light or dark mode (text, muted metadata, borders, checkboxes, inline code, and buttons must always meet readable contrast against the resolved card palette).
- Breaking desktop window transparency outside the Sticky Note / Pill container frame (`html.pill-mode` and `html.sticky-mode` must remain transparent so frameless windows don't show rectangular white/black corners).

---

## 3. Constraints

- **Monorepo stack**:
  - `packages/shared` (TypeScript, Vitest)
  - `apps/web` (React 18, Vite 5, Tailwind CSS 3.4, Lucide, Framer Motion, Vitest)
  - `apps/desktop` (Electrobun 2.0.7 hosting `apps/web` via `web-dist`, SSE event bridge `/__desktop/*`)
  - `apps/mobile` (React Native 0.74.1, Expo ~51.0.0, Vitest)
- **Existing tests**: All existing unit/component tests across `@notebook/shared`, `@notebook/web`, and `@notebook/mobile` must stay green (updating only visual/style assertions where classes/colors/chrome intentionally change).
- **Backward compatibility for stored data**:
  - Notes store `color` as hex strings (e.g. `#ffffff`, `#faafa8`, `#fff8b8`, `#2c2c2e`, etc.) in the backend DB.
  - Browser `localStorage` stores `notebook_theme` (`light` | `dark` | `system`) and `notebook_accent`. Existing accent IDs should stay valid or migrate cleanly to the new default (`coral` / `orange`).
- **Desktop window host**: `apps/desktop` uses Electrobun with `/__desktop/status`, `/__desktop/events` (SSE), and `/__desktop/pill-config`. Theme changes must propagate across the main window, Sticky Notes, and Floating Pill.

---

## 4. Approaches Considered

| Approach | Description | Tradeoffs | Decision |
|---|---|---|---|
| **A. Shared Token Core + Staged UI Rebuild** | Create Anchor tokens and note-color mapper in `@notebook/shared`, then rebuild the visual/layout layer in 4 stages: (1) Shared tokens & fonts, (2) Web shell & pages, (3) Desktop Sticky Note & Floating Pill with live light/dark sync, (4) Mobile screens & navigation chrome. | Slight upfront work sharing tokens between Vite/Tailwind and React Native, **but** eliminates three-way drift, preserves all handlers/tests cleanly, and requires zero backend changes. | **Selected** |
| **B. Web-First, Manual Mirror to Mobile** | Restyle `apps/web` CSS/Tailwind directly, then manually copy hex values into `apps/mobile/src/context/ThemeContext.tsx`. | Faster initial web preview, **but** repeats today's separate palette maintenance and drift. | Rejected |
| **C. Full DTCG Pipeline + New `packages/ui` Library** | Mirror Anchor's `design/tokens/*.json` + codegen scripts and create a shared UI package before migrating screens. | Cleanest automation long-term, **but** React DOM/Tailwind and React Native cannot share JSX primitives directly; heavy tooling overhead with little extra visual payoff and higher regression risk. | Rejected |

---

## 5. Architecture & Design Decisions

### 5.1 Shared Token Core (`packages/shared/src/theme/`)

Add a single typed theme module exported from `@notebook/shared` (`packages/shared/src/theme/tokens.ts` + `noteColors.ts` + `index.ts`):

#### App Surface & Text Tokens (from Anchor `light.tokens.json` / `dark.tokens.json`)

| Token | Light | Dark | Role |
|---|---|---|---|
| `page` | `#f0f4f8` | `#111214` | App canvas background |
| `sidebar` | `#e9eef3` | `#0a0b0c` | Left sidebar & edge chrome |
| `surface` | `#ffffff` | `#1c1d21` | Default cards, popovers, dialogs, inputs |
| `subtle` | `#e8ecf1` | `#26272c` | Hover rows, inactive chips, subtle fills |
| `border` | `#d8dee6` | `#34353a` | Card & control hairline borders |
| `divider` | `#e6ebf1` | `#26272c` | Hairline separators |
| `fieldLine` | `#788497` | `#6b7482` | Focused/outlined form inputs |
| `text` | `#2d3142` | `#eaeaea` | Primary ink |
| `muted` | `#4f5d75` | `#9ca8b8` | Secondary/metadata ink |
| `inverse` | `#2d3142` | `#e4e6eb` | Primary CTA (`+ New note`, mobile FAB, bars) |
| `onInverse` | `#f5f6f8` | `#111214` | Text/icon on inverse CTA |
| `overlay` | `rgba(28,31,42,0.36)` | `rgba(6,7,10,0.60)` | Modal backdrop |
| `danger` | `#c0392b` | `#ff8a80` | Destructive actions |
| `onDanger` | `#ffffff` | `#111214` | Text on danger fill |
| `warnFill` / `warnText` | `#fdecc8` / `#8a4b08` | `#4a3413` / `#fcd49a` | Warnings & due notices |
| `checkMark` | `#ffffff` | `#1c1d21` | Checkmark glyph inside accent-filled checkbox |
| `added` / `removed` | `#1f9d55` / `#d03a4f` | `#3fcf8e` / `#ff6b81` | Positive / negative status |

#### 6-Accent Matte Palette (Settings Picker)

Keep the 6-option accent picker in Settings. Default to **Coral** (Anchor's signature warm orange). All 5 sibling accents are tuned to balanced, readable matte values that harmonize with `#f0f4f8` / `#111214` and Anchor's pastel/deep note cards:

| Accent ID | Label | Light (`strong` / `ink`) | Dark (`strong` / `ink`) | Note |
|---|---|---|---|---|
| `coral` *(default)* | Coral | `#cc5f2d` / `#a44004` | `#ef8354` / `#fe976c` | Anchor signature default |
| `blue` | Slate Blue | `#2f6ea4` / `#20517d` | `#6caae0` / `#93c5ee` | Calm editorial blue |
| `indigo` | Indigo | `#4f52b3` / `#3b3d8f` | `#8b8ee6` / `#adb0f2` | Muted periwinkle indigo |
| `teal` | Teal | `#1c7c7c` / `#125959` | `#52b5b5` / `#7fd1d1` | Balanced mineral teal |
| `green` | Sage Green | `#2c7d4b` / `#1d5c36` | `#63b882` / `#8cd0a5` | Soft botanical green |
| `rose` | Rose | `#b84467` / `#8f2e4c` | `#e07898` / `#efa0b8` | Muted berry rose |

> **Migration note (builder call):** Keep existing `localStorage` key `notebook_accent`. Change the default fallback from `'blue'` to `'coral'`, and map legacy `'violet'` (if already stored by a user) to `'indigo'` so no stored preference breaks.

#### 13 Note Color Palettes (Zero-Migration Mapping from Keep Hexes)

Anchor defines 13 note palettes, each with `{ bg, border, muted, surface }` for light and dark:

| Anchor Key | Light `bg` / `border` / `muted` / `surface` | Dark `bg` / `border` / `muted` / `surface` | Mapped Existing `KEEP_COLORS` Entry |
|---|---|---|---|
| `none` | `#ffffff` / `#d8dfe6` / `#4f5d75` / `#f0f4f7` | `#1c1d21` / `#34353a` / `#9ca8b8` / `#26272c` | Default (`#ffffff`) |
| `red` | `#ffe8e4` / `#f2c7c2` / `#7c504c` / `#ffd9d5` | `#431f1d` / `#623c39` / `#dcb2ae` / `#532b28` | Coral (`#faafa8`) |
| `orange` | `#ffead6` / `#efcab0` / `#77553b` / `#ffddc3` | `#3f240c` / `#5e4029` / `#d7b69f` / `#4f2f16` | Peach (`#f39f76`) |
| `yellow` | `#fff3ca` / `#e6d5a1` / `#6a5d35` / `#f8e7b5` | `#372904` / `#544623` / `#cbbc9a` / `#45360d` | Sand (`#fff8b8`) |
| `green` | `#e0f7e4` / `#bcdcc2` / `#45674c` / `#cfeed4` | `#17321e` / `#344f39` / `#a8c7ad` / `#224028` | Mint (`#e2f6d3`) |
| `teal` | `#daf7f6` / `#b1dcdc` / `#346767` / `#c5eeed` | `#083232` / `#294f4f` / `#9ec7c6` / `#114040` | Sage (`#b4ddd3`) |
| `blue` | `#e0f3ff` / `#bbd6ef` / `#43617b` / `#cee8ff` | `#102e45` / `#2d4b64` / `#a4c2dc` / `#1a3b55` | Fog (`#d4e4ed`) |
| `dark_blue` | `#eceeff` / `#ccd0f0` / `#575a7c` / `#dee2ff` | `#262748` / `#414468` / `#b7bbde` / `#323459` | Storm (`#aeccdc`) |
| `purple` | `#faeafd` / `#e0cae5` / `#6c5471` / `#f2dcf6` | `#37223c` / `#553e5a` / `#cdb4d2` / `#462d4b` | Dusk (`#d3bfdb`) |
| `pink` | `#ffe8f3` / `#ebc7d7` / `#765162` / `#fcdae8` | `#3f1f2f` / `#5e3b4c` / `#d8b1c2` / `#4f2a3c` | Blossom (`#f6e2dd`) |
| `brown` | `#faede5` / `#e5cdbf` / `#715746` / `#f5e0d2` | `#352820` / `#52453c` / `#cbbaaf` / `#44342a` | Clay (`#e9e3d4`) |
| `slate` | `#e9f2f7` / `#c2d6e2` / `#496170` / `#d6e8f3` | `#212d35` / `#3c4a52` / `#b1c0ca` / `#2a3a44` | Chalk (`#efeff1`) |
| `paper` | `#eef0f3` / `#cad4df` / `#515f6e` / `#dde6ef` | `#282c30` / `#44484c` / `#b9bec3` / `#33393f` | Charcoal (`#2c2c2e`) |

*(Note: Default card `none` uses `#1c1d21` / `surface` on `#111214` page in dark mode so borderless/default cards separate cleanly from the canvas. `Charcoal` (`#2c2c2e`) **intentionally flips** to Anchor's `paper` palette — soft light gray `#eef0f3` in light mode and `#282c30` in dark mode — for exact Anchor parity; `isDarkColorHex` light-mode dark-card overrides are no longer needed for `Charcoal`. Stored hex values are preserved on write/read via the existing `KEEP_COLORS` hexes so older clients and DB rows stay 100% compatible; `ColorPicker` renders each swatch using the resolved Anchor palette `bg` + `border`.)*

#### Typography, Radii, Spacing & Shadows
- **Fonts**:
  - `sans`: `DM Sans` (fallback `Manrope`, `system-ui`, `sans-serif`)
  - `mono`: `JetBrains Mono` (fallback `ui-monospace`, `SFMono-Regular`, `monospace`)
  - `serif`: `Playfair Display` (fallback `Georgia`, `serif`) — used on mobile/editorial primary headings (like `Notes`).
- **Radii**: `xs: 6`, `sm: 8`, `md: 10`, `lg: 12`, `xl: 14`, `2xl: 16`, `note: 18`, `dialog: 20`, `sheet: 28`, `pill: 999`.
- **Shadows** (subtle matte elevation, no heavy glass):
  - Light `raised`: `0 1px 2px rgba(45,49,66,0.05), 0 8px 24px rgba(45,49,66,0.06)`
  - Light `menu`: `0 1px 2px rgba(45,49,66,0.06), 0 4px 10px -2px rgba(45,49,66,0.10), 0 16px 32px -8px rgba(45,49,66,0.14)`
  - Dark `dialog`: `inset 0 1px 0 rgba(255,255,255,0.07), 0 0 0 1px rgba(255,255,255,0.05), 0 2px 6px rgba(0,0,0,0.40), 0 32px 70px -18px rgba(0,0,0,0.70)`
- **Inline text formatting colors** (`packages/shared/src/formatting/colors.ts`): Keep semantic color tokens intact, gently harmonize hexes with Anchor's note card contrast if needed during Stage 1.

---

### 5.2 Stage 1 — Shared Tokens & Fonts
- Add `packages/shared/src/theme/tokens.ts` and `packages/shared/src/theme/noteColors.ts` (exported via `packages/shared/src/index.ts`), plus unit tests covering every token lookup, Keep-hex mapping (case-insensitive, fallback to `none`), and accent resolution.
- **Web fonts**: Load `DM Sans`, `JetBrains Mono`, and `Playfair Display` in `apps/web/index.html` and map `font-sans`, `font-mono`, `font-serif` in `apps/web/tailwind.config.js`.
- **Mobile fonts**: Load `DM Sans`, `JetBrains Mono`, and `Playfair Display` via `@expo-google-fonts/*` (or bundled TTFs in `apps/mobile/assets/fonts/` with `expo-font` fallback) — builder can pick whichever works cleanly offline in the current Expo 51 build pipeline.

---

### 5.3 Stage 2 — Web Shell, Navigation & Surfaces (`apps/web`)
- **CSS variables & Tailwind (`index.css`, `tailwind.config.js`)**:
  - Replace iOS glass variables (`--glow` radial gradients, translucent `--panel`, `--n-*` overrides) with flat Anchor CSS variables driven by `@notebook/shared` tokens: `--bg`, `--sidebar`, `--surface`, `--subtle`, `--border`, `--divider`, `--field-line`, `--ink`, `--muted`, `--inverse`, `--on-inverse`, `--accent`, `--accent-ink`, `--overlay`, `--danger`, `--on-danger`, `--warn`, `--warn-ink`, `--check-mark`, `--shadow-raised`, `--shadow-menu`, `--shadow-dialog`.
  - Keep existing Tailwind `notebook.*` aliases pointing to the new vars so incremental refactors stay clean; remove heavy `backdrop-filter: blur(30px)` from primary chrome (`.glass` becomes a crisp flat matte surface with `1px solid var(--border)`).
- **Permanent Collapsible Left Sidebar (`SideMenu.tsx`)** matching Anchor's desktop rail *(settled call)*:
  - Light `#e9eef3` / Dark `#0a0b0c` background separated by a `1px solid var(--divider)` right edge.
  - Always visible on desktop (`>= 768px`): `Ctrl+\` / `Cmd+\` toggles between **expanded (`~264–280px`)** and **folded (`64px` icon rail)** rather than hiding off-screen.
  - **Expanded (~264–280px)**: Logo + `NoteBook` wordmark, full-width inverse `+ New note` button (`rounded-[10px]`, `bg-[var(--inverse)] text-[var(--on-inverse)]`), primary nav items (`Notes`, `Shared with me`, `Archive`) with active card-white pill + accent icon, collapsible `SPACES` tree with `+` button and note counts, bottom `Collapse` toggle + user profile row (`Avatar`, username, `Settings` gear, and `Sign out` trigger).
  - **Collapsed (`64px` icon rail on desktop)**: Centered icon-only buttons with tooltips for New note, Notes, Shared, Archive, Expand, Settings, Sign out, and Avatar.
  - **Mobile web viewport (`< 768px`)**: Slides in as a modal drawer with `var(--overlay)` backdrop and closes on navigation.
  - `Settings` moves out of the top `NAV_ITEMS` list into the bottom profile row (always reachable in both expanded and folded states).
- **Top Workspace Bar (`Header.tsx` & `HomePage.tsx`)**:
  - Clean bar on `var(--bg)` (no floating glass boxes): Left shows active section/space title (bold, tight tracking) + muted note count badge (e.g., `Notes 19`) and back arrow when inside a space. Right holds the crisp `Search notes` input pill with `⌘K` shortcut hint, Sync icon button, and Theme toggle (plus menu toggle on mobile web `< 768px`).
  - `username` and `Sign out` move out of `Header.tsx` on desktop to avoid duplicating the sidebar profile row. *(settled call)*
  - `QuickCaptureBar` and `CalendarFilterBar` restyled as flat `var(--surface)` bordered cards (`rounded-[16px]`, `border-[var(--border)]`) with coral/accent active states.
- **Note Cards & Grid (`NoteCard.tsx`, `NoteGrid.tsx`)**:
  - Clear `PINNED` and `OTHERS` uppercase muted section headers with item counts.
  - Card anatomy: `rounded-[18px]`, `border` in resolved `notePalette.border`, `bg` in resolved `notePalette.bg`, flat subtle hover lift (`-translate-y-[2px]`) and shadow (`--shadow-raised`).
  - Typography: `DM Sans` semibold title (`15.5px`), clean body preview (`13.5px`), checkboxes (`14px`, `rounded-[6px]`, filled with `var(--accent)` + `var(--check-mark)` when checked), muted space/tag chip (`rounded-full`, `bg` in `notePalette.surface`), subtle bottom row with relative date & hover/focus-reveal action icons (Pin, Color, Move, Archive, Delete).
  - Preserve drag-and-drop reorder animations, visual drop states, and share badges (`View only` / `Can edit` / owner name).
- **Block Editor Modal, Full-Width Mode & Sub-Panels**:
  - `BlockEditorModal.tsx` drops `.note-glass-body` blur; uses solid resolved `notePalette.bg` with crisp `notePalette.border` hairline border (and respects Full Width mode identically!).
  - Restyle `EditorToolbar`, `FormattingBar`, `InNoteSidebar`, `BacklinksPanel`, `DueTasksPanel`, `SlashCommandMenu`, `BlockActionsMenu`, `NoteActionsMenu`, `NoteAutocomplete`, `ShareNoteModal`, `ColorPicker`, `CommandPalette`, `ConfirmDialog`, and all block types (`TextBlock`, `ChecklistBlock`, `TableBlock`, `TaskTableBlock`, `ImageBlock`, `ToggleBlock`, `ColumnsBlock`) to Anchor tokens.
- **Secondary Web Pages**:
  - `ArchivePage.tsx`, `SettingsPage.tsx` (featuring the updated 6-accent matte swatch picker defaulting to Coral + theme selector + view preference + profile + desktop Floating Pill config), `LoginPage.tsx`, `SetupPage.tsx`, and `MobileTabBar.tsx` (floating bottom pill matching mobile aesthetic for narrow web viewports).

---

### 5.4 Stage 3 — Desktop Sub-Windows (`apps/desktop` + `apps/web/src/components/desktop/`)
- **Remove dark-only forcing**:
  - In `StickyNoteView.tsx`, remove `<ForcedThemeProvider mode="dark">` and `className="dark"` wrappers so the Sticky Note inherits the app's resolved `light`/`dark` theme and `accent`.
  - Remove `.sticky-obsidian-shell` dark overrides from `index.css` and replace with theme-aware matte styling using the note's resolved Anchor palette (`bg`, `border`, `surface`, `muted`) and crisp window shadow/border.
  - In `BlockEditorModal.tsx`'s legacy `isStickyMode` branch (not rendered by `StickyNoteView.tsx`, which mounts `StickyNoteCanvas.tsx`), drop the hardcoded `effectiveIsDark = true` and `dark sticky-obsidian-shell` classes so no dead obsidian override remains, without rewriting that branch's internal logic. *(settled call)*
  - Keep `html.sticky-mode` and `html.pill-mode` root `background: transparent` so frameless OS windows keep clean rounded corners with zero artifacts.
- **Sticky Note (`StickyNoteView.tsx` + `StickyNoteCanvas.tsx` + `sticky/*`)**:
  - Header bar, resize affordances, toggle cards, checklist cards, and tables all consume Anchor's theme tokens (`var(--ink)`, `var(--muted)`, `var(--border)`, `var(--accent)`, `var(--check-mark)`, and resolved note palette colors) in both light and dark modes.
  - Preserve **every** desktop interaction: 1:1 un-scaled frame chrome, drag-to-move, double-click maximize, 8-way resize handles, always-on-top toggle, minimize/close, proportional `stickyScale` content zoom, live note-updated SSE sync.
- **Floating Pill / Nova Island (`FloatingPillView.tsx`)**:
  - Replace hardcoded `#121726`/`#0e1322`/`#38bdf8` dark obsidian glass layers with Anchor's matte edge shelf: `var(--sidebar)` / `var(--surface)` background, `1px solid var(--border)`, `var(--shadow-menu)` elevation, crisp `var(--ink)` / `var(--muted)` text, `var(--accent)` active indicator & due dot.
  - Preserve **every** pill interaction: left/right side config, edge hover trigger, preview glow, spring expand/collapse, dock magnification on hover, Pinned / Due Today tabs, live clock & date, Home/Settings buttons, keyboard shortcuts (`1`, `2`, arrows, Enter, Esc), and right-click unpin context menu.
- **Live Theme & Accent Persistence & Propagation** *(settled call)*:
  - Persist `{ theme, accent }` on the Bun desktop host alongside `desktop-pill-config.json` (e.g. `desktop-theme-config.json`), exposing `GET /__desktop/theme` and `PUT /__desktop/theme` in `apps/desktop/src/bun/index.ts`.
  - On `PUT /__desktop/theme`, broadcast a `theme-updated` SSE event (`{ type: 'theme-updated'; theme: Theme; accent: AccentColor; sourceId?: string }`) through `/__desktop/events`, mirroring the `note-updated` pattern (`sourceId` prevents echo loops).
  - Hydrate `ThemeContext.tsx` from `GET /__desktop/theme` on desktop startup (so newly opened Sticky Notes and the Floating Pill always boot with the active theme/accent even if webview storage isn't shared across OS windows), and keep the browser `storage` event listener for `notebook_theme` / `notebook_accent` as fallback.
  - When a user toggles light/dark or changes accent in the main window (or Settings), all open Sticky Notes and the Floating Pill update immediately without reload.

---

### 5.5 Stage 4 — Mobile App (`apps/mobile`)
- **Theme Engine (`apps/mobile/src/context/ThemeContext.tsx`)**:
  - Replace legacy `lightThemeColors` (`#e5f1f5` / `#176f8a`) and `darkThemeColors` (`#0b1020` / `#5eead4`) with `@notebook/shared` Anchor tokens.
  - Expose `colors` (full Anchor surface/ink/border/inverse/accent/danger set), `accent` + `setAccent` (persisted via `authStorage`, defaulting to `coral` and matching web/desktop), and `getNotePalette(color, isDark)` returning `{ bg, border, muted, surface }`.
- **Reorganized Mobile Screens & Chrome**:
  - **`NotesGridScreen.tsx`**: Top bar with `Playfair Display` bold `Notes` title (or active space name) + dropdown chevron opening `MobileSpaceSelector`, plus clean grid/menu icon button on top right. `PINNED` / `OTHERS` muted section labels with counts. 2-column masonry-style grid (or clean 2-col card layout keeping `FlatList` performance & pull-to-refresh). Floating bottom bar with crisp `Search notes` pill on the left and inverse rounded-square/pill `+` FAB (`radius.fab: 18px`) on the right.
  - **`MobileNoteCard.tsx`**: `rounded-[18px]`, `1px` `palette.border`, `palette.bg` fill, clean title, `14px` rounded checkboxes tinted with `colors.accent` when checked, muted space/meta chips in `palette.surface`, pin indicator, and preserved move/unarchive/delete controls.
  - **`NoteDetailScreen.tsx`**: Full-bleed resolved `palette.bg` canvas, clean top bar (back arrow, color picker palette icon, actions menu / pin / archive / share / undo-redo), Playfair/DM Sans note title + muted metadata strip, crisp checklist/toggle/column/image/table blocks styled with Anchor tokens.
  - **`MobileSideMenu.tsx`**: Drawer on `colors.sidebar` with brand mark, primary nav (`Notes`, `Archive`, `Settings`), collapsible spaces tree with counts, and a bottom profile footer containing user info, a quick **Theme toggle** (`Light`/`Dark`), and **Sign out**.
  - **`ArchiveScreen.tsx`, `SettingsScreen.tsx` (adding the 6-accent matte picker synced with `ThemeContext` plus a **Sign out** button), `LoginScreen.tsx`, `MobileAvatar.tsx`, `MobileSearchBar.tsx`, `MobileSpaceSelector.tsx`**: All restyled on the shared Anchor tokens and fonts. Pull-to-refresh handles sync on `NotesGridScreen` instead of a header sync icon.

---

## 6. What's Left to the Builder

- Exact Tailwind utility classes and CSS variable naming hygiene inside `apps/web`, as long as all primary colors, borders, radii, and shadows come from the shared tokens.
- Whether to load mobile fonts (`DM Sans`, `JetBrains Mono`, `Playfair Display`) via `@expo-google-fonts/*` packages or bundled TTFs with `expo-font` (whichever integrates cleanly with Expo 51 + Vitest mocks).
- Handling masonry layout on `apps/mobile` (`FlatList` 2-column paired/balanced layout vs keeping `numColumns={2}` with clean vertical spacing) without breaking pull-to-refresh or existing tests.
- Exact micro-details of hover/focus transitions (aim for Anchor's brisk 100–200ms transitions while honoring `prefers-reduced-motion`).
- Splitting implementation into clean, independently testable commits/tasks per stage.

---

## 7. Verification Strategy

- Run `npm test` (Vitest across `@notebook/shared`, `@notebook/web`, and `@notebook/mobile`) after each stage.
- Run `npm --prefix packages/shared run build && npm --prefix apps/web run build` to verify TypeScript & Vite production bundling (plus `apps/desktop` `prepare-web` check).
- Visually inspect key web & desktop views (light & dark modes, default & colored note cards, Full Width note modal, Sticky Note window, Floating Pill expanded shelf, Settings accent picker) and confirm zero regressions in interactive flows.
