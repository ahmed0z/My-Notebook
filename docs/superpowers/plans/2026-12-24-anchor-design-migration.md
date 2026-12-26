# Anchor Design Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild every visual element and navigation layout across My-NoteBook's web, desktop (Sticky Note & Floating Pill), and mobile apps to match ZhFahim/anchor's flat matte palette, typography, and layout organization while preserving 100% of existing product functionality and backend data compatibility.

**Architecture:** Introduce a single typed Anchor token core and Keep-hex-to-Anchor note palette mapper in `@notebook/shared`, then migrate surfaces in four sequential stages: (1) shared tokens & fonts, (2) web shell/cards/editor/pages, (3) desktop Bun host theme persistence + Sticky Note & Floating Pill windows, and (4) mobile ThemeContext, reorganized navigation chrome, and screens.

**Tech Stack:** TypeScript 5.4, Vitest 1.6, React 18, Vite 5, Tailwind CSS 3.4, Lucide React, Framer Motion, Electrobun 2.0.7 (Bun host), React Native 0.74.1, Expo ~51.0.0.

**Spec:** [2026-12-24-anchor-design-migration-design.md](../specs/2026-12-24-anchor-design-migration-design.md)

## Global Constraints

- Zero backend/API/DB schema changes: existing `KEEP_COLORS` hex strings remain stored verbatim (`#ffffff`, `#faafa8`, `#f39f76`, `#fff8b8`, `#e2f6d3`, `#b4ddd3`, `#d4e4ed`, `#aeccdc`, `#d3bfdb`, `#f6e2dd`, `#e9e3d4`, `#efeff1`, `#2c2c2e`).
- Keep `localStorage` / `SecureStore` keys `notebook_theme` (`'light' | 'dark' | 'system'`) and `notebook_accent`; default accent changes from `'blue'` to `'coral'` (`#cc5f2d` light / `#ef8354` dark); legacy `'violet'` maps to `'indigo'`.
- Desktop sub-window roots (`html.sticky-mode`, `html.pill-mode`) MUST stay `background: transparent` so frameless OS windows never show rectangular corner artifacts.
- Preserve all functional behaviors: floating sticky notes (drag, 8-way resize, double-click maximize, always-on-top, proportional scale), Floating Pill/Island (left/right trigger, spring expand/collapse, dock magnification, Pinned/Due tabs, live clock, Home/Settings, keyboard shortcuts, context menu unpin), Full Width mode, nested toggles, 2-column splits, drag-and-drop, spaces CRUD, backlinks, sharing, daily notes/calendar, command palette, archive, auth, and pull-to-refresh.
- Fonts across web & mobile: `DM Sans` (UI/body), `JetBrains Mono` (code), `Playfair Display` (display/mobile screen headings).
- Do NOT upgrade Tailwind v3 → v4 or replace Expo/Electrobun/Vite.
- *Note:* `/workspace/My-NoteBook` is not currently initialized as a git repo, so commit steps are omitted unless you initialize one.

## Review Focus

1. **Legacy `notebook_accent: 'violet'` & corrupt accent strings** — `resolveAccentColor('violet')` must migrate cleanly to `'indigo'`, and unknown/null values must fall back to `'coral'` without throwing or producing `undefined` CSS variables. *(Pinned in Task 1 & Task 3.)*
2. **`Charcoal` (`#2c2c2e`) flipping to light gray in light mode** — `resolveNotePalette('#2c2c2e', false)` must return Anchor `paper` light (`#eef0f3`), NOT dark text/dark-card overrides; `NoteCard` must render readable dark ink (`#2d3142`) on `#eef0f3` in light mode and `#eaeaea` on `#282c30` in dark mode. *(Pinned in Task 1 & Task 5.)*
3. **Unknown, shorthand, uppercase, or nullish note colors** (e.g. `#FFF`, `''`, `null`, `#fef08a` sticky fallback) — `resolveNotePalette` must never throw and must safely return the `none` palette (`#ffffff` light / `#1c1d21` dark) for unrecognized strings (and normalize case/whitespace for valid hexes). *(Pinned in Task 1.)*
4. **Desktop theme SSE echo loops & cold-boot hydration** — `ThemeContext` must ignore `theme-updated` SSE events where `event.sourceId === DESKTOP_CLIENT_ID`, and newly opened Sticky Notes/Floating Pill windows must hydrate from `GET /__desktop/theme` even when webview `localStorage` is empty or stale. *(Pinned in Task 6 & Task 7.)*
5. **Mobile `Sign out` reachability after header reorganization** — Once `Sign out` and quick `Theme` toggle leave `NotesGridScreen`'s top bar, both `MobileSideMenu` (bottom footer) and `SettingsScreen` must expose working `Sign out` triggers that invoke `clearToken`, `clearUsername`, `saveAvatarUrl(null)`, `saveEmail(null)`, and `onLogout`. *(Pinned in Task 10 & Task 11.)*

---

## File Structure Map

- **Stage 1 — Shared Tokens & Fonts**
  - Create: `packages/shared/src/theme/tokens.ts` (Anchor light/dark surface tokens, 6 matte accents, radii, spacing, shadows, typography scales, `resolveAccentColor`)
  - Create: `packages/shared/src/theme/noteColors.ts` (13 Anchor note palettes + Keep-hex mapper + `resolveNotePalette`)
  - Create: `packages/shared/src/theme/index.ts`
  - Modify: `packages/shared/src/index.ts` (export `./theme/index.js`)
  - Modify: `packages/shared/src/formatting/colors.ts` (gentle matte alignment with Anchor contrast)
  - Create: `packages/shared/src/__tests__/themeTokens.test.ts`
  - Modify: `apps/web/index.html` (load `DM Sans`, `JetBrains Mono`, `Playfair Display`)
  - Modify: `apps/web/tailwind.config.js` (register Anchor CSS-var color aliases, fonts, radii, shadows)
  - Modify: `apps/web/src/index.css` (replace iOS glass variables with flat Anchor CSS variables & matte utilities)

- **Stage 2 — Web Theme Context, Shell, Cards, Editor & Pages**
  - Modify: `apps/web/src/context/ThemeContext.tsx` (consume `@notebook/shared/theme`, 6 matte accents defaulting to `coral`, legacy `violet` → `indigo`, `getNotePalette`, desktop theme hydration + SSE sync hookup)
  - Modify: `apps/web/src/utils/noteColor.ts` (delegate to `resolveNotePalette`; retire `Charcoal` dark-card override in light mode)
  - Modify: `apps/web/src/components/ColorPicker.tsx` (render Anchor `bg` + `border` swatches while emitting original `KEEP_COLORS` hexes)
  - Modify: `apps/web/src/components/SideMenu.tsx` (permanent desktop expanded `~268px` ↔ folded `64px` icon rail; `+ New note` inverse CTA; top nav `Notes`/`Shared`/`Archive`; collapsible `SPACES` tree with counts; footer `Collapse` + `Avatar` + `Settings` + `Sign out`)
  - Modify: `apps/web/src/components/Header.tsx` (clean top bar: title + count, `Search notes ⌘K`, Sync, Theme toggle, mobile menu trigger; remove desktop duplicate `username`/`Sign out`)
  - Modify: `apps/web/src/App.tsx` (wire permanent desktop sidebar toggle via `Ctrl+\` / `Cmd+\`, pass `onSignOut`/`onCreateNote` to `SideMenu`, pass active note counts)
  - Modify: `apps/web/src/pages/HomePage.tsx` (wire section title + count, flat matte `QuickCaptureBar` & `CalendarFilterBar`)
  - Modify: `apps/web/src/components/QuickCaptureBar.tsx`, `apps/web/src/components/SearchBar.tsx`, `apps/web/src/components/notes/CalendarFilterBar.tsx`, `apps/web/src/components/SpaceSelector.tsx`
  - Modify: `apps/web/src/components/NoteCard.tsx`, `apps/web/src/components/NoteGrid.tsx` (`PINNED`/`OTHERS` counts, `18px` matte cards, `palette.border` + `palette.bg` + `palette.muted` + `palette.surface`, accent checkboxes)
  - Modify: `apps/web/src/components/editor/BlockEditorModal.tsx` (remove `.note-glass-body` blur; drop dead `effectiveIsDark = true` / `dark sticky-obsidian-shell` override; apply matte `palette.bg` / `palette.border`)
  - Modify: `apps/web/src/components/editor/*` (`EditorToolbar`, `FormattingBar`, `InNoteSidebar`, `BacklinksPanel`, `DueTasksPanel`, `SlashCommandMenu`, `BlockActionsMenu`, `NoteActionsMenu`, `NoteAutocomplete`, `ShareNoteModal`, `blocks/*`)
  - Modify: `apps/web/src/components/CommandPalette.tsx`, `apps/web/src/components/ConfirmDialog.tsx`, `apps/web/src/components/MobileTabBar.tsx`, `apps/web/src/components/Avatar.tsx`
  - Modify: `apps/web/src/pages/ArchivePage.tsx`, `apps/web/src/pages/SettingsPage.tsx` (6-accent matte swatch picker defaulting to Coral), `apps/web/src/pages/LoginPage.tsx`, `apps/web/src/pages/SetupPage.tsx`
  - Update web tests: `apps/web/tests/ThemeContext.test.tsx`, `apps/web/tests/colorContract.test.ts`, `apps/web/tests/SideMenu.test.tsx`, `apps/web/tests/Header.test.tsx`, `apps/web/tests/NoteCard.test.tsx`, `apps/web/tests/NoteGrid.test.tsx`, `apps/web/tests/SettingsPage.test.tsx`, `apps/web/tests/ColorPicker.test.tsx`, `apps/web/tests/ReferenceRedesign.test.tsx`, `apps/web/tests/AuthenticatedShell.test.tsx`

- **Stage 3 — Desktop Host Theme Sync & Sub-Windows**
  - Create: `apps/desktop/src/bun/themeConfig.ts` (`DesktopThemeConfig`, `DEFAULT_THEME_CONFIG`, `sanitizeThemeConfig`, `loadThemeConfig`, `saveThemeConfig`)
  - Create: `apps/desktop/src/bun/__tests__/themeConfig.test.ts`
  - Modify: `apps/desktop/src/bun/index.ts` (add `GET /__desktop/theme` and `PUT /__desktop/theme` with `theme-updated` SSE broadcast carrying `sourceId`)
  - Modify: `apps/web/src/api/desktop.ts` (add `'theme-updated'` event variant, `DesktopApi.getThemeConfig()`, `DesktopApi.setThemeConfig()`)
  - Modify: `apps/web/src/components/desktop/StickyNoteView.tsx` (remove `ForcedThemeProvider mode="dark"` and hardcoded `className="dark"`)
  - Modify: `apps/web/src/components/desktop/StickyNoteCanvas.tsx` + `apps/web/src/components/desktop/sticky/StickyChecklistCard.tsx` + `StickyTableBlocks.tsx` (theme-aware Anchor matte note palette styling)
  - Modify: `apps/web/src/components/desktop/FloatingPillView.tsx` (replace obsidian `#121726`/`#38bdf8` layers with Anchor matte light/dark tokens + `var(--accent)`)
  - Update desktop tests: `apps/web/src/api/__tests__/desktop.test.ts`, `apps/web/src/components/desktop/__tests__/StickyNoteView.test.tsx`, `apps/web/src/components/desktop/__tests__/FloatingPillView.test.tsx` (check actual filename if different)

- **Stage 4 — Mobile Theme Engine, Chrome & Screens**
  - Modify: `apps/mobile/package.json` (add `@expo-google-fonts/dm-sans`, `@expo-google-fonts/jetbrains-mono`, `@expo-google-fonts/playfair-display`, `expo-font` — or bundled TTFs)
  - Modify: `apps/mobile/src/storage/authStorage.ts` (add `saveAccent`, `getAccent` with key `notebook_accent`)
  - Modify: `apps/mobile/src/context/ThemeContext.tsx` (consume `@notebook/shared/theme`; Anchor colors, `accent`, `setAccent`, `getNotePalette`)
  - Modify: `apps/mobile/App.tsx` (load fonts safely with fallback; wire `onLogout` & `onToggleTheme` props into `MobileSideMenu` and `SettingsScreen`)
  - Modify: `apps/mobile/src/screens/NotesGridScreen.tsx` (`Playfair Display` `Notes` header + space dropdown chevron + menu/grid icon, `PINNED`/`OTHERS` counts, 2-col card grid, floating bottom `Search notes` pill + inverse `+` FAB, pull-to-refresh)
  - Modify: `apps/mobile/src/components/MobileNoteCard.tsx`, `apps/mobile/src/components/MobileSearchBar.tsx`, `apps/mobile/src/components/MobileSpaceSelector.tsx`, `apps/mobile/src/components/MobileAvatar.tsx`
  - Modify: `apps/mobile/src/components/MobileSideMenu.tsx` (Anchor `sidebar` drawer, brand mark, nav, spaces tree with counts, footer profile + quick `Theme` toggle + `Sign out`)
  - Modify: `apps/mobile/src/screens/NoteDetailScreen.tsx`, `apps/mobile/src/components/editor/*` (full-bleed Anchor note palette canvas, clean top action bar, accent checkboxes)
  - Modify: `apps/mobile/src/screens/ArchiveScreen.tsx`, `apps/mobile/src/screens/SettingsScreen.tsx` (6-accent matte picker + `Sign out` button), `apps/mobile/src/screens/LoginScreen.tsx`
  - Update mobile tests: `apps/mobile/tests/ThemeContext.test.ts`, `apps/mobile/tests/NotesGridScreen.test.ts`, `apps/mobile/tests/MobileSideMenu.test.ts`, `apps/mobile/tests/MobileNoteCard.test.ts`, `apps/mobile/tests/SettingsScreen.test.ts`, `apps/mobile/tests/MobileSearchBar.test.ts`, `apps/mobile/tests/ArchiveScreen.test.ts`, `apps/mobile/tests/LoginScreen.test.ts`

---

### Task 1: Shared Anchor Design Tokens & Keep-to-Anchor Note Palette Mapper

**Files:**
- Create: `packages/shared/src/theme/tokens.ts`
- Create: `packages/shared/src/theme/noteColors.ts`
- Create: `packages/shared/src/theme/index.ts`
- Modify: `packages/shared/src/index.ts`
- Modify: `packages/shared/src/formatting/colors.ts`
- Create: `packages/shared/src/__tests__/themeTokens.test.ts`

**Interfaces:**
- Produces (exported from `@notebook/shared`):
  - `ThemeMode = 'light' | 'dark' | 'system'`
  - `AccentColorId = 'coral' | 'blue' | 'indigo' | 'teal' | 'green' | 'rose'`
  - `DEFAULT_ACCENT: AccentColorId` (`'coral'`)
  - `AnchorAppColors` (`page`, `sidebar`, `surface`, `subtle`, `border`, `divider`, `fieldLine`, `text`, `muted`, `inverse`, `onInverse`, `overlay`, `danger`, `onDanger`, `warnFill`, `warnText`, `checkMark`, `added`, `removed`)
  - `ANCHOR_LIGHT_COLORS: AnchorAppColors`, `ANCHOR_DARK_COLORS: AnchorAppColors`
  - `ANCHOR_ACCENTS: Record<AccentColorId, { id: AccentColorId; label: string; light: { strong: string; ink: string }; dark: { strong: string; ink: string } }>`
  - `ANCHOR_RADII`, `ANCHOR_SPACING`, `ANCHOR_FONTS`, `ANCHOR_SHADOWS`
  - `resolveAccentColor(raw?: string | null): AccentColorId`
  - `AnchorNoteColorKey = 'none' | 'red' | 'orange' | 'yellow' | 'green' | 'teal' | 'blue' | 'dark_blue' | 'purple' | 'pink' | 'brown' | 'slate' | 'paper'`
  - `NoteColorPalette = { key: AnchorNoteColorKey; bg: string; border: string; muted: string; surface: string }`
  - `KEEP_HEX_LIST: readonly string[]` (exact 13 legacy hexes)
  - `KEEP_HEX_TO_ANCHOR_KEY: Record<string, AnchorNoteColorKey>`
  - `ANCHOR_NOTE_PALETTES: Record<AnchorNoteColorKey, { light: Omit<NoteColorPalette, 'key'>; dark: Omit<NoteColorPalette, 'key'> }>`
  - `resolveNotePalette(rawColor?: string | null, isDark?: boolean): NoteColorPalette`

- [ ] **Step 1: Write failing unit tests in `packages/shared/src/__tests__/themeTokens.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import {
  ANCHOR_LIGHT_COLORS,
  ANCHOR_DARK_COLORS,
  ANCHOR_ACCENTS,
  DEFAULT_ACCENT,
  resolveAccentColor,
  KEEP_HEX_LIST,
  resolveNotePalette,
} from '../index.js';

describe('Anchor theme tokens', () => {
  it('exposes exact Anchor light and dark surface tokens', () => {
    expect(ANCHOR_LIGHT_COLORS.page).toBe('#f0f4f8');
    expect(ANCHOR_LIGHT_COLORS.sidebar).toBe('#e9eef3');
    expect(ANCHOR_LIGHT_COLORS.surface).toBe('#ffffff');
    expect(ANCHOR_LIGHT_COLORS.border).toBe('#d8dee6');
    expect(ANCHOR_LIGHT_COLORS.text).toBe('#2d3142');
    expect(ANCHOR_LIGHT_COLORS.inverse).toBe('#2d3142');

    expect(ANCHOR_DARK_COLORS.page).toBe('#111214');
    expect(ANCHOR_DARK_COLORS.sidebar).toBe('#0a0b0c');
    expect(ANCHOR_DARK_COLORS.surface).toBe('#1c1d21');
    expect(ANCHOR_DARK_COLORS.border).toBe('#34353a');
    expect(ANCHOR_DARK_COLORS.text).toBe('#eaeaea');
    expect(ANCHOR_DARK_COLORS.inverse).toBe('#e4e6eb');
  });

  it('defaults accent to coral and maps legacy violet to indigo', () => {
    expect(DEFAULT_ACCENT).toBe('coral');
    expect(ANCHOR_ACCENTS.coral.light).toEqual({ strong: '#cc5f2d', ink: '#a44004' });
    expect(ANCHOR_ACCENTS.coral.dark).toEqual({ strong: '#ef8354', ink: '#fe976c' });
    expect(Object.keys(ANCHOR_ACCENTS)).toEqual(['coral', 'blue', 'indigo', 'teal', 'green', 'rose']);
    expect(resolveAccentColor('violet')).toBe('indigo');
    expect(resolveAccentColor('VIOLET')).toBe('indigo');
    expect(resolveAccentColor('unknown')).toBe('coral');
    expect(resolveAccentColor(null)).toBe('coral');
    expect(resolveAccentColor(undefined)).toBe('coral');
    expect(resolveAccentColor('teal')).toBe('teal');
  });

  it('maps Charcoal (#2c2c2e) to Anchor paper light gray in light mode and dark gray in dark mode', () => {
    expect(resolveNotePalette('#2c2c2e', false)).toEqual({
      key: 'paper', bg: '#eef0f3', border: '#cad4df', muted: '#515f6e', surface: '#dde6ef',
    });
    expect(resolveNotePalette('#2C2C2E', true)).toEqual({
      key: 'paper', bg: '#282c30', border: '#44484c', muted: '#b9bec3', surface: '#33393f',
    });
  });

  it('maps all 13 legacy KEEP_HEX_LIST colors and handles unknown/null/shorthand safely', () => {
    expect(KEEP_HEX_LIST).toHaveLength(13);
    for (const hex of KEEP_HEX_LIST) {
      expect(resolveNotePalette(hex, false).bg).toMatch(/^#[0-9a-f]{6}$/i);
      expect(resolveNotePalette(hex, true).bg).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(resolveNotePalette('#fff', false).key).toBe('none');
    expect(resolveNotePalette('#FFF', true)).toEqual({
      key: 'none', bg: '#1c1d21', border: '#34353a', muted: '#9ca8b8', surface: '#26272c',
    });
    expect(resolveNotePalette(null, false).key).toBe('none');
    expect(resolveNotePalette('', false).key).toBe('none');
    expect(resolveNotePalette('#fef08a', false).key).toBe('none');
    expect(resolveNotePalette('not-a-color', true).key).toBe('none');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix packages/shared test -- themeTokens.test.ts`
Expected: FAIL (cannot find exported tokens from `../index.js`).

- [ ] **Step 3: Implement `tokens.ts`, `noteColors.ts`, `index.ts`, export in `packages/shared/src/index.ts`, and gently harmonize `packages/shared/src/formatting/colors.ts`**

Use the exact hex tables from Spec §5.1 verbatim for `ANCHOR_LIGHT_COLORS`, `ANCHOR_DARK_COLORS`, `ANCHOR_ACCENTS`, `ANCHOR_NOTE_PALETTES`, `ANCHOR_RADII`, `ANCHOR_SPACING`, `ANCHOR_FONTS`, and `ANCHOR_SHADOWS`.
In `resolveNotePalette(rawColor, isDark)`: normalize with `.trim().toLowerCase()`, expand `#fff` → `#ffffff`, look up `KEEP_HEX_TO_ANCHOR_KEY`, also accept direct `AnchorNoteColorKey` names, and fall back to `'none'`.

- [ ] **Step 4: Build shared package and run shared tests**

Run: `npm --prefix packages/shared run build && npm --prefix packages/shared test`
Expected: PASS (0 TS errors; all shared tests pass including new `themeTokens.test.ts`).

---

### Task 2: Web Fonts, CSS Variables & Tailwind Anchor Theme

**Files:**
- Modify: `apps/web/index.html`
- Modify: `apps/web/tailwind.config.js`
- Modify: `apps/web/src/index.css`

**Interfaces:**
- Consumes: CSS variable names produced by Task 3 (`--bg`, `--sidebar`, `--surface`, `--subtle`, `--border`, `--divider`, `--field-line`, `--ink`, `--muted`, `--inverse`, `--on-inverse`, `--accent`, `--accent-ink`, `--overlay`, `--danger`, `--on-danger`, `--warn`, `--warn-ink`, `--check-mark`, `--shadow-raised`, `--shadow-menu`, `--shadow-dialog`).
- Produces: Tailwind utility classes (`font-sans`, `font-mono`, `font-serif`, `bg-notebook-canvas`, `bg-notebook-sidebar`, `bg-notebook-surface`, `bg-notebook-subtle`, `border-notebook-border`, `border-notebook-divider`, `text-notebook-ink`, `text-notebook-muted`, `bg-notebook-inverse`, `text-notebook-on-inverse`, `text-notebook-accent`, `rounded-note`, etc.) and clean matte `.glass` / `.card` / scrollbar styles while preserving `html.pill-mode` & `html.sticky-mode` transparency.

- [ ] **Step 1: Update `apps/web/index.html`**

Replace the `Inter` Google Font link with `DM Sans` (wght 400;500;600;700), `JetBrains Mono` (wght 400;500;600), and `Playfair Display` (wght 600;700). Update `<meta name="theme-color">` to `#f0f4f8` (light) / `#111214` (media prefers-color-scheme dark). Update the inline bootstrap `<script>` to also apply `notebook_accent` (defaulting to `'coral'`, mapping `'violet'` → `'indigo'`) so first paint matches before React mounts.

- [ ] **Step 2: Update `apps/web/tailwind.config.js`**

Register `fontFamily.sans` (`"DM Sans", "Manrope", ui-sans-serif, system-ui, ...`), `fontFamily.mono` (`"JetBrains Mono", ui-monospace, ...`), `fontFamily.serif` (`"Playfair Display", Georgia, serif`). Map `colors.notebook.*` to the new Anchor CSS vars (keep legacy aliases `canvas`, `surface`, `border`, `ink`, `muted`, `focus`, `panel`, `solid`, `line`, `soft`, `accent` pointing to the new matte vars so unmigrated files stay valid). Add `borderRadius` (`note: '18px'`, `dialog: '20px'`, `sheet: '28px'`) and `boxShadow` (`raised`, `menu`, `dialog`).

- [ ] **Step 3: Rewrite `apps/web/src/index.css`**

Replace `:root` and `.dark, :root[data-theme="dark"]` blocks with exact Anchor light/dark CSS variables (remove radial `--glow` gradients and translucent glass panels). Remove `.note-glass-body` blur and `.sticky-obsidian-shell` dark override; replace `.glass` with a crisp flat matte surface (`background: var(--surface); border: 1px solid var(--border);`) so legacy classes drop frosted glass automatically. Keep `html.pill-mode` / `html.sticky-mode` `background: transparent !important; overflow: hidden !important;`. Update scrollbar tints to subtle slate/neutral hues matching Anchor and keep `prefers-reduced-motion` safeguards.

- [ ] **Step 4: Verify web TypeScript + Vite build**

Run: `npm --prefix apps/web run build`
Expected: PASS (exit 0, CSS compiles with Tailwind 3.4).

---

### Task 3: Web `ThemeContext`, `noteColor.ts` & `ColorPicker`

**Files:**
- Modify: `apps/web/src/context/ThemeContext.tsx`
- Modify: `apps/web/src/utils/noteColor.ts`
- Modify: `apps/web/src/components/ColorPicker.tsx`
- Test: `apps/web/tests/ThemeContext.test.tsx`, `apps/web/tests/colorContract.test.ts`, `apps/web/tests/ColorPicker.test.tsx`

**Interfaces:**
- Consumes: `@notebook/shared` (`ThemeMode`, `AccentColorId`, `DEFAULT_ACCENT`, `ANCHOR_ACCENTS`, `resolveAccentColor`, `KEEP_HEX_LIST`, `resolveNotePalette`, `NoteColorPalette`).
- Produces:
  - `export type Theme = ThemeMode;`
  - `export type AccentColor = AccentColorId;`
  - `export const ACCENT_PALETTES = ANCHOR_ACCENTS;` (with helper fields `light`, `dark`, `label` so `SettingsPage` reads cleanly)
  - `useTheme()` exposes `{ theme, isDark, setTheme, toggleTheme, getNoteCardColor, getNotePalette, accent, setAccent }`
  - `getNoteCardBackgrounds(color?: string | null)` returning `{ light: string; dark: string }` (delegating to `resolveNotePalette`)
  - `getNoteCardPalettes(color?: string | null)` returning `{ light: NoteColorPalette; dark: NoteColorPalette }`

- [ ] **Step 1: Update failing tests in `apps/web/tests/ThemeContext.test.tsx` and `apps/web/tests/colorContract.test.ts`**

Add assertions that:
- Default accent is `'coral'` (`--accent` = `#cc5f2d` light / `#ef8354` dark; `--accent-ink` = `#a44004` light / `#fe976c` dark).
- Loading `localStorage.notebook_accent = 'violet'` resolves to `'indigo'`.
- Loading invalid `localStorage.notebook_accent = 'neon'` falls back to `'coral'`.
- `KEEP_COLORS.map(c => c.hex)` still equals all 13 legacy hexes (`EXPECTED_12_HEXES` preserved verbatim).
- `getNoteCardColor('#2c2c2e', false)` returns `'#eef0f3'` (Anchor `paper` light) and `getNoteCardColor('#2c2c2e', true)` returns `'#282c30'`.
- `DARK_NOTE_COLORS` keys match all 13 legacy hexes mapped to Anchor dark `.bg` values.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm --prefix apps/web test -- tests/ThemeContext.test.tsx tests/colorContract.test.ts`
Expected: FAIL against old `#007aff` / `#1c1c1e` / `'blue'` values.

- [ ] **Step 3: Implement `ThemeContext.tsx`, `noteColor.ts`, and `ColorPicker.tsx`**

- `ThemeContext.tsx`: drive `DARK_NOTE_COLORS`, `ACCENT_PALETTES`, `getNoteCardColor`, and `getNotePalette` directly from `@notebook/shared`. Apply both `--accent` (`strong`) and `--accent-ink` (`ink`) onto `document.documentElement.style`. Migrate `'violet'` → `'indigo'` and unknown → `'coral'` via `resolveAccentColor`. Add `window.addEventListener('storage', ...)` listener for `notebook_theme` and `notebook_accent` so cross-tab/cross-window updates apply immediately.
- `noteColor.ts`: delegate `getNoteCardBackgrounds` and new `getNoteCardPalettes` to `resolveNotePalette`.
- `ColorPicker.tsx`: remove `.glass` blur, style container as flat matte `bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-menu)] rounded-[18px]`; render each swatch with `palette.bg` fill and `1px solid ${palette.border}` ring, checking selected ring in `var(--accent)`, while still emitting the original `KEEP_COLORS` hex on click.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm --prefix apps/web test -- tests/ThemeContext.test.tsx tests/colorContract.test.ts tests/ColorPicker.test.tsx`
Expected: PASS.

---

### Task 4: Web Shell Reorganization (`SideMenu`, `Header`, `App`, `HomePage`, `SearchBar`, `QuickCaptureBar`, `CalendarFilterBar`)

**Files:**
- Modify: `apps/web/src/components/SideMenu.tsx`
- Modify: `apps/web/src/components/Header.tsx`
- Modify: `apps/web/src/App.tsx`
- Modify: `apps/web/src/pages/HomePage.tsx`
- Modify: `apps/web/src/components/SearchBar.tsx`
- Modify: `apps/web/src/components/QuickCaptureBar.tsx`
- Modify: `apps/web/src/components/notes/CalendarFilterBar.tsx`
- Modify: `apps/web/src/components/SpaceSelector.tsx`
- Test: `apps/web/tests/SideMenu.test.tsx`, `apps/web/tests/Header.test.tsx`, `apps/web/tests/SearchBar.test.tsx`, `apps/web/tests/AuthenticatedShell.test.tsx`, `apps/web/tests/ReferenceRedesign.test.tsx`

**Interfaces:**
- Consumes: `ThemeContext`, `@notebook/shared` tokens.
- Produces:
  - `SideMenuProps` extended with optional `onLogout?: () => void`, `isCollapsed?: boolean`, `onToggleCollapse?: () => void`, `sharedCount?: number`, `archivedCount?: number`.
  - Desktop (`>= 768px`): sidebar is **always visible** in either expanded (`w-[268px]`) or folded icon rail (`w-[64px]`). `Ctrl+\` / `Cmd+\` toggles `isCollapsed` on desktop (and drawer open/close on `< 768px`).
  - `Settings` lives in the bottom profile footer (alongside `Avatar`, `username`, and `Sign out`), NOT inside top `NAV_ITEMS` (`Notes`, `Shared with me`, `Archive`).
  - `HeaderProps`: drop desktop duplicate `username`/`avatarUrl`/`onLogout` rendering (keep optional props backwards-compatible if callers pass them, or update callers cleanly). Show bold section/space title + muted note count badge, `Search notes ⌘K` pill, Sync, Theme toggle, and mobile `< 768px` menu button.

- [ ] **Step 1: Update failing shell tests (`SideMenu.test.tsx`, `Header.test.tsx`, `AuthenticatedShell.test.tsx`)**

Assert:
- `SideMenu` renders `+ New note` inverse button, `Notes`/`Shared with me`/`Archive` nav items (with `Settings` in footer), collapsible Spaces tree with counts, `Collapse` / `Expand` rail toggle, and footer profile + `Sign out` trigger.
- Desktop folded rail state (`isCollapsed={true}`) keeps `w-[64px]` rail visible with icon tooltips for New note, Notes, Shared, Archive, Settings, Sign out, and Expand.
- `Header` renders section/space title + note count, `Search notes`, Sync button, and Theme toggle without duplicating `Sign out` on desktop.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm --prefix apps/web test -- tests/SideMenu.test.tsx tests/Header.test.tsx tests/AuthenticatedShell.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement Anchor sidebar, top workspace bar, and flat matte capture/search/calendar chrome**

- `SideMenu.tsx`: background `var(--sidebar)`, right hairline `border-r border-[var(--divider)]`, active nav item `bg-[var(--surface)] shadow-[var(--shadow-raised)] text-[var(--ink)]` with `var(--accent)` icon, full-width inverse CTA `bg-[var(--inverse)] text-[var(--on-inverse)] rounded-[10px]`. Mobile `< 768px` slides in as overlay drawer with `var(--overlay)` backdrop.
- `Header.tsx`: clean flat bar on `var(--bg)`, bold `DM Sans` title (`22px–24px`, tight tracking) + muted tabular count, crisp `SearchBar` pill (`bg-[var(--surface)] border-[var(--border)] rounded-[10px]` with `⌘K` kbd chip), flat bordered Sync and Theme toggle buttons.
- `App.tsx`: wire `sidebarCollapsed` (persisted via `notebook_master_sidebar_open`), `Ctrl+\` / `Cmd+\`, `onLogout`, `sharedCount`, `archivedCount`, and `onCreateNote` into `SideMenu`.
- Restyle `QuickCaptureBar.tsx`, `CalendarFilterBar.tsx`, and `SpaceSelector.tsx` as flat matte bordered surfaces (`var(--surface)`, `var(--border)`, `var(--accent)` active states) preserving all daily-note/task/space callbacks.

- [ ] **Step 4: Run shell tests to verify they pass**

Run: `npm --prefix apps/web test -- tests/SideMenu.test.tsx tests/Header.test.tsx tests/SearchBar.test.tsx tests/AuthenticatedShell.test.tsx tests/ReferenceRedesign.test.tsx`
Expected: PASS.

---

### Task 5: Web Note Cards, Grid, Block Editor & Secondary Pages

**Files:**
- Modify: `apps/web/src/components/NoteCard.tsx`
- Modify: `apps/web/src/components/NoteGrid.tsx`
- Modify: `apps/web/src/components/editor/BlockEditorModal.tsx`
- Modify: `apps/web/src/components/editor/EditorToolbar.tsx`, `FormattingBar.tsx`, `InNoteSidebar.tsx`, `BacklinksPanel.tsx`, `DueTasksPanel.tsx`, `SlashCommandMenu.tsx`, `BlockActionsMenu.tsx`, `NoteActionsMenu.tsx`, `NoteAutocomplete.tsx`, `ShareNoteModal.tsx`, `DropIndicatorLine.tsx`
- Modify: `apps/web/src/components/editor/blocks/TextBlock.tsx`, `ChecklistBlock.tsx`, `TableBlock.tsx`, `TaskTableBlock.tsx`, `ImageBlock.tsx`, `ToggleBlock.tsx`, `ColumnsBlock.tsx`, `NestedBlockList.tsx`, `TableContextMenus.tsx`
- Modify: `apps/web/src/components/CommandPalette.tsx`, `ConfirmDialog.tsx`, `MobileTabBar.tsx`, `Avatar.tsx`
- Modify: `apps/web/src/pages/ArchivePage.tsx`, `SettingsPage.tsx`, `LoginPage.tsx`, `SetupPage.tsx`
- Test: `apps/web/tests/NoteCard.test.tsx`, `apps/web/tests/NoteGrid.test.tsx`, `apps/web/tests/BlockEditorModal.test.tsx`, `apps/web/tests/SettingsPage.test.tsx`, `apps/web/tests/ArchivePage.test.tsx`, `apps/web/tests/LoginPage.test.tsx`

**Interfaces:**
- Consumes: `getNoteCardPalettes` / `useTheme` from Task 3, Anchor Tailwind/CSS vars from Task 2.
- Produces: Complete Anchor matte restyle of all web views and editor components with zero behavioral changes.

- [ ] **Step 1: Update failing assertions in `NoteCard.test.tsx` and `SettingsPage.test.tsx`**

Pin:
- `Charcoal` (`#2c2c2e`) note card in light mode uses `#eef0f3` background and `#cad4df` border (no forced `.dark` class on the card container!).
- `NoteCard` renders checkboxes checked with `var(--accent)` fill and space/tag chip with resolved `palette.surface`.
- `SettingsPage` renders 6 matte accent swatches starting with `Coral` (`#cc5f2d` light / `#ef8354` dark) and selects `'indigo'` when legacy `'violet'` was stored.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm --prefix apps/web test -- tests/NoteCard.test.tsx tests/SettingsPage.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Restyle `NoteCard`, `NoteGrid`, `BlockEditorModal` (and sub-panels/blocks), modals, and secondary pages**

- `NoteCard.tsx`: apply `rounded-[18px]`, `backgroundColor: resolved.bg`, `borderColor: resolved.border`, `boxShadow: var(--shadow-raised)`, `15.5px` semibold title in `var(--ink)`, muted metadata in `resolved.muted`, space chip in `resolved.surface`, `14px` rounded-`[6px]` preview checkboxes filled with `var(--accent)` + `var(--check-mark)`. Remove `isLightDarkBg ? 'dark' : ''` workaround for `Charcoal`.
- `NoteGrid.tsx`: uppercase muted `PINNED <count>` and `OTHERS <count>` headers matching Anchor.
- `BlockEditorModal.tsx`: replace `.note-glass-body` blur with solid resolved `palette.bg` + `1px solid ${palette.border}` (keeping Full Width mode intact); in the legacy `isStickyMode` branch (lines ~3057 & ~4082), drop `effectiveIsDark = true` and `dark sticky-obsidian-shell` classes so no dead obsidian override remains.
- Restyle all editor menus, toolbars, sidebars, blocks, `CommandPalette`, `ConfirmDialog`, `MobileTabBar` (floating bottom pill matching mobile Anchor design for narrow web viewports), `ArchivePage`, `SettingsPage`, `LoginPage`, and `SetupPage` using flat matte Anchor variables and `var(--accent)`.

- [ ] **Step 4: Run full web test suite & build**

Run: `npm --prefix apps/web test && npm --prefix apps/web run build`
Expected: PASS (all web tests green, zero TS errors).

---

### Task 6: Desktop Host Theme Persistence & SSE Sync (`apps/desktop`)

**Files:**
- Create: `apps/desktop/src/bun/themeConfig.ts`
- Create: `apps/desktop/src/bun/__tests__/themeConfig.test.ts`
- Modify: `apps/desktop/src/bun/index.ts`
- Modify: `apps/web/src/api/desktop.ts`
- Modify: `apps/web/src/context/ThemeContext.tsx` (desktop hydration & `theme-updated` SSE sync)
- Test: `apps/web/src/api/__tests__/desktop.test.ts`, `apps/web/tests/ThemeContext.test.tsx`

**Interfaces:**
- Consumes: `ThemeMode`, `AccentColorId`, `DEFAULT_ACCENT`, `resolveAccentColor` from `@notebook/shared`.
- Produces:
  - `DesktopThemeConfig = { theme: ThemeMode; accent: AccentColorId }`
  - `GET /__desktop/theme` → `DesktopThemeConfig`
  - `PUT /__desktop/theme` body `{ theme?: ThemeMode; accent?: AccentColorId; sourceId?: string }` → `DesktopThemeConfig` (persists to `desktop-theme-config.json` alongside `desktop-pill-config.json` and broadcasts `{ type: 'theme-updated', theme, accent, sourceId }`)
  - `DesktopEvent` union adds `{ type: 'theme-updated'; theme: ThemeMode; accent: AccentColorId; sourceId?: string }`
  - `DesktopApi.getThemeConfig(): Promise<DesktopThemeConfig>`
  - `DesktopApi.setThemeConfig(patch: Partial<DesktopThemeConfig>): Promise<DesktopThemeConfig>`

- [ ] **Step 1: Write failing tests in `apps/desktop/src/bun/__tests__/themeConfig.test.ts` and extend `apps/web/src/api/__tests__/desktop.test.ts` + `ThemeContext.test.tsx`**

Assert:
- `sanitizeThemeConfig` preserves valid `{ theme, accent }`, maps `'violet'` → `'indigo'`, and falls back to `{ theme: 'system', accent: 'coral' }` on corrupt/missing input.
- `loadThemeConfig` / `saveThemeConfig` round-trip JSON cleanly.
- `ThemeContext` hydrates from `DesktopApi.getThemeConfig()` when running in desktop host, calls `DesktopApi.setThemeConfig()` on `setTheme` / `setAccent`, applies remote `theme-updated` events, and **ignores** `theme-updated` events whose `sourceId === DESKTOP_CLIENT_ID`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run apps/desktop/src/bun/__tests__/themeConfig.test.ts apps/web/src/api/__tests__/desktop.test.ts apps/web/tests/ThemeContext.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `themeConfig.ts`, Bun host endpoints, `DesktopApi` methods, and `ThemeContext` sync**

Mirror the exact pattern used by `pillConfig.ts` and `POST /__desktop/note-updated` in `apps/desktop/src/bun/index.ts`. In `ThemeContext.tsx`, guard against echo loops with `sourceId === DESKTOP_CLIENT_ID` and keep `storage` event listener active as fallback.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run apps/desktop/src/bun/__tests__/themeConfig.test.ts apps/web/src/api/__tests__/desktop.test.ts apps/web/tests/ThemeContext.test.tsx`
Expected: PASS.

---

### Task 7: Desktop Sticky Note & Floating Pill Light/Dark Anchor Restyle

**Files:**
- Modify: `apps/web/src/components/desktop/StickyNoteView.tsx`
- Modify: `apps/web/src/components/desktop/StickyNoteCanvas.tsx`
- Modify: `apps/web/src/components/desktop/sticky/StickyChecklistCard.tsx`
- Modify: `apps/web/src/components/desktop/sticky/StickyTableBlocks.tsx`
- Modify: `apps/web/src/components/desktop/FloatingPillView.tsx`
- Test: `apps/web/src/components/desktop/__tests__/StickyNoteView.test.tsx` (and FloatingPill tests in `apps/web/src/components/desktop/__tests__/`)

**Interfaces:**
- Consumes: `useTheme()` (`isDark`, `getNotePalette`), Task 2 CSS vars, Task 6 SSE theme sync.
- Produces: Theme-matched light/dark matte Sticky Notes and Floating Pill/Island with transparent OS window roots and 100% preserved window geometry/interaction behavior.

- [ ] **Step 1: Update failing assertions in `StickyNoteView.test.tsx` and FloatingPill tests**

Assert:
- `StickyNoteView` no longer mounts `ForcedThemeProvider mode="dark"` or `.sticky-obsidian-shell` / forced `class="dark"` wrapper.
- In light mode, Sticky Note uses resolved Anchor light note palette (`bg` + `border`); in dark mode, Anchor dark note palette (`bg` + `border`).
- Drag, double-click maximize, 8-way resize handles, always-on-top, minimize/close, and `stickyScale` all remain intact.
- `FloatingPillView` renders with Anchor matte tokens (no hardcoded `#121726` / `#38bdf8` obsidian cyan glass), preserving Pinned/Due tabs, dock zoom, clock, keyboard shortcuts, and unpin context menu.

- [ ] **Step 2: Run desktop component tests to verify they fail**

Run: `npm --prefix apps/web test -- src/components/desktop/__tests__/`
Expected: FAIL on removed obsidian classes and forced dark assertions.

- [ ] **Step 3: Implement light/dark Anchor restyle in `StickyNoteView`, `StickyNoteCanvas`, `sticky/*`, and `FloatingPillView`**

- Keep `html.sticky-mode` and `html.pill-mode` transparent backgrounds untouched.
- Style `StickyNoteCanvas` frame with resolved `notePalette.bg`, `1px solid ${notePalette.border}`, `rounded-[20px]`, `boxShadow: var(--shadow-dialog)`, and theme-aware `var(--ink)` / `var(--muted)` / `var(--accent)` controls.
- Style `StickyChecklistCard`, `StickyTableBlocks`, and `StickyToggleCard` using `notePalette.surface` / `var(--border)` / `var(--accent)` / `var(--check-mark)`.
- Style `FloatingPillView` shelf with `var(--sidebar)` / `var(--surface)`, `1px solid var(--border)`, `boxShadow: var(--shadow-menu)`, crisp `var(--ink)` / `var(--muted)` rows, `var(--accent)` active tab indicator, due dot, and hover preview glow.

- [ ] **Step 4: Run desktop component tests + desktop web prep**

Run: `npm --prefix apps/web test -- src/components/desktop/__tests__/ && npm --prefix apps/web run build && npm --prefix apps/desktop run prepare-web`
Expected: PASS.

---

### Task 8: Mobile Fonts, `authStorage` Accent & Shared Anchor `ThemeContext`

**Files:**
- Modify: `apps/mobile/package.json`
- Modify: `apps/mobile/src/storage/authStorage.ts`
- Modify: `apps/mobile/src/context/ThemeContext.tsx`
- Test: `apps/mobile/tests/ThemeContext.test.ts`, `apps/mobile/tests/authStorage.test.ts`

**Interfaces:**
- Consumes: `@notebook/shared` (`ANCHOR_LIGHT_COLORS`, `ANCHOR_DARK_COLORS`, `ANCHOR_ACCENTS`, `DEFAULT_ACCENT`, `resolveAccentColor`, `resolveNotePalette`, `NoteColorPalette`, `AccentColorId`, `ThemeMode`).
- Produces:
  - `saveAccent(accent: string): Promise<void>` & `getAccent(): Promise<string | null>` (`SecureStore` key `'notebook_accent'`)
  - `ThemeColors` matching Anchor surface/text/border/inverse/accent/danger tokens (keeping legacy aliases `background`, `surface`, `card`, `text`, `textSecondary`, `textMuted`, `border`, `inputBg`, `accent`, `accentText`, `buttonBg`, `buttonText` populated from Anchor values so downstream screens migrate cleanly)
  - `useTheme()` exposes `{ theme, isDark, colors, accent, setAccent, toggleTheme, setTheme, getNoteCardColor, getNotePalette }`
  - `lightThemeColors`, `darkThemeColors`, `DARK_NOTE_COLORS` derived from `@notebook/shared`.

- [ ] **Step 1: Update failing tests in `apps/mobile/tests/ThemeContext.test.ts` and `authStorage.test.ts`**

Assert:
- `lightThemeColors` matches Anchor (`background: '#f0f4f8'`, `sidebar: '#e9eef3'`, `surface: '#ffffff'`, `card: '#ffffff'`, `text: '#2d3142'`, `textSecondary: '#4f5d75'`, `border: '#d8dee6'`, `accent: '#cc5f2d'`, `inverse: '#2d3142'`).
- `darkThemeColors` matches Anchor (`background: '#111214'`, `sidebar: '#0a0b0c'`, `surface: '#1c1d21'`, `card: '#1c1d21'`, `text: '#eaeaea'`, `textSecondary: '#9ca8b8'`, `border: '#34353a'`, `accent: '#ef8354'`, `inverse: '#e4e6eb'`).
- `getNoteCardColor('#2c2c2e', false)` returns `'#eef0f3'` and `getNotePalette('#2c2c2e', true)` returns Anchor `paper` dark.
- `saveAccent` / `getAccent` persist `'notebook_accent'` and legacy `'violet'` resolves to `'indigo'`, unknown to `'coral'`.
- Text/background contrast ratio >= 4.5 for primary ink on both `lightThemeColors` and `darkThemeColors`.

- [ ] **Step 2: Run mobile theme tests to verify they fail**

Run: `npm --prefix apps/mobile test -- tests/ThemeContext.test.ts tests/authStorage.test.ts`
Expected: FAIL against old `#e5f1f5` / `#0b1020` / `#5eead4` values.

- [ ] **Step 3: Add fonts (Expo-compatible `DM Sans`, `JetBrains Mono`, `Playfair Display`), implement `authStorage` accent helpers, and refactor mobile `ThemeContext.tsx`**

Note: In Vitest, keep font loading graceful/mockable so RN unit tests don't require native font modules.

- [ ] **Step 4: Run mobile theme tests to verify they pass**

Run: `npm --prefix apps/mobile test -- tests/ThemeContext.test.ts tests/authStorage.test.ts`
Expected: PASS.

---

### Task 9: Mobile `NotesGridScreen`, `MobileNoteCard`, `MobileSearchBar` & `MobileSpaceSelector`

**Files:**
- Modify: `apps/mobile/src/screens/NotesGridScreen.tsx`
- Modify: `apps/mobile/src/components/MobileNoteCard.tsx`
- Modify: `apps/mobile/src/components/MobileSearchBar.tsx`
- Modify: `apps/mobile/src/components/MobileSpaceSelector.tsx`
- Modify: `apps/mobile/src/components/MobileAvatar.tsx`
- Test: `apps/mobile/tests/NotesGridScreen.test.ts`, `apps/mobile/tests/MobileNoteCard.test.ts`, `apps/mobile/tests/MobileSearchBar.test.ts`, `apps/mobile/tests/MobileSpaceSelector.test.ts`, `apps/mobile/tests/MobileAvatar.test.ts`

**Interfaces:**
- Consumes: `useTheme()` (`colors`, `getNotePalette`, `isDark`) from Task 8.
- Produces: Anchor mobile home layout:
  - Top bar: `Playfair Display` bold `Notes` (or active space name) + dropdown chevron opening `MobileSpaceSelector`, plus menu/drawer icon button on top right. (No `Sign out`, `Theme` toggle, or `Sync` icon in top header — pull-to-refresh handles sync.)
  - `PINNED <count>` / `OTHERS <count>` muted uppercase section headers.
  - 2-column grid of matte bordered `MobileNoteCard` items (`borderRadius: 18`, `borderColor: palette.border`, `backgroundColor: palette.bg`, accent checkboxes, muted space chips in `palette.surface`).
  - Floating bottom bar: crisp `Search notes` pill on the left (`MobileSearchBar`) + inverse `+` FAB (`borderRadius: 18`, `backgroundColor: colors.inverse`, icon in `colors.onInverse`) on the right.

- [ ] **Step 1: Update failing tests for `NotesGridScreen`, `MobileNoteCard`, and `MobileSearchBar`**

Assert:
- `NotesGridScreen` renders `Notes` heading, space selector trigger, menu button, floating search bar, `+` FAB, and pull-to-refresh without header `Sign out` / `Sync` buttons.
- `MobileNoteCard` applies resolved Anchor `bg`, `border`, and `surface` chip color, and renders readable text for `Charcoal` (`#2c2c2e`) in light mode (`#eef0f3`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm --prefix apps/mobile test -- tests/NotesGridScreen.test.ts tests/MobileNoteCard.test.ts tests/MobileSearchBar.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement Anchor mobile home layout & cards**

Preserve all note selection, creation, search, space filtering, move-note modal, unarchive/delete, and pull-to-refresh callbacks.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm --prefix apps/mobile test -- tests/NotesGridScreen.test.ts tests/MobileNoteCard.test.ts tests/MobileSearchBar.test.ts tests/MobileSpaceSelector.test.ts tests/MobileAvatar.test.ts`
Expected: PASS.

---

### Task 10: Mobile `MobileSideMenu` & `App.tsx` Navigation Wiring

**Files:**
- Modify: `apps/mobile/src/components/MobileSideMenu.tsx`
- Modify: `apps/mobile/App.tsx`
- Test: `apps/mobile/tests/MobileSideMenu.test.ts`

**Interfaces:**
- Consumes: `useTheme()` (`colors`, `isDark`, `toggleTheme`) from Task 8.
- Produces:
  - `MobileSideMenuProps` extended with `onLogout?: () => void`, `onToggleTheme?: () => void`, `isDark?: boolean`, `username?: string | null`, `avatarUrl?: string | null`.
  - Anchor `sidebar` drawer with brand mark, primary nav (`Notes`, `Archive`, `Settings`), collapsible spaces tree with counts, and bottom profile footer containing user avatar/name, quick **Theme toggle** (`Light`/`Dark`), and **Sign out** button.
  - `App.tsx` loads Anchor fonts cleanly (non-blocking fallback when unavailable in tests) and passes `onLogout` + `toggleTheme` to `MobileSideMenu` and `onLogout` to `SettingsScreen`.

- [ ] **Step 1: Update failing test in `apps/mobile/tests/MobileSideMenu.test.ts`**

Assert:
- Drawer uses `colors.sidebar` background.
- Footer renders username, quick `Theme toggle` button (calls `toggleTheme`), and `Sign out` button (calls `onLogout`).

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix apps/mobile test -- tests/MobileSideMenu.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `MobileSideMenu.tsx` footer controls & Anchor styling, and wire `App.tsx`**

- [ ] **Step 4: Run test to verify it passes**

Run: `npm --prefix apps/mobile test -- tests/MobileSideMenu.test.ts`
Expected: PASS.

---

### Task 11: Mobile `NoteDetailScreen`, Editor Blocks, `ArchiveScreen`, `SettingsScreen` & `LoginScreen`

**Files:**
- Modify: `apps/mobile/src/screens/NoteDetailScreen.tsx`
- Modify: `apps/mobile/src/components/editor/*` (`BlockToolbar`, `MobileBacklinksModal`, `MobileBlockEditor`, `MobileChecklistBlock`, `MobileColumnsBlock`, `MobileFormattingBar`, `MobileImageBlock`, `MobileNestedBlockList`, `MobileTableBlock`, `MobileTextBlock`, `MobileToggleBlock`)
- Modify: `apps/mobile/src/screens/ArchiveScreen.tsx`
- Modify: `apps/mobile/src/screens/SettingsScreen.tsx`
- Modify: `apps/mobile/src/screens/LoginScreen.tsx`
- Test: `apps/mobile/tests/SettingsScreen.test.ts`, `apps/mobile/tests/ArchiveScreen.test.ts`, `apps/mobile/tests/LoginScreen.test.ts`, `apps/mobile/tests/MobileBlockEditor.test.ts`, `apps/mobile/tests/MobileChecklist.test.ts`, `apps/mobile/tests/MobileToggleAndColumns.test.ts`

**Interfaces:**
- Consumes: `useTheme()` (`colors`, `accent`, `setAccent`, `getNotePalette`) from Task 8.
- Produces:
  - `NoteDetailScreen`: full-bleed resolved `palette.bg` canvas, clean top action bar (back, color picker, actions/pin/archive/share/undo-redo), `Playfair Display`/`DM Sans` title + muted metadata strip, accent checkboxes & crisp borders across all block components.
  - `SettingsScreen`: includes the **6-accent matte picker** (Coral default + 5 harmonious shades calling `setAccent`) and a **Sign out** button calling `clearToken`, `clearUsername`, `saveAvatarUrl(null)`, `saveEmail(null)`, and `onLogout`.
  - `ArchiveScreen` and `LoginScreen`: fully restyled on Anchor matte tokens.

- [ ] **Step 1: Update failing assertions in `SettingsScreen.test.ts`, `ArchiveScreen.test.ts`, and `LoginScreen.test.ts`**

Assert:
- `SettingsScreen` renders all 6 Anchor accent options (`Coral`, `Slate Blue`, `Indigo`, `Teal`, `Sage Green`, `Rose`), invokes `setAccent` on tap, and renders a working `Sign out` button that clears auth storage and invokes `onLogout`.
- `NoteDetailScreen` / `ArchiveScreen` / `LoginScreen` consume Anchor palette tokens without legacy `#e5f1f5` / `#0b1020` / `#5eead4` hardcoded values.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm --prefix apps/mobile test -- tests/SettingsScreen.test.ts tests/ArchiveScreen.test.ts tests/LoginScreen.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement Anchor restyle across `NoteDetailScreen`, mobile editor blocks, `ArchiveScreen`, `SettingsScreen`, and `LoginScreen`**

- [ ] **Step 4: Run full mobile test suite**

Run: `npm --prefix apps/mobile test`
Expected: PASS.

---

### Task 12: Final Cross-Platform Verification & Legacy Palette Audit

**Files:**
- Inspect/verify only (fix any stray legacy hexes found during grep).

- [ ] **Step 1: Audit for stray legacy palette values**

Run:
```bash
grep -rn "#e5f1f5\|#0b1020\|#5eead4\|#176f8a\|sticky-obsidian-shell\|#121726\|#0e1322\|#38bdf8" apps/web/src apps/mobile/src packages/shared/src || echo "CLEAN"
```
Expected: `CLEAN` (or document/clean any intentional leftover).

- [ ] **Step 2: Run full monorepo build & test suite**

Run:
```bash
npm --prefix packages/shared run build && npm --prefix apps/web run build && npm --prefix apps/desktop run prepare-web && npm test
```
Expected: All builds exit 0; all Vitest suites across `@notebook/shared`, `@notebook/web`, and `@notebook/mobile` pass.

- [ ] **Step 3: Run desktop Bun host tests**

Run: `npx vitest run apps/desktop/src/bun/__tests__/`
Expected: PASS.

- [ ] **Step 4: Visual smoke check checklist**

Confirm (via dev server / screenshots):
- Web light & dark modes: permanent sidebar (expanded + `64px` rail via `Ctrl+\`), top bar count + `⌘K`, default + colored cards (including `Charcoal` as light gray in light mode), Full Width note modal, Settings 6-accent matte picker (Coral default).
- Desktop Sticky Note & Floating Pill: follow light/dark mode and live accent changes without dark corner artifacts.
- Mobile layout: Playfair `Notes` header + space chevron, 2-col cards, floating bottom search pill + inverse `+` FAB, full-bleed colored note detail screen, `Sign out` & `Theme` toggle reachable from both `MobileSideMenu` and `SettingsScreen`.
