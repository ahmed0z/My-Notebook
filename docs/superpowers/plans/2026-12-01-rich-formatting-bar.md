# Rich Formatting Bar & Table/Text/To-Do Styling Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement a collapsible Word-style formatting bar in the note header across web/desktop and mobile supporting Bold, Italic, Underline, 3 text sizes (`sm`/`md`/`lg`), 7 text colors, 7 background/highlight colors, and Clear formatting across text blocks, to-do items, and tables (including table cell backgrounds).

**Architecture:** Plain text stays unchanged in existing fields (`text`, `items[].text`, `columns`, `rows`) while inline formatting is stored as normalized `StyleRun[]` (`start`/`end` ranges) alongside table `cellBackgrounds` (`Record<string, BgColorToken>`) and a light/dark-adaptive color token table in `packages/shared`. Web upgrades `TextBlock` and `ChecklistBlock` to `contentEditable` span editors (matching `TableCell`) driven by a `FormattingContext` from `BlockEditorModal`, while mobile renders formatted `<Text>` spans natively and tracks `TextInput.onSelectionChange` + `pendingStyle` from `NoteDetailScreen`/`MobileBlockEditor`.

**Tech Stack:** TypeScript (`@notebook/shared`), .NET 8 / C# (`NoteBook.Api`), React 18 + Tailwind CSS + Vitest (`@notebook/web`), React Native 0.74 / Expo 51 + Vitest (`@notebook/mobile`).

**Spec:** `docs/superpowers/specs/2026-12-01-rich-formatting-bar-design.md`

## Global Constraints

- Backward-compatible with all existing stored blocks lacking `runs`, `columnRuns`, `cellRuns`, or `cellBackgrounds`.
- Plain text strings (`text`, `items[].text`, `columns`, `rows`) must never contain HTML tags so `NoteCard`, `BacklinksPanel`, `LinkParserService`, search, and TSV copy/paste continue working cleanly.
- Support both light and dark modes on web and mobile using curated semantic tokens (`TextColorToken`, `BgColorToken`, `TextSizeToken`).
- Header formatting bar starts collapsed by default (`isFormattingBarOpen = false`).
- On collapsed caret (`start === end`), Bold/Italic/Underline/Size/Text Color (and Highlight in text/to-dos) arm an ephemeral `pendingStyle` for the next typed characters; in `TableCell` at `start === end`, Background Color sets `cellBackgrounds["row,col"]`.
- On table `selectedRange`, Bold/Italic/Underline/Size/Text Color apply across full text of all selected cells, Background Color sets `cellBackgrounds`, and Clear formatting clears both `StyleRun[]` and `cellBackgrounds`; clearing cell text contents or pasting into existing cells clears overwritten `StyleRun[]` while preserving `cellBackgrounds`.

## Review Focus

- Typing, backspacing, pasting plain text, and IME input inside a `contentEditable` `TextBlock` / `ChecklistBlock` / `TableCell` while `pendingStyle` is armed or adjacent to styled runs (ensuring caret offset and `runs` remain within `[0, text.length]`).
- Preserving `TextBlock` `/` slash commands and `[[Note Title]]` autocomplete/link pills after replacing `<textarea>` with `contentEditable`.
- Table structural operations (insert/delete/duplicate/sort/reorder row & column, range clear, whole-table paste) keeping `columnRuns`, `cellRuns`, and `cellBackgrounds` aligned without out-of-bounds indices.
- Nested formatting inside `ToggleBlock` and `ColumnsBlock` (`NestedBlockList` on web and `MobileNestedBlockList` on mobile).
- Mobile view/edit transitions (`<Text>` span view vs `TextInput` edit with `onSelectionChange` and `pendingStyle`) across `MobileTextBlock`, `MobileChecklistBlock`, and `MobileTableBlock` without losing selection when tapping header toolbar buttons.

---

### Task 1: Shared Formatting Types, Color Tokens, and Style-Run Engine (`packages/shared`)

**Files:**
- Modify: `packages/shared/src/types/block.ts`
- Modify: `packages/shared/src/index.ts`
- Create: `packages/shared/src/formatting/colors.ts`
- Create: `packages/shared/src/formatting/styleRuns.ts`
- Test: `packages/shared/tests/styleRuns.test.ts`

**Interfaces:**
- Produces in `packages/shared/src/types/block.ts`:
  - `TextSizeToken = 'sm' | 'md' | 'lg'`
  - `TextColorToken = 'default' | 'gray' | 'red' | 'orange' | 'green' | 'blue' | 'purple'`
  - `BgColorToken = 'none' | 'gray' | 'red' | 'yellow' | 'green' | 'blue' | 'purple'`
  - `InlineStyle = { bold?: boolean; italic?: boolean; underline?: boolean; size?: TextSizeToken; color?: TextColorToken; bg?: BgColorToken }`
  - `StyleRun = InlineStyle & { start: number; end: number }`
  - Optional `runs?: StyleRun[]` on `TextBlockContent` and `ChecklistItem`; optional `columnRuns?: (StyleRun[] | undefined)[]`, `cellRuns?: (StyleRun[] | undefined)[][]`, `cellBackgrounds?: Record<string, BgColorToken>` on `TableBlockContent`.
- Produces in `packages/shared/src/formatting/colors.ts`:
  - `TEXT_COLOR_OPTIONS`, `BG_COLOR_OPTIONS`, `resolveTextColorHex(token, isDark)`, `resolveBgColorHex(token, isDark)`.
- Produces in `packages/shared/src/formatting/styleRuns.ts`:
  - `normalizeRuns(runs: StyleRun[] | undefined, textLength: number): StyleRun[]`
  - `applyStyleToRange(runs: StyleRun[] | undefined, start: number, end: number, patch: Partial<InlineStyle>, textLength: number): StyleRun[]`
  - `adjustRunsForTextChange(runs: StyleRun[] | undefined, prevText: string, nextText: string, pendingStyle?: InlineStyle | null): StyleRun[]`
  - `getActiveStyleAtRange(runs: StyleRun[] | undefined, start: number, end: number, pendingStyle?: InlineStyle | null): { style: InlineStyle; mixed: Partial<Record<keyof InlineStyle, boolean>> }`
  - `splitTextByRuns(text: string, runs: StyleRun[] | undefined): Array<{ text: string; start: number; end: number; style: InlineStyle }>`
  - `hasAnyStyle(style: InlineStyle | undefined | null): boolean`

- [ ] **Step 1: Write failing tests for style-run normalization, range application, text-diff adjustment, pendingStyle, active-state detection, and color resolution**

Create `packages/shared/tests/styleRuns.test.ts` covering:
- `normalizeRuns`: clamps out-of-bounds, drops `start >= end` and empty styles (`size: 'md'`, `color: 'default'`, `bg: 'none'`), sorts and merges adjacent equal runs.
- `applyStyleToRange`: splits partial runs at `[start, end]`, toggles/sets `bold`, `italic`, `underline`, `size`, `color`, `bg`, and strips defaults (`'default'`, `'none'`, `'md'`).
- `adjustRunsForTextChange`: inserting text expands adjacent preceding run (or applies `pendingStyle` when provided, overriding adjacent run inheritance), deleting text shrinks/shifts downstream runs.
- `getActiveStyleAtRange`: returns character style before collapsed caret, merges `pendingStyle` on collapsed caret, and flags `mixed` when a multi-character selection spans differing styles.
- `splitTextByRuns`: partitions full `[0, text.length]` string with plain `{}` gaps and styled segments.
- `resolveTextColorHex` / `resolveBgColorHex`: returns `undefined` for `'default'`/`'none'` and distinct light/dark hex strings for all 6 named colors.

- [ ] **Step 2: Run shared test to verify it fails**

Run: `cd packages/shared && npm test -- tests/styleRuns.test.ts`
Expected: FAIL with module-not-found for `../src/formatting/styleRuns.js`.

- [ ] **Step 3: Implement `colors.ts`, `styleRuns.ts`, and update `block.ts` + `index.ts`**

- Update `packages/shared/src/types/block.ts` with the formatting types and optional properties on `TextBlockContent`, `ChecklistItem`, and `TableBlockContent`.
- Implement `packages/shared/src/formatting/colors.ts` with `TEXT_COLOR_OPTIONS` (`default`, `gray`, `red`, `orange`, `green`, `blue`, `purple`), `BG_COLOR_OPTIONS` (`none`, `gray`, `red`, `yellow`, `green`, `blue`, `purple`), light/dark hex maps, and `resolveTextColorHex` / `resolveBgColorHex`.
- Implement `packages/shared/src/formatting/styleRuns.ts` with all exported helpers.
- Export `./formatting/colors.js` and `./formatting/styleRuns.js` from `packages/shared/src/index.ts`.

- [ ] **Step 4: Run shared tests and build**

Run: `cd packages/shared && npm test && npm run build`
Expected: All tests in `packages/shared/tests/` PASS and `dist/` builds cleanly with `tsc`.

---

### Task 2: Shared TypeScript & Backend C# Validation for Formatting Fields

**Files:**
- Modify: `packages/shared/src/validation/blockValidator.ts`
- Modify: `backend/src/NoteBook.Api/Services/BlockValidator.cs`
- Test: `packages/shared/tests/blockValidator.test.ts`
- Test: `backend/tests/NoteBook.Tests/BlockValidatorTests.cs`

**Interfaces:**
- Consumes: `TextSizeToken`, `TextColorToken`, `BgColorToken`, `StyleRun` constraints from Task 1.
- Produces: Validated `runs`, `columnRuns`, `cellRuns`, and `cellBackgrounds` in both TS `validateBlockContent` and C# `BlockValidator.Validate`.

- [ ] **Step 1: Write failing validation tests in TS and C#**

- In `packages/shared/tests/blockValidator.test.ts`: assert valid `runs` on `text` and `checklist` items, valid `columnRuns`/`cellRuns`/`cellBackgrounds` on `table`, and rejection of invalid `start >= end`, invalid `size`/`color`/`bg` tokens, mismatched `columnRuns`/`cellRuns` lengths, or invalid `cellBackgrounds` keys/tokens.
- In `backend/tests/NoteBook.Tests/BlockValidatorTests.cs`: add matching `[Fact]` tests for valid and invalid `runs`, `columnRuns`, `cellRuns`, and `cellBackgrounds` on `text`, `checklist`, and `table`.

- [ ] **Step 2: Run validators to verify new tests fail**

Run: `cd packages/shared && npm test -- tests/blockValidator.test.ts` and `cd backend && dotnet test --filter FullyQualifiedName~BlockValidatorTests`
Expected: FAIL on invalid formatting payload assertions (currently accepted because fields are ignored).

- [ ] **Step 3: Implement formatting validation in `blockValidator.ts` and `BlockValidator.cs`**

- Implement `validateRuns(runs, textLength, fieldName)` and `validateCellBackgrounds(bgMap, rowCount, colCount)` in `packages/shared/src/validation/blockValidator.ts` and wire into `'text'`, `'checklist'`, and `'table'` branches.
- Implement matching `ValidateRuns` and `ValidateCellBackgrounds` helpers in `backend/src/NoteBook.Api/Services/BlockValidator.cs` inside `ValidateText`, `ValidateChecklist`, and `ValidateTable`.

- [ ] **Step 4: Run shared & backend test suites**

Run: `cd packages/shared && npm test && npm run build && cd ../../backend && dotnet test`
Expected: PASS in both `packages/shared` and `NoteBook.Tests`.

---

### Task 3: Table Structural Formatting Sync & Range Helpers (`apps/web`)

**Files:**
- Modify: `apps/web/src/components/editor/blocks/tableUtils.ts`
- Test: `apps/web/tests/tableUtils.test.ts`

**Interfaces:**
- Consumes: `StyleRun`, `InlineStyle`, `BgColorToken`, `applyStyleToRange`, `normalizeRuns`, `getActiveStyleAtRange` from `@notebook/shared`.
- Produces: Updated `insertRowAt`, `duplicateRowAt`, `clearRowAt`, `deleteRowAt`, `reorderRow`, `insertColAt`, `duplicateColAt`, `clearColAt`, `deleteColAt`, `sortCol`, `reorderCol`, `clearRangeCells` preserving `cellBackgrounds` on text clear and remapping `columnRuns`/`cellRuns`/`cellBackgrounds` on structural changes; plus `applyStyleToTableRange(content, range, patch)`, `applyCellBackgroundToRange(content, range, bg)`, `clearFormattingInTableRange(content, range)`, and `getActiveStyleInTableRange(content, range)`.

- [ ] **Step 1: Write failing tests in `apps/web/tests/tableUtils.test.ts`**

Add tests verifying:
- `insertRowAt`, `deleteRowAt`, `duplicateRowAt`, `reorderRow`, `insertColAt`, `deleteColAt`, `duplicateColAt`, `reorderCol`, `sortCol` shift/copy/drop `columnRuns`, `cellRuns`, and `cellBackgrounds` accurately (including header row `-1`).
- `clearRowAt`, `clearColAt`, and `clearRangeCells` clear `columnRuns`/`cellRuns` while **preserving** `cellBackgrounds`.
- `applyStyleToTableRange` formats full text (`0..cell.length`) across all cells in `range`, `applyCellBackgroundToRange` sets/clears `cellBackgrounds`, `clearFormattingInTableRange` clears both `runs` and `cellBackgrounds`, and `getActiveStyleInTableRange` aggregates active/mixed states across the selected cells.

- [ ] **Step 2: Run `tableUtils.test.ts` to verify failures**

Run: `cd apps/web && npm test -- tests/tableUtils.test.ts`
Expected: FAIL on missing functions / unremapped `cellRuns` and `cellBackgrounds`.

- [ ] **Step 3: Update `tableUtils.ts` with run/background remapping and range formatting helpers**

Update `toUnifiedRows`/`fromUnifiedRows` (or dedicated unified run/background helpers) in `apps/web/src/components/editor/blocks/tableUtils.ts` and implement `applyStyleToTableRange`, `applyCellBackgroundToRange`, `clearFormattingInTableRange`, and `getActiveStyleInTableRange`.

- [ ] **Step 4: Run `tableUtils.test.ts`**

Run: `cd apps/web && npm test -- tests/tableUtils.test.ts`
Expected: PASS across all tests.

---

### Task 4: Web Collapsible `FormattingBar` & `FormattingContext` (`apps/web`)

**Files:**
- Create: `apps/web/src/components/editor/formatting/formattingContext.ts`
- Create: `apps/web/src/components/editor/FormattingBar.tsx`
- Test: `apps/web/tests/FormattingBar.test.tsx`

**Interfaces:**
- Consumes: `InlineStyle`, `StyleRun`, `TextSizeToken`, `TextColorToken`, `BgColorToken`, `TEXT_COLOR_OPTIONS`, `BG_COLOR_OPTIONS`, `resolveTextColorHex`, `resolveBgColorHex`, `splitTextByRuns` from `@notebook/shared`.
- Produces:
  - `FormattingBar` component (`isOpen`, `activeStyle`, `mixedStyle`, `hasTarget`, `isTableSelection`, `onToggleStyle(patch)`, `onSetSize(size)`, `onSetColor(color)`, `onSetBg(bg)`, `onClearFormatting()`).
  - `FormattingContext` + `useFormatting()` hook + DOM helpers (`getEditableSelectionOffsets(root)`, `setEditableSelectionOffsets(root, start, end)`, `readPlainEditableText(root)`, `renderStyledSpans` helper / segment mapper) in `formattingContext.ts`.

- [ ] **Step 1: Write failing tests in `apps/web/tests/FormattingBar.test.tsx`**

Test:
- Returns `null` when `isOpen={false}`, renders collapsible ribbon when `isOpen={true}`.
- Exposes Bold, Italic, Underline, 3 size buttons (`S`, `M`, `L`), 7 text color swatches, 7 background/highlight color swatches, and Clear formatting.
- All interactive buttons call `e.preventDefault()` on `mouseDown` so active editor selection is never stolen.
- Reflects active states (`aria-pressed="true"`) and invokes callbacks with expected patches/tokens.

- [ ] **Step 2: Run `FormattingBar.test.tsx` to verify failure**

Run: `cd apps/web && npm test -- tests/FormattingBar.test.tsx`
Expected: FAIL with module-not-found.

- [ ] **Step 3: Implement `formattingContext.ts` and `FormattingBar.tsx`**

- Implement DOM selection offset helpers (`getEditableSelectionOffsets`, `setEditableSelectionOffsets`, `readPlainEditableText`) supporting multiline `\n` and nested `<span>` nodes inside `contentEditable`.
- Define `FormattingTargetActions` interface (`getSelectionState()`, `applyStyle(patch)`, `clearFormatting()`, `focus()`) and React `FormattingContext` (`registerActiveTarget`, `clearActiveTarget`, `notifySelectionChange`, `activeFormattingState`).
- Implement `FormattingBar.tsx` with clean Word-style compact controls, `onMouseDown={(e) => e.preventDefault()}`, light/dark theme-aware swatches via `useTheme()`, and responsive wrapping.

- [ ] **Step 4: Run `FormattingBar.test.tsx`**

Run: `cd apps/web && npm test -- tests/FormattingBar.test.tsx`
Expected: PASS.

---

### Task 5: Web Rich `TextBlock` & `ChecklistBlock` (`apps/web`)

**Files:**
- Modify: `apps/web/src/components/editor/blocks/TextBlock.tsx`
- Modify: `apps/web/src/components/editor/blocks/ChecklistBlock.tsx`
- Create: `apps/web/tests/TextBlock.test.tsx`
- Modify: `apps/web/tests/ChecklistBlock.test.tsx`

**Interfaces:**
- Consumes: `useFormatting()`, `getEditableSelectionOffsets`, `setEditableSelectionOffsets`, `readPlainEditableText` from `formattingContext.ts`; `applyStyleToRange`, `adjustRunsForTextChange`, `getActiveStyleAtRange`, `splitTextByRuns` from `@notebook/shared`.
- Produces: Rich `contentEditable` `TextBlock` and `ChecklistBlock` emitting `{ text, level, runs }` and `{ items: [{ id, text, checked, runs }] }` while preserving `/` slash commands, `[[Note]]` autocomplete + link pills, `Enter`/`Backspace` checklist navigation, and `pendingStyle` on collapsed carets.

- [ ] **Step 1: Write failing tests in `TextBlock.test.tsx` and `ChecklistBlock.test.tsx`**

- In `TextBlock.test.tsx`: test rendering `runs` (bold, italic, underline, `sm`/`md`/`lg` sizes, text colors, background highlight), applying formatting to selected text range via `FormattingContext`, arming `pendingStyle` at collapsed caret so the next typed character receives that style, preserving `/` slash commands and `[[Note]]` autocomplete + link badges, and plain-text paste.
- In `ChecklistBlock.test.tsx`: test rendering `item.runs`, applying formatting to selected text and `pendingStyle` on collapsed caret inside a checklist item, and preserving `Enter`/`Backspace`/toggle behavior.

- [ ] **Step 2: Run `TextBlock.test.tsx` and `ChecklistBlock.test.tsx` to verify failure**

Run: `cd apps/web && npm test -- tests/TextBlock.test.tsx tests/ChecklistBlock.test.tsx`
Expected: FAIL (plain `<textarea>`/`<input>` do not render styled spans or integrate with `FormattingContext`).

- [ ] **Step 3: Upgrade `TextBlock.tsx` and `ChecklistBlock.tsx` to `contentEditable` rich-run editors**

- Replace `<textarea>` in `TextBlock.tsx` with a `contentEditable` `div` (`role="textbox"`, `aria-multiline="true"`, `aria-label="Text block content"`, `data-placeholder={...}`, `data-value={currentText}`) rendered from `splitTextByRuns(currentText, currentRuns)` using `useLayoutEffect` + caret offset restoration; preserve `autoFocus`, `[[Note]]` detection/autocomplete, `/` slash commands, and plain-text paste.
- Replace `<input type="text">` in `ChecklistBlock.tsx` with single-line `contentEditable` `div` (`role="textbox"`, `aria-label="To-do item"`, `data-placeholder="To-do item..."`, `data-value={it.text}`), preserving `Enter` (insert item after), `Backspace` on empty (delete & focus previous), and `checked` strikethrough.
- Wire `pendingStyleRef` + `useFormatting()` target registration in both components (clearing `pendingStyle` on caret movement, blur, or focus change).

- [ ] **Step 4: Run `TextBlock.test.tsx` and `ChecklistBlock.test.tsx`**

Run: `cd apps/web && npm test -- tests/TextBlock.test.tsx tests/ChecklistBlock.test.tsx`
Expected: PASS.

---

### Task 6: Web Rich `TableCell` & `TableBlock` (`apps/web`)

**Files:**
- Modify: `apps/web/src/components/editor/blocks/TableCell.tsx`
- Modify: `apps/web/src/components/editor/blocks/TableBlock.tsx`
- Modify: `apps/web/tests/TableCell.test.tsx`
- Modify: `apps/web/tests/TableBlock.test.tsx`

**Interfaces:**
- Consumes: `useFormatting()`, `getEditableSelectionOffsets`, `setEditableSelectionOffsets` from `formattingContext.ts`; `tableUtils.ts` range helpers; `splitTextByRuns`, `adjustRunsForTextChange`, `applyStyleToRange`, `getActiveStyleAtRange`, `resolveBgColorHex` from `@notebook/shared`.
- Produces: Styled `TableCell` rendering `runs` with `pendingStyle` and caret preservation; `TableBlock` rendering `cellBackgrounds`, handling `selectedRange` batch formatting/Clear formatting, single-cell `start < end` highlight vs `start === end` `cellBackgrounds`, and `handlePaste` preserving `cellBackgrounds` while clearing overwritten cell runs.

- [ ] **Step 1: Write failing tests in `TableCell.test.tsx` and `TableBlock.test.tsx`**

- In `TableCell.test.tsx`: test rendering `runs` spans inside `contentEditable` cell, preserving caret/navigation (`ArrowUp`/`ArrowDown`/`Tab`/`Escape`), and `pendingStyle` application on next typed character.
- In `TableBlock.test.tsx`: test:
  - Applying Background Color on collapsed cell (`start === end`) sets `cellBackgrounds["row,col"]`, while non-empty text selection (`start < end`) applies text highlight `bg` run.
  - Applying Bold/Italic/Underline/Size/Text Color/Background Color/Clear formatting across `selectedRange` updates all selected cells (`columnRuns`, `cellRuns`, `cellBackgrounds`).
  - Clear formatting clears both text runs and `cellBackgrounds`, whereas grid-overlay paste and `Delete`/`Backspace` clear cell runs while keeping `cellBackgrounds`.

- [ ] **Step 2: Run `TableCell.test.tsx` and `TableBlock.test.tsx` to verify failure**

Run: `cd apps/web && npm test -- tests/TableCell.test.tsx tests/TableBlock.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement rich runs and `cellBackgrounds` in `TableCell.tsx` and `TableBlock.tsx`**

- Upgrade `TableCell.tsx` to accept `runs?: StyleRun[]`, `onChangeRuns?: (runs: StyleRun[]) => void` (or combined `onChange(text, runs)`), `pendingStyle`, and `onSelectionChange`, rendering `splitTextByRuns` spans inside `contentEditable` with `useLayoutEffect` caret restoration.
- Update `TableBlock.tsx` to render `cellBackgrounds["${ri},${ci}"]` on `<th>`/`<td>` (using `resolveBgColorHex(token, isDark)` while keeping `selectedCellFill` / `boxShadow` selection ring visible), register `TableBlock` with `FormattingContext` for both `selectedRange` and active `TableCell` focus, and ensure `handlePaste` & `Delete`/`Backspace` clear overwritten `columnRuns`/`cellRuns` while preserving `cellBackgrounds`.

- [ ] **Step 4: Run `TableCell.test.tsx`, `TableBlock.test.tsx`, and `TablePasteIntegration.test.tsx`**

Run: `cd apps/web && npm test -- tests/TableCell.test.tsx tests/TableBlock.test.tsx tests/TablePasteIntegration.test.tsx`
Expected: PASS.

---

### Task 7: Integrate Collapsible Header Formatting Bar in `BlockEditorModal` & Nested Containers (`apps/web`)

**Files:**
- Modify: `apps/web/src/components/editor/BlockEditorModal.tsx`
- Modify: `apps/web/src/components/editor/blocks/NestedBlockList.tsx`
- Modify: `apps/web/src/components/editor/blocks/ToggleBlock.tsx`
- Modify: `apps/web/src/components/editor/blocks/ColumnsBlock.tsx`
- Modify: `apps/web/src/components/editor/BacklinksPanel.tsx` (only if `extractBacklinkSnippet` needs anything — plain `text`/`items[].text` is unchanged so no change needed!)
- Modify: `apps/web/tests/BlockEditorModal.test.tsx`
- Modify: `apps/web/tests/ToggleBlock.test.tsx`
- Modify: `apps/web/tests/ColumnsBlock.test.tsx`

**Interfaces:**
- Consumes: `FormattingContext.Provider`, `FormattingBar` from Task 4, updated `TextBlock`, `ChecklistBlock`, `TableBlock` from Tasks 5–6.
- Produces: Header formatting toggle button (`aria-label="Text formatting"`) in `BlockEditorModal`, collapsible `<FormattingBar />` beneath the header, and formatting support across top-level and nested blocks.

- [ ] **Step 1: Update existing test queries impacted by `<textarea>`/`<input>` -> `contentEditable` migration and add failing integration tests**

- Inspect `BlockEditorModal.test.tsx`, `ToggleBlock.test.tsx`, and `ColumnsBlock.test.tsx` for any `findByDisplayValue` / `getByDisplayValue` / `fireEvent.change` calls targeting `TextBlock` or `ChecklistBlock` (`ToggleBlock` titles remain `<input>`!), and update those test helpers to interact with `[role="textbox"]` (`getByText` / `fireEvent.input`) consistently.
- Add failing tests in `BlockEditorModal.test.tsx`:
  - Formatting bar is collapsed by default; clicking `Text formatting` button in header expands `<FormattingBar />` and clicking again collapses it.
  - Selecting text in a `TextBlock`, `ChecklistBlock`, or `TableBlock` (or inside a `ToggleBlock`) and clicking Bold / Color / Size / Background Color in the header bar persists updated `runs` / `cellBackgrounds` via `ApiClient.patchBlock`.

- [ ] **Step 2: Run tests to verify the new integration tests fail**

Run: `cd apps/web && npm test -- tests/BlockEditorModal.test.tsx tests/ToggleBlock.test.tsx tests/ColumnsBlock.test.tsx`
Expected: New integration tests FAIL (header formatting toggle button and `FormattingBar` not yet wired into `BlockEditorModal`).

- [ ] **Step 3: Wire `FormattingContext.Provider`, header toggle button, and `FormattingBar` into `BlockEditorModal.tsx`**

- Add `isFormattingBarOpen` state (default `false`), header button (`ALargeSmall` or `Type` icon, `aria-label="Text formatting"`, `aria-expanded={isFormattingBarOpen}`), and collapsible `<FormattingBar />` directly below the header `<div>`.
- Wrap the editor body in `FormattingContext.Provider` so top-level blocks and nested blocks inside `ToggleBlock`/`ColumnsBlock`/`NestedBlockList` automatically register and receive formatting actions.
- Update `BlockEditorModal.tsx` content normalization (lines ~1975–1995) and `handleConvertBlock` / `handleSlashCommand` to preserve optional `runs`, `columnRuns`, `cellRuns`, and `cellBackgrounds`.
- Note in `BlockEditorModal.tsx` `handleCanvasClick` and `handleCanvasPaste` / `NestedBlockList.handleContainerPaste`: ensure `[contenteditable="true"]` empty text blocks work identically to `<textarea>` (checking `textbox.textContent?.trim().length === 0`, and keeping `closest('[contenteditable="true"]')` checks clean so clicking a rich `TextBlock` or `ChecklistBlock` doesn't accidentally trigger `handleCanvasClick`!).

- [ ] **Step 4: Run full web test suite & build**

Run: `cd apps/web && npm test && npm run build`
Expected: All Vitest tests PASS and `tsc && vite build` succeeds cleanly.

---

### Task 8: Mobile Collapsible Formatting Bar & Rich Formatting (`apps/mobile`)

**Files:**
- Create: `apps/mobile/src/components/editor/formattingUtils.ts`
- Create: `apps/mobile/src/components/editor/MobileFormattingBar.tsx`
- Modify: `apps/mobile/src/screens/NoteDetailScreen.tsx`
- Modify: `apps/mobile/src/components/editor/MobileBlockEditor.tsx`
- Modify: `apps/mobile/src/components/editor/MobileTextBlock.tsx`
- Modify: `apps/mobile/src/components/editor/MobileChecklistBlock.tsx`
- Modify: `apps/mobile/src/components/editor/MobileTableBlock.tsx`
- Modify: `apps/mobile/src/components/editor/MobileNestedBlockList.tsx`
- Modify: `apps/mobile/src/components/editor/MobileToggleBlock.tsx`
- Modify: `apps/mobile/src/components/editor/MobileColumnsBlock.tsx`
- Create: `apps/mobile/tests/MobileFormatting.test.ts`
- Modify: `apps/mobile/tests/MobileChecklist.test.ts` (if props/render structure affects existing tests; preserve compatibility)

**Interfaces:**
- Consumes: `StyleRun`, `InlineStyle`, `TextSizeToken`, `TextColorToken`, `BgColorToken`, `TEXT_COLOR_OPTIONS`, `BG_COLOR_OPTIONS`, `resolveTextColorHex`, `resolveBgColorHex`, `applyStyleToRange`, `adjustRunsForTextChange`, `getActiveStyleAtRange`, `splitTextByRuns` from `@notebook/shared`.
- Produces:
  - `MobileFormattingContext` / target-registration callbacks threaded from `NoteDetailScreen` -> `MobileBlockEditor` -> mobile blocks (`MobileTextBlock`, `MobileChecklistBlock`, `MobileTableBlock`, `MobileNestedBlockList`, `MobileToggleBlock`, `MobileColumnsBlock`).
  - `MobileFormattingBar` rendered below `NoteDetailScreen` header when toggled via header `Aa` button.
  - Native `<Text>` span rendering + `TextInput.onSelectionChange` selection & `pendingStyle` tracking across `MobileTextBlock`, `MobileChecklistBlock`, and `MobileTableBlock` (including `cellBackgrounds`).

- [ ] **Step 1: Write failing tests in `apps/mobile/tests/MobileFormatting.test.ts`**

Test:
- `MobileFormattingBar` renders Bold, Italic, Underline, S/M/L sizes, 7 text colors, 7 background colors, Clear formatting, and hides when `isOpen={false}`.
- `MobileTextBlock`, `MobileChecklistBlock`, and `MobileTableBlock` render styled `<Text>` runs (`fontWeight`, `fontStyle`, `textDecorationLine`, scaled `fontSize`, `color`, `backgroundColor`) and `MobileTableBlock` renders `cellBackgrounds` on cell `View`s.
- Selection + `pendingStyle` helpers apply styles on selected range or next typed character and preserve `cellBackgrounds` on cell text clear.

- [ ] **Step 2: Run mobile tests to verify new tests fail**

Run: `cd apps/mobile && npm test -- tests/MobileFormatting.test.ts`
Expected: FAIL with module-not-found.

- [ ] **Step 3: Implement `formattingUtils.ts`, `MobileFormattingBar.tsx`, and wire mobile header + blocks**

- Implement `formattingUtils.ts` mapping `InlineStyle` to React Native `TextStyle` (relative to base fontSize for `sm`/`md`/`lg` + `resolveTextColorHex` / `resolveBgColorHex`) and mobile table cell/run helpers.
- Implement `MobileFormattingBar.tsx` with compact horizontal scrollable controls (Bold, Italic, Underline, `S`/`M`/`L`, text color swatches, background swatches, Clear).
- Add formatting toggle button in `NoteDetailScreen.tsx` header and render `MobileFormattingBar` below the header, coordinating active target/selection/pendingStyle state with `MobileBlockEditor.tsx` (passed down to `MobileNestedBlockList` / `MobileToggleBlock` / `MobileColumnsBlock` too).
- Update `MobileTextBlock.tsx`, `MobileChecklistBlock.tsx`, and `MobileTableBlock.tsx`:
  - Display rich `<Text>` runs (`splitTextByRuns`) when unfocused (tapping enters `TextInput` edit mode with `autoFocus`, `onSelectionChange`, and `pendingStyle` applied on `onChangeText`), and render `cellBackgrounds` on `MobileTableBlock` cells.
  - Update `MobileBlockEditor.tsx` safe defaults (lines 124–150) so optional `runs`, `columnRuns`, `cellRuns`, and `cellBackgrounds` are preserved when parsing `contentJson`!

- [ ] **Step 4: Run full mobile, shared, web, and backend test suites + builds**

Run:
1. `cd packages/shared && npm test && npm run build`
2. `cd backend && dotnet test`
3. `cd apps/web && npm test && npm run build`
4. `cd apps/mobile && npm test`
Expected: Every test suite and TypeScript/Vite/.NET build PASSES with 0 errors.
