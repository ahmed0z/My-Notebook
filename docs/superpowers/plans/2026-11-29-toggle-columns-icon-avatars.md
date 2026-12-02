# Toggle List, 2-Column Block Split, App Icon & Modern Avatars Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Notion-style `toggle` blocks (with nested blocks of any type), in-card `columns` 2-column split rows with a resizable barrier, a minimalist app icon, and modern geometric shape avatars across `packages/shared`, `backend`, `apps/web`, and `apps/mobile`, while keeping the existing 12 Google Keep colors unchanged.

**Architecture:** Self-contained JSON block trees stored in the existing `Block.ContentJson` column (zero PostgreSQL migrations). `toggle` and `columns` are added to `BlockType`, validated recursively in TypeScript (`packages/shared`) and C# (`backend`), and rendered recursively on web and mobile. App icon and `shape:<id>` geometric avatars are shared conceptually across web SVG and mobile `View` geometry.

**Tech Stack:** TypeScript 5.4, Vitest, React 18 + Tailwind + Lucide (`apps/web`), React Native 0.74 / Expo 51 (`apps/mobile`), .NET 8 + xUnit (`backend`).

**Spec:** `docs/superpowers/specs/2026-11-29-toggle-columns-icon-avatars-design.md`

## Global Constraints

- Zero PostgreSQL / EF Core schema migrations; all `toggle` and `columns` data lives in `Block.ContentJson`.
- `columns` blocks cannot be nested inside another `columns` block or inside a `toggle` block; `toggle` blocks can nest inside `toggle` (up to depth 10) and inside `columns`.
- `leftRatio` on `columns` is clamped to `[0.2, 0.8]` (web) and `[0.25, 0.75]` (mobile), defaulting to `0.5`.
- Existing 12 Google Keep colors (`KEEP_COLORS` and `DARK_NOTE_COLORS`) remain unchanged.
- Do not add native dependencies to `apps/mobile` (`MobileAvatar` uses pure React Native `View` geometry).
- Legacy emoji presets in `PRESET_AVATARS` are replaced; no special emoji preservation is required (fallback to user initials).

## Review Focus

- **Deeply nested toggle (> depth 10) or `columns` inside `toggle`/`columns`:** Both `validateBlockContent` (TS) and `BlockValidator.Validate` (C#) must reject with a clear error rather than recursing infinitely or accepting invalid nesting.
- **Extreme `leftRatio` values (`0`, `1`, `-0.5`, `NaN`):** Validators must reject out-of-range ratios (`< 0.2` or `> 0.8`), and UI drag handlers must clamp ratios cleanly.
- **Drag-to-right-edge drop on web when dragging a block onto itself or onto an existing `columns` block:** Must be a no-op (not corrupting or deleting the dragged block).
- **Autosave race when moving a top-level block into a `toggle` or `columns` block:** Must update the parent block's `ContentJson` and delete the old top-level block without leaving duplicate blocks or stale debounce timers.
- **Mobile `avatarUrl` persistence & fallback:** `MobileAvatar` must render `shape:<id>` presets, uploaded `http`/`/api`/`data:` image URLs, and initials fallback when `avatarUrl` is null/empty.

---

### Task 1: Shared Types & Recursive Block Validator (`packages/shared`)

**Files:**
- Modify: `packages/shared/src/types/block.ts`
- Modify: `packages/shared/src/validation/blockValidator.ts`
- Modify: `packages/shared/src/index.ts` (verify exports)
- Test: `packages/shared/tests/blockValidator.test.ts`

**Interfaces:**
- Produces:
  - `BlockType = 'text' | 'checklist' | 'table' | 'image' | 'toggle' | 'columns'`
  - `NestedBlockType = Exclude<BlockType, 'columns'>`
  - `NestedBlock = { id: string; type: NestedBlockType; content: NestedBlockContent }`
  - `ToggleBlockContent = { title: string; isOpen: boolean; children: NestedBlock[] }`
  - `ColumnsBlockContent = { leftRatio: number; left: NestedBlock[]; right: NestedBlock[] }`
  - `validateBlockContent(type: BlockType, content: unknown, depth?: number): { valid: boolean; error?: string }`

- [ ] **Step 1: Write failing tests in `packages/shared/tests/blockValidator.test.ts`**

Add tests covering:
- `toggle` valid with nested `text`, `table`, `checklist`, `image`, and nested `toggle`.
- `toggle` invalid when `title` is not string, `isOpen` is not boolean, `children` is not array, child has `type: 'columns'`, or nesting exceeds depth 10.
- `columns` valid with `leftRatio: 0.5`, `left` and `right` containing `text` and `toggle`.
- `columns` invalid when `leftRatio` is `< 0.2`, `> 0.8`, `NaN`, or `left`/`right` contains `type: 'columns'`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test --workspace=@notebook/shared`
Expected: FAIL on new `toggle` and `columns` test cases (`Unknown block type`).

- [ ] **Step 3: Update `packages/shared/src/types/block.ts` and `packages/shared/src/validation/blockValidator.ts`**

Add `NestedBlockType`, `NestedBlock`, `ToggleBlockContent`, `ColumnsBlockContent` to `block.ts`, update `BlockType` and `BlockContent`, and implement recursive `validateBlockContent(type, content, depth = 0)` with `MAX_BLOCK_DEPTH = 10` and `leftRatio` bounds `[0.2, 0.8]`.

- [ ] **Step 4: Build & run tests to verify they pass**

Run: `npm run build --workspace=@notebook/shared && npm test --workspace=@notebook/shared`
Expected: PASS (all existing + new tests pass, `dist/` rebuilt for web & mobile).

- [ ] **Step 5: Commit**

```bash
git add packages/shared
git commit -m "feat(shared): add toggle and columns block types with recursive validation"
```

---

### Task 2: Backend Recursive Block Validation (`backend`)

**Files:**
- Modify: `backend/src/NoteBook.Api/Services/BlockValidator.cs`
- Test: `backend/tests/NoteBook.Tests/BlockValidatorTests.cs` (create)

**Interfaces:**
- Produces: `BlockValidator.Validate(string type, string contentJson)` supporting `"toggle"` and `"columns"` with `MAX_DEPTH = 10`, `leftRatio` in `[0.2, 0.8]`, and disallowing `"columns"` inside `NestedBlock`.

- [ ] **Step 1: Write failing xUnit tests in `backend/tests/NoteBook.Tests/BlockValidatorTests.cs`**

Add `[Fact]` tests for:
- Valid `toggle` with nested `text`, `table`, and nested `toggle`.
- Invalid `toggle` missing `title`/`isOpen`/`children`, containing `columns` child, or exceeding depth 10.
- Valid `columns` with `leftRatio` in `[0.2, 0.8]` and `left`/`right` arrays.
- Invalid `columns` with `leftRatio` outside `[0.2, 0.8]` or nested `columns`.

- [ ] **Step 2: Run test to verify it fails**

Run: `dotnet test backend/NoteBook.sln --filter BlockValidatorTests`
Expected: FAIL (currently `BlockValidator` ignores `"toggle"` / `"columns"` validation).

- [ ] **Step 3: Implement recursive `ValidateElement(string type, JsonElement root, int depth)` in `BlockValidator.cs`**

Validate `toggle` (`title` string, `isOpen` bool, `children` array of `{ id, type, content }` where `type != "columns"`) and `columns` (`leftRatio` number in `[0.2, 0.8]`, `left`/`right` arrays of `{ id, type, content }` where `type != "columns"`), enforcing `depth <= 10`.

- [ ] **Step 4: Run full backend test suite**

Run: `dotnet test backend/NoteBook.sln`
Expected: PASS (all existing + new `BlockValidatorTests` pass).

- [ ] **Step 5: Commit**

```bash
git add backend/src/NoteBook.Api/Services/BlockValidator.cs backend/tests/NoteBook.Tests/BlockValidatorTests.cs
git commit -m "feat(backend): validate toggle and columns blocks recursively"
```

---

### Task 3: App Icon & Modern Geometric Avatar Component (`apps/web`)

**Files:**
- Create: `apps/web/public/favicon.svg`
- Modify: `apps/web/index.html`
- Create: `apps/web/src/components/Avatar.tsx`
- Modify: `apps/web/src/components/Header.tsx`
- Modify: `apps/web/src/pages/SettingsPage.tsx`
- Test: `apps/web/tests/Avatar.test.tsx` (create), `apps/web/tests/Header.test.tsx`, `apps/web/tests/SettingsPage.test.tsx`

**Interfaces:**
- Produces:
  - `GEOMETRIC_AVATAR_PRESETS: { id: string; value: string; label: string }[]` (12 presets with `value: 'shape:<id>'`)
  - `Avatar: React.FC<{ avatarUrl?: string | null; username?: string | null; size?: 'sm' | 'md' | 'lg'; className?: string }>`

- [ ] **Step 1: Write failing tests in `apps/web/tests/Avatar.test.tsx` and update `Header.test.tsx` / `SettingsPage.test.tsx`**

Test that:
- `Avatar` renders an `<svg data-testid="avatar-shape-orb">` when `avatarUrl="shape:orb"`.
- `Avatar` renders an `<img>` when `avatarUrl="/api/uploads/me.png"`.
- `Avatar` renders uppercase initial when `avatarUrl` is null/empty.
- `SettingsPage` renders the 12 geometric shape preset buttons (and no legacy emoji strings).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test --workspace=@notebook/web -- Avatar.test.tsx`
Expected: FAIL (`Cannot find module '../src/components/Avatar'`).

- [ ] **Step 3: Create `favicon.svg`, update `index.html`, create `Avatar.tsx`, and wire into `Header.tsx` & `SettingsPage.tsx`**

- `apps/web/public/favicon.svg`: minimalist geometric notebook mark (rounded square + folded corner + subtle lines).
- `apps/web/index.html`: add `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />`.
- `apps/web/src/components/Avatar.tsx`: 12 clean geometric SVG shapes (`shape:orb`, `shape:prism`, `shape:wave`, `shape:hex`, `shape:arch`, `shape:grid`, `shape:ring`, `shape:kite`, `shape:aurora`, `shape:cube`, `shape:bloom`, `shape:crest`) with modern muted/vibrant palettes.
- Replace `PRESET_AVATARS` in `SettingsPage.tsx` and avatar rendering in `Header.tsx` & `SettingsPage.tsx` with `<Avatar />`.

- [ ] **Step 4: Run web tests**

Run: `npm test --workspace=@notebook/web -- Avatar.test.tsx Header.test.tsx SettingsPage.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/public/favicon.svg apps/web/index.html apps/web/src/components/Avatar.tsx apps/web/src/components/Header.tsx apps/web/src/pages/SettingsPage.tsx apps/web/tests/Avatar.test.tsx apps/web/tests/Header.test.tsx apps/web/tests/SettingsPage.test.tsx
git commit -m "feat(web): add minimalist app favicon and modern geometric avatars"
```

---

### Task 4: Web `ToggleBlock` & Nested Block Renderer (`apps/web`)

**Files:**
- Create: `apps/web/src/components/editor/blocks/NestedBlockList.tsx`
- Create: `apps/web/src/components/editor/blocks/ToggleBlock.tsx`
- Modify: `apps/web/src/components/editor/SlashCommandMenu.tsx`
- Modify: `apps/web/src/components/editor/EditorToolbar.tsx`
- Test: `apps/web/tests/ToggleBlock.test.tsx` (create)

**Interfaces:**
- Produces:
  - `NestedBlockList: React.FC<{ blocks: NestedBlock[]; onChange: (next: NestedBlock[]) => void; noteId: string; onDropExternalBlock?: (sourceBlockId: string, insertIndex: number) => void; ... }>`
  - `ToggleBlock: React.FC<{ content: ToggleBlockContent; onChange: (next: ToggleBlockContent) => void; noteId: string; ... }>`

- [ ] **Step 1: Write failing tests in `apps/web/tests/ToggleBlock.test.tsx`**

Test:
- Renders toggle title input and chevron button; clicking chevron toggles `isOpen` and calls `onChange`.
- When `isOpen: true`, renders nested `text`, `table`, `checklist`, `image`, and nested `toggle` blocks.
- Adding a child block (e.g., `+ Text`, `+ Table`, `+ Toggle`) appends a `NestedBlock` with a generated UUID/id and calls `onChange`.
- Updating or deleting a child block updates `children` and calls `onChange`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test --workspace=@notebook/web -- ToggleBlock.test.tsx`
Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `NestedBlockList.tsx`, `ToggleBlock.tsx`, and add `toggle` to `SlashCommandMenu.tsx` & `EditorToolbar.tsx`**

`NestedBlockList` renders `TextBlock`, `ChecklistBlock`, `TableBlock`, `ImageBlock`, and recursively `ToggleBlock` (without `columns`), with a compact `+ Add block` menu inside each open toggle and support for reordering/deleting child blocks.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test --workspace=@notebook/web -- ToggleBlock.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/editor/blocks/NestedBlockList.tsx apps/web/src/components/editor/blocks/ToggleBlock.tsx apps/web/src/components/editor/SlashCommandMenu.tsx apps/web/src/components/editor/EditorToolbar.tsx apps/web/tests/ToggleBlock.test.tsx
git commit -m "feat(web): add recursive ToggleBlock and NestedBlockList"
```

---

### Task 5: Web `ColumnsBlock`, Drag-to-Right-Edge Split, Resize Barrier & NoteCard Preview (`apps/web`)

**Files:**
- Create: `apps/web/src/components/editor/blocks/ColumnsBlock.tsx`
- Modify: `apps/web/src/components/editor/BlockEditorModal.tsx`
- Modify: `apps/web/src/components/editor/SlashCommandMenu.tsx`
- Modify: `apps/web/src/components/NoteCard.tsx`
- Test: `apps/web/tests/ColumnsBlock.test.tsx` (create), `apps/web/tests/BlockEditorModal.test.tsx`, `apps/web/tests/NoteCard.test.tsx`

**Interfaces:**
- Consumes: `NestedBlockList` from Task 4.
- Produces: `ColumnsBlock: React.FC<{ content: ColumnsBlockContent; onChange: (next: ColumnsBlockContent) => void; onUnwrap?: (remaining: NestedBlock[]) => void; noteId: string; ... }>`

- [ ] **Step 1: Write failing tests in `ColumnsBlock.test.tsx`, `BlockEditorModal.test.tsx`, `NoteCard.test.tsx`**

Test:
- `ColumnsBlock` renders left & right columns sized by `leftRatio` and a center resize barrier (`role="separator"`).
- Dragging the resize barrier updates `leftRatio` clamped within `[0.2, 0.8]` and calls `onChange`.
- In `BlockEditorModal`, dragging a top-level block onto the right-side drop zone of another non-columns block creates a `columns` block (`leftRatio: 0.5`) containing both blocks and removes the dragged top-level block; dragging onto itself or an existing `columns` block does not split.
- `NoteCard` renders clean previews for `toggle` and `columns` blocks.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test --workspace=@notebook/web -- ColumnsBlock.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `ColumnsBlock.tsx`, wire drag-to-right-edge split in `BlockEditorModal.tsx`, add `columns` to `SlashCommandMenu.tsx`, and update `NoteCard.tsx`**

Ensure pending debounce timers for the moved/deleted block are cleared before deleting the old top-level block and patching the new `columns` block.

- [ ] **Step 4: Run full web test suite & build**

Run: `npm run build --workspace=@notebook/web && npm test --workspace=@notebook/web`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web
git commit -m "feat(web): add 2-column block split with resizable barrier and drag-to-split"
```

---

### Task 6: Mobile `MobileToggleBlock`, `MobileColumnsBlock` & Editor/Card Integration (`apps/mobile`)

**Files:**
- Create: `apps/mobile/src/components/editor/MobileNestedBlockList.tsx`
- Create: `apps/mobile/src/components/editor/MobileToggleBlock.tsx`
- Create: `apps/mobile/src/components/editor/MobileColumnsBlock.tsx`
- Modify: `apps/mobile/src/components/editor/MobileBlockEditor.tsx`
- Modify: `apps/mobile/src/components/editor/BlockToolbar.tsx`
- Modify: `apps/mobile/src/components/MobileNoteCard.tsx`
- Test: `apps/mobile/tests/MobileToggleAndColumns.test.ts` (create), `apps/mobile/tests/MobileBlockEditor.test.ts`

**Interfaces:**
- Consumes: `ToggleBlockContent`, `ColumnsBlockContent`, `NestedBlock` from `@notebook/shared`.
- Produces: `MobileToggleBlock`, `MobileColumnsBlock`, `MobileNestedBlockList`.

- [ ] **Step 1: Write failing tests in `apps/mobile/tests/MobileToggleAndColumns.test.ts`**

Test:
- `MobileToggleBlock` toggles `isOpen` on arrow press, edits title, and adds/renders nested blocks (including nested toggles).
- `MobileColumnsBlock` renders left and right columns side-by-side according to `leftRatio` and clamps ratio updates to `[0.25, 0.75]`.
- `MobileBlockEditor` & `BlockToolbar` support adding `toggle` and `columns` blocks.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test --workspace=@notebook/mobile -- MobileToggleAndColumns.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `MobileNestedBlockList.tsx`, `MobileToggleBlock.tsx`, `MobileColumnsBlock.tsx`, and update `MobileBlockEditor.tsx`, `BlockToolbar.tsx`, `MobileNoteCard.tsx`**

- `MobileColumnsBlock` uses `PanResponder` on the center barrier to resize `leftRatio` smoothly within `[0.25, 0.75]` and calls `onChange`.
- `BlockToolbar` adds `+ Toggle` and `+ 2-Col` buttons.

- [ ] **Step 4: Run mobile tests**

Run: `npm test --workspace=@notebook/mobile -- MobileToggleAndColumns.test.ts MobileBlockEditor.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/src/components/editor apps/mobile/src/components/MobileNoteCard.tsx apps/mobile/tests/MobileToggleAndColumns.test.ts apps/mobile/tests/MobileBlockEditor.test.ts
git commit -m "feat(mobile): add toggle and resizable 2-column blocks"
```

---

### Task 7: Mobile Profile API, `MobileAvatar`, `SettingsScreen` Picker & App Icons (`apps/mobile`)

**Files:**
- Create: `apps/mobile/src/components/MobileAvatar.tsx`
- Modify: `apps/mobile/src/api/mobileClient.ts`
- Modify: `apps/mobile/src/storage/authStorage.ts`
- Modify: `apps/mobile/src/screens/SettingsScreen.tsx`
- Modify: `apps/mobile/src/components/MobileSideMenu.tsx`
- Modify: `apps/mobile/assets/icon.png` & `apps/mobile/assets/adaptive-icon.png`
- Test: `apps/mobile/tests/MobileAvatar.test.ts` (create), `apps/mobile/tests/SettingsScreen.test.ts`, `apps/mobile/tests/authStorage.test.ts`

**Interfaces:**
- Produces:
  - `MobileApiClient.getProfile(): Promise<UserProfileDto>` and `MobileApiClient.updateProfile(req: UpdateProfileRequestDto): Promise<AuthResponseDto>`
  - `saveAvatarUrl` / `getAvatarUrl` in `authStorage.ts`
  - `MobileAvatar: React.FC<{ avatarUrl?: string | null; username?: string | null; size?: number }>`

- [ ] **Step 1: Write failing tests in `apps/mobile/tests/MobileAvatar.test.ts`, `SettingsScreen.test.ts`, `authStorage.test.ts`**

Test:
- `MobileAvatar` renders geometric shape view for `shape:orb`, `<Image>` for URL, and initial fallback when null.
- `authStorage` saves and retrieves `avatarUrl`.
- `SettingsScreen` renders Profile & Avatar Picker with the 12 `shape:<id>` presets and calls `MobileApiClient.updateProfile`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test --workspace=@notebook/mobile -- MobileAvatar.test.ts SettingsScreen.test.ts authStorage.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `MobileAvatar.tsx`, `mobileClient.ts` profile methods, `authStorage.ts` avatar persistence, `SettingsScreen.tsx` profile/avatar UI, `MobileSideMenu.tsx` avatar display, and regenerate `icon.png` / `adaptive-icon.png`**

Generate `apps/mobile/assets/icon.png` and `adaptive-icon.png` (1024x1024) matching the minimalist geometric notebook mark from `apps/web/public/favicon.svg`.

- [ ] **Step 4: Run full monorepo test suite**

Run: `npm test && dotnet test backend/NoteBook.sln`
Expected: PASS across `shared`, `web`, `mobile`, and `backend`.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile
git commit -m "feat(mobile): add profile avatar picker, MobileAvatar, and updated app icons"
```
