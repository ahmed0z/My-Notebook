# Editor Fixes & Layout Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix top-level block drag reordering and table-paste-inside-toggles, tighten table and block spacing, unify the hover-to-add-block strip in normal note view, and place the bottom toolbar inside the backlinks row without save-status width shake.

**Architecture:** Targeted, in-place updates across five existing web editor components (`BlockEditorModal`, `NestedBlockList`, `TableBlock`, `BacklinksPanel`, `EditorToolbar`, plus minor margin trim in `ImageBlock`) preserving all existing backend API contracts, block schemas, and HTML5 drag-and-drop test hooks. Nested table paste is intercepted locally inside `NestedBlockList` before bubbling to `BlockEditorModal`, and drag handles move off `<button draggable>` onto `<div role="button">` grips while resolving drag source indices from `activeDrag`/`dataTransfer` as fallback.

**Tech Stack:** React 18, TypeScript, Tailwind CSS, Lucide Icons, Vitest + React Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-01-editor-fixes-and-layout-polish-design.md`

## Global Constraints

- Preserve existing block schemas and backend API contracts (`reorderBlocks`, `patchBlock`, `addBlock`, `deleteBlock`).
- Scope is web/desktop note editor only; no text/table formatting bar or mobile editor changes in this plan.
- Preserve drag-into-toggle, drag-into-column, and right-edge column-split drop behavior while fixing above/below block reordering.
- Keep existing unit and integration tests for `BlockEditorModal`, `ToggleBlock`, `ColumnsBlock`, `TableBlock`, and `BacklinksPanel` passing.

## Review Focus

- Dragging a top-level block above or below a `ToggleBlock` or `ColumnsBlock` when the pointer drops near the wrapper edge rather than inside a child pane.
- Pasting TSV/HTML table data inside a nested `ToggleBlock` inside a `ColumnsBlock` (2+ nesting levels) without mutating outer blocks.
- Pasting TSV/HTML table data inside a non-empty `textarea` vs an empty `textarea` inside a toggle list (non-empty textareas must keep normal text paste).
- Dragging a block in a real browser where `window` `drop` capture fires before React synthetic `onDrop`, or where `dataTransfer` is read without React state.
- Narrow viewport wrapping when `Backlinks` toggle and `EditorToolbar` share the bottom row.

---

### Task 1: Fix Block Drag-and-Drop Reordering in `BlockEditorModal` and `NestedBlockList`

**Files:**
- Modify: `apps/web/src/components/editor/BlockEditorModal.tsx`
- Modify: `apps/web/src/components/editor/blocks/NestedBlockList.tsx`
- Test: `apps/web/tests/BlockEditorModal.test.tsx`

**Interfaces:**
- Consumes: `getActiveDrag()`, `setActiveDrag()`, `clearActiveDrag()`, `computeInsertIndexFromPointer()`, `isNoOpInsert()`, `computeDropTargetIndex()` from `apps/web/src/components/editor/utils/dragState.ts`.
- Produces: Stable `<div role="button" tabIndex={0} draggable data-drag-handle="true">` grips in `BlockEditorModal` and `NestedBlockList`; reliable `resolveTopLevelSourceIndex(e)` resolution in `BlockEditorModal`.

- [ ] **Step 1: Write failing tests for fallback drag source resolution and non-button grip keyboard access**

Add tests in `apps/web/tests/BlockEditorModal.test.tsx`:

```tsx
  it('reorders top-level blocks upward and downward even when draggedIndex falls back to activeDrag or dataTransfer', async () => {
    const note: NoteDto = {
      id: 'n-drag-fallback',
      title: 'Drag Fallback',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        { id: 'b1', noteId: 'n-drag-fallback', type: 'text', content: { text: 'First', level: 'paragraph' }, position: 0, createdAt: '', updatedAt: '' },
        { id: 'b2', noteId: 'n-drag-fallback', type: 'text', content: { text: 'Second', level: 'paragraph' }, position: 1, createdAt: '', updatedAt: '' },
      ],
    };
    (ApiClient.getNote as any).mockResolvedValueOnce(note);
    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    await screen.findByDisplayValue('First');

    const handles = screen.getAllByRole('button', { name: /drag to move or click for options/i });
    expect(handles[0].tagName).not.toBe('BUTTON');
    const wrappers = handles.map(h => h.closest('[data-testid="block-wrapper"]')!);

    vi.spyOn(wrappers[0], 'getBoundingClientRect').mockReturnValue({ top: 100, height: 40, bottom: 140, left: 0, right: 400, width: 400, x: 0, y: 100, toJSON: () => {} });
    vi.spyOn(wrappers[1], 'getBoundingClientRect').mockReturnValue({ top: 150, height: 40, bottom: 190, left: 0, right: 400, width: 400, x: 0, y: 150, toJSON: () => {} });

    const dataTransfer = {
      effectAllowed: 'move',
      dropEffect: 'move',
      setData: vi.fn(),
      getData: vi.fn((k: string) => (k === 'application/x-notebook-block-id' ? 'b2' : '')),
      types: ['application/x-notebook-block-id'],
    };
    fireEvent.dragStart(handles[1], { dataTransfer });
    fireEvent.dragOver(wrappers[0], { clientY: 105, dataTransfer });
    fireEvent.drop(wrappers[0], { clientY: 105, dataTransfer });

    await waitFor(() => {
      expect(ApiClient.reorderBlocks).toHaveBeenCalledWith('n-drag-fallback', ['b2', 'b1']);
    });

    // Keyboard Enter on grip opens block actions menu
    fireEvent.keyDown(handles[0], { key: 'Enter' });
    expect(screen.getByTestId('block-options-menu')).toBeInTheDocument();
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/web && npm test -- tests/BlockEditorModal.test.tsx -t "reorders top-level blocks upward and downward"`
Expected: FAIL (`handles[0].tagName` is `'BUTTON'`).

- [ ] **Step 3: Fix drag handles, capture-phase reset, layout shift, and source index resolution**

In `apps/web/src/components/editor/BlockEditorModal.tsx`:
- In the `useEffect` around lines 108–124, remove `{ capture: true }` from `window.addEventListener('drop', resetLocalDragState)` (use bubble phase or rely on `handleDrop`/`dragend`) so `draggedIndex` is never wiped before React's synthetic `onDrop` runs.
- Add `resolveTopLevelSourceIndex(e?: React.DragEvent): number | null` inside `BlockEditorModal` that checks `draggedIndex`, then `activeDrag?.kind === 'top-level' ? activeDrag.index : null`, then `e?.dataTransfer?.getData('application/x-notebook-block-id')` (matching `blocksRef.current.findIndex(b => b.id === id)`), and use it in `handleDragOver`, `handleContainerDragOver`, `handleContainerDrop`, `block-wrapper` `onDrop`, and `handleDrop`.
- Replace `border-2 border-dashed border-stone-300 dark:border-stone-700` on `draggedIndex === idx` with `ring-1 ring-inset ring-stone-300 dark:ring-stone-700` so dragging does not shift block box dimensions.
- Replace `<button type="button" draggable={true} data-drag-handle="true" ...>` with `<div role="button" tabIndex={0} draggable={true} data-drag-handle="true" ...>` and add `onKeyDown` handling `Enter`/` ` to open/close the block actions menu.

In `apps/web/src/components/editor/blocks/NestedBlockList.tsx`:
- Similarly move `window.addEventListener('drop', resetLocalDragState)` out of `{ capture: true }`, and replace `<button type="button" draggable data-drag-handle="true" ...>` with `<div role="button" tabIndex={0} draggable data-drag-handle="true" ...>` with `Enter`/` ` `onKeyDown` menu toggle support so `dragHandles[i].parentElement` remains the `data-nested-row` element.

- [ ] **Step 4: Run drag tests to verify they pass**

Run: `cd apps/web && npm test -- tests/BlockEditorModal.test.tsx tests/ToggleBlock.test.tsx tests/ColumnsBlock.test.tsx`
Expected: PASS across all tests in all three files.

---

### Task 2: Fix Pasting Tables Inside Toggle Lists (and Nested Containers)

**Files:**
- Modify: `apps/web/src/components/editor/blocks/NestedBlockList.tsx`
- Modify: `apps/web/src/components/editor/BlockEditorModal.tsx`
- Test: `apps/web/tests/ToggleBlock.test.tsx`
- Test: `apps/web/tests/BlockEditorModal.test.tsx`

**Interfaces:**
- Consumes: `parseClipboardTableData(textPlain, textHtml)` from `apps/web/src/components/editor/utils/clipboardTableParser.ts`, `generateBlockId()` from `apps/web/src/components/editor/utils/blockActions.ts`.
- Produces: Local `handleNestedPaste` handler inside `NestedBlockList` that intercepts tabular clipboard data inside nested lists and stops propagation before `BlockEditorModal.handleCanvasPaste`.

- [ ] **Step 1: Write failing tests for pasting a table inside a toggle list**

Add test in `apps/web/tests/ToggleBlock.test.tsx`:

```tsx
  it('pastes tabular clipboard data inside an empty nested text block as a child table', () => {
    const mockOnChange = vi.fn();
    render(
      <ToggleBlock
        content={{
          title: 'My Toggle',
          isOpen: true,
          children: [{ id: 'child-1', type: 'text', content: { text: '', level: 'paragraph' } }],
        }}
        onChange={mockOnChange}
        noteId="n1"
        blockId="t1"
      />
    );

    const textarea = screen.getByPlaceholderText(/type something/i);
    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true });
    Object.assign(pasteEvent, {
      clipboardData: {
        getData: (type: string) => (type === 'text/plain' ? 'Col A\tCol B\n1\t2' : ''),
      },
    });
    textarea.dispatchEvent(pasteEvent);

    expect(mockOnChange).toHaveBeenCalledTimes(1);
    const updated = mockOnChange.mock.calls[0][0] as ToggleBlockContent;
    expect(updated.children).toHaveLength(1);
    expect(updated.children[0].type).toBe('table');
    expect(updated.children[0].content).toMatchObject({
      columns: ['Col A', 'Col B'],
      rows: [['1', '2']],
    });
  });
```

Add integration test in `apps/web/tests/BlockEditorModal.test.tsx`:

```tsx
  it('pastes a table inside a toggle list child without deleting the outer toggle block', async () => {
    const note: NoteDto = {
      id: 'n-toggle-paste',
      title: 'Toggle Paste Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-toggle',
          noteId: 'n-toggle-paste',
          type: 'toggle',
          content: {
            title: 'Section',
            isOpen: true,
            children: [{ id: 'c-empty', type: 'text', content: { text: '', level: 'paragraph' } }],
          },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };
    (ApiClient.getNote as any).mockResolvedValueOnce(note);
    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    const childTextarea = await screen.findByPlaceholderText(/type something/i);

    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true });
    Object.assign(pasteEvent, {
      clipboardData: {
        getData: (type: string) => (type === 'text/plain' ? 'Name\tScore\nAli\t10' : ''),
      },
    });
    childTextarea.dispatchEvent(pasteEvent);

    expect(ApiClient.deleteBlock).not.toHaveBeenCalled();
    expect(ApiClient.addBlock).not.toHaveBeenCalledWith('n-toggle-paste', 'table', expect.anything(), expect.anything());
    expect(screen.getByDisplayValue('Section')).toBeInTheDocument();
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Ali')).toBeInTheDocument();
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd apps/web && npm test -- tests/ToggleBlock.test.tsx tests/BlockEditorModal.test.tsx -t "pastes"`
Expected: FAIL (`ApiClient.deleteBlock` is called on `'b-toggle'` in `BlockEditorModal.test.tsx` and `mockOnChange` is not called in `ToggleBlock.test.tsx`).

- [ ] **Step 3: Implement nested table paste in `NestedBlockList` and guard `BlockEditorModal.handleCanvasPaste`**

In `apps/web/src/components/editor/blocks/NestedBlockList.tsx`:
- Import `parseClipboardTableData` from `'../utils/clipboardTableParser'`.
- Add `handleContainerPaste = (e: React.ClipboardEvent)` on the `NestedBlockList` root `<div>`:
  - Ignore if `target.closest('table')` or `target.closest('input')`.
  - Check `textarea = target.closest('textarea') as HTMLTextAreaElement | null`; if `textarea && textarea.value.trim().length > 0`, return (normal text paste).
  - Parse `parseClipboardTableData(textPlain, textHtml)`. If `tableData?.isTable`:
    - Call `e.preventDefault()` and `e.stopPropagation()`.
    - Construct `newTableBlock: NestedBlock` with `id: generateBlockId()`, `type: 'table'`, `content: { columns: tableData.columns, rows: tableData.rows, hasHeaderRow: true, hasHeaderColumn: false, fitToWidth: false }`.
    - If `textarea` belongs to a direct child row (`textarea.closest('[data-nested-block-id]')?.getAttribute('data-nested-block-id')` matches an item in `blocks`), replace that child block with `newTableBlock` (preserving its `id` or using a fresh id); otherwise append `newTableBlock` to `blocks` and call `onChange`.

In `apps/web/src/components/editor/BlockEditorModal.tsx`:
- In `handleCanvasPaste` (lines 1754–1786): before calling `textarea.closest('[data-block-id]')`, check `if (textarea?.closest('[data-nested-block-id]')) return;` as defense-in-depth so an outer top-level block is never deleted when pasting inside a nested block.

- [ ] **Step 4: Run paste tests to verify they pass**

Run: `cd apps/web && npm test -- tests/ToggleBlock.test.tsx tests/BlockEditorModal.test.tsx tests/TablePasteIntegration.test.tsx`
Expected: PASS.

---

### Task 3: Tighten Table & Block Spacing and Unify the Hover-to-Add-Block Strip in Normal Note View

**Files:**
- Modify: `apps/web/src/components/editor/blocks/TableBlock.tsx`
- Modify: `apps/web/src/components/editor/blocks/NestedBlockList.tsx`
- Modify: `apps/web/src/components/editor/blocks/ImageBlock.tsx`
- Modify: `apps/web/src/components/editor/BlockEditorModal.tsx`
- Test: `apps/web/tests/TableBlock.test.tsx`
- Test: `apps/web/tests/BlockEditorModal.test.tsx`

**Interfaces:**
- Produces: `data-testid="top-level-add-block-hover"` click strip in `BlockEditorModal` matching `NestedBlockList`'s `nested-empty-click-area` classes (`min-h-[28px] w-full cursor-text rounded transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.02]`); trimmed table/block spacing classes.

- [ ] **Step 1: Write failing tests for tightened table spacing and unified top-level add-block hover strip**

Add test in `apps/web/tests/TableBlock.test.tsx`:

```tsx
  it('uses compact bottom spacing without large pb-6 whitespace under the table', () => {
    const { container } = render(
      <TableBlock content={{ columns: ['A', 'B'], rows: [['1', '2']] }} onChange={() => {}} />
    );
    expect(container.querySelector('.pb-6')).toBeNull();
  });
```

Add test in `apps/web/tests/BlockEditorModal.test.tsx`:

```tsx
  it('renders unified hover-to-add-block strip below the last block and adds a text block on click', async () => {
    const note: NoteDto = {
      id: 'n-hover-add',
      title: 'Hover Add',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        { id: 'b1', noteId: 'n-hover-add', type: 'text', content: { text: 'Last block', level: 'paragraph' }, position: 0, createdAt: '', updatedAt: '' },
      ],
    };
    (ApiClient.getNote as any).mockResolvedValueOnce(note);
    (ApiClient.addBlock as any).mockResolvedValueOnce({
      id: 'b2',
      noteId: 'n-hover-add',
      type: 'text',
      contentJson: JSON.stringify({ text: '', level: 'paragraph' }),
      position: 1,
      createdAt: '',
      updatedAt: '',
    });

    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    await screen.findByDisplayValue('Last block');

    const hoverStrip = screen.getByTestId('top-level-add-block-hover');
    expect(hoverStrip).toHaveClass('min-h-[28px]', 'rounded', 'transition-colors');
    fireEvent.click(hoverStrip);

    await waitFor(() => {
      expect(ApiClient.addBlock).toHaveBeenCalledWith(
        'n-hover-add',
        'text',
        JSON.stringify({ text: '', level: 'paragraph' }),
        1
      );
    });
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd apps/web && npm test -- tests/TableBlock.test.tsx tests/BlockEditorModal.test.tsx -t "compact bottom spacing|unified hover-to-add-block"`
Expected: FAIL (`container.querySelector('.pb-6')` is non-null; `top-level-add-block-hover` is not found).

- [ ] **Step 3: Tighten spacing and add unified hover strip**

- In `apps/web/src/components/editor/blocks/TableBlock.tsx`:
  - Change outer wrapper `my-2` (line 1167) to `my-0.5`.
  - Change inner wrapper `pt-4 pl-4 pr-6 pb-6` (line 1176) to `pt-3 pl-4 pr-5 pb-1.5`.
- In `apps/web/src/components/editor/blocks/ImageBlock.tsx`:
  - Change `my-2` (lines 103 and 186) to `my-0.5`.
- In `apps/web/src/components/editor/blocks/NestedBlockList.tsx`:
  - Change `space-y-2` (line 319) to `space-y-1.5`.
- In `apps/web/src/components/editor/BlockEditorModal.tsx`:
  - Change note content column `pt-8 pb-6` (line 1925) to `pt-6 pb-4`.
  - Change block list container `space-y-3` (line 1935) to `space-y-1.5` and `block-wrapper` `p-1` (line 1996) to `py-0.5 px-1`.
  - Directly after `{blocks.map(...)}` inside the block list container (or right above `block-canvas-area` when `!loading && blocks.length > 0`), render:
    ```tsx
    <div
      data-testid="top-level-add-block-hover"
      onClick={handleCanvasClick}
      className="relative min-h-[28px] w-full cursor-text rounded transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
    />
    ```
  - Tighten `block-canvas-area` from `min-h-[80px] cursor-text pb-8 pt-3` to `min-h-[56px] cursor-text pb-4 pt-1`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd apps/web && npm test -- tests/TableBlock.test.tsx tests/BlockEditorModal.test.tsx`
Expected: PASS.

---

### Task 4: Move `EditorToolbar` into `BacklinksPanel` Header Row and Fix Save-Status Width Shake

**Files:**
- Modify: `apps/web/src/components/editor/EditorToolbar.tsx`
- Modify: `apps/web/src/components/editor/BacklinksPanel.tsx`
- Modify: `apps/web/src/components/editor/BlockEditorModal.tsx`
- Test: `apps/web/tests/BacklinksPanel.test.tsx`
- Test: `apps/web/tests/BlockEditorModal.test.tsx`

**Interfaces:**
- Produces: `BacklinksPanelProps.rightContent?: React.ReactNode`; fixed-width `data-testid="save-status-indicator"` in `EditorToolbar`.

- [ ] **Step 1: Write failing tests for fixed-width save status and integrated backlinks toolbar row**

Add test in `apps/web/tests/BacklinksPanel.test.tsx`:

```tsx
    it('renders optional rightContent inline on the backlinks header row', async () => {
      vi.mocked(ApiClient.getBacklinks).mockResolvedValueOnce([]);
      render(
        <BacklinksPanel
          noteId="target-1"
          onOpenNote={mockOnOpenNote}
          rightContent={<div data-testid="inline-toolbar-slot">Toolbar</div>}
        />
      );
      const toggle = screen.getByTestId('backlinks-toggle');
      const slot = screen.getByTestId('inline-toolbar-slot');
      expect(toggle.parentElement).toContainElement(slot);
    });
```

Add test in `apps/web/tests/BlockEditorModal.test.tsx`:

```tsx
  it('renders EditorToolbar inside the BacklinksPanel row with a fixed-width save status badge', async () => {
    const note: NoteDto = {
      id: 'n-toolbar-row',
      title: 'Toolbar Row',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [{ id: 'b1', noteId: 'n-toolbar-row', type: 'text', content: { text: 'Hi', level: 'paragraph' }, position: 0, createdAt: '', updatedAt: '' }],
    };
    (ApiClient.getNote as any).mockResolvedValueOnce(note);
    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    await screen.findByDisplayValue('Hi');

    const backlinksToggle = screen.getByTestId('backlinks-toggle');
    const saveStatus = screen.getByTestId('save-status-indicator');
    expect(backlinksToggle.parentElement).toContainElement(saveStatus);
    expect(saveStatus).toHaveClass('w-[72px]', 'shrink-0', 'whitespace-nowrap');
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd apps/web && npm test -- tests/BacklinksPanel.test.tsx tests/BlockEditorModal.test.tsx -t "rightContent|fixed-width save status"`
Expected: FAIL (`inline-toolbar-slot` and `save-status-indicator` are not found).

- [ ] **Step 3: Implement fixed-width save status in `EditorToolbar` and `rightContent` slot in `BacklinksPanel`**

In `apps/web/src/components/editor/EditorToolbar.tsx`:
- Update the save-status container (line 74) to:
  ```tsx
  <div
    data-testid="save-status-indicator"
    className="flex items-center justify-center gap-1 w-[72px] shrink-0 whitespace-nowrap text-stone-400 dark:text-stone-500"
    aria-live="polite"
  >
  ```
- Keep `Saving...`, `Saved`, and `Ready` labels intact so existing assertions continue matching.

In `apps/web/src/components/editor/BacklinksPanel.tsx`:
- Add `rightContent?: React.ReactNode;` to `BacklinksPanelProps`.
- Wrap `backlinks-toggle` and `rightContent` in a single flex header row:
  ```tsx
  <div className="flex flex-wrap items-center justify-between gap-2">
    <button ... data-testid="backlinks-toggle" ...>...</button>
    {rightContent}
  </div>
  ```

In `apps/web/src/components/editor/BlockEditorModal.tsx`:
- Remove the standalone `<div className="flex justify-center py-4"><EditorToolbar ... /></div>` block (lines 2243–2250).
- Pass `rightContent={<EditorToolbar onAddBlock={handleAddBlock} isSaving={isSaving} lastSaved={lastSaved} />}` into `<BacklinksPanel ... />`.

- [ ] **Step 4: Run full web test suite and build check**

Run: `cd apps/web && npm test && npm run build`
Expected: All Vitest test suites PASS and `tsc && vite build` exits 0 with no TypeScript errors.
