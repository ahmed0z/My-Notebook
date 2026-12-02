# Rich Formatting Bar & Table/Text/To-Do Styling Design

**Date:** 2026-12-01
**Scope:** Cross-platform rich text and table cell formatting across `packages/shared`, `backend/src/NoteBook.Api`, `apps/web` (web & desktop), and `apps/mobile`.

## Intent & Why
Give users a familiar, collapsible Word-style formatting ribbon toggled from the note header so they can emphasize and organize notes—bold/italic/underline, 3 text sizes, a small palette of text colors, and background/highlight colors—across text blocks, to-dos, and tables (including whole-cell background fills in tables) on both web/desktop and mobile without breaking note previews, `[[Note]]` links, search, or TSV copy/paste.

## Goals
- Add a formatting toggle button in the note header (collapsed by default) that expands/collapses a compact formatting bar directly below the header on both web/desktop and mobile.
- Support **Bold**, **Italic**, **Underline**, **3 text sizes** (`sm`, `md`, `lg`), a small palette of **text colors**, and **background/highlight colors** (including a clear/default option).
- Apply formatting Word-style to the active text selection inside **text blocks**, **to-do items**, and **table cells**.
- Apply background color to **table cell backgrounds** when table cells are selected (via drag-selection or `Escape` cell-selection) or when the cursor is inside a table cell with no text highlighted, and to **text highlight** when words are selected inside a cell, text block, or to-do item.
- Keep plain text strings (`text`, checklist `items[].text`, table `columns`/`rows`) untouched so `NoteCard` previews, `BacklinksPanel` snippets, `LinkParserService` (`[[Note]]` links), search, and TSV clipboard copy/paste continue working cleanly.
- Support rendering and applying formatting natively on both `apps/web` (including `apps/desktop`) and `apps/mobile` (`Expo` / React Native).

## Non-Goals & Anti-Goals
- **Non-Goals:** Full WYSIWYG markdown syntax, font family pickers, arbitrary RGB color pickers, text alignment/lists/blockquote formatting, formatting inside note titles or `ToggleBlock` titles, or adding `react-native-webview` / heavy third-party rich-text frameworks (TipTap/Quill/Slate).
- **Anti-Goals:** Storing raw HTML tags inside `text`, `items[].text`, `columns`, or `rows` (which would leak markup into cards, backlinks, search, and clipboard TSV), or breaking existing `TextBlock` `/` slash commands, `[[Note]]` autocomplete, or `TableCell` keyboard navigation.

## Constraints
- Must remain 100% backward-compatible with existing stored blocks that lack formatting fields.
- Both `packages/shared/src/validation/blockValidator.ts` and `backend/src/NoteBook.Api/Services/BlockValidator.cs` must accept both unformatted blocks and formatted blocks while rejecting malformed runs/tokens.
- Must work cleanly in both light and dark themes on web and mobile.
- `apps/mobile` runs React Native `0.74.1` / Expo `51` without a WebView dependency.

## Approaches Considered
1. **Option 1 — Shared plain text + inline style runs (`start`/`end`) + table `cellBackgrounds` (Selected):** Keep plain text in existing fields and store formatting in parallel `runs` arrays and `cellBackgrounds` map, using `contentEditable` span rendering on web and native `<Text>` span rendering + `TextInput.onSelectionChange` on mobile. Selected because it gives Word-style selection formatting across web, desktop, and mobile with one shared model, zero HTML leakage, and zero new native dependencies.
2. **Option 2 — Sanitized HTML on web + `WebView` blocks on mobile:** Rejected because embedding multiple `WebView` instances inside mobile `ScrollView`s, checklist rows, and table cells causes scroll/focus/sizing lag and requires adding native dependencies.
3. **Option 3 — Inline style runs on web + whole-block/cell formatting on mobile:** Rejected because the user specifically requested selection-based formatting across web and mobile; remains a clean internal fallback only if platform IME constraints require it on a specific OS edge case.

## Architecture & Design Decisions

### 1. Shared Data Model & Color Tokens (`packages/shared`)
- **Formatting types** in `packages/shared/src/types/block.ts`:
  - `TextSizeToken = 'sm' | 'md' | 'lg'` (where `'md'` is default/unscaled; `'sm'` is slightly smaller, `'lg'` is larger, applied relative to the block's base size so headings and table cells scale naturally).
  - `TextColorToken = 'default' | 'gray' | 'red' | 'orange' | 'green' | 'blue' | 'purple'` (curated 7-option palette: Default + 6 readable colors).
  - `BgColorToken = 'none' | 'gray' | 'red' | 'yellow' | 'green' | 'blue' | 'purple'` (curated 7-option palette: Clear + 6 soft highlight/cell-fill colors).
  - `InlineStyle`: `{ bold?: boolean; italic?: boolean; underline?: boolean; size?: TextSizeToken; color?: TextColorToken; bg?: BgColorToken }`
  - `StyleRun`: `{ start: number; end: number } & InlineStyle` (`0 <= start < end <= text.length`, non-overlapping, sorted ascending, adjacent identical styles merged, default/empty styles stripped).
- **Block content extensions** (all optional for backward compatibility):
  - `TextBlockContent`: `{ text: string; level: 'paragraph' | 'h1' | 'h2' | 'h3'; runs?: StyleRun[] }`
  - `ChecklistItem`: `{ id: string; text: string; checked: boolean; runs?: StyleRun[] }`
  - `TableBlockContent`: add `columnRuns?: (StyleRun[] | undefined)[]`, `cellRuns?: (StyleRun[] | undefined)[][]`, and `cellBackgrounds?: Record<string, BgColorToken>` (keys formatted as `"${rowIndex},${colIndex}"`, where `-1` is the header row and `0..n-1` are body rows).
- **Light/dark theme color table** in `packages/shared`: maps each `TextColorToken` and `BgColorToken` to explicit light-mode and dark-mode hex colors so web and mobile stay visually consistent and readable in both themes.
- **Shared run engine** in `packages/shared/src/formatting/styleRuns.ts`:
  - `normalizeRuns(runs, textLength)`: clamps, sorts, merges adjacent identical runs, removes empty/no-op runs.
  - `applyStyleToRange(runs, start, end, patch, textLength)`: splits existing runs at `[start, end]`, applies `patch` (toggling/setting boolean or token fields; setting `'default'`/`'none'`/`'md'` removes that property), and normalizes.
  - `adjustRunsForTextChange(runs, prevText, nextText)`: computes common prefix/suffix diff between `prevText` and `nextText` so typing inserts expand or inherit adjacent runs and deletions shrink/shift downstream runs cleanly.
  - `getActiveStyleAtRange(runs, start, end)`: reports active formatting state (`bold`, `italic`, `underline`, `size`, `color`, `bg`) across the selected range (or character before collapsed caret) so the header bar highlights active buttons.
  - `splitTextByRuns(text, runs)`: returns ordered segments `{ text: string; start: number; end: number; style: InlineStyle }[]` covering `[0, text.length]` for rendering in both React DOM and React Native `<Text>`.
- **Table structural sync (`tableUtils.ts` / `MobileTableBlock`)**:
  - Row/column insert, duplicate, delete, sort, and reorder operations shift/remap `columnRuns`, `cellRuns`, and `cellBackgrounds` indices alongside `columns`/`rows`.
  - **Clear contents & paste (builder-check call — spreadsheet-style):** Clearing cell text (`Delete`/`Backspace`/`Ctrl+X` cut, `clearRowAt`, `clearColAt`, `clearRangeCells`, `Clear table`) and pasting tabular data into existing cells (`handlePaste`) reset `columnRuns`/`cellRuns` for the affected cells (so runs never exceed text length) while **preserving** `cellBackgrounds` at those coordinates (dropping out-of-bounds keys only if dimensions shrink). Background fills are removed via the `'none'` swatch or **Clear formatting**.

### 2. Collapsible Header Formatting Bar (Web & Mobile)
- **Header toggle button**:
  - Web ([BlockEditorModal.tsx](file:///workspace/My-NoteBook/apps/web/src/components/editor/BlockEditorModal.tsx)): add a formatting toggle button (`Type` / `Baseline` or `ALargeSmall` icon, `aria-expanded`) in the top-right note header controls beside Pin / Palette.
  - Mobile ([NoteDetailScreen.tsx](file:///workspace/My-NoteBook/apps/mobile/src/screens/NoteDetailScreen.tsx)): add a matching `Aa` / formatting toggle button in the top header bar.
- **Collapsible bar placement & state**:
  - Collapsed by default (`isFormattingBarOpen = false`), expanding as a slim ribbon directly beneath the note header without hiding scroll content.
- **Controls, pending typing style & selection UX**:
  - Buttons/pickers for: **Bold** (`B`), **Italic** (`I`), **Underline** (`U`), **Size** (`S` / `M` / `L` segmented buttons or compact selector), **Text Color** (7 swatches), **Background Color** (7 swatches), plus **Clear formatting**.
  - **Collapsed cursor (`start === end`) — Word-style pending typing style:**
    - In `TextBlock`, `ChecklistBlock`, and inside a `TableCell`: toggling or picking Bold, Italic, Underline, Size, Text Color—and Background/Highlight Color in `TextBlock`/`ChecklistBlock`—arms an ephemeral `pendingStyle` for the next characters typed at that caret (applied to newly inserted text in both web `contentEditable` and mobile `TextInput` / IME input, overriding adjacent-run inheritance). `pendingStyle` merges with `getActiveStyleAtRange` for toolbar active-state display and clears automatically when the caret moves, focus changes, or the field blurs.
    - Inside a `TableCell` at `start === end`, picking a Background Color sets `cellBackgrounds["row,col"]` for that cell (as specified above).
  - **Clear formatting:** Clears all inline `StyleRun[]` formatting (and `pendingStyle`) on the active selection/target; in `TableBlock` / `MobileTableBlock`, **Clear formatting** clears **all** formatting—both `StyleRun[]` and `cellBackgrounds`—for the active cell or `selectedRange`.
  - On web, toolbar controls use `onMouseDown={(e) => e.preventDefault()}` and read the active editor target + selection descriptor (`{ blockId, nestedPath?, itemId?, cellCoord?, start, end }` or `TableBlock` cell `selectedRange`) so clicking the bar applies formatting without losing selection, and immediately restores caret/selection inside the target element.
  - On mobile, `MobileBlockEditor` tracks the last focused editor target (`{ blockId, nestedId?, itemId?, cellCoord?, selection: { start, end } }`) via `onFocus` / `onSelectionChange` so tapping any formatting button in the header bar applies immediately to that selection, pending typing style, or cell background.

### 3. Web Block Editors (`apps/web`)
- **`TextBlock` (`apps/web/src/components/editor/blocks/TextBlock.tsx`)**:
  - Replace `<textarea>` with a caret-safe `contentEditable` rich-text surface rendering `splitTextByRuns(text, runs)` as `<span>` elements (preserving `level` classes for `paragraph`/`h1`/`h2`/`h3`, `[[Note]]` autocomplete & link pills, `/` slash command menu, and multiline `\n` editing).
  - Plain-text paste into `TextBlock` inserts plain text (`e.clipboardData.getData('text/plain')` unless tabular paste is handled at container level) and updates `runs` via `adjustRunsForTextChange`.
  - Reports focus/selection changes to `BlockEditorModal` (and through `NestedBlockList` for toggles/columns) so the header formatting bar stays synced.
- **`ChecklistBlock` (`apps/web/src/components/editor/blocks/ChecklistBlock.tsx`)**:
  - Replace `<input type="text">` with a single-line `contentEditable` surface rendering `splitTextByRuns(item.text, item.runs)`, preserving `Enter` (insert new item after), `Backspace` on empty item (remove and focus previous), and `checked` strikethrough styling.
- **`TableCell` & `TableBlock` (`TableCell.tsx`, `TableBlock.tsx`)**:
  - `TableCell` accepts `runs?: StyleRun[]`, renders styled spans from `splitTextByRuns(value, runs)`, preserves caret offset across re-renders when runs update, and passes `runs` changes cleanly.
  - In `TableBlock`:
    - When `selectedRange` is active (multi-cell drag, `Shift+click`, `Escape`-selected cell, `Ctrl+A`, or row/column handle selection):
      - **Bold, Italic, Underline, Size, and Text Color** apply across the full text (`0..cell.length`) of every cell in `selectedRange` (aggregating active/mixed state across `columnRuns` and `cellRuns` in the range).
      - **Background Color** sets `cellBackgrounds["row,col"]` across every cell in `selectedRange` (overriding default header shading while preserving selection blue overlay, or clearing when `'none'` is chosen).
      - **Clear formatting** clears both `StyleRun[]` (`columnRuns`/`cellRuns`) and `cellBackgrounds` across every cell in `selectedRange`.
    - When editing inside a single `TableCell`:
      - If `start < end`, all formatting controls (including Background Color text highlight) update that cell's `StyleRun[]` (`columnRuns` or `cellRuns`).
      - If `start === end`, Bold/Italic/Underline/Size/Text Color arm `pendingStyle` for the next characters typed, Background Color sets `cellBackgrounds["row,col"]` for that cell, and Clear formatting clears both that cell's `StyleRun[]` (plus `pendingStyle`) and `cellBackgrounds["row,col"]`.
- **Nested containers (`NestedBlockList`, `ToggleBlock`, `ColumnsBlock`)**:
  - Thread an optional `formattingContext` (active target registration + selection reporting) through `NestedBlockList` so formatting works identically inside toggle lists and split columns.

### 4. Mobile Block Editors (`apps/mobile`)
- **`MobileTextBlock`, `MobileChecklistBlock`, `MobileTableBlock` (plus `MobileToggleBlock` / `MobileColumnsBlock`)**:
  - Track focused target and `onSelectionChange` (`{ start, end }`) and report them to `MobileBlockEditor` / `NoteDetailScreen`.
  - Render formatted text runs natively using React Native `<Text>` spans (`splitTextByRuns` mapped to `{ fontWeight: 'bold', fontStyle: 'italic', textDecorationLine: 'underline', fontSize, color, backgroundColor }` from the shared theme color table):
    - When a block/item/cell is not actively focused for typing (or using styled `<Text>` view mode toggled on tap-to-edit / blur, with `TextInput` showing `selection` and styled `<Text>` children where safe—specifically avoiding mixed `fontSize` inside Android `TextInput` during active IME typing by editing cleanly in `TextInput` with `onSelectionChange` + displaying full multi-size/multi-highlight `<Text>` runs when unfocused, while preserving active selection application directly from the header bar!).
  - `MobileTableBlock`: renders `cellBackgrounds["row,col"]` on each cell `View`, renders formatted cell `<Text>` runs, and applies cell background or text runs from the mobile formatting bar when a cell/selection is active.

### 5. Validation (`packages/shared` & `backend`)
- `packages/shared/src/validation/blockValidator.ts`: validate optional `runs`, `columnRuns`, `cellRuns`, and `cellBackgrounds` (verifying valid bounds/types/enum tokens without rejecting legacy blocks that omit them).
- `backend/src/NoteBook.Api/Services/BlockValidator.cs`: add matching validation for optional `runs`, `columnRuns`, `cellRuns`, and `cellBackgrounds` on `text`, `checklist`, and `table` blocks.

## Left to the Builder
- Exact CSS/Tailwind and React Native `StyleSheet` styling, icons, and popover/dropdown layout for the collapsible formatting bar.
- Exact DOM selection/caret restoration implementation across `contentEditable` span re-renders on web (matching `TableCell`'s caret-safe patterns).
- Exact mobile focus/edit UX details (ensuring tapping a formatted text block or table cell focuses `TextInput` cleanly and blurring returns to rich `<Text>` display without layout jumps).
- Comprehensive unit and integration tests for `styleRuns.ts`, `blockValidator` (TS and C#), `tableUtils.ts`, `TextBlock`, `ChecklistBlock`, `TableBlock`, `BlockEditorModal`, and mobile editor components/reducers.
