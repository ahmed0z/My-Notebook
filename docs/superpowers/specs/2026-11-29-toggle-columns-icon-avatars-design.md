# Design: Toggle List Block, 2-Column Block Split, App Icon & Modern Avatars

**Date:** 2026-11-29
**Status:** Approved

## 1. Intent & Why

Enhance the NoteBook experience across both **web** (`apps/web`) and **mobile** (`apps/mobile`) with Notion-style structural blocks and refreshed visual identity, while preserving the existing Google Keep color palette:

1. **Toggle list block (`toggle`):** Let users collapse and expand sections with a clickable arrow and editable title header, holding multiple stacked blocks of any type (text, checklist, table, image, or nested toggles).
2. **In-card 2-column split (`columns`):** Let users drag a block to the right side of another block (or insert/split on mobile) to create a side-by-side 2-column row inside the same note card—not the entire page—with a draggable center barrier to resize the left/right widths.
3. **App icon & modern geometric avatars:** Replace the missing web favicon and old mobile icon with a clean, minimalist geometric app icon, and replace the legacy emoji avatar presets (`PRESET_AVATARS`) with modern geometric SVG shape avatars across web and mobile.
4. **Google Keep colors:** Preserve the existing 12 Keep note card colors (`KEEP_COLORS` and `DARK_NOTE_COLORS`) as-is.

## 2. Goals, Non-Goals, Anti-Goals

### Goals
- Full parity across `packages/shared`, `backend`, `apps/web`, and `apps/mobile`.
- Zero PostgreSQL / EF Core schema migrations: store `toggle` and `columns` structures inside `Block.ContentJson`.
- Recursive `toggle` nesting (toggles inside toggles, holding any block type) with safe depth limits.
- Smooth drag-to-right-edge split UX on web and touch-friendly 2-column resize + split action on mobile.
- Clean geometric SVG avatar presets (`shape:<id>`) that render identically in web and mobile, with backward-compatible fallback for uploaded image URLs or legacy emoji strings.

### Non-Goals
- Multi-column (3+ columns) layouts—specifically 2 columns as requested.
- Splitting the entire note page into global columns (splits are scoped to a block row inside the note card).
- Changing or adding new Google Keep note colors beyond the existing 12.
- Allowing `columns` blocks nested inside `columns` or `toggle` blocks (avoids unreadable cramped nested horizontal splits; `toggle` inside `columns` IS supported).

### Anti-Goals
- Breaking existing `text`, `checklist`, `table`, or `image` blocks or `[[backlink]]` parsing.
- Leaving mobile out of sync with web.

## 3. Constraints

- **Monorepo stack:** TypeScript (`packages/shared`, `apps/web` Vite + React + Tailwind + Lucide, `apps/mobile` Expo / React Native), C# .NET 8 (`backend/src/NoteBook.Api` with EF Core + PostgreSQL).
- **Existing `Block` model:** `Block.cs` has `(Id, NoteId, Type, ContentJson, Position, CreatedAt, UpdatedAt)`. `LinkParserService.cs` already recursively walks all JSON strings in `ContentJson`, so `[[Note Title]]` backlinks inside nested blocks work automatically.
- **Mobile SVG rendering:** Check whether `react-native-svg` is installed in `apps/mobile`; if not, either install it or render the geometric avatar shapes using clean React Native `View` geometry / `react-native-svg` (builder's choice, as long as shapes are crisp and match web).

## 4. Approaches Considered & Selected Approach

### Considered
1. **Approach 1: Self-Contained JSON Block Trees (`toggle` and `columns` in `ContentJson`) — SELECTED**
   - Keep `Block` table unchanged. Add `toggle` and `columns` to `BlockType` and store their child blocks as `NestedBlock[]` inside `ContentJson`.
   - **Trade-offs:** Zero DB migrations, atomic saves per top-level block, existing `BlocksController` and `reorderBlocks` APIs remain untouched. Moving a top-level block into a `toggle` or `columns` block embeds it in the parent's `ContentJson` and deletes the old top-level block row (and vice versa when moving out).
2. **Approach 2: Relational `ParentBlockId` & `ColumnSlot` in PostgreSQL**
   - Add nullable `ParentBlockId`, `ColumnSlot`, and `SplitRatio` columns to `Block` with an EF Core migration.
   - **Trade-offs:** Rejected due to production migration overhead, cascade/orphan complexity, and multi-request sync when dragging blocks between top-level, columns, and nested toggles.

## 5. Detailed Design

### 5.1 Shared Types & Validation (`packages/shared` & `backend`)
- **`BlockType`:** `'text' | 'checklist' | 'table' | 'image' | 'toggle' | 'columns'`
- **`NestedBlock`:**
  ```ts
  export interface NestedBlock {
    id: string;
    type: Exclude<BlockType, 'columns'>;
    content: TextBlockContent | ChecklistBlockContent | TableBlockContent | ImageBlockContent | ToggleBlockContent;
  }
  ```
- **`ToggleBlockContent`:**
  ```ts
  export interface ToggleBlockContent {
    title: string;
    isOpen: boolean;
    children: NestedBlock[];
  }
  ```
- **`ColumnsBlockContent`:**
  ```ts
  export interface ColumnsBlockContent {
    leftRatio: number; // clamped [0.2, 0.8], default 0.5
    left: NestedBlock[];
    right: NestedBlock[];
  }
  ```
- **Validation (`blockValidator.ts` and `BlockValidator.cs`):**
  - Validate `toggle` (`title` string, `isOpen` boolean, `children` array of valid `NestedBlock`s) and `columns` (`leftRatio` number in `[0.2, 0.8]`, `left` and `right` arrays of valid `NestedBlock`s, disallowing `columns` inside `NestedBlock`).
  - Enforce a maximum recursion depth (e.g., `10`) to prevent malformed/infinite nesting.

### 5.2 Toggle List Block (`apps/web` & `apps/mobile`)
- **UI & Interaction:**
  - Clickable chevron arrow (`ChevronRight` / `ChevronDown` on web; rotating arrow on mobile) to toggle `isOpen` (persisted via debounced `patchBlock`).
  - Inline editable title header (`input` / `TextInput`).
  - When `isOpen` is `true`, render `children` vertically with a subtle left indent/guide line.
  - Inside an open toggle, users can add any child block (`text`, `checklist`, `table`, `image`, or nested `toggle`), edit/delete/reorder child blocks, and (on web) drag blocks into or out of the toggle's children list.
- **Entry points:**
  - Web: `SlashCommandMenu.tsx` (`/toggle` -> "Toggle list") and `EditorToolbar.tsx`.
  - Mobile: `BlockToolbar.tsx` ("Toggle" button).

### 5.3 In-Card 2-Column Split (`apps/web` & `apps/mobile`)
- **Web (`BlockEditorModal.tsx` + `ColumnsBlock.tsx`):**
  - **Drag-to-right-edge split:** When dragging any top-level block (`text`, `checklist`, `table`, `image`, `toggle`) over the right ~30% horizontal zone of another top-level non-columns block, show a vertical right-side drop indicator. Dropping creates a `columns` block (`leftRatio: 0.5`, `left: [targetAsNested]`, `right: [draggedAsNested]`) in place of the target block and deletes the dragged top-level block.
  - **Drag-to-resize barrier:** Render a vertical center divider (`cursor: col-resize`, subtle pill/line handle on hover/drag) between the left and right columns. Dragging the barrier updates `leftRatio` smoothly (clamped `0.2` to `0.8`) and auto-saves via `patchBlock`.
  - **Managing column contents:** Each column supports adding blocks (`+` button or slash command), editing, deleting, and dragging blocks into/out of either column. If one column becomes empty and the user removes the column split (or deletes its last block and clicks unwrap, or drags the remaining block out), the `columns` block can unwrap back to normal top-level block(s).
  - **Responsive behavior:** On very narrow viewports (`< 640px` on web if desired, or keep side-by-side with `min-w-0` and `overflow-x-auto` for tables), ensure content doesn't overflow the card.
- **Mobile (`MobileBlockEditor.tsx` + `MobileColumnsBlock.tsx`):**
  - Render the 2-column row side-by-side inside the note card with `flexDirection: 'row'` using `leftRatio` and `1 - leftRatio`.
  - Include a touch-draggable center barrier (`PanResponder`) to resize `leftRatio` (clamped `0.25` to `0.75`).
  - Provide a "Split 2 columns" button in `BlockToolbar.tsx` (and/or block action menu to move a block next to the previous block) so mobile users can create 2-column rows easily without HTML5 drag-and-drop.
- **Note Card Previews (`NoteCard.tsx` & `MobileNoteCard.tsx`):**
  - `toggle`: show `▸ <title>` (or `Toggle` if empty).
  - `columns`: show a compact 2-column preview snippet of left & right blocks.

### 5.4 App Icon & Modern Geometric Avatars
- **App Icon:**
  - Create a clean minimalist geometric SVG mark (`apps/web/public/favicon.svg`, referenced in `apps/web/index.html`) — e.g., a rounded square with a crisp folded-corner notebook page and subtle accent line.
  - Generate matching `1024x1024` PNGs for `apps/mobile/assets/icon.png` and `apps/mobile/assets/adaptive-icon.png`.
- **Modern Shape Avatars:**
  - Replace the 12 emoji `PRESET_AVATARS` in `apps/web/src/pages/SettingsPage.tsx` with 12 modern geometric SVG shape presets using `shape:<id>` values (e.g. `shape:orb`, `shape:prism`, `shape:wave`, `shape:hex`, `shape:arch`, `shape:grid`, `shape:ring`, `shape:kite`, `shape:aurora`, `shape:cube`, `shape:bloom`, `shape:crest`).
  - Create a shared avatar renderer (`Avatar.tsx` on web, `MobileAvatar.tsx` on mobile) used in `Header.tsx`, `SettingsPage.tsx`, `SettingsScreen.tsx`, and `MobileSideMenu.tsx` that:
    - Renders the geometric SVG when `avatarUrl` starts with `shape:`
    - Renders `<img>` / `<Image>` when `avatarUrl` is a URL/data URI
    - Falls back to user initials if no avatar is set (legacy emoji presets are replaced, no special emoji support needed).
  - **Mobile Profile & Avatar Picker (`apps/mobile`):** Add `getProfile` and `updateProfile` to `MobileApiClient`, persist `avatarUrl` and `email` in `authStorage.ts`, add a Profile & Avatar Picker section (with the 12 geometric `shape:<id>` presets) to `SettingsScreen.tsx`, and display `MobileAvatar` in `MobileSideMenu.tsx`.

## 6. What's Left to the Builder

- Exact visual styling, colors, and SVG path geometry for the 12 modern avatar shapes and the app icon.
- Choice of `react-native-svg` vs pure RN `View` shapes for mobile geometric avatars (and PNG generation script for `icon.png` / `adaptive-icon.png`).
- Exact drag-and-drop state management details for moving blocks between top-level, `toggle` children, and `columns` slots without race conditions during autosave.
- Unit and component tests for `blockValidator.ts`, `BlockValidator.cs`, web block components, and mobile block components.
