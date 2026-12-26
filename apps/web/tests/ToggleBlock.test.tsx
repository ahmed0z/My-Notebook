import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ToggleBlock } from '../src/components/editor/blocks/ToggleBlock';
import { SlashCommandMenu } from '../src/components/editor/SlashCommandMenu';
import { EditorToolbar } from '../src/components/editor/EditorToolbar';
import { ToggleBlockContent } from '@notebook/shared';
import { setActiveDrag, getActiveDrag, clearActiveDrag } from '../src/components/editor/utils/dragState';
import {
  readPlainEditableText,
  setEditableSelectionOffsets,
} from '../src/components/editor/formatting/formattingContext';

vi.mock('../src/api/client', () => ({
  ApiClient: {
    uploadImage: vi.fn(),
  },
}));

describe('ToggleBlock (Web)', () => {
  const mockOnChange = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('renders toggle title input and chevron button; clicking chevron toggles isOpen and calls onChange', () => {
    const content: ToggleBlockContent = {
      title: 'Section One',
      isOpen: false,
      children: [],
    };

    render(<ToggleBlock content={content} onChange={mockOnChange} noteId="note-1" />);

    const titleInput = screen.getByDisplayValue('Section One');
    expect(titleInput).toBeInTheDocument();

    const chevronBtn = screen.getByRole('button', { name: /expand toggle/i });
    expect(chevronBtn).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(chevronBtn);

    expect(mockOnChange).toHaveBeenCalledTimes(1);
    expect(mockOnChange).toHaveBeenCalledWith({
      title: 'Section One',
      isOpen: true,
      children: [],
    });
  });

  it('updates title and calls onChange', () => {
    const content: ToggleBlockContent = {
      title: 'Old Title',
      isOpen: false,
      children: [],
    };

    render(<ToggleBlock content={content} onChange={mockOnChange} noteId="note-1" />);

    const titleInput = screen.getByDisplayValue('Old Title');
    fireEvent.change(titleInput, { target: { value: 'New Title' } });

    expect(mockOnChange).toHaveBeenCalledWith({
      title: 'New Title',
      isOpen: false,
      children: [],
    });
  });

  it('does not render children when isOpen is false', () => {
    const content: ToggleBlockContent = {
      title: 'Collapsed',
      isOpen: false,
      children: [
        { id: 'c1', type: 'text', content: { text: 'Hidden text', level: 'paragraph' } },
      ],
    };

    render(<ToggleBlock content={content} onChange={mockOnChange} noteId="note-1" />);

    expect(screen.queryByText('Hidden text')).not.toBeInTheDocument();
  });

  it('when isOpen is true, renders nested text, table, checklist, image, and nested toggle blocks', () => {
    const content: ToggleBlockContent = {
      title: 'Parent Toggle',
      isOpen: true,
      children: [
        { id: 'c-text', type: 'text', content: { text: 'Nested paragraph', level: 'paragraph' } },
        {
          id: 'c-check',
          type: 'checklist',
          content: { items: [{ id: 'i1', text: 'Nested task', checked: false }] },
        },
        {
          id: 'c-table',
          type: 'table',
          content: { columns: ['Col A', 'Col B'], rows: [['Cell 1', 'Cell 2']] },
        },
        {
          id: 'c-img',
          type: 'image',
          content: { url: 'https://example.com/pic.png', caption: 'Nested image' },
        },
        {
          id: 'c-toggle',
          type: 'toggle',
          content: {
            title: 'Inner Toggle',
            isOpen: true,
            children: [
              { id: 'c-inner-text', type: 'text', content: { text: 'Deep text', level: 'paragraph' } },
            ],
          },
        },
      ],
    };

    render(<ToggleBlock content={content} onChange={mockOnChange} noteId="note-1" />);

    expect(screen.getByText('Nested paragraph')).toBeInTheDocument();
    expect(screen.getByText('Nested task')).toBeInTheDocument();
    expect(screen.getByText('Col A')).toBeInTheDocument();
    expect(screen.getByText('Cell 1')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAttribute('src', 'https://example.com/pic.png');
    expect(screen.getByDisplayValue('Inner Toggle')).toBeInTheDocument();
    expect(screen.getByText('Deep text')).toBeInTheDocument();
  });

  it('renders nested-empty-click-area (no + Add block button) and clicking it appends and focuses a text block for typing and slash commands', () => {
    const StatefulToggle: React.FC = () => {
      const [state, setState] = React.useState<ToggleBlockContent>({
        title: 'Add Test',
        isOpen: true,
        children: [],
      });
      return (
        <ToggleBlock
          content={state}
          onChange={(next) => {
            setState(next);
            mockOnChange(next);
          }}
          noteId="note-1"
        />
      );
    };

    render(<StatefulToggle />);

    expect(screen.queryByRole('button', { name: /add block/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Text block content')).not.toBeInTheDocument();

    const emptyClickArea = screen.getByTestId('nested-empty-click-area');
    fireEvent.click(emptyClickArea);

    expect(mockOnChange).toHaveBeenCalledTimes(1);
    const textCall = mockOnChange.mock.calls[0][0] as ToggleBlockContent;
    expect(textCall.children).toHaveLength(1);
    expect(textCall.children[0].type).toBe('text');
    expect(typeof textCall.children[0].id).toBe('string');
    expect(textCall.children[0].id.length).toBeGreaterThan(0);
    expect(textCall.children[0].content).toEqual({ text: '', level: 'paragraph' });

    const editable = screen.getByLabelText('Text block content') as HTMLDivElement;
    expect(document.activeElement).toBe(editable);

    editable.textContent = 'Hello nested';
    setEditableSelectionOffsets(editable, 12, 12);
    fireEvent.input(editable);
    expect(readPlainEditableText(editable)).toBe('Hello nested');
    expect(document.activeElement).toBe(editable);

    // Slash command /table on newly added TextBlock
    mockOnChange.mockClear();
    editable.textContent = '/table';
    setEditableSelectionOffsets(editable, 6, 6);
    fireEvent.input(editable);
    expect(screen.queryByText('2 Columns')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Table'));

    expect(mockOnChange).toHaveBeenCalledTimes(2);
    const tableCall = mockOnChange.mock.calls[1][0] as ToggleBlockContent;
    expect(tableCall.children[0].type).toBe('table');
    expect(typeof tableCall.children[0].id).toBe('string');

    // Add another block and convert via /toggle
    mockOnChange.mockClear();
    fireEvent.click(screen.getByTestId('nested-empty-click-area'));
    const editable2 = screen.getByLabelText('Text block content') as HTMLDivElement;
    editable2.textContent = '/toggle';
    setEditableSelectionOffsets(editable2, 7, 7);
    fireEvent.input(editable2);
    fireEvent.click(screen.getByText('Toggle list'));

    const toggleCall = mockOnChange.mock.calls[mockOnChange.mock.calls.length - 1][0] as ToggleBlockContent;
    expect(toggleCall.children[1].type).toBe('toggle');
    expect(toggleCall.children[1].content).toEqual({
      title: '',
      isOpen: true,
      children: [],
    });
  });

  it('updates a child block and calls onChange', () => {
    const content: ToggleBlockContent = {
      title: 'Update Child',
      isOpen: true,
      children: [
        { id: 'c1', type: 'text', content: { text: 'Initial', level: 'paragraph' } },
      ],
    };

    render(<ToggleBlock content={content} onChange={mockOnChange} noteId="note-1" />);

    const childEditable = screen.getByText('Initial').closest('[role="textbox"]') as HTMLElement;
    childEditable.textContent = 'Updated';
    fireEvent.input(childEditable);

    expect(mockOnChange).toHaveBeenCalledWith({
      title: 'Update Child',
      isOpen: true,
      children: [
        { id: 'c1', type: 'text', content: { text: 'Updated', level: 'paragraph' } },
      ],
    });
  });

  it('does not render per-block Delete child block trash buttons in NestedBlockList', () => {
    const content: ToggleBlockContent = {
      title: 'No Trash Buttons',
      isOpen: true,
      children: [
        { id: 'c1', type: 'text', content: { text: 'First', level: 'paragraph' } },
        { id: 'c2', type: 'text', content: { text: 'Second', level: 'paragraph' } },
      ],
    };

    render(<ToggleBlock content={content} onChange={mockOnChange} noteId="note-1" />);

    expect(screen.queryByRole('button', { name: /delete child block/i })).not.toBeInTheDocument();
  });

  it('omits Toggle list from slash commands when depth reaches MAX_BLOCK_DEPTH (10)', () => {
    const content: ToggleBlockContent = {
      title: 'Deep Toggle',
      isOpen: true,
      children: [
        { id: 'c1', type: 'text', content: { text: '', level: 'paragraph' } },
      ],
    };

    render(<ToggleBlock content={content} onChange={mockOnChange} noteId="note-1" depth={10} />);

    const editable = screen.getByLabelText('Text block content') as HTMLDivElement;
    editable.textContent = '/';
    setEditableSelectionOffsets(editable, 1, 1);
    fireEvent.input(editable);
    expect(screen.getByText('Table')).toBeInTheDocument();
    expect(screen.queryByText('Toggle list')).not.toBeInTheDocument();
  });

  it('exposes toggle in SlashCommandMenu and EditorToolbar', () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    const { unmount } = render(<SlashCommandMenu filterText="toggle" onSelect={onSelect} onClose={onClose} />);

    const toggleOption = screen.getByText(/toggle list/i);
    expect(toggleOption).toBeInTheDocument();
    fireEvent.click(toggleOption);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ type: 'toggle' }));
    unmount();

    const onAddBlock = vi.fn();
    render(<EditorToolbar onAddBlock={onAddBlock} isSaving={false} lastSaved={null} />);

    const toolbarBtn = screen.getByRole('button', { name: /^toggle$/i });
    fireEvent.click(toolbarBtn);
    expect(onAddBlock).toHaveBeenCalledWith('toggle');
  });

  it('does not render move up/down arrow buttons in NestedBlockList and allows deleting via GripVertical popover', () => {
    const content: ToggleBlockContent = {
      title: 'No Arrow Buttons',
      isOpen: true,
      children: [
        { id: 'c1', type: 'text', content: { text: 'First', level: 'paragraph' } },
        { id: 'c2', type: 'text', content: { text: 'Second', level: 'paragraph' } },
        { id: 'c3', type: 'text', content: { text: 'Third', level: 'paragraph' } },
      ],
    };

    const { container } = render(
      <ToggleBlock content={content} onChange={mockOnChange} noteId="note-1" />
    );

    expect(screen.queryByRole('button', { name: /move child block up/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /move child block down/i })).not.toBeInTheDocument();

    // Clicking GripVertical opens block-options-menu with Delete block button
    const dragHandles = container.querySelectorAll('[data-drag-handle="true"]');
    fireEvent.click(dragHandles[1]);
    const menu = screen.getByTestId('block-options-menu');
    expect(within(menu).getByText('Turn Into')).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /duplicate/i })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /copy content/i })).toBeInTheDocument();
    const deleteBtn = within(menu).getByRole('button', { name: /delete/i });
    fireEvent.click(deleteBtn);

    expect(mockOnChange).toHaveBeenCalledWith({
      title: 'No Arrow Buttons',
      isOpen: true,
      children: [
        { id: 'c1', type: 'text', content: { text: 'First', level: 'paragraph' } },
        { id: 'c3', type: 'text', content: { text: 'Third', level: 'paragraph' } },
      ],
    });
  });

  it('reorders child blocks via downward drag-and-drop (0 -> 1 and 0 -> 2) at exact indicator position and handles dragEnd', () => {
    const content: ToggleBlockContent = {
      title: 'Drag Reorder',
      isOpen: true,
      children: [
        { id: 'c1', type: 'text', content: { text: 'First', level: 'paragraph' } },
        { id: 'c2', type: 'text', content: { text: 'Second', level: 'paragraph' } },
        { id: 'c3', type: 'text', content: { text: 'Third', level: 'paragraph' } },
      ],
    };

    const { container } = render(
      <ToggleBlock content={content} onChange={mockOnChange} noteId="note-1" />
    );

    const dragHandles = container.querySelectorAll('[data-drag-handle="true"]');
    expect(dragHandles).toHaveLength(3);

    const dataTransfer = {
      effectAllowed: '',
      setData: vi.fn(),
      getData: vi.fn().mockReturnValue(''),
    };

    // Drag item 0 onto item 1 -> [Second, First, Third]
    fireEvent.dragStart(dragHandles[0], { dataTransfer });
    const item1Row = dragHandles[1].parentElement!;
    fireEvent.dragOver(item1Row, { dataTransfer });
    fireEvent.drop(item1Row, { dataTransfer });

    expect(mockOnChange).toHaveBeenCalledWith({
      title: 'Drag Reorder',
      isOpen: true,
      children: [
        { id: 'c2', type: 'text', content: { text: 'Second', level: 'paragraph' } },
        { id: 'c1', type: 'text', content: { text: 'First', level: 'paragraph' } },
        { id: 'c3', type: 'text', content: { text: 'Third', level: 'paragraph' } },
      ],
    });

    // Drag item 0 onto item 2 -> [Second, Third, First]
    mockOnChange.mockClear();
    fireEvent.dragStart(dragHandles[0], { dataTransfer });
    const item2Row = dragHandles[2].parentElement!;
    fireEvent.dragOver(item2Row, { dataTransfer });
    fireEvent.drop(item2Row, { dataTransfer });

    expect(mockOnChange).toHaveBeenCalledWith({
      title: 'Drag Reorder',
      isOpen: true,
      children: [
        { id: 'c2', type: 'text', content: { text: 'Second', level: 'paragraph' } },
        { id: 'c3', type: 'text', content: { text: 'Third', level: 'paragraph' } },
        { id: 'c1', type: 'text', content: { text: 'First', level: 'paragraph' } },
      ],
    });

    // Cancelled drag clears draggedIdx on dragEnd so subsequent drop is a no-op
    mockOnChange.mockClear();
    fireEvent.dragStart(dragHandles[0], { dataTransfer });
    fireEvent.dragEnd(dragHandles[0], { dataTransfer });
    fireEvent.drop(item1Row, { dataTransfer });
    expect(mockOnChange).not.toHaveBeenCalled();
  });

  it('calls onDropExternalBlock when an external block is dropped onto a nested list', () => {
    const onDropExternalBlock = vi.fn();
    const content: ToggleBlockContent = {
      title: 'External Drop',
      isOpen: true,
      children: [
        { id: 'c1', type: 'text', content: { text: 'Existing', level: 'paragraph' } },
      ],
    };

    const { container } = render(
      <ToggleBlock
        content={content}
        onChange={mockOnChange}
        noteId="note-1"
        onDropExternalBlock={onDropExternalBlock}
      />
    );

    const dragHandle = container.querySelector('[data-drag-handle="true"]')!;
    const itemRow = dragHandle.parentElement!;

    const externalDataTransfer = {
      getData: vi.fn((key: string) =>
        key === 'application/x-notebook-block-id' ? 'ext-block-99' : ''
      ),
    };

    fireEvent.dragOver(itemRow, { dataTransfer: externalDataTransfer });
    fireEvent.drop(itemRow, { dataTransfer: externalDataTransfer });

    expect(onDropExternalBlock).toHaveBeenCalledWith('ext-block-99', 0);
  });

  it('supports slash commands inside nested text blocks to convert to table or toggle and hides /columns', () => {
    const content: ToggleBlockContent = {
      title: 'Slash Parent',
      isOpen: true,
      children: [
        { id: 'c-text', type: 'text', content: { text: '', level: 'paragraph' } },
      ],
    };

    const { rerender } = render(
      <ToggleBlock content={content} onChange={mockOnChange} noteId="note-1" />
    );

    const editable = screen.getByLabelText('Text block content') as HTMLDivElement;
    editable.textContent = '/';
    setEditableSelectionOffsets(editable, 1, 1);
    fireEvent.input(editable);

    // /columns must be hidden in nested context
    expect(screen.queryByText('2 Columns')).not.toBeInTheDocument();
    expect(screen.getByText('Table')).toBeInTheDocument();
    expect(screen.getByText('Toggle list')).toBeInTheDocument();

    mockOnChange.mockClear();
    // Select Table -> replaces nested text block with a default table block
    fireEvent.click(screen.getByText('Table'));
    expect(mockOnChange).toHaveBeenCalledTimes(1);
    const tableUpdate = mockOnChange.mock.calls[0][0] as ToggleBlockContent;
    expect(tableUpdate.children).toHaveLength(1);
    expect(tableUpdate.children[0].type).toBe('table');

    // Re-render with fresh text block and convert to Toggle list
    rerender(
      <ToggleBlock
        content={{
          title: 'Slash Parent',
          isOpen: true,
          children: [{ id: 'c-text-2', type: 'text', content: { text: '', level: 'paragraph' } }],
        }}
        onChange={mockOnChange}
        noteId="note-1"
      />
    );

    const editable2 = screen.getByLabelText('Text block content') as HTMLDivElement;
    editable2.textContent = '/toggle';
    setEditableSelectionOffsets(editable2, 7, 7);
    fireEvent.input(editable2);
    mockOnChange.mockClear();
    fireEvent.click(screen.getByText('Toggle list'));

    expect(mockOnChange).toHaveBeenCalledTimes(1);
    const toggleUpdate = mockOnChange.mock.calls[0][0] as ToggleBlockContent;
    expect(toggleUpdate.children).toHaveLength(1);
    expect(toggleUpdate.children[0].type).toBe('toggle');
  });

  it('preserves focus and cursor when typing multiple characters in a newly added nested TextBlock', () => {
    const StatefulToggle: React.FC = () => {
      const [state, setState] = React.useState<ToggleBlockContent>({
        title: 'Typing Test',
        isOpen: true,
        children: [],
      });
      return <ToggleBlock content={state} onChange={setState} noteId="note-1" />;
    };

    render(<StatefulToggle />);

    fireEvent.click(screen.getByTestId('nested-empty-click-area'));

    const editablesAfterClick = screen.getAllByLabelText('Text block content') as HTMLDivElement[];
    expect(editablesAfterClick).toHaveLength(1);
    expect(document.activeElement).toBe(editablesAfterClick[0]);

    editablesAfterClick[0].textContent = 'a';
    setEditableSelectionOffsets(editablesAfterClick[0], 1, 1);
    fireEvent.input(editablesAfterClick[0]);

    const editablesAfterFirst = screen.getAllByLabelText('Text block content') as HTMLDivElement[];
    expect(editablesAfterFirst).toHaveLength(1);
    expect(readPlainEditableText(editablesAfterFirst[0])).toBe('a');
    expect(document.activeElement).toBe(editablesAfterFirst[0]);

    (document.activeElement as HTMLElement).textContent = 'ab';
    setEditableSelectionOffsets(document.activeElement as HTMLElement, 2, 2);
    fireEvent.input(document.activeElement!);

    const editablesAfterSecond = screen.getAllByLabelText('Text block content') as HTMLDivElement[];
    expect(editablesAfterSecond).toHaveLength(1);
    expect(readPlainEditableText(editablesAfterSecond[0])).toBe('ab');
    expect(document.activeElement).toBe(editablesAfterSecond[0]);
  });

  it('shows nested-drag-indicator-line when dragging over a child item and toggle-drop-indicator when dragging over ToggleBlock', () => {
    const onDropExternalBlock = vi.fn();
    const content: ToggleBlockContent = {
      title: 'Drag Indicators',
      isOpen: true,
      children: [
        { id: 'c1', type: 'text', content: { text: 'First', level: 'paragraph' } },
        { id: 'c2', type: 'text', content: { text: 'Second', level: 'paragraph' } },
      ],
    };

    const { container } = render(
      <ToggleBlock
        content={content}
        onChange={mockOnChange}
        noteId="note-1"
        onDropExternalBlock={onDropExternalBlock}
      />
    );

    const dragHandles = container.querySelectorAll('[data-drag-handle="true"]');
    const item1Row = dragHandles[1].parentElement!;
    const dataTransfer = {
      effectAllowed: '',
      setData: vi.fn(),
      getData: vi.fn((key: string) =>
        key === 'application/x-notebook-block-id' ? 'ext-1' : ''
      ),
      types: ['application/x-notebook-block-id'],
    };

    // Dragging over child item shows nested-drag-indicator-line and does NOT trigger ToggleBlock's toggle-drop-indicator
    expect(screen.queryByTestId('nested-drag-indicator-line')).not.toBeInTheDocument();
    expect(screen.queryByTestId('toggle-drop-indicator')).not.toBeInTheDocument();
    fireEvent.dragOver(item1Row, { dataTransfer });
    expect(screen.getByTestId('nested-drag-indicator-line')).toBeInTheDocument();
    expect(screen.queryByTestId('toggle-drop-indicator')).not.toBeInTheDocument();

    // Dragging over NestedBlockList outer container also does NOT trigger ToggleBlock's toggle-drop-indicator
    const nestedListContainer = item1Row.parentElement!;
    fireEvent.dragOver(nestedListContainer, { dataTransfer });
    expect(screen.queryByTestId('toggle-drop-indicator')).not.toBeInTheDocument();

    fireEvent.drop(item1Row, { dataTransfer });
    expect(screen.queryByTestId('nested-drag-indicator-line')).not.toBeInTheDocument();

    // Dragging over ToggleBlock header shows toggle-drop-indicator
    const header = screen.getByTestId('toggle-block-header');
    expect(screen.queryByTestId('toggle-drop-indicator')).not.toBeInTheDocument();
    fireEvent.dragOver(header, { dataTransfer });
    expect(screen.getByTestId('toggle-drop-indicator')).toBeInTheDocument();

    fireEvent.drop(header, { dataTransfer });
    expect(screen.queryByTestId('toggle-drop-indicator')).not.toBeInTheDocument();
    expect(onDropExternalBlock).toHaveBeenCalledWith('ext-1', 2);
  });

  it('opens full block-options-menu on GripVertical click in NestedBlockList and supports Duplicate and Turn Into', () => {
    const content: ToggleBlockContent = {
      title: 'Menu Actions',
      isOpen: true,
      children: [
        { id: 'c1', type: 'text', content: { text: 'Hello nested', level: 'paragraph' } },
        { id: 'c2', type: 'text', content: { text: 'Second item', level: 'paragraph' } },
      ],
    };

    const { container } = render(
      <ToggleBlock content={content} onChange={mockOnChange} noteId="note-1" />
    );

    const dragHandles = container.querySelectorAll('[data-drag-handle="true"]');
    fireEvent.click(dragHandles[0]);

    const menu = screen.getByTestId('block-options-menu');
    expect(within(menu).getByText('Turn Into')).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /^text$/i })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /heading 1/i })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /heading 2/i })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /heading 3/i })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /to-do list/i })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /^table$/i })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /image/i })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /^toggle$/i })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /duplicate/i })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /copy content/i })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /delete block/i })).toBeInTheDocument();

    // Duplicate first child
    fireEvent.click(within(menu).getByRole('button', { name: /duplicate/i }));
    expect(mockOnChange).toHaveBeenCalledTimes(1);
    const dupUpdate = mockOnChange.mock.calls[0][0] as ToggleBlockContent;
    expect(dupUpdate.children).toHaveLength(3);
    expect(dupUpdate.children[0].id).toBe('c1');
    expect(dupUpdate.children[1].id).not.toBe('c1');
    expect(dupUpdate.children[1].type).toBe('text');
    expect(dupUpdate.children[1].content).toEqual({ text: 'Hello nested', level: 'paragraph' });
    expect(dupUpdate.children[2].id).toBe('c2');

    // Turn Into To-Do list on first child
    mockOnChange.mockClear();
    fireEvent.click(dragHandles[0]);
    const menu2 = screen.getByTestId('block-options-menu');
    fireEvent.click(within(menu2).getByRole('button', { name: /to-do list/i }));
    expect(mockOnChange).toHaveBeenCalledTimes(1);
    const turnIntoUpdate = mockOnChange.mock.calls[0][0] as ToggleBlockContent;
    expect(turnIntoUpdate.children[0].type).toBe('checklist');
    expect((turnIntoUpdate.children[0].content as any).items[0].text).toBe('Hello nested');
  });

  it('highlights empty nested drop area on dragOver and resets nested-drag-indicator-line on window dragend', () => {
    const onDropExternalBlock = vi.fn();
    const content: ToggleBlockContent = {
      title: 'Empty Drag Target',
      isOpen: true,
      children: [],
    };

    render(
      <ToggleBlock
        content={content}
        onChange={mockOnChange}
        noteId="note-1"
        onDropExternalBlock={onDropExternalBlock}
      />
    );

    const emptyArea = screen.getByTestId('nested-empty-click-area');
    const nestedListContainer = emptyArea.parentElement!;

    expect(emptyArea.className).not.toContain('border-[var(--accent)]');

    const dataTransfer = {
      effectAllowed: '',
      setData: vi.fn(),
      getData: vi.fn((key: string) =>
        key === 'application/x-notebook-block-id' ? 'ext-1' : ''
      ),
      types: ['application/x-notebook-block-id'],
    };

    fireEvent.dragOver(nestedListContainer, { dataTransfer });
    expect(screen.getByTestId('nested-drag-indicator-line')).toBeInTheDocument();
    expect(emptyArea.className).toContain('border-dashed');
    expect(emptyArea.className).toContain('border-[var(--accent)]');

    // Window dragend resets nested-drag-indicator-line and empty-area highlight
    fireEvent(window, new Event('dragend'));
    expect(screen.queryByTestId('nested-drag-indicator-line')).not.toBeInTheDocument();
    expect(emptyArea.className).not.toContain('border-[var(--accent)]');
  });

  it('does not render nested-drag-indicator-line on self-hover or last-item end-zone hover', () => {
    const content: ToggleBlockContent = {
      title: 'Self Hover Guard',
      isOpen: true,
      children: [
        { id: 'c1', type: 'text', content: { text: 'First', level: 'paragraph' } },
        { id: 'c2', type: 'text', content: { text: 'Second', level: 'paragraph' } },
      ],
    };

    const { container } = render(
      <ToggleBlock content={content} onChange={mockOnChange} noteId="note-1" />
    );

    const dragHandles = container.querySelectorAll('[data-drag-handle="true"]');
    const item0Row = dragHandles[0].parentElement!;
    const item1Row = dragHandles[1].parentElement!;
    const nestedListContainer = item0Row.parentElement!;

    const dataTransfer = {
      effectAllowed: '',
      setData: vi.fn(),
      getData: vi.fn().mockReturnValue(''),
    };

    // Drag item 0 and hover over item 0 (self-hover) -> no indicator
    fireEvent.dragStart(dragHandles[0], { dataTransfer });
    fireEvent.dragOver(item0Row, { dataTransfer });
    expect(screen.queryByTestId('nested-drag-indicator-line')).not.toBeInTheDocument();

    // Hovering over item 1 shows indicator
    fireEvent.dragOver(item1Row, { dataTransfer });
    expect(screen.getByTestId('nested-drag-indicator-line')).toBeInTheDocument();
    fireEvent.dragEnd(dragHandles[0], { dataTransfer });

    // Drag last item (index 1) and hover over end drop zone (container) -> no indicator
    fireEvent.dragStart(dragHandles[1], { dataTransfer });
    fireEvent.dragOver(nestedListContainer, { dataTransfer });
    expect(screen.queryByTestId('nested-drag-indicator-line')).not.toBeInTheDocument();
  });

  it('blocks self-drop and child-into-own-toggle highlighting during dragover', () => {
    const onDropExternalBlock = vi.fn();
    const onDropNestedExternalBlock = vi.fn();
    const content: ToggleBlockContent = {
      title: 'Parent Toggle',
      isOpen: true,
      children: [
        { id: 'c1', type: 'text', content: { text: 'Child 1', level: 'paragraph' } },
      ],
    };

    const { container } = render(
      <ToggleBlock
        content={content}
        onChange={mockOnChange}
        noteId="note-1"
        blockId="toggle-self"
        onDropExternalBlock={onDropExternalBlock}
        onDropNestedExternalBlock={onDropNestedExternalBlock}
      />
    );

    const header = screen.getByTestId('toggle-block-header');
    const childHandle = container.querySelector('[data-drag-handle="true"]')!;
    const emptyTransfer = {
      effectAllowed: 'move',
      setData: vi.fn(),
      getData: vi.fn().mockReturnValue(''),
      types: [],
    };

    // Dragging child c1 over its own parent Toggle header must NOT highlight "Drop inside"
    fireEvent.dragStart(childHandle, { dataTransfer: emptyTransfer });
    fireEvent.dragOver(header, { dataTransfer: emptyTransfer });
    expect(screen.queryByTestId('toggle-drop-indicator')).not.toBeInTheDocument();
    fireEvent.dragEnd(childHandle, { dataTransfer: emptyTransfer });

    // Dragging toggle-self onto its own header must NOT highlight "Drop inside"
    const selfTransfer = {
      getData: vi.fn((key: string) =>
        key === 'application/x-notebook-block-id' ? 'toggle-self' : ''
      ),
      types: ['application/x-notebook-block-id'],
    };
    fireEvent.dragOver(header, { dataTransfer: selfTransfer });
    expect(screen.queryByTestId('toggle-drop-indicator')).not.toBeInTheDocument();
  });

  it('computes midpoint placement and avoids jumping to bottom when hovering gaps in NestedBlockList', () => {
    const content: ToggleBlockContent = {
      title: 'Gap Test',
      isOpen: true,
      children: [
        { id: 'c1', type: 'text', content: { text: 'First', level: 'paragraph' } },
        { id: 'c2', type: 'text', content: { text: 'Second', level: 'paragraph' } },
        { id: 'c3', type: 'text', content: { text: 'Third', level: 'paragraph' } },
      ],
    };

    const { container } = render(
      <ToggleBlock content={content} onChange={mockOnChange} noteId="note-1" />
    );

    const rows = container.querySelectorAll('[data-nested-row="true"]');
    const handles = container.querySelectorAll('[data-drag-handle="true"]');
    const listContainer = rows[0].parentElement!;

    vi.spyOn(rows[0], 'getBoundingClientRect').mockReturnValue({ top: 100, height: 40, bottom: 140, left: 0, right: 300, width: 300, x: 0, y: 100, toJSON: () => {} });
    vi.spyOn(rows[1], 'getBoundingClientRect').mockReturnValue({ top: 148, height: 40, bottom: 188, left: 0, right: 300, width: 300, x: 0, y: 148, toJSON: () => {} });
    vi.spyOn(rows[2], 'getBoundingClientRect').mockReturnValue({ top: 196, height: 40, bottom: 236, left: 0, right: 300, width: 300, x: 0, y: 196, toJSON: () => {} });

    const dataTransfer = { effectAllowed: 'move', setData: vi.fn(), getData: vi.fn().mockReturnValue('') };
    fireEvent.dragStart(handles[0], { dataTransfer });

    const dispatchDrag = (target: Element, type: 'dragover' | 'drop', clientY: number) => {
      const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientY });
      Object.defineProperty(ev, 'dataTransfer', { value: dataTransfer });
      fireEvent(target, ev);
    };

    // Hover in gap between row 1 and row 2 (clientY = 192) -> indicator before row 2 (not at bottom)
    dispatchDrag(listContainer, 'dragover', 192);
    const indicator = screen.getByTestId('nested-drag-indicator-line');
    expect(rows[2].contains(indicator)).toBe(true);
    expect(indicator).toHaveClass('-top-1');

    // Drop on upper half of row 2 (clientY = 205) -> moves c1 before c3 -> [c2, c1, c3]
    dispatchDrag(rows[2], 'drop', 205);
    expect(mockOnChange).toHaveBeenCalledWith({
      title: 'Gap Test',
      isOpen: true,
      children: [
        { id: 'c2', type: 'text', content: { text: 'Second', level: 'paragraph' } },
        { id: 'c1', type: 'text', content: { text: 'First', level: 'paragraph' } },
        { id: 'c3', type: 'text', content: { text: 'Third', level: 'paragraph' } },
      ],
    });
  });

  it('resets stale draggedIdx on cross-container drop so subsequent drop into source list works cleanly', () => {
    const onSourceChange = vi.fn();
    const onTargetChange = vi.fn();
    const onDropExternalSource = vi.fn();
    const onDropNestedTarget = vi.fn();

    const sourceContent: ToggleBlockContent = {
      title: 'Source Toggle',
      isOpen: true,
      children: [
        { id: 's1', type: 'text', content: { text: 'Source 1', level: 'paragraph' } },
        { id: 's2', type: 'text', content: { text: 'Source 2', level: 'paragraph' } },
      ],
    };
    const targetContent: ToggleBlockContent = {
      title: 'Target Toggle',
      isOpen: true,
      children: [
        { id: 't1', type: 'text', content: { text: 'Target 1', level: 'paragraph' } },
      ],
    };

    const { container } = render(
      <div>
        <ToggleBlock
          content={sourceContent}
          onChange={onSourceChange}
          noteId="note-1"
          blockId="toggle-src"
          onDropExternalBlock={onDropExternalSource}
        />
        <ToggleBlock
          content={targetContent}
          onChange={onTargetChange}
          noteId="note-1"
          blockId="toggle-dst"
          onDropNestedExternalBlock={onDropNestedTarget}
        />
      </div>
    );

    const handles = container.querySelectorAll('[data-drag-handle="true"]');
    const sourceRow0 = handles[0].parentElement!;
    const targetRow0 = handles[2].parentElement!;
    const emptyTransfer = {
      effectAllowed: 'move',
      setData: vi.fn(),
      getData: vi.fn().mockReturnValue(''),
      types: [],
    };

    // Drag s1 out of source list and drop into target list WITHOUT firing dragEnd on source handle
    fireEvent.dragStart(handles[0], { dataTransfer: emptyTransfer });
    fireEvent.dragOver(targetRow0, { dataTransfer: emptyTransfer });
    fireEvent.drop(targetRow0, { dataTransfer: emptyTransfer });

    expect(onDropNestedTarget).toHaveBeenCalledWith(
      { id: 's1', type: 'text', content: { text: 'Source 1', level: 'paragraph' } },
      0
    );

    // Subsequent external drop onto source row 0 must invoke onDropExternalSource (not stale local reorder)
    const externalTransfer = {
      effectAllowed: 'move',
      setData: vi.fn(),
      getData: vi.fn((key: string) =>
        key === 'application/x-notebook-block-id' ? 'ext-top-block' : ''
      ),
      types: ['application/x-notebook-block-id'],
    };
    fireEvent.dragOver(sourceRow0, { dataTransfer: externalTransfer });
    fireEvent.drop(sourceRow0, { dataTransfer: externalTransfer });

    expect(onDropExternalSource).toHaveBeenCalledWith('ext-top-block', 0);
    expect(onSourceChange).not.toHaveBeenCalled();
  });

  it('does not swallow ColumnsBlock drops on ToggleBlock header so event bubbles cleanly', () => {
    const parentDropSpy = vi.fn();
    const onDropExternalBlock = vi.fn();
    const content: ToggleBlockContent = {
      title: 'Target Toggle',
      isOpen: false,
      children: [],
    };

    render(
      <div onDrop={parentDropSpy} onDragOver={(e) => e.preventDefault()}>
        <ToggleBlock
          content={content}
          onChange={mockOnChange}
          noteId="note-1"
          blockId="toggle-1"
          onDropExternalBlock={onDropExternalBlock}
        />
      </div>
    );

    setActiveDrag({ kind: 'top-level', blockId: 'col-1', blockType: 'columns', index: 0 });
    try {
      const header = screen.getByTestId('toggle-block-header');
      const dataTransfer = {
        getData: vi.fn().mockReturnValue(''),
        types: [],
      };

      fireEvent.dragOver(header, { dataTransfer });
      expect(screen.queryByTestId('toggle-drop-indicator')).not.toBeInTheDocument();

      fireEvent.drop(header, { dataTransfer });
      expect(onDropExternalBlock).not.toHaveBeenCalled();
      expect(parentDropSpy).toHaveBeenCalledTimes(1);
      expect(getActiveDrag()).toEqual({
        kind: 'top-level',
        blockId: 'col-1',
        blockType: 'columns',
        index: 0,
      });
    } finally {
      clearActiveDrag();
    }
  });

  it('clicking outside NestedBlockList BlockActionsMenu backdrop closes only the menu without click-through', () => {
    const parentClickSpy = vi.fn();
    const content: ToggleBlockContent = {
      title: 'Backdrop Test',
      isOpen: true,
      children: [
        { id: 'c1', type: 'text', content: { text: 'Child 1', level: 'paragraph' } },
      ],
    };

    const { container } = render(
      <div onClick={parentClickSpy}>
        <ToggleBlock content={content} onChange={mockOnChange} noteId="note-1" />
      </div>
    );

    const handle = container.querySelector('[data-drag-handle="true"]')!;
    fireEvent.click(handle);
    expect(screen.getByTestId('block-options-menu')).toBeInTheDocument();

    const backdrop = document.body.querySelector('.fixed.inset-0.z-40') as HTMLElement;
    expect(backdrop).toBeInTheDocument();

    fireEvent.click(backdrop);

    expect(screen.queryByTestId('block-options-menu')).not.toBeInTheDocument();
    expect(mockOnChange).not.toHaveBeenCalled();
    expect(parentClickSpy).not.toHaveBeenCalled();
  });

  it('pastes tabular clipboard data inside an empty nested text block as a child table', () => {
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

  it('keeps normal text paste intact inside a non-empty nested text block', () => {
    render(
      <ToggleBlock
        content={{
          title: 'My Toggle',
          isOpen: true,
          children: [{ id: 'child-1', type: 'text', content: { text: 'Existing', level: 'paragraph' } }],
        }}
        onChange={mockOnChange}
        noteId="n1"
        blockId="t1"
      />
    );

    const editable = screen.getByText('Existing').closest('[role="textbox"]')!;
    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true });
    Object.assign(pasteEvent, {
      clipboardData: {
        getData: (type: string) => (type === 'text/plain' ? 'Col A\tCol B\n1\t2' : ''),
      },
    });
    editable.dispatchEvent(pasteEvent);

    expect(pasteEvent.defaultPrevented).toBe(true);
    expect(mockOnChange).toHaveBeenCalledTimes(1);
    const updated = mockOnChange.mock.calls[0][0] as ToggleBlockContent;
    expect(updated.children).toHaveLength(1);
    expect(updated.children[0].type).toBe('text');
    expect(updated.children[0].content).toMatchObject({
      text: 'ExistingCol A\tCol B\n1\t2',
      level: 'paragraph',
    });
  });
});
