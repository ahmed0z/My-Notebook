import { act, render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BlockEditorModal } from '../src/components/editor/BlockEditorModal';
import { SettingsProvider } from '../src/context/SettingsContext';
import { NoteDto, SpaceDto } from '@notebook/shared';
import { ApiClient } from '../src/api/client';
import { setEditableSelectionOffsets } from '../src/components/editor/formatting/formattingContext';
import { NoteCard } from '../src/components/NoteCard';
import { ThemeProvider } from '../src/context/ThemeContext';

// Mock ApiClient
vi.mock('../src/api/client', () => ({
  ApiClient: {
    getNote: vi.fn().mockResolvedValue({
      id: 'n1',
      title: 'Modal Test Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b1',
          noteId: 'n1',
          type: 'text',
          content: { text: 'Block item content', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: ''
        }
      ]
    }),
    getNotes: vi.fn().mockResolvedValue([]),
    getBacklinks: vi.fn().mockResolvedValue([]),
    moveNote: vi.fn().mockResolvedValue({}),
    updateNote: vi.fn().mockResolvedValue({}),
    patchBlock: vi.fn().mockResolvedValue({}),
    reorderBlocks: vi.fn().mockResolvedValue({}),
    deleteBlock: vi.fn().mockResolvedValue(undefined),
    addBlock: vi.fn().mockImplementation((noteId, type, contentJson, position) => Promise.resolve({
      id: `new-${type}-block`,
      noteId,
      type,
      contentJson,
      position,
      createdAt: '',
      updatedAt: ''
    }))
  }
}));

describe('BlockEditorModal', () => {
  beforeEach(() => {
    localStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it.each([
    { color: 'yellow', theme: 'light', light: '#fff3ca', dark: '#372904', expected: '#fff3ca' },
    { color: 'yellow', theme: 'dark', light: '#fff3ca', dark: '#372904', expected: '#372904' },
    { color: '#fff475', theme: 'light', light: '#ffffff', dark: '#1c1d21', expected: '#ffffff' },
    { color: '#fff475', theme: 'dark', light: '#ffffff', dark: '#1c1d21', expected: '#1c1d21' }
  ])('matches the note card display surface for $color in $theme mode', ({ color, theme, light, dark, expected }) => {
    localStorage.setItem('notebook_theme', theme);
    const note: NoteDto = {
      id: 'color-parity',
      title: 'Color parity',
      color,
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: []
    };

    const { container } = render(
      <ThemeProvider>
        <>
          <div data-testid="color-parity-card">
            <NoteCard
              note={note}
              onSelect={() => {}}
              onPinToggle={() => {}}
              onArchiveToggle={() => {}}
              onColorChange={() => {}}
            />
          </div>
          <BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />
        </>
      </ThemeProvider>
    );

    const card = container.querySelector('[data-testid="color-parity-card"]')!.firstElementChild as HTMLElement;
    const editor = screen.getByTestId('block-editor-modal-dialog');
    const expectedBackground = document.createElement('div');
    expectedBackground.style.backgroundColor = expected;

    expect(card.style.getPropertyValue('--notebook-card-light-bg')).toBe(light);
    expect(card.style.getPropertyValue('--notebook-card-dark-bg')).toBe(dark);
    expect(editor.style.backgroundColor).toBe(expectedBackground.style.backgroundColor);
  });

  it('renders floating card with canvas blur backdrop in compact mode and dismisses on backdrop click', () => {
    const handleClose = vi.fn();
    render(
      <BlockEditorModal
        note={{ id: 'note-1', title: 'Test Note', color: 'default', spaceId: 'space-1', position: 0, isPinned: false, isArchived: false, createdAt: '', updatedAt: '', blocks: [] }}
        onClose={handleClose}
        onNoteUpdated={() => {}}
      />
    );

    const backdrop = screen.getByTestId('modal-editor-backdrop');
    expect(backdrop).toHaveClass('backdrop-blur-sm');
    expect(backdrop).toHaveClass('absolute');

    const card = screen.getByTestId('block-editor-modal-dialog');
    expect(card).toHaveClass('rounded-2xl');
    expect(card).toHaveClass('max-w-4xl');

    // Clicking backdrop triggers onClose
    fireEvent.click(backdrop);
    expect(handleClose).toHaveBeenCalled();
  });

  it('keeps content column centered when toggling full mode unless full width is explicitly enabled', async () => {
    render(
      <BlockEditorModal
        note={{ id: 'note-1', title: 'Test Note', color: 'default', spaceId: 'space-1', position: 0, isPinned: false, isArchived: false, createdAt: '', updatedAt: '', blocks: [] }}
        onClose={() => {}}
        onNoteUpdated={() => {}}
      />
    );

    // Toggle fullscreen mode
    const fullscreenBtn = screen.getByRole('button', { name: /full screen/i });
    fireEvent.click(fullscreenBtn);

    // Modal dialog is now full-bleed
    const dialog = screen.getByTestId('block-editor-modal-dialog');
    expect(dialog).toHaveClass('h-full');
    expect(dialog).not.toHaveClass('rounded-2xl');

    // Content column remains readable max-w-4xl by default
    const contentCol = screen.getByTestId('note-content-column');
    expect(contentCol).toHaveClass('max-w-4xl');
    expect(contentCol).not.toHaveClass('max-w-full');
  });
  it('renders modal with note title and block controls', async () => {
    const note: NoteDto = {
      id: 'n1',
      title: 'Modal Test Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: []
    };

    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    expect(screen.getByDisplayValue('Modal Test Note')).toBeInTheDocument();
    expect(await screen.findByText('Block item content')).toBeInTheDocument();
  });

  it('toggles fullscreen mode when clicking fullscreen button', async () => {
    const note: NoteDto = {
      id: 'n1',
      title: 'Modal Test Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: []
    };

    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    const fullscreenBtn = screen.getByTitle('Full screen');
    expect(fullscreenBtn).toBeInTheDocument();

    fireEvent.click(fullscreenBtn);
    expect(screen.getByTitle('Exit full screen')).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Exit full screen'));
    expect(screen.getByTitle('Full screen')).toBeInTheDocument();
  });

  it('initializes in fullscreen mode when defaultView is fullscreen', async () => {
    localStorage.setItem('notebook_default_view', 'fullscreen');
    const note: NoteDto = {
      id: 'n1',
      title: 'Modal Test Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: []
    };

    render(
      <SettingsProvider>
        <BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />
      </SettingsProvider>
    );

    expect(screen.getByTitle('Exit full screen')).toBeInTheDocument();
  });

  it('successfully inserts To-Do, Table, and Image blocks without crashing', async () => {
    const note: NoteDto = {
      id: 'n1',
      title: 'Modal Test Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: []
    };

    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    expect(await screen.findByText('Block item content')).toBeInTheDocument();

    // Click To-Do
    const todoBtn = screen.getByRole('button', { name: /to-do/i });
    fireEvent.click(todoBtn);
    expect(await screen.findByPlaceholderText(/to-do/i)).toBeInTheDocument();

    // Click Table
    const tableBtn = screen.getByRole('button', { name: /^table$/i });
    fireEvent.click(tableBtn);
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.queryByText('Column 1')).not.toBeInTheDocument();
    expect(ApiClient.addBlock).toHaveBeenCalledWith(
      'n1',
      'table',
      JSON.stringify({
        columns: ['', ''],
        rows: [['', '']],
        hasHeaderRow: true,
        hasHeaderColumn: false,
        fitToWidth: false
      }),
      expect.any(Number)
    );

    // Click Image
    const imageBtn = screen.getByRole('button', { name: /image/i });
    fireEvent.click(imageBtn);
    expect(await screen.findByText(/drag & drop an image/i)).toBeInTheDocument();
  });

  it('displays indicator line when dragging block over another block and resets on drop', async () => {
    (ApiClient.getNote as any).mockResolvedValueOnce({
      id: 'n-multi',
      title: 'Multi Block Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b1',
          noteId: 'n-multi',
          type: 'text',
          content: { text: 'Block 1', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: ''
        },
        {
          id: 'b2',
          noteId: 'n-multi',
          type: 'text',
          content: { text: 'Block 2', level: 'paragraph' },
          position: 1,
          createdAt: '',
          updatedAt: ''
        }
      ]
    });

    const note: NoteDto = {
      id: 'n-multi',
      title: 'Multi Block Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: []
    };

    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    expect(await screen.findByText('Block 1')).toBeInTheDocument();
    expect(screen.getByText('Block 2')).toBeInTheDocument();

    const handleButtons = screen.getAllByRole('button', { name: /drag to move or click for options/i });
    const blockWrappers = handleButtons.map(btn => btn.closest('[data-testid="block-wrapper"]')!);

    expect(handleButtons.length).toBe(2);

    // Initially no indicator line
    expect(screen.queryByTestId('drag-indicator-line')).not.toBeInTheDocument();

    // Drag block 0 over block 0 (itself) -> should NOT show indicator
    fireEvent.dragStart(handleButtons[0], { dataTransfer: { effectAllowed: 'move' } });
    fireEvent.dragOver(blockWrappers[0], { dataTransfer: { dropEffect: 'move' } });
    expect(screen.queryByTestId('drag-indicator-line')).not.toBeInTheDocument();

    // Drag block 0 over block 1 (dragging downwards) -> indicator line below block 1
    fireEvent.dragOver(blockWrappers[1], { dataTransfer: { dropEffect: 'move' } });
    const indicatorBelow = screen.getByTestId('drag-indicator-line');
    expect(indicatorBelow).toBeInTheDocument();
    expect(blockWrappers[1].contains(indicatorBelow)).toBe(true);
    expect(indicatorBelow).toHaveClass('-bottom-1.5');

    // Cancel / dragEnd -> indicator line should disappear
    fireEvent.dragEnd(handleButtons[0]);
    expect(screen.queryByTestId('drag-indicator-line')).not.toBeInTheDocument();

    // Drag block 1 over block 0 (dragging upwards) -> indicator line above block 0
    fireEvent.dragStart(handleButtons[1], { dataTransfer: { effectAllowed: 'move' } });
    fireEvent.dragOver(blockWrappers[0], { dataTransfer: { dropEffect: 'move' } });
    const indicatorAbove = screen.getByTestId('drag-indicator-line');
    expect(indicatorAbove).toBeInTheDocument();
    expect(blockWrappers[0].contains(indicatorAbove)).toBe(true);
    expect(indicatorAbove).toHaveClass('-top-1.5');

    fireEvent.dragEnd(handleButtons[1]);
    expect(screen.queryByTestId('drag-indicator-line')).not.toBeInTheDocument();

    // Drag block 0 over block 1 again and drop
    fireEvent.dragStart(handleButtons[0], { dataTransfer: { effectAllowed: 'move' } });
    fireEvent.dragOver(blockWrappers[1], { dataTransfer: { dropEffect: 'move' } });
    expect(screen.getByTestId('drag-indicator-line')).toBeInTheDocument();

    fireEvent.drop(blockWrappers[1], { dataTransfer: { dropEffect: 'move' } });
    expect(screen.queryByTestId('drag-indicator-line')).not.toBeInTheDocument();
    expect(ApiClient.reorderBlocks).toHaveBeenCalledWith('n-multi', ['b2', 'b1']);
  });

  it('displays indicator line at end when dragging over bottom canvas area', async () => {
    (ApiClient.getNote as any).mockResolvedValueOnce({
      id: 'n-end',
      title: 'End Drag Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b1',
          noteId: 'n-end',
          type: 'text',
          content: { text: 'Block First', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: ''
        },
        {
          id: 'b2',
          noteId: 'n-end',
          type: 'text',
          content: { text: 'Block Last', level: 'paragraph' },
          position: 1,
          createdAt: '',
          updatedAt: ''
        }
      ]
    });

    const note: NoteDto = {
      id: 'n-end',
      title: 'End Drag Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: []
    };

    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    expect(await screen.findByText('Block First')).toBeInTheDocument();

    const handleButtons = screen.getAllByRole('button', { name: /drag to move or click for options/i });

    // Start dragging block 0
    fireEvent.dragStart(handleButtons[0], { dataTransfer: { effectAllowed: 'move' } });

    // Drag over bottom canvas
    const canvas = screen.getByTestId('block-canvas-area');
    fireEvent.dragOver(canvas, { dataTransfer: { dropEffect: 'move' } });

    expect(screen.getByTestId('drag-indicator-line')).toBeInTheDocument();

    // Drop on canvas
    fireEvent.drop(canvas, { dataTransfer: { dropEffect: 'move' } });
    expect(screen.queryByTestId('drag-indicator-line')).not.toBeInTheDocument();
    expect(ApiClient.reorderBlocks).toHaveBeenCalledWith('n-end', ['b2', 'b1']);
  });

  it('renders 6-dots handle without external trash icon and opens rich options menu with delete inside', async () => {
    (ApiClient.getNote as any).mockResolvedValueOnce({
      id: 'n-menu-test',
      title: 'Menu Test Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-single',
          noteId: 'n-menu-test',
          type: 'text',
          content: { text: 'Convertible text', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: ''
        }
      ]
    });

    const note: NoteDto = {
      id: 'n-menu-test',
      title: 'Menu Test Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: []
    };

    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    expect(await screen.findByText('Convertible text')).toBeInTheDocument();

    // 1. External trash icon beside the 6-dots grip handle must NOT exist
    const blockContainer = screen.getByText('Convertible text').closest('.group') as HTMLElement;
    const gripHandle = within(blockContainer).getByRole('button', { name: 'Drag to move or click for options' });
    expect(gripHandle).toBeInTheDocument();

    // No sibling delete button beside grip handle in the handle bar
    const handleBar = gripHandle.parentElement!;
    expect(within(handleBar).getAllByRole('button').length).toBe(1);

    // 2. Click 6-dots grip handle to open popover menu
    fireEvent.click(gripHandle!);
    const menu = await screen.findByTestId('block-options-menu');
    expect(menu).toBeInTheDocument();

    // 3. Menu contains Turn Into options
    expect(within(menu).getByRole('button', { name: /heading 1/i })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /heading 2/i })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /to-do list/i })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /^table$/i })).toBeInTheDocument();

    // 4. Menu contains actions & Delete block inside
    expect(within(menu).getByRole('button', { name: /duplicate/i })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /copy content/i })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /delete block/i })).toBeInTheDocument();

    // 5. Clicking Delete block inside the menu triggers delete
    fireEvent.click(within(menu).getByRole('button', { name: /delete block/i }));
    expect(ApiClient.deleteBlock).toHaveBeenCalledWith('b-single');
  });

  it('renders wide full mode footprint without modal card constraints', async () => {
    const note: NoteDto = {
      id: 'n1',
      title: 'Wide Mode Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: []
    };

    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    const fullscreenBtn = screen.getByTitle('Full screen');
    fireEvent.click(fullscreenBtn);

    const dialog = screen.getByTestId('block-editor-modal-dialog');
    expect(dialog).toHaveClass('h-full');
    expect(dialog).toHaveClass('w-full');
    expect(dialog).toHaveClass('rounded-none');
    expect(dialog).not.toHaveClass('rounded-2xl');
  });

  it('omits redundant in-note sidebar and delegates navigation to master sidebar toggle', async () => {
    const handleToggleMaster = vi.fn();
    const note: NoteDto = {
      id: 'n1',
      title: 'Sole Navigation Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: []
    };

    render(
      <BlockEditorModal
        note={note}
        onClose={() => {}}
        onNoteUpdated={() => {}}
        onToggleMasterSidebar={handleToggleMaster}
      />
    );

    expect(screen.queryByTestId('in-note-sidebar')).not.toBeInTheDocument();
    const masterSidebarToggle = screen.getByTitle(/expand sidebar/i);
    fireEvent.click(masterSidebarToggle);
    expect(handleToggleMaster).toHaveBeenCalled();
  });

  it('correctly resets blocks when switching to another note with fewer blocks', async () => {
    (ApiClient.getNote as any)
      .mockResolvedValueOnce({
        id: 'n1',
        title: 'Note 1',
        color: '#fff',
        isPinned: false,
        isArchived: false,
        position: 0,
        createdAt: '',
        updatedAt: '',
        blocks: [
          { id: 'b1', type: 'text', content: { text: 'Block 1 text' } },
          { id: 'b2', type: 'text', content: { text: 'Block 2 text' } }
        ]
      })
      .mockResolvedValueOnce({
        id: 'n2',
        title: 'Note 2',
        color: '#fff',
        isPinned: false,
        isArchived: false,
        position: 0,
        createdAt: '',
        updatedAt: '',
        blocks: [
          { id: 'b3', type: 'text', content: { text: 'Single block in Note 2' } }
        ]
      });

    const { rerender } = render(
      <BlockEditorModal
        note={{ id: 'n1', title: 'Note 1', color: '#fff', isPinned: false, isArchived: false, position: 0, createdAt: '', updatedAt: '', blocks: [] }}
        onClose={() => {}}
        onNoteUpdated={() => {}}
      />
    );

    expect(await screen.findByText('Block 1 text')).toBeInTheDocument();
    expect(screen.getByText('Block 2 text')).toBeInTheDocument();

    rerender(
      <BlockEditorModal
        note={{ id: 'n2', title: 'Note 2', color: '#fff', isPinned: false, isArchived: false, position: 0, createdAt: '', updatedAt: '', blocks: [] }}
        onClose={() => {}}
        onNoteUpdated={() => {}}
      />
    );

    expect(await screen.findByText('Single block in Note 2')).toBeInTheDocument();
    expect(screen.queryByText('Block 1 text')).not.toBeInTheDocument();
    expect(screen.queryByText('Block 2 text')).not.toBeInTheDocument();
  });

  it('renders in embedded mode with breadcrumb and edge scrollbar container', async () => {
    const note: NoteDto = {
      id: 'n1',
      title: 'Embedded Canvas Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      spaceId: 's1',
      createdAt: '',
      updatedAt: '',
      blocks: []
    };
    const spaces = [{ id: 's1', name: 'Work', parentSpaceId: null, position: 0, createdAt: '' }];

    render(
      <BlockEditorModal
        note={note}
        spaces={spaces}
        isEmbedded={true}
        onClose={() => {}}
        onNoteUpdated={() => {}}
      />
    );

    expect(screen.getByText('Notes')).toBeInTheDocument();
    expect(screen.getByText('Work')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Embedded Canvas Note')).toBeInTheDocument();

    const scrollContainer = screen.getByTestId('modal-editor-content-area');
    expect(scrollContainer).toHaveClass('w-full');
    expect(scrollContainer).toHaveClass('overflow-y-auto');

    const contentColumn = screen.getByTestId('note-content-column');
    expect(contentColumn).toHaveClass('w-full');
  });

  it('toggles between compact mode in middle and notion-style full width mode', async () => {
    localStorage.removeItem('notebook_note_full_width_n1');
    const note: NoteDto = {
      id: 'n1',
      title: 'Width Toggle Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: []
    };

    render(
      <BlockEditorModal
        note={note}
        onClose={() => {}}
        onNoteUpdated={() => {}}
      />
    );

    const contentColumn = screen.getByTestId('note-content-column');
    // Initially in compact mode: centered in middle
    expect(contentColumn).toHaveClass('max-w-4xl');
    expect(contentColumn).toHaveClass('mx-auto');

    // Toggling fullscreen changes presentation mode, not content width
    const fullscreenBtn = screen.getByTitle('Full screen');
    fireEvent.click(fullscreenBtn);

    expect(screen.getByTitle('Exit full screen')).toBeInTheDocument();
    expect(contentColumn).toHaveClass('max-w-4xl');
    expect(contentColumn).not.toHaveClass('max-w-full');

    // Toggle off fullscreen: shrinks back to compact card
    fireEvent.click(screen.getByTitle('Exit full screen'));
    expect(contentColumn).toHaveClass('max-w-4xl');
    expect(contentColumn).toHaveClass('mx-auto');

    // Open 3-dot options menu and toggle full width switch
    const optionsBtn = screen.getByTitle('Note options');
    fireEvent.click(optionsBtn);

    const fullWidthSwitch = screen.getByRole('switch', { name: /toggle full width/i });
    fireEvent.click(fullWidthSwitch);

    // In full width mode: spans full canvas
    expect(screen.getByTestId('note-content-column')).toHaveClass('max-w-full');

    // Toggle off via 3-dot menu switch: shrinks back into middle
    fireEvent.click(fullWidthSwitch);
    expect(screen.getByTestId('note-content-column')).toHaveClass('max-w-4xl');
    expect(screen.getByTestId('note-content-column')).toHaveClass('mx-auto');
  });

  it('persists isFullWidth per-note in localStorage so toggling it on Note A does not affect Note B', async () => {
    localStorage.removeItem('notebook_note_full_width_note-a');
    localStorage.removeItem('notebook_note_full_width_note-b');

    const noteA: NoteDto = {
      id: 'note-a',
      title: 'Note A',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [],
    };
    const noteB: NoteDto = {
      id: 'note-b',
      title: 'Note B',
      color: '#ffffff',
      position: 1,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [],
    };

    const { rerender } = render(
      <BlockEditorModal note={noteA} onClose={() => {}} onNoteUpdated={() => {}} />
    );

    expect(screen.getByTestId('note-content-column')).toHaveClass('max-w-4xl');

    fireEvent.click(screen.getByTitle('Note options'));
    fireEvent.click(screen.getByRole('switch', { name: /toggle full width/i }));

    expect(screen.getByTestId('note-content-column')).toHaveClass('max-w-full');
    expect(localStorage.getItem('notebook_note_full_width_note-a')).toBe('true');
    expect(localStorage.getItem('notebook_note_full_width_note-b')).toBeNull();

    // Switch to Note B -> should NOT be full width
    rerender(
      <BlockEditorModal note={noteB} onClose={() => {}} onNoteUpdated={() => {}} />
    );
    expect(screen.getByTestId('note-content-column')).toHaveClass('max-w-4xl');
    expect(screen.getByTestId('note-content-column')).not.toHaveClass('max-w-full');

    // Switch back to Note A -> should restore full width
    rerender(
      <BlockEditorModal note={noteA} onClose={() => {}} onNoteUpdated={() => {}} />
    );
    expect(screen.getByTestId('note-content-column')).toHaveClass('max-w-full');
  });

  it('closes modal on Escape in compact mode, and exits fullscreen on Escape in fullscreen mode', () => {
    const handleClose = vi.fn();
    const note: NoteDto = {
      id: 'n1',
      title: 'Escape Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: []
    };

    render(<BlockEditorModal note={note} onClose={handleClose} onNoteUpdated={() => {}} />);

    // In compact mode, pressing Escape calls onClose
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(handleClose).toHaveBeenCalledTimes(1);

    // Enter fullscreen mode
    handleClose.mockClear();
    const fullscreenBtn = screen.getByTitle('Full screen');
    fireEvent.click(fullscreenBtn);
    expect(screen.getByTitle('Exit full screen')).toBeInTheDocument();

    // Pressing Escape in fullscreen exits fullscreen without calling onClose
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(handleClose).not.toHaveBeenCalled();
    expect(screen.getByTitle('Full screen')).toBeInTheDocument();
  });

  it('resets blocks and loads new note immediately when note prop changes', async () => {
    const note1 = { id: 'note-1', title: 'First Note', color: 'default', spaceId: 'space-1', position: 0, isPinned: false, isArchived: false, createdAt: '', updatedAt: '', blocks: [] };
    const note2 = { id: 'note-2', title: 'Second Note', color: 'default', spaceId: 'space-1', position: 0, isPinned: false, isArchived: false, createdAt: '', updatedAt: '', blocks: [] };

    (ApiClient.getNote as any)
      .mockResolvedValueOnce(note1)
      .mockResolvedValueOnce(note2);

    const { rerender } = render(
      <BlockEditorModal note={note1} onClose={() => {}} onNoteUpdated={() => {}} />
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('First Note')).toBeInTheDocument();
    });

    rerender(
      <BlockEditorModal note={note2} onClose={() => {}} onNoteUpdated={() => {}} />
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('Second Note')).toBeInTheDocument();
    });
  });

  it('renders fullscreen dialog with absolute inset-0 z-30 overlaying canvas', async () => {
    const note: NoteDto = {
      id: 'n1',
      title: 'Fullscreen Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: []
    };

    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    const fullscreenBtn = screen.getByTitle('Full screen');
    fireEvent.click(fullscreenBtn);

    const dialog = screen.getByTestId('block-editor-modal-dialog');
    expect(dialog).toHaveClass('absolute');
    expect(dialog).toHaveClass('inset-0');
    expect(dialog).toHaveClass('z-30');
    expect(dialog).toHaveClass('w-full');
    expect(dialog).toHaveClass('h-full');
  });

  it('clears pending debounced saves and does not overwrite state when switching notes', async () => {
    const note1: NoteDto = { id: 'note-1', title: 'Note 1', color: 'default', spaceId: 'space-1', position: 0, isPinned: false, isArchived: false, createdAt: '', updatedAt: '', blocks: [{ id: 'b1', type: 'text', content: { text: 'Initial', level: 'paragraph' }, position: 0, noteId: 'note-1', createdAt: '', updatedAt: '' }] };
    const note2: NoteDto = { id: 'note-2', title: 'Note 2', color: 'default', spaceId: 'space-1', position: 0, isPinned: false, isArchived: false, createdAt: '', updatedAt: '', blocks: [{ id: 'b2', type: 'text', content: { text: 'Second', level: 'paragraph' }, position: 0, noteId: 'note-2', createdAt: '', updatedAt: '' }] };

    let resolveNote1Update: any;
    const note1UpdatePromise = new Promise(resolve => {
      resolveNote1Update = resolve;
    });

    (ApiClient.getNote as any)
      .mockResolvedValueOnce(note1)
      .mockResolvedValueOnce(note2);

    (ApiClient.updateNote as any).mockImplementation(() => note1UpdatePromise);

    const { rerender } = render(
      <BlockEditorModal note={note1} onClose={() => {}} onNoteUpdated={() => {}} />
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('Note 1')).toBeInTheDocument();
    });

    // Trigger title edit on note 1
    const titleInput = screen.getByDisplayValue('Note 1');
    fireEvent.change(titleInput, { target: { value: 'Edited Note 1' } });

    // Switch note prop to note 2 before timer fires
    rerender(
      <BlockEditorModal note={note2} onClose={() => {}} onNoteUpdated={() => {}} />
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('Note 2')).toBeInTheDocument();
    });

    // Now resolve note 1's update
    resolveNote1Update({ id: 'note-1', title: 'Edited Note 1', updatedAt: new Date().toISOString() });

    // Ensure Note 2's title remains intact and is not overwritten by Note 1
    expect(screen.queryByDisplayValue('Edited Note 1')).not.toBeInTheDocument();
    expect(screen.getByDisplayValue('Note 2')).toBeInTheDocument();
  });

  it('preserves table columnWidths, rowHeights, hasHeaderRow, hasHeaderColumn, and fitToWidth across render and cell edit', async () => {
    const tableContent = {
      columns: ['Item', 'Notes'],
      rows: [['Alpha', 'Beta']],
      columnWidths: [240, 180],
      rowHeights: [48],
      hasHeaderRow: false,
      hasHeaderColumn: true,
      fitToWidth: true
    };
    const noteWithTable: NoteDto = {
      id: 'note-table-meta',
      title: 'Table Meta Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'tb1',
          noteId: 'note-table-meta',
          type: 'table',
          content: tableContent,
          position: 0,
          createdAt: '',
          updatedAt: ''
        }
      ]
    };

    (ApiClient.getNote as any).mockResolvedValueOnce(noteWithTable);
    const onNoteUpdated = vi.fn();

    render(<BlockEditorModal note={noteWithTable} onClose={() => {}} onNoteUpdated={onNoteUpdated} />);

    const table = await screen.findByRole('table');
    expect(table).toHaveStyle({ width: '100%', minWidth: '420px' });

    const cols = table.querySelectorAll('colgroup col');
    expect(cols).toHaveLength(2);
    expect(cols[0]).toHaveStyle({ width: '240px' });
    expect(cols[1]).toHaveStyle({ width: '180px' });

    // hasHeaderRow: false, hasHeaderColumn: true -> col 0 cells have header fill, col 1 header cell does not
    const th0 = table.querySelector('th[data-col-index="0"]');
    const th1 = table.querySelector('th[data-col-index="1"]');
    const td0 = table.querySelector('td[data-row-index="0"][data-col-index="0"]');
    const td1 = table.querySelector('td[data-row-index="0"][data-col-index="1"]');
    expect(th0).toHaveClass('bg-notebook-soft');
    expect(th1).not.toHaveClass('bg-notebook-soft');
    expect(td0).toHaveClass('bg-notebook-soft');
    expect(td1).not.toHaveClass('bg-notebook-soft');

    // Edit cell (0, 1) and verify metadata persists in state and rendered DOM
    const editableCell = td1?.querySelector('[contenteditable="true"]') as HTMLElement;
    expect(editableCell).toBeTruthy();
    editableCell.textContent = 'Updated Beta';
    fireEvent.input(editableCell);

    await waitFor(() => {
      expect(onNoteUpdated).toHaveBeenCalled();
    });
    const lastCallNote = onNoteUpdated.mock.calls[onNoteUpdated.mock.calls.length - 1][0];
    const updatedTableBlock = lastCallNote.blocks.find((b: any) => b.id === 'tb1');
    expect(updatedTableBlock.content).toEqual({
      ...tableContent,
      rows: [['Alpha', 'Updated Beta']]
    });

    // Rendered DOM still keeps 240px width and header column styling after re-render
    expect(table.querySelectorAll('colgroup col')[0]).toHaveStyle({ width: '240px' });
    expect(table.querySelector('th[data-col-index="1"]')).not.toHaveClass('bg-notebook-soft');
    expect(table.querySelector('td[data-row-index="0"][data-col-index="0"]')).toHaveClass('bg-notebook-soft');
  });

  it('preserves 1-row tables with rows: [] and creates blank headers when converting text to table', async () => {
    const oneRowNote: NoteDto = {
      id: 'note-1row',
      title: 'One Row Table Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'tb-1row',
          noteId: 'note-1row',
          type: 'table',
          content: { columns: ['Only Header 1', 'Only Header 2'], rows: [] },
          position: 0,
          createdAt: '',
          updatedAt: ''
        },
        {
          id: 'txt-1',
          noteId: 'note-1row',
          type: 'text',
          content: { text: 'Convert me', level: 'paragraph' },
          position: 1,
          createdAt: '',
          updatedAt: ''
        }
      ]
    };

    (ApiClient.getNote as any).mockResolvedValueOnce(oneRowNote);

    render(<BlockEditorModal note={oneRowNote} onClose={() => {}} onNoteUpdated={() => {}} />);

    const table = await screen.findByRole('table');
    expect(table.querySelectorAll('tbody tr')).toHaveLength(0);

    // Convert text block to table via block options menu
    const handleButtons = screen.getAllByRole('button', { name: /drag to move or click for options/i });
    fireEvent.click(handleButtons[1]);
    const menu = screen.getByTestId('block-options-menu');
    const convertToTableBtn = within(menu).getByRole('button', { name: /^table$/i });
    fireEvent.click(convertToTableBtn);

    await waitFor(() => {
      expect(ApiClient.addBlock).toHaveBeenCalledWith(
        'note-1row',
        'table',
        JSON.stringify({
          columns: ['', ''],
          rows: [['Convert me', '']],
          hasHeaderRow: true,
          hasHeaderColumn: false,
          fitToWidth: false
        }),
        1
      );
    });
  });

  it('clears table cell editing and selectedRange on Escape without closing BlockEditorModal or exiting fullscreen', async () => {
    const tableNote: NoteDto = {
      id: 'note-table-esc',
      title: 'Table Escape Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'tb-esc',
          noteId: 'note-table-esc',
          type: 'table',
          content: {
            columns: ['H1', 'H2'],
            rows: [
              ['A1', 'B1'],
              ['A2', 'B2'],
            ],
          },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    (ApiClient.getNote as any).mockResolvedValueOnce(tableNote);
    const onClose = vi.fn();

    render(<BlockEditorModal note={tableNote} onClose={onClose} onNoteUpdated={() => {}} />);

    await screen.findByRole('table');

    // Enter fullscreen so we verify Escape neither exits fullscreen nor closes the modal
    fireEvent.click(screen.getByTitle('Full screen'));
    expect(screen.getByTitle('Exit full screen')).toBeInTheDocument();

    // Re-query table after toggling fullscreen since fullscreen renders a separate modal tree
    const table = screen.getByRole('table');

    // 1. Escape while editing a table cell blurs into single-cell selection without exiting fullscreen or closing
    const editableA1 = screen.getByText('A1');
    const tdA1 = editableA1.closest('td')!;
    editableA1.focus();
    fireEvent.keyDown(editableA1, { key: 'Escape' });

    expect(document.activeElement).not.toBe(editableA1);
    expect(tdA1.className).toContain('bg-[#2383E2]/10');
    expect(screen.getByTitle('Exit full screen')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    // 2. Escape while a table cell range is selected clears the selection without exiting fullscreen or closing
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(tdA1.className).not.toContain('bg-[#2383E2]/10');
    expect(screen.getByTitle('Exit full screen')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    // Drag-select a 2x2 range and verify Escape clears the range without closing or exiting fullscreen
    const cells = table.querySelectorAll('td.table-data-cell');
    fireEvent.mouseDown(cells[0], { button: 0 });
    fireEvent.mouseEnter(cells[3]);
    fireEvent.mouseUp(window);
    expect(cells[3].className).toContain('bg-[#2383E2]/10');

    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(cells[0].className).not.toContain('bg-[#2383E2]/10');
    expect(cells[3].className).not.toContain('bg-[#2383E2]/10');
    expect(screen.getByTitle('Exit full screen')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    // 3. Now with no table selection, Escape exits fullscreen, and the next Escape closes the modal
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.getByTitle('Full screen')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders toggle and columns blocks and handles slash commands /toggle and /columns', async () => {
    const noteWithToggleAndCols: NoteDto = {
      id: 'note-tc',
      title: 'Toggle and Columns Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-toggle',
          noteId: 'note-tc',
          type: 'toggle',
          content: {
            title: 'Existing Toggle',
            isOpen: true,
            children: [{ id: 'tc1', type: 'text', content: { text: 'Toggle child', level: 'paragraph' } }],
          },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-cols',
          noteId: 'note-tc',
          type: 'columns',
          content: {
            leftRatio: 0.5,
            left: [{ id: 'cl1', type: 'text', content: { text: 'Col Left', level: 'paragraph' } }],
            right: [{ id: 'cr1', type: 'text', content: { text: 'Col Right', level: 'paragraph' } }],
          },
          position: 1,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-txt',
          noteId: 'note-tc',
          type: 'text',
          content: { text: '', level: 'paragraph' },
          position: 2,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    (ApiClient.getNote as any).mockResolvedValueOnce(noteWithToggleAndCols);

    render(<BlockEditorModal note={noteWithToggleAndCols} onClose={() => {}} onNoteUpdated={() => {}} />);

    expect(await screen.findByDisplayValue('Existing Toggle')).toBeInTheDocument();
    expect(screen.getByText('Toggle child')).toBeInTheDocument();
    expect(screen.getByText('Col Left')).toBeInTheDocument();
    expect(screen.getByText('Col Right')).toBeInTheDocument();
    expect(screen.getByRole('separator')).toBeInTheDocument();

    // Test /columns slash command on the empty text block
    const editables = screen.getAllByPlaceholderText('Type something or type "/" for commands...');
    const emptyEditable = editables[editables.length - 1] as HTMLDivElement;
    emptyEditable.textContent = '/columns';
    setEditableSelectionOffsets(emptyEditable, 8, 8);
    fireEvent.input(emptyEditable);
    const columnsOption = await screen.findByText('2 Columns');
    fireEvent.click(columnsOption);

    await waitFor(() => {
      expect(ApiClient.addBlock).toHaveBeenCalledWith(
        'note-tc',
        'columns',
        JSON.stringify({ leftRatio: 0.5, left: [], right: [] }),
        expect.any(Number)
      );
    });
  });

  it('splits two non-columns blocks into a columns block when dragged onto the right-side drop zone, and clears pending timers', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const splitNote: NoteDto = {
        id: 'note-split',
        title: 'Split Note',
        color: '#ffffff',
        position: 0,
        isPinned: false,
        isArchived: false,
        createdAt: '',
        updatedAt: '',
        blocks: [
          {
            id: 'b-target',
            noteId: 'note-split',
            type: 'text',
            content: { text: 'Target Block', level: 'paragraph' },
            position: 0,
            createdAt: '',
            updatedAt: '',
          },
          {
            id: 'b-dragged',
            noteId: 'note-split',
            type: 'text',
            content: { text: 'Dragged Block', level: 'paragraph' },
            position: 1,
            createdAt: '',
            updatedAt: '',
          },
        ],
      };

      (ApiClient.getNote as any).mockResolvedValueOnce(splitNote);
      (ApiClient.patchBlock as any).mockClear();
      (ApiClient.deleteBlock as any).mockClear();

      render(<BlockEditorModal note={splitNote} onClose={() => {}} onNoteUpdated={() => {}} />);

      const draggedText = await screen.findByText('Dragged Block');
      const draggedEditable = draggedText.closest('[role="textbox"]') as HTMLDivElement;
      // Trigger a pending debounce timer on b-dragged
      draggedEditable.textContent = 'Dragged Block Updated';
      fireEvent.input(draggedEditable);

      const handles = screen.getAllByRole('button', { name: /drag to move or click for options/i });
      const dataTransfer = {
        effectAllowed: 'move',
        dropEffect: 'move',
        setData: vi.fn(),
        getData: vi.fn((key: string) => (key === 'application/x-notebook-block-id' ? 'b-dragged' : '')),
      };

      // Start dragging b-dragged (index 1)
      fireEvent.dragStart(handles[1], { dataTransfer });

      // Dragging onto its own right drop zone should NOT split
      const rightDropZones = screen.getAllByTestId('block-right-drop-zone');
      fireEvent.dragOver(rightDropZones[1], { dataTransfer });
      fireEvent.drop(rightDropZones[1], { dataTransfer });
      expect(ApiClient.patchBlock).not.toHaveBeenCalled();

      // Drop onto b-target's right drop zone (index 0)
      fireEvent.dragOver(rightDropZones[0], { dataTransfer });
      fireEvent.drop(rightDropZones[0], { dataTransfer });

      await waitFor(() => {
        expect(ApiClient.deleteBlock).toHaveBeenCalledWith('b-dragged');
        expect(ApiClient.deleteBlock).toHaveBeenCalledWith('b-target');
        expect(ApiClient.addBlock).toHaveBeenCalledWith(
          'note-split',
          'columns',
          JSON.stringify({
            leftRatio: 0.5,
            left: [{ id: 'b-target', type: 'text', content: { text: 'Target Block', level: 'paragraph' } }],
            right: [{ id: 'b-dragged', type: 'text', content: { text: 'Dragged Block Updated', level: 'paragraph' } }],
          }),
          0
        );
      });

      // Advance timers past 800ms debounce and verify b-dragged's old text patch was cancelled
      (ApiClient.patchBlock as any).mockClear();
      vi.advanceTimersByTime(1000);
      expect(ApiClient.patchBlock).not.toHaveBeenCalledWith('b-dragged', expect.anything());
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not split when dropping a block onto the right-side drop zone of an existing columns block', async () => {
    const noSplitNote: NoteDto = {
      id: 'note-nosplit',
      title: 'No Split Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-cols',
          noteId: 'note-nosplit',
          type: 'columns',
          content: {
            leftRatio: 0.5,
            left: [{ id: 'l1', type: 'text', content: { text: 'L1', level: 'paragraph' } }],
            right: [{ id: 'r1', type: 'text', content: { text: 'R1', level: 'paragraph' } }],
          },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-other',
          noteId: 'note-nosplit',
          type: 'text',
          content: { text: 'Other Block', level: 'paragraph' },
          position: 1,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    (ApiClient.getNote as any).mockResolvedValueOnce(noSplitNote);
    (ApiClient.patchBlock as any).mockClear();
    (ApiClient.deleteBlock as any).mockClear();

    render(<BlockEditorModal note={noSplitNote} onClose={() => {}} onNoteUpdated={() => {}} />);

    await screen.findByText('Other Block');
    // Columns block should NOT render a right-side split drop zone
    const rightDropZones = screen.queryAllByTestId('block-right-drop-zone');
    // Only the non-columns block (b-other) should have a right-side drop zone
    expect(rightDropZones).toHaveLength(1);
  });

  it('moves a top-level block into a ToggleBlock when dropped onto its nested list', async () => {
    const toggleNote: NoteDto = {
      id: 'note-toggle-drop',
      title: 'Toggle Drop Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-toggle',
          noteId: 'note-toggle-drop',
          type: 'toggle',
          content: {
            title: 'My Toggle',
            isOpen: true,
            children: [
              { id: 'child-1', type: 'text', content: { text: 'Existing child', level: 'paragraph' } },
            ],
          },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-top',
          noteId: 'note-toggle-drop',
          type: 'text',
          content: { text: 'Top level block', level: 'paragraph' },
          position: 1,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    (ApiClient.getNote as any).mockResolvedValueOnce(toggleNote);
    (ApiClient.deleteBlock as any).mockClear();
    (ApiClient.patchBlock as any).mockClear();

    render(<BlockEditorModal note={toggleNote} onClose={() => {}} onNoteUpdated={() => {}} />);

    await screen.findByText('Top level block');
    const existingChildInput = screen.getByText('Existing child');
    const nestedRow = existingChildInput.closest('.group\\/nested')!;

    const dataTransfer = {
      effectAllowed: 'move',
      dropEffect: '',
      setData: vi.fn(),
      getData: vi.fn((key: string) =>
        key === 'application/x-notebook-block-id' ? 'b-top' : ''
      ),
    };

    fireEvent.dragOver(nestedRow, { dataTransfer });
    fireEvent.drop(nestedRow, { dataTransfer });

    await waitFor(() => {
      expect(ApiClient.deleteBlock).toHaveBeenCalledWith('b-top');
    });

    // Top-level block is now rendered inside the toggle and no longer at top level
    expect(screen.getAllByText('Top level block')).toHaveLength(1);
  });

  it('moves a top-level block into a ColumnsBlock pane when dropped onto it', async () => {
    const colsNote: NoteDto = {
      id: 'note-cols-drop',
      title: 'Columns Drop Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-cols',
          noteId: 'note-cols-drop',
          type: 'columns',
          content: {
            leftRatio: 0.5,
            left: [
              { id: 'l1', type: 'text', content: { text: 'Left item', level: 'paragraph' } },
              { id: 'l2', type: 'text', content: { text: 'Left item 2', level: 'paragraph' } },
            ],
            right: [{ id: 'r1', type: 'text', content: { text: 'Right item', level: 'paragraph' } }],
          },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-move',
          noteId: 'note-cols-drop',
          type: 'text',
          content: { text: 'Move into right col', level: 'paragraph' },
          position: 1,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    (ApiClient.getNote as any).mockResolvedValueOnce(colsNote);
    (ApiClient.deleteBlock as any).mockClear();

    render(<BlockEditorModal note={colsNote} onClose={() => {}} onNoteUpdated={() => {}} />);

    await screen.findByText('Move into right col');
    const rightItem = screen.getByText('Right item');
    const rightNestedRow = rightItem.closest('.group\\/nested')!;

    const dataTransfer = {
      effectAllowed: 'move',
      dropEffect: '',
      setData: vi.fn(),
      getData: vi.fn((key: string) =>
        key === 'application/x-notebook-block-id' ? 'b-move' : ''
      ),
    };

    fireEvent.dragOver(rightNestedRow, { dataTransfer });
    fireEvent.drop(rightNestedRow, { dataTransfer });

    await waitFor(() => {
      expect(ApiClient.deleteBlock).toHaveBeenCalledWith('b-move');
    });

    const rightPane = screen.getByTestId('columns-right-pane');
    expect(within(rightPane).getByText('Move into right col')).toBeInTheDocument();
  });

  it('moves a nested block from a ToggleBlock into a ColumnsBlock pane and vice versa', async () => {
    const nestedMoveNote: NoteDto = {
      id: 'note-nested-move',
      title: 'Nested Move Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-toggle',
          noteId: 'note-nested-move',
          type: 'toggle',
          content: {
            title: 'My Toggle',
            isOpen: true,
            children: [
              { id: 't1', type: 'text', content: { text: 'Toggle child', level: 'paragraph' } },
            ],
          },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-cols',
          noteId: 'note-nested-move',
          type: 'columns',
          content: {
            leftRatio: 0.5,
            left: [
              { id: 'l1', type: 'text', content: { text: 'Left item', level: 'paragraph' } },
              { id: 'l2', type: 'text', content: { text: 'Left item 2', level: 'paragraph' } },
            ],
            right: [{ id: 'r1', type: 'text', content: { text: 'Right item', level: 'paragraph' } }],
          },
          position: 1,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    (ApiClient.getNote as any).mockResolvedValueOnce(nestedMoveNote);
    (ApiClient.patchBlock as any).mockClear();

    render(<BlockEditorModal note={nestedMoveNote} onClose={() => {}} onNoteUpdated={() => {}} />);

    await screen.findByText('Toggle child');

    // 1. Move 't1' from ToggleBlock into ColumnsBlock right pane
    const rightItem = screen.getByText('Right item');
    const rightNestedRow = rightItem.closest('.group\\/nested')!;

    const toggleToColsTransfer = {
      effectAllowed: 'move',
      dropEffect: '',
      setData: vi.fn(),
      getData: vi.fn((key: string) =>
        key === 'application/x-notebook-nested-source'
          ? JSON.stringify({
              id: 't1',
              type: 'text',
              content: { text: 'Toggle child', level: 'paragraph' },
            })
          : ''
      ),
    };

    fireEvent.dragOver(rightNestedRow, { dataTransfer: toggleToColsTransfer });
    fireEvent.drop(rightNestedRow, { dataTransfer: toggleToColsTransfer });

    await waitFor(() => {
      expect(ApiClient.patchBlock).toHaveBeenCalledWith('b-toggle', expect.any(Object));
      expect(ApiClient.patchBlock).toHaveBeenCalledWith('b-cols', expect.any(Object));
    });

    const rightPane = screen.getByTestId('columns-right-pane');
    expect(within(rightPane).getByText('Toggle child')).toBeInTheDocument();
    expect(screen.getAllByText('Toggle child')).toHaveLength(1);

    // 2. Move 'l1' from ColumnsBlock left pane into ToggleBlock
    (ApiClient.patchBlock as any).mockClear();
    const toggleTitleInput = screen.getByDisplayValue('My Toggle');
    const toggleBlockWrapper = toggleTitleInput.closest('[data-testid="block-wrapper"]')!;
    const toggleNestedList = toggleBlockWrapper.querySelector('[data-testid="nested-block-list"]')!;

    const colsToToggleTransfer = {
      effectAllowed: 'move',
      dropEffect: '',
      setData: vi.fn(),
      getData: vi.fn((key: string) =>
        key === 'application/x-notebook-nested-source'
          ? JSON.stringify({
              id: 'l1',
              type: 'text',
              content: { text: 'Left item', level: 'paragraph' },
            })
          : ''
      ),
    };

    fireEvent.dragOver(toggleNestedList, { dataTransfer: colsToToggleTransfer });
    fireEvent.drop(toggleNestedList, { dataTransfer: colsToToggleTransfer });

    await waitFor(() => {
      expect(ApiClient.patchBlock).toHaveBeenCalledWith('b-toggle', expect.any(Object));
      expect(ApiClient.patchBlock).toHaveBeenCalledWith('b-cols', expect.any(Object));
    });

    const leftPane = screen.getByTestId('columns-left-pane');
    expect(within(leftPane).queryByText('Left item')).not.toBeInTheDocument();
    expect(within(toggleBlockWrapper as HTMLElement).getByText('Left item')).toBeInTheDocument();
  });

  it('auto-opens a collapsed ToggleBlock on drop and inserts into nested ToggleBlock rather than outer container', async () => {
    const noteWithNestedToggle: NoteDto = {
      id: 'note-toggle-drop',
      title: 'Toggle Drop Targets',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-collapsed',
          noteId: 'note-toggle-drop',
          type: 'toggle',
          content: {
            title: 'Collapsed Outer',
            isOpen: false,
            children: [],
          },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-outer-open',
          noteId: 'note-toggle-drop',
          type: 'toggle',
          content: {
            title: 'Open Outer',
            isOpen: true,
            children: [
              {
                id: 'nested-toggle-1',
                type: 'toggle',
                content: {
                  title: 'Inner Collapsed Toggle',
                  isOpen: false,
                  children: [],
                },
              },
            ],
          },
          position: 1,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-src-1',
          noteId: 'note-toggle-drop',
          type: 'text',
          content: { text: 'Move into collapsed', level: 'paragraph' },
          position: 2,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-src-2',
          noteId: 'note-toggle-drop',
          type: 'text',
          content: { text: 'Move into nested', level: 'paragraph' },
          position: 3,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    (ApiClient.getNote as any).mockResolvedValueOnce(noteWithNestedToggle);

    render(<BlockEditorModal note={noteWithNestedToggle} onClose={() => {}} onNoteUpdated={() => {}} />);

    await screen.findByDisplayValue('Collapsed Outer');

    // 1. Drop b-src-1 onto collapsed top-level ToggleBlock -> opens it and inserts into its children
    const collapsedHeader = screen
      .getByDisplayValue('Collapsed Outer')
      .closest('[data-testid="toggle-block-header"]')!;

    const transfer1 = {
      effectAllowed: 'move',
      dropEffect: '',
      setData: vi.fn(),
      getData: vi.fn((key: string) =>
        key === 'application/x-notebook-block-id' ? 'b-src-1' : ''
      ),
      types: ['application/x-notebook-block-id'],
    };

    fireEvent.dragOver(collapsedHeader, { dataTransfer: transfer1 });
    fireEvent.drop(collapsedHeader, { dataTransfer: transfer1 });

    await waitFor(() => {
      expect(ApiClient.deleteBlock).toHaveBeenCalledWith('b-src-1');
    });

    const collapsedWrapper = screen
      .getByDisplayValue('Collapsed Outer')
      .closest('[data-testid="toggle-block-wrapper"]')!;
    expect(within(collapsedWrapper as HTMLElement).getByText('Move into collapsed')).toBeInTheDocument();

    // 2. Drop b-src-2 onto nested ToggleBlock -> opens nested toggle and inserts into nested-toggle-1 (NOT b-outer-open)
    const innerHeader = screen
      .getByDisplayValue('Inner Collapsed Toggle')
      .closest('[data-testid="toggle-block-header"]')!;

    const transfer2 = {
      effectAllowed: 'move',
      dropEffect: '',
      setData: vi.fn(),
      getData: vi.fn((key: string) =>
        key === 'application/x-notebook-block-id' ? 'b-src-2' : ''
      ),
      types: ['application/x-notebook-block-id'],
    };

    fireEvent.dragOver(innerHeader, { dataTransfer: transfer2 });
    fireEvent.drop(innerHeader, { dataTransfer: transfer2 });

    await waitFor(() => {
      expect(ApiClient.deleteBlock).toHaveBeenCalledWith('b-src-2');
    });

    const innerWrapper = screen
      .getByDisplayValue('Inner Collapsed Toggle')
      .closest('[data-testid="toggle-block-wrapper"]')!;
    expect(within(innerWrapper as HTMLElement).getByText('Move into nested')).toBeInTheDocument();
  });

  it('closes nested BlockActionsMenu on Escape without exiting fullscreen or closing BlockEditorModal', async () => {
    const nestedMenuNote: NoteDto = {
      id: 'note-nested-esc',
      title: 'Nested Menu Escape',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-toggle',
          noteId: 'note-nested-esc',
          type: 'toggle',
          content: {
            title: 'Outer Toggle',
            isOpen: true,
            children: [
              { id: 'c1', type: 'text', content: { text: 'Nested child', level: 'paragraph' } },
            ],
          },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    (ApiClient.getNote as any).mockResolvedValueOnce(nestedMenuNote);
    const onClose = vi.fn();

    render(<BlockEditorModal note={nestedMenuNote} onClose={onClose} onNoteUpdated={() => {}} />);

    await screen.findByText('Nested child');

    // Enter fullscreen
    fireEvent.click(screen.getByTitle('Full screen'));
    expect(screen.getByTitle('Exit full screen')).toBeInTheDocument();

    // Open nested block's BlockActionsMenu
    const nestedHandle = screen.getByRole('button', { name: /drag to reorder child block/i });
    fireEvent.click(nestedHandle);
    expect(screen.getByTestId('block-options-menu')).toBeInTheDocument();

    // Pressing Escape closes the nested menu without exiting fullscreen or closing modal
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('block-options-menu')).not.toBeInTheDocument();
    expect(screen.getByTitle('Exit full screen')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('treats same-type Turn Into as a no-op for non-text blocks', async () => {
    const checklistNote: NoteDto = {
      id: 'note-same-type',
      title: 'Same Type No-Op',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-check',
          noteId: 'note-same-type',
          type: 'checklist',
          content: { items: [{ id: 'i1', text: 'Keep me', checked: true }] },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    (ApiClient.getNote as any).mockResolvedValueOnce(checklistNote);
    (ApiClient.deleteBlock as any).mockClear();
    (ApiClient.addBlock as any).mockClear();

    render(<BlockEditorModal note={checklistNote} onClose={() => {}} onNoteUpdated={() => {}} />);

    await screen.findByText('Keep me');

    const handleBtn = screen.getByRole('button', { name: /drag to move or click for options/i });
    fireEvent.click(handleBtn);

    const menu = screen.getByTestId('block-options-menu');
    fireEvent.click(within(menu).getByRole('button', { name: /to-do list/i }));

    expect(screen.queryByTestId('block-options-menu')).not.toBeInTheDocument();
    expect(ApiClient.deleteBlock).not.toHaveBeenCalled();
    expect(ApiClient.addBlock).not.toHaveBeenCalled();
    expect(screen.getByText('Keep me')).toBeInTheDocument();
  });

  it('supports Copy content and Turn Into on columns blocks', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const colsNote: NoteDto = {
      id: 'note-cols-actions',
      title: 'Columns Actions',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-cols',
          noteId: 'note-cols-actions',
          type: 'columns',
          content: {
            leftRatio: 0.5,
            left: [{ id: 'l1', type: 'text', content: { text: 'Left col text', level: 'paragraph' } }],
            right: [{ id: 'r1', type: 'text', content: { text: 'Right col text', level: 'paragraph' } }],
          },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    (ApiClient.getNote as any).mockResolvedValueOnce(colsNote);
    (ApiClient.deleteBlock as any).mockClear();
    (ApiClient.addBlock as any).mockClear();

    render(<BlockEditorModal note={colsNote} onClose={() => {}} onNoteUpdated={() => {}} />);

    await screen.findByText('Left col text');

    // Columns block has no outer wrapper handle; each side has its own nested handle
    expect(screen.queryByRole('button', { name: /drag to move or click for options/i })).not.toBeInTheDocument();
    const nestedHandles = screen.getAllByRole('button', { name: /drag to reorder child block/i });
    expect(nestedHandles).toHaveLength(2);

    // 1. Copy content on left column block
    fireEvent.click(nestedHandles[0]);
    const menu1 = screen.getByTestId('block-options-menu');
    fireEvent.click(within(menu1).getByRole('button', { name: /copy content/i }));

    expect(writeTextMock).toHaveBeenCalledWith('Left col text');
  });

  it('converts toggle to text using its title and keeps nested table/checklist children as separate blocks below', async () => {
    const toggleNote: NoteDto = {
      id: 'note-toggle-convert',
      title: 'Toggle Convert',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-toggle',
          noteId: 'note-toggle-convert',
          type: 'toggle',
          content: {
            title: 'Project Plan',
            isOpen: true,
            children: [
              {
                id: 'child-chk',
                type: 'checklist',
                content: { items: [{ id: 'c1', text: 'Ship v1', checked: false }] },
              },
              {
                id: 'child-tbl',
                type: 'table',
                content: { columns: ['Task', 'Owner'], rows: [['API', 'Ali']] },
              },
            ],
          },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    (ApiClient.getNote as any).mockResolvedValueOnce(toggleNote);
    (ApiClient.deleteBlock as any).mockClear();
    (ApiClient.addBlock as any).mockClear();

    render(<BlockEditorModal note={toggleNote} onClose={() => {}} onNoteUpdated={() => {}} />);

    await screen.findByText('Ship v1');

    const handleBtn = screen.getByRole('button', { name: /drag to move or click for options/i });
    fireEvent.click(handleBtn);
    const menu = screen.getByTestId('block-options-menu');
    fireEvent.click(within(menu).getByRole('button', { name: /^text$/i }));

    await waitFor(() => {
      expect(ApiClient.deleteBlock).toHaveBeenCalledWith('b-toggle');
      expect(ApiClient.addBlock).toHaveBeenNthCalledWith(
        1,
        'note-toggle-convert',
        'text',
        JSON.stringify({ text: 'Project Plan', level: 'paragraph' }),
        0
      );
      expect(ApiClient.addBlock).toHaveBeenNthCalledWith(
        2,
        'note-toggle-convert',
        'checklist',
        expect.stringContaining('Ship v1'),
        1
      );
      expect(ApiClient.addBlock).toHaveBeenNthCalledWith(
        3,
        'note-toggle-convert',
        'table',
        expect.stringContaining('API'),
        2
      );
    });
  });

  it('uses midpoint pointer placement and avoids jumping to bottom in space-y-3 gaps', async () => {
    (ApiClient.getNote as any).mockResolvedValueOnce({
      id: 'n-midpoint',
      title: 'Midpoint Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        { id: 'b1', noteId: 'n-midpoint', type: 'text', content: { text: 'Row 1', level: 'paragraph' }, position: 0, createdAt: '', updatedAt: '' },
        { id: 'b2', noteId: 'n-midpoint', type: 'text', content: { text: 'Row 2', level: 'paragraph' }, position: 1, createdAt: '', updatedAt: '' },
        { id: 'b3', noteId: 'n-midpoint', type: 'text', content: { text: 'Row 3', level: 'paragraph' }, position: 2, createdAt: '', updatedAt: '' },
      ],
    });
    (ApiClient.reorderBlocks as any).mockClear();

    const note: NoteDto = {
      id: 'n-midpoint',
      title: 'Midpoint Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [],
    };

    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    await screen.findByText('Row 1');

    const wrappers = screen.getAllByTestId('block-wrapper');
    const handles = screen.getAllByRole('button', { name: /drag to move or click for options/i });
    const listContainer = wrappers[0].parentElement!;

    vi.spyOn(wrappers[0], 'getBoundingClientRect').mockReturnValue({ top: 100, height: 40, bottom: 140, left: 0, right: 500, width: 500, x: 0, y: 100, toJSON: () => {} });
    vi.spyOn(wrappers[1], 'getBoundingClientRect').mockReturnValue({ top: 152, height: 40, bottom: 192, left: 0, right: 500, width: 500, x: 0, y: 152, toJSON: () => {} });
    vi.spyOn(wrappers[2], 'getBoundingClientRect').mockReturnValue({ top: 204, height: 40, bottom: 244, left: 0, right: 500, width: 500, x: 0, y: 204, toJSON: () => {} });

    const dataTransfer = { effectAllowed: 'move', dropEffect: 'move', setData: vi.fn(), getData: vi.fn().mockReturnValue('') };
    fireEvent.dragStart(handles[0], { dataTransfer });

    const dispatchDrag = (target: Element, type: 'dragover' | 'drop', clientY: number) => {
      const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientY });
      Object.defineProperty(ev, 'dataTransfer', { value: dataTransfer });
      fireEvent(target, ev);
    };

    // Hovering upper half of Row 2 (insertIndex=1, no-op for draggedIndex=0) -> no indicator
    dispatchDrag(wrappers[1], 'dragover', 160);
    expect(screen.queryByTestId('drag-indicator-line')).not.toBeInTheDocument();

    // Hovering gap between Row 2 and Row 3 (clientY=198) -> indicator above Row 3 (not at bottom!)
    dispatchDrag(listContainer, 'dragover', 198);
    const indicatorInGap = screen.getByTestId('drag-indicator-line');
    expect(wrappers[2].contains(indicatorInGap)).toBe(true);
    expect(indicatorInGap).toHaveClass('-top-1.5');

    // Dropping in upper half of Row 3 (clientY=210) places b1 before b3 -> ['b2', 'b1', 'b3']
    dispatchDrag(wrappers[2], 'dragover', 210);
    dispatchDrag(wrappers[2], 'drop', 210);
    expect(ApiClient.reorderBlocks).toHaveBeenCalledWith('n-midpoint', ['b2', 'b1', 'b3']);
  });

  it('unwraps remaining column blocks when moving the last block out of a column pane to top-level or toggle', async () => {
    const unwrapNote: NoteDto = {
      id: 'n-unwrap',
      title: 'Unwrap Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-cols',
          noteId: 'n-unwrap',
          type: 'columns',
          content: {
            leftRatio: 0.5,
            left: [{ id: 'l-last', type: 'text', content: { text: 'Last left block', level: 'paragraph' } }],
            right: [{ id: 'r-stay', type: 'text', content: { text: 'Remaining right block', level: 'paragraph' } }],
          },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-after',
          noteId: 'n-unwrap',
          type: 'text',
          content: { text: 'After columns', level: 'paragraph' },
          position: 1,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    (ApiClient.getNote as any).mockResolvedValueOnce(unwrapNote);
    (ApiClient.deleteBlock as any).mockClear();
    (ApiClient.addBlock as any).mockClear();

    render(<BlockEditorModal note={unwrapNote} onClose={() => {}} onNoteUpdated={() => {}} />);
    await screen.findByText('Last left block');

    const leftPane = screen.getByTestId('columns-left-pane');
    const leftHandle = leftPane.querySelector('[data-drag-handle="true"]')!;
    const canvas = screen.getByTestId('block-canvas-area');

    const emptyDataTransfer = {
      effectAllowed: 'move',
      dropEffect: 'move',
      setData: vi.fn(),
      getData: vi.fn().mockReturnValue(''),
      types: [],
    };

    // Drag the last block from left pane using activeDrag (browser-realistic empty getData) and drop onto bottom canvas
    fireEvent.dragStart(leftHandle, { dataTransfer: emptyDataTransfer });
    fireEvent.dragOver(canvas, { dataTransfer: emptyDataTransfer });
    expect(screen.getByTestId('drag-indicator-line')).toBeInTheDocument();

    fireEvent.drop(canvas, { dataTransfer: emptyDataTransfer });

    await waitFor(() => {
      expect(ApiClient.deleteBlock).toHaveBeenCalledWith('b-cols');
      expect(ApiClient.addBlock).toHaveBeenCalledWith(
        'n-unwrap',
        'text',
        JSON.stringify({ text: 'Remaining right block', level: 'paragraph' }),
        0
      );
      expect(ApiClient.addBlock).toHaveBeenCalledWith(
        'n-unwrap',
        'text',
        JSON.stringify({ text: 'Last left block', level: 'paragraph' }),
        2
      );
    });

    expect(screen.queryByTestId('columns-block-container')).not.toBeInTheDocument();
    expect(screen.getByText('Remaining right block')).toBeInTheDocument();
    expect(screen.getByText('Last left block')).toBeInTheDocument();
  });

  it('supports splitting a nested block onto block-right-drop-zone and ignores columns-block-container divider dragover', async () => {
    const nestedSplitNote: NoteDto = {
      id: 'n-nested-split',
      title: 'Nested Split Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-toggle',
          noteId: 'n-nested-split',
          type: 'toggle',
          content: {
            title: 'Toggle',
            isOpen: true,
            children: [
              { id: 'n-child', type: 'text', content: { text: 'Nested to split', level: 'paragraph' } },
            ],
          },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-target',
          noteId: 'n-nested-split',
          type: 'text',
          content: { text: 'Top target', level: 'paragraph' },
          position: 1,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-cols',
          noteId: 'n-nested-split',
          type: 'columns',
          content: {
            leftRatio: 0.5,
            left: [{ id: 'cl', type: 'text', content: { text: 'CL', level: 'paragraph' } }],
            right: [{ id: 'cr', type: 'text', content: { text: 'CR', level: 'paragraph' } }],
          },
          position: 2,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    (ApiClient.getNote as any).mockResolvedValueOnce(nestedSplitNote);
    (ApiClient.patchBlock as any).mockClear();
    (ApiClient.deleteBlock as any).mockClear();
    (ApiClient.addBlock as any).mockClear();

    render(<BlockEditorModal note={nestedSplitNote} onClose={() => {}} onNoteUpdated={() => {}} />);
    await screen.findByText('Nested to split');

    const emptyDataTransfer = {
      effectAllowed: 'move',
      dropEffect: 'move',
      setData: vi.fn(),
      getData: vi.fn().mockReturnValue(''),
      types: [],
    };

    // Dragging a top-level block across columns-block-container divider does not trigger outer indicator
    const topHandles = screen.getAllByRole('button', { name: /drag to move or click for options/i });
    const colsContainer = screen.getByTestId('columns-block-container');
    fireEvent.dragStart(topHandles[1], { dataTransfer: emptyDataTransfer });
    fireEvent.dragOver(colsContainer, { dataTransfer: emptyDataTransfer });
    expect(screen.queryByTestId('drag-indicator-line')).not.toBeInTheDocument();
    fireEvent.dragEnd(topHandles[1], { dataTransfer: emptyDataTransfer });

    // Drag nested block from toggle onto b-target's right drop zone
    const nestedChildRow = screen.getByText('Nested to split').closest('[data-nested-row="true"]')!;
    const nestedHandle = nestedChildRow.querySelector('[data-drag-handle="true"]')!;
    const rightZones = screen.getAllByTestId('block-right-drop-zone');
    const targetRightZone = rightZones[1];

    fireEvent.dragStart(nestedHandle, { dataTransfer: emptyDataTransfer });
    fireEvent.dragOver(targetRightZone, { dataTransfer: emptyDataTransfer });
    expect(targetRightZone.className).toContain('bg-[color-mix(in_srgb,var(--accent)_15%,transparent)]');

    fireEvent.drop(targetRightZone, { dataTransfer: emptyDataTransfer });

    await waitFor(() => {
      expect(ApiClient.patchBlock).toHaveBeenCalledWith('b-toggle', {
        contentJson: JSON.stringify({ title: 'Toggle', isOpen: true, children: [] }),
      });
      expect(ApiClient.deleteBlock).toHaveBeenCalledWith('b-target');
      expect(ApiClient.addBlock).toHaveBeenCalledWith(
        'n-nested-split',
        'columns',
        JSON.stringify({
          leftRatio: 0.5,
          left: [{ id: 'b-target', type: 'text', content: { text: 'Top target', level: 'paragraph' } }],
          right: [{ id: 'n-child', type: 'text', content: { text: 'Nested to split', level: 'paragraph' } }],
        }),
        1
      );
    });
  });

  it('handleMoveTopLevelBlockIntoNested calls ApiClient.patchBlock immediately before ApiClient.deleteBlock', async () => {
    const moveNote: NoteDto = {
      id: 'n-immediate-patch',
      title: 'Immediate Patch Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-toggle',
          noteId: 'n-immediate-patch',
          type: 'toggle',
          content: { title: 'Target Toggle', isOpen: false, children: [] },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-src',
          noteId: 'n-immediate-patch',
          type: 'text',
          content: { text: 'Move me immediately', level: 'paragraph' },
          position: 1,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    let resolvePatch!: () => void;
    const patchPromise = new Promise<void>(resolve => {
      resolvePatch = resolve;
    });

    (ApiClient.getNote as any).mockResolvedValueOnce(moveNote);
    (ApiClient.patchBlock as any).mockClear().mockImplementationOnce(() => patchPromise);
    (ApiClient.deleteBlock as any).mockClear();

    render(<BlockEditorModal note={moveNote} onClose={() => {}} onNoteUpdated={() => {}} />);
    await screen.findByText('Move me immediately');

    const topHandles = screen.getAllByRole('button', { name: /drag to move or click for options/i });
    const toggleHeader = screen
      .getByDisplayValue('Target Toggle')
      .closest('[data-testid="toggle-block-header"]')!;

    const emptyDataTransfer = {
      effectAllowed: 'move',
      dropEffect: 'move',
      setData: vi.fn(),
      getData: vi.fn().mockReturnValue(''),
      types: [],
    };

    fireEvent.dragStart(topHandles[1], { dataTransfer: emptyDataTransfer });
    fireEvent.dragOver(toggleHeader, { dataTransfer: emptyDataTransfer });
    fireEvent.drop(toggleHeader, { dataTransfer: emptyDataTransfer });

    await waitFor(() => {
      expect(ApiClient.patchBlock).toHaveBeenCalledWith('b-toggle', {
        contentJson: JSON.stringify({
          title: 'Target Toggle',
          isOpen: true,
          children: [
            { id: 'b-src', type: 'text', content: { text: 'Move me immediately', level: 'paragraph' } },
          ],
        }),
      });
    });

    // deleteBlock must wait until patchBlock resolves
    expect(ApiClient.deleteBlock).not.toHaveBeenCalled();

    resolvePatch();

    await waitFor(() => {
      expect(ApiClient.deleteBlock).toHaveBeenCalledWith('b-src');
    });
  });

  it('reorders top-level blocks upward and downward using non-button drag handles and fallback source resolution', async () => {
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
    (ApiClient.deleteBlock as any).mockClear();
    (ApiClient.addBlock as any).mockClear();
    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    await screen.findByText('First');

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

    fireEvent.keyDown(handles[0], { key: 'Enter' });
    expect(screen.getByTestId('block-options-menu')).toBeInTheDocument();
  });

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
    (ApiClient.deleteBlock as any).mockClear();
    (ApiClient.addBlock as any).mockClear();
    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    const childTextarea = await screen.findByPlaceholderText(/type something/i);

    fireEvent.paste(childTextarea, {
      clipboardData: {
        getData: (type: string) => (type === 'text/plain' ? 'Name\tScore\nAli\t10' : ''),
      },
    });

    expect(ApiClient.deleteBlock).not.toHaveBeenCalled();
    expect(ApiClient.addBlock).not.toHaveBeenCalledWith('n-toggle-paste', 'table', expect.anything(), expect.anything());
    expect(screen.getByDisplayValue('Section')).toBeInTheDocument();
    expect(await screen.findByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Ali')).toBeInTheDocument();
  });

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
    (ApiClient.addBlock as any).mockClear().mockResolvedValueOnce({
      id: 'b2',
      noteId: 'n-hover-add',
      type: 'text',
      contentJson: JSON.stringify({ text: '', level: 'paragraph' }),
      position: 1,
      createdAt: '',
      updatedAt: '',
    });

    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    await screen.findByText('Last block');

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

  it('renders EditorToolbar floating at the bottom of the note area outside BacklinksPanel with a fixed-width save status badge', async () => {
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
    await screen.findByText('Hi');

    const heroLinked = screen.getByTestId('hero-stat-linked');
    const saveStatus = screen.getByTestId('save-status-indicator');
    const floatingToolbarContainer = screen.getByTestId('floating-editor-toolbar-container');
    expect(heroLinked.parentElement).not.toContainElement(saveStatus);
    expect(screen.queryByTestId('backlinks-toggle')).not.toBeInTheDocument();
    expect(floatingToolbarContainer).toHaveClass('absolute', 'bottom-3', 'pointer-events-none');
    expect(floatingToolbarContainer).toContainElement(saveStatus);
    expect(saveStatus).toHaveClass('w-[72px]', 'shrink-0', 'whitespace-nowrap');
  });

  it('allows dragging a top-level block onto top-level-add-block-hover to move it to the end', async () => {
    const note: NoteDto = {
      id: 'n-hover-drop',
      title: 'Hover Drop',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        { id: 'b1', noteId: 'n-hover-drop', type: 'text', content: { text: 'First', level: 'paragraph' }, position: 0, createdAt: '', updatedAt: '' },
        { id: 'b2', noteId: 'n-hover-drop', type: 'text', content: { text: 'Second', level: 'paragraph' }, position: 1, createdAt: '', updatedAt: '' },
      ],
    };
    (ApiClient.getNote as any).mockResolvedValueOnce(note);
    (ApiClient.reorderBlocks as any).mockClear();

    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    await screen.findByText('First');

    const handles = screen.getAllByRole('button', { name: /drag to move or click for options/i });
    const wrappers = handles.map(h => h.closest('[data-testid="block-wrapper"]')!);
    vi.spyOn(wrappers[0], 'getBoundingClientRect').mockReturnValue({ top: 100, height: 40, bottom: 140, left: 0, right: 400, width: 400, x: 0, y: 100, toJSON: () => {} });
    vi.spyOn(wrappers[1], 'getBoundingClientRect').mockReturnValue({ top: 146, height: 40, bottom: 186, left: 0, right: 400, width: 400, x: 0, y: 146, toJSON: () => {} });

    const hoverStrip = screen.getByTestId('top-level-add-block-hover');
    const dataTransfer = {
      effectAllowed: 'move',
      dropEffect: 'move',
      setData: vi.fn(),
      getData: vi.fn((k: string) => (k === 'application/x-notebook-block-id' ? 'b1' : '')),
      types: ['application/x-notebook-block-id'],
    };

    const dispatchDrag = (target: Element, type: 'dragover' | 'drop', clientY: number) => {
      const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientY });
      Object.defineProperty(ev, 'dataTransfer', { value: dataTransfer });
      fireEvent(target, ev);
    };

    fireEvent.dragStart(handles[0], { dataTransfer });
    dispatchDrag(hoverStrip, 'dragover', 200);
    expect(screen.getByTestId('drag-indicator-line')).toBeInTheDocument();

    dispatchDrag(hoverStrip, 'drop', 200);
    await waitFor(() => {
      expect(ApiClient.reorderBlocks).toHaveBeenCalledWith('n-hover-drop', ['b2', 'b1']);
    });
  });

  it('defers outer edge drags over open ToggleBlock and ColumnsBlock panes to top-level reordering', async () => {
    const note: NoteDto = {
      id: 'n-edge-reorder',
      title: 'Edge Reorder',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-toggle',
          noteId: 'n-edge-reorder',
          type: 'toggle',
          content: {
            title: 'Open Toggle',
            isOpen: true,
            children: [{ id: 'tc-1', type: 'text', content: { text: 'Child in toggle', level: 'paragraph' } }],
          },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-cols',
          noteId: 'n-edge-reorder',
          type: 'columns',
          content: {
            leftRatio: 0.5,
            left: [{ id: 'cl-1', type: 'text', content: { text: 'Left col', level: 'paragraph' } }],
            right: [{ id: 'cr-1', type: 'text', content: { text: 'Right col', level: 'paragraph' } }],
          },
          position: 1,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-src',
          noteId: 'n-edge-reorder',
          type: 'text',
          content: { text: 'Source block', level: 'paragraph' },
          position: 2,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };
    (ApiClient.getNote as any).mockResolvedValueOnce(note);
    (ApiClient.reorderBlocks as any).mockClear();
    (ApiClient.patchBlock as any).mockClear();

    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    await screen.findByText('Source block');

    const wrappers = screen.getAllByTestId('block-wrapper');
    const toggleWrapper = wrappers[0];
    const colsWrapper = wrappers[1];
    const toggleHeader = screen.getByTestId('toggle-block-header');
    const leftPaneList = within(screen.getByTestId('columns-left-pane')).getByTestId('nested-block-list');

    vi.spyOn(toggleWrapper, 'getBoundingClientRect').mockReturnValue({ top: 100, height: 100, bottom: 200, left: 0, right: 400, width: 400, x: 0, y: 100, toJSON: () => {} });
    vi.spyOn(toggleHeader, 'getBoundingClientRect').mockReturnValue({ top: 104, height: 32, bottom: 136, left: 0, right: 400, width: 400, x: 0, y: 104, toJSON: () => {} });
    vi.spyOn(colsWrapper, 'getBoundingClientRect').mockReturnValue({ top: 210, height: 80, bottom: 290, left: 0, right: 400, width: 400, x: 0, y: 210, toJSON: () => {} });

    const handles = screen.getAllByRole('button', { name: /drag to move or click for options/i });
    const srcHandle = handles[handles.length - 1];
    const dataTransfer = {
      effectAllowed: 'move',
      dropEffect: 'move',
      setData: vi.fn(),
      getData: vi.fn((k: string) => (k === 'application/x-notebook-block-id' ? 'b-src' : '')),
      types: ['application/x-notebook-block-id'],
    };

    const dispatchDrag = (target: Element, type: 'dragover' | 'drop', clientY: number) => {
      const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientY });
      Object.defineProperty(ev, 'dataTransfer', { value: dataTransfer });
      fireEvent(target, ev);
    };

    // Dragging over bottom 4px of an open toggle header should STILL drop INSIDE the toggle (not bubble above toggle)
    fireEvent.dragStart(srcHandle, { dataTransfer });
    dispatchDrag(toggleHeader, 'dragover', 134);
    expect(screen.getByTestId('toggle-drop-indicator')).toBeInTheDocument();
    fireEvent.dragEnd(srcHandle, { dataTransfer });

    // Dragging over top 4px edge of a ColumnsBlock child pane should bubble to block-wrapper and reorder above ColumnsBlock
    fireEvent.dragStart(srcHandle, { dataTransfer });
    dispatchDrag(leftPaneList, 'dragover', 212);
    expect(colsWrapper.querySelector('[data-testid="drag-indicator-line"]')).toBeInTheDocument();
    dispatchDrag(leftPaneList, 'drop', 212);

    await waitFor(() => {
      expect(ApiClient.reorderBlocks).toHaveBeenCalledWith('n-edge-reorder', ['b-toggle', 'b-src', 'b-cols']);
    });
    expect(ApiClient.patchBlock).not.toHaveBeenCalled();
  });

  it('does not duplicate a table when pasting TSV while focused on a TableBlock Add row button', async () => {
    const note: NoteDto = {
      id: 'n-table-btn-paste',
      title: 'Table Button Paste',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-table',
          noteId: 'n-table-btn-paste',
          type: 'table',
          content: { columns: ['A', 'B'], rows: [['1', '2']] },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };
    (ApiClient.getNote as any).mockResolvedValueOnce(note);
    (ApiClient.addBlock as any).mockClear();

    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    const addRowBtn = await screen.findByRole('button', { name: 'Add row' });

    fireEvent.paste(addRowBtn, {
      clipboardData: {
        getData: (type: string) => (type === 'text/plain' ? 'X\tY\n9\t8' : ''),
      },
    });

    expect(ApiClient.addBlock).not.toHaveBeenCalled();
    expect(screen.getAllByRole('table')).toHaveLength(1);
    expect(screen.getByText('9')).toBeInTheDocument();
  });

  it('collapses FormattingBar by default and toggles it via the header Text formatting button', async () => {
    const note: NoteDto = {
      id: 'n-fmt-toggle',
      title: 'Formatting Toggle Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-text',
          noteId: 'n-fmt-toggle',
          type: 'text',
          content: { text: 'Hello formatting', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };
    (ApiClient.getNote as any).mockResolvedValueOnce(note);

    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    await screen.findByText('Hello formatting');

    // Collapsed by default
    expect(screen.queryByTestId('formatting-bar')).not.toBeInTheDocument();
    const toggleBtn = screen.getByRole('button', { name: 'Text formatting' });
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');

    // Click to open directly below header
    fireEvent.click(toggleBtn);
    const bar = screen.getByTestId('formatting-bar');
    expect(bar).toBeInTheDocument();
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');

    const modalDialog = screen.getByTestId('block-editor-modal-dialog');
    const contentArea = screen.getByTestId('modal-editor-content-area');
    expect(modalDialog.contains(bar)).toBe(true);
    expect(bar.compareDocumentPosition(contentArea) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Click again to collapse
    fireEvent.click(toggleBtn);
    expect(screen.queryByTestId('formatting-bar')).not.toBeInTheDocument();
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
  });

  it('keeps TableBlock selectedRange active when clicking the header formatting-bar-toggle button', async () => {
    const note: NoteDto = {
      id: 'n-table-toggle',
      title: 'Table Selection Toggle Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-table-1',
          noteId: 'n-table-toggle',
          type: 'table',
          content: { columns: ['H1', 'H2'], rows: [['A1', 'B1']] },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };
    (ApiClient.getNote as any).mockResolvedValueOnce(note);

    const { container } = render(
      <BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />,
    );
    await screen.findByText('A1');

    const tds = container.querySelectorAll('tbody td');
    expect(tds).toHaveLength(2);

    fireEvent.mouseDown(tds[0], { button: 0 });
    fireEvent.mouseEnter(tds[1]);
    fireEvent.mouseUp(window);

    expect((tds[0] as HTMLElement).className).toContain('bg-[#2383E2]/10');
    expect((tds[1] as HTMLElement).className).toContain('bg-[#2383E2]/10');

    const toggleBtn = screen.getByTestId('formatting-bar-toggle');
    fireEvent.mouseDown(toggleBtn);
    fireEvent.click(toggleBtn);

    expect(screen.getByTestId('formatting-bar')).toBeInTheDocument();
    expect((tds[0] as HTMLElement).className).toContain('bg-[#2383E2]/10');
    expect((tds[1] as HTMLElement).className).toContain('bg-[#2383E2]/10');

    fireEvent.click(screen.getByLabelText('Bold'));
    expect((tds[0].querySelector('span') as HTMLElement).style.fontWeight).toBe('700');
    expect((tds[1].querySelector('span') as HTMLElement).style.fontWeight).toBe('700');
  });

  it('persists formatting via ApiClient.patchBlock across top-level TextBlock, ChecklistBlock, TableBlock, ToggleBlock, and ColumnsBlock', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const note: NoteDto = {
        id: 'n-fmt-persist',
        title: 'Formatting Persist Note',
        color: '#ffffff',
        position: 0,
        isPinned: false,
        isArchived: false,
        createdAt: '',
        updatedAt: '',
        blocks: [
          {
            id: 'b-text',
            noteId: 'n-fmt-persist',
            type: 'text',
            content: { text: 'Hello world', level: 'paragraph' },
            position: 0,
            createdAt: '',
            updatedAt: '',
          },
          {
            id: 'b-check',
            noteId: 'n-fmt-persist',
            type: 'checklist',
            content: { items: [{ id: 'ci-1', text: 'Buy milk', checked: false }] },
            position: 1,
            createdAt: '',
            updatedAt: '',
          },
          {
            id: 'b-table',
            noteId: 'n-fmt-persist',
            type: 'table',
            content: { columns: ['Item', 'Price'], rows: [['Tea', '$5']] },
            position: 2,
            createdAt: '',
            updatedAt: '',
          },
          {
            id: 'b-toggle',
            noteId: 'n-fmt-persist',
            type: 'toggle',
            content: {
              title: 'Toggle Section',
              isOpen: true,
              children: [
                {
                  id: 'nested-t1',
                  type: 'text',
                  content: { text: 'Nested item', level: 'paragraph' },
                },
              ],
            },
            position: 3,
            createdAt: '',
            updatedAt: '',
          },
          {
            id: 'b-cols',
            noteId: 'n-fmt-persist',
            type: 'columns',
            content: {
              leftRatio: 0.5,
              left: [
                {
                  id: 'col-t1',
                  type: 'text',
                  content: { text: 'Column item', level: 'paragraph' },
                },
              ],
              right: [
                {
                  id: 'col-t2',
                  type: 'text',
                  content: { text: 'Other side', level: 'paragraph' },
                },
              ],
            },
            position: 4,
            createdAt: '',
            updatedAt: '',
          },
        ],
      };

      (ApiClient.getNote as any).mockResolvedValueOnce(note);
      (ApiClient.patchBlock as any).mockClear();

      render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
      await screen.findByText('Hello world');

      // Open header FormattingBar
      fireEvent.click(screen.getByRole('button', { name: 'Text formatting' }));
      expect(screen.getByTestId('formatting-bar')).toBeInTheDocument();

      // 1. Top-level TextBlock: Bold + Text color Red on "Hello"
      const topTextEditable = screen.getByText('Hello world').closest('[role="textbox"]') as HTMLElement;
      act(() => {
        topTextEditable.focus();
      });
      setEditableSelectionOffsets(topTextEditable, 0, 5);
      fireEvent.mouseUp(topTextEditable);
      fireEvent.click(screen.getByLabelText('Bold'));
      fireEvent.click(screen.getByLabelText('Text color'));
      fireEvent.click(screen.getByLabelText('Text color: Red'));

      // 2. Top-level ChecklistBlock: Italic + Large text on "milk"
      const checkEditable = screen.getByText('Buy milk').closest('[role="textbox"]') as HTMLElement;
      act(() => {
        checkEditable.focus();
      });
      setEditableSelectionOffsets(checkEditable, 4, 8);
      fireEvent.mouseUp(checkEditable);
      fireEvent.click(screen.getByLabelText('Italic'));
      fireEvent.click(screen.getByLabelText('Large text'));

      // 3. Top-level TableBlock: Bold on "Tea" + cell Background color Green on cell (0,0)
      const tableCellEditable = screen.getByText('Tea').closest('[contenteditable="true"]') as HTMLElement;
      act(() => {
        tableCellEditable.focus();
      });
      setEditableSelectionOffsets(tableCellEditable, 0, 3);
      fireEvent.mouseUp(tableCellEditable);
      fireEvent.click(screen.getByLabelText('Bold'));
      setEditableSelectionOffsets(tableCellEditable, 3, 3);
      fireEvent.mouseUp(tableCellEditable);
      fireEvent.click(screen.getByLabelText('Background color'));
      fireEvent.click(screen.getByLabelText('Background color: Green'));

      // 4. Nested TextBlock inside ToggleBlock: Underline + Text color Blue on "Nested"
      const toggleChildEditable = screen.getByText('Nested item').closest('[role="textbox"]') as HTMLElement;
      act(() => {
        toggleChildEditable.focus();
      });
      setEditableSelectionOffsets(toggleChildEditable, 0, 6);
      fireEvent.mouseUp(toggleChildEditable);
      fireEvent.click(screen.getByLabelText('Underline'));
      fireEvent.click(screen.getByLabelText('Text color'));
      fireEvent.click(screen.getByLabelText('Text color: Blue'));

      // 5. Nested TextBlock inside ColumnsBlock: Small text + Background color Yellow on "Column"
      const colChildEditable = screen.getByText('Column item').closest('[role="textbox"]') as HTMLElement;
      act(() => {
        colChildEditable.focus();
      });
      setEditableSelectionOffsets(colChildEditable, 0, 6);
      fireEvent.mouseUp(colChildEditable);
      fireEvent.click(screen.getByLabelText('Small text'));
      fireEvent.click(screen.getByLabelText('Background color'));
      fireEvent.click(screen.getByLabelText('Background color: Yellow'));

      act(() => {
        vi.advanceTimersByTime(900);
      });

      await waitFor(() => {
        expect(ApiClient.patchBlock).toHaveBeenCalledWith('b-text', {
          contentJson: JSON.stringify({
            text: 'Hello world',
            level: 'paragraph',
            runs: [{ start: 0, end: 5, bold: true, color: 'red' }],
          }),
        });
        expect(ApiClient.patchBlock).toHaveBeenCalledWith('b-check', {
          contentJson: JSON.stringify({
            items: [
              {
                id: 'ci-1',
                text: 'Buy milk',
                checked: false,
                runs: [{ start: 4, end: 8, italic: true, size: 'lg' }],
              },
            ],
          }),
        });
        expect(ApiClient.patchBlock).toHaveBeenCalledWith('b-table', {
          contentJson: JSON.stringify({
            columns: ['Item', 'Price'],
            rows: [['Tea', '$5']],
            cellRuns: [[[{ start: 0, end: 3, bold: true }], undefined]],
            cellBackgrounds: { '0,0': 'green' },
          }),
        });
        expect(ApiClient.patchBlock).toHaveBeenCalledWith('b-toggle', {
          contentJson: JSON.stringify({
            title: 'Toggle Section',
            isOpen: true,
            children: [
              {
                id: 'nested-t1',
                type: 'text',
                content: {
                  text: 'Nested item',
                  level: 'paragraph',
                  runs: [{ start: 0, end: 6, underline: true, color: 'blue' }],
                },
              },
            ],
          }),
        });
        expect(ApiClient.patchBlock).toHaveBeenCalledWith('b-cols', {
          contentJson: JSON.stringify({
            leftRatio: 0.5,
            left: [
              {
                id: 'col-t1',
                type: 'text',
                content: {
                  text: 'Column item',
                  level: 'paragraph',
                  runs: [{ start: 0, end: 6, size: 'sm', bg: 'yellow' }],
                },
              },
            ],
            right: [
              {
                id: 'col-t2',
                type: 'text',
                content: { text: 'Other side', level: 'paragraph' },
              },
            ],
          }),
        });
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('preserves text runs during block normalization and text-to-text Turn Into conversion', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const styledNote: NoteDto = {
        id: 'n-runs-preserve',
        title: 'Preserve Runs',
        color: '#ffffff',
        position: 0,
        isPinned: false,
        isArchived: false,
        createdAt: '',
        updatedAt: '',
        blocks: [
          {
            id: 'b-styled',
            noteId: 'n-runs-preserve',
            type: 'text',
            content: {
              text: 'Styled text',
              level: 'paragraph',
              runs: [{ start: 0, end: 6, bold: true, color: 'purple' }],
            },
            position: 0,
            createdAt: '',
            updatedAt: '',
          },
        ],
      };

      (ApiClient.getNote as any).mockResolvedValueOnce(styledNote);
      (ApiClient.patchBlock as any).mockClear();

      render(<BlockEditorModal note={styledNote} onClose={() => {}} onNoteUpdated={() => {}} />);

      const styledSpan = await screen.findByText('Styled');
      expect(styledSpan.style.fontWeight).toBe('700');

      const handleBtn = screen.getByRole('button', { name: /drag to move or click for options/i });
      fireEvent.click(handleBtn);
      const menu = screen.getByTestId('block-options-menu');
      fireEvent.click(within(menu).getByRole('button', { name: /heading 1/i }));

      act(() => {
        vi.advanceTimersByTime(900);
      });

      await waitFor(() => {
        expect(ApiClient.patchBlock).toHaveBeenCalledWith('b-styled', {
          contentJson: JSON.stringify({
            text: 'Styled text',
            level: 'h1',
            runs: [{ start: 0, end: 6, bold: true, color: 'purple' }],
          }),
        });
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('replaces an empty top-level contentEditable TextBlock with a table on tabular paste', async () => {
    const note: NoteDto = {
      id: 'n-top-paste',
      title: 'Top Paste Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-empty',
          noteId: 'n-top-paste',
          type: 'text',
          content: { text: '', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-keep',
          noteId: 'n-top-paste',
          type: 'text',
          content: { text: 'Keep me', level: 'paragraph' },
          position: 1,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    (ApiClient.getNote as any).mockResolvedValueOnce(note);
    (ApiClient.deleteBlock as any).mockClear();
    (ApiClient.addBlock as any).mockClear();

    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    const editables = await screen.findAllByPlaceholderText('Type something or type "/" for commands...');
    const emptyEditable = editables[0];

    // Clicking inside a contentEditable block must not trigger canvas addBlock
    fireEvent.click(screen.getByText('Keep me'));
    expect(ApiClient.addBlock).not.toHaveBeenCalled();

    // Pasting TSV inside empty top-level contentEditable TextBlock replaces it with a table
    fireEvent.paste(emptyEditable, {
      clipboardData: {
        getData: (type: string) => (type === 'text/plain' ? 'Col 1\tCol 2\nVal 1\tVal 2' : ''),
      },
    });

    await waitFor(() => {
      expect(ApiClient.deleteBlock).toHaveBeenCalledWith('b-empty');
      expect(ApiClient.addBlock).toHaveBeenCalledWith(
        'n-top-paste',
        'table',
        JSON.stringify({
          columns: ['Col 1', 'Col 2'],
          rows: [['Val 1', 'Val 2']],
          hasHeaderRow: true,
          hasHeaderColumn: false,
          fitToWidth: false,
        }),
        expect.any(Number)
      );
    });
  });

  it('keeps Undo and Redo disabled initially when opening a 0-block note that auto-adds a starter text block', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const emptyNote: NoteDto = {
        id: 'n-zero-undo',
        title: 'Blank Note',
        color: '#ffffff',
        position: 0,
        isPinned: false,
        isArchived: false,
        createdAt: '',
        updatedAt: '',
        blocks: [],
      };
      (ApiClient.getNote as any).mockResolvedValueOnce(emptyNote);
      (ApiClient.addBlock as any).mockClear().mockResolvedValueOnce({
        id: 'b-starter-1',
        noteId: 'n-zero-undo',
        type: 'text',
        contentJson: JSON.stringify({ text: '', level: 'paragraph' }),
        position: 0,
        createdAt: '',
        updatedAt: '',
      });
      (ApiClient.deleteBlock as any).mockClear();

      render(<BlockEditorModal note={emptyNote} onClose={() => {}} onNoteUpdated={() => {}} />);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });

      expect(await screen.findByPlaceholderText('Type something or type "/" for commands...')).toBeInTheDocument();

      fireEvent.click(screen.getByTestId('formatting-bar-toggle'));
      expect(screen.getByTestId('formatting-undo-btn')).toBeDisabled();
      expect(screen.getByTestId('formatting-redo-btn')).toBeDisabled();

      // Pressing Ctrl+Z at baseline must be a no-op and keep the starter block
      fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
      expect(ApiClient.deleteBlock).not.toHaveBeenCalled();
      expect(screen.getByPlaceholderText('Type something or type "/" for commands...')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('supports whole-note Ctrl+Z/Cmd+Z undo and Ctrl+Y/Cmd+Shift+Z redo for title, text typing, Bold formatting, and checklist toggle even while FormattingBar is collapsed', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      vi.setSystemTime(new Date('2026-12-02T10:00:00.000Z'));
      const note: NoteDto = {
        id: 'n-undo-basic',
        title: 'Start Title',
        color: '#ffffff',
        position: 0,
        isPinned: false,
        isArchived: false,
        createdAt: '',
        updatedAt: '',
        blocks: [
          {
            id: 'b-text-1',
            noteId: 'n-undo-basic',
            type: 'text',
            content: { text: 'Hello world', level: 'paragraph' },
            position: 0,
            createdAt: '',
            updatedAt: '',
          },
          {
            id: 'b-check-1',
            noteId: 'n-undo-basic',
            type: 'checklist',
            content: { items: [{ id: 'ci-1', text: 'Task 1', checked: false }] },
            position: 1,
            createdAt: '',
            updatedAt: '',
          },
        ],
      };
      (ApiClient.getNote as any).mockResolvedValueOnce(note);
      (ApiClient.patchBlock as any).mockClear();
      (ApiClient.updateNote as any).mockClear();

      render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
      await screen.findByText('Hello world');

      expect(screen.queryByTestId('formatting-bar')).not.toBeInTheDocument();

      // 1. Edit title continuously within 700ms -> coalesces into one step
      const titleInput = screen.getByDisplayValue('Start Title');
      fireEvent.change(titleInput, { target: { value: 'Start Title A' } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });
      fireEvent.change(titleInput, { target: { value: 'Start Title AB' } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(900);
      });

      // 2. Type in text block
      const textEditable = screen.getByText('Hello world').closest('[role="textbox"]') as HTMLElement;
      textEditable.textContent = 'Hello world!';
      fireEvent.input(textEditable);

      // 3. Apply Bold formatting via FormattingBar, then close FormattingBar
      fireEvent.click(screen.getByTestId('formatting-bar-toggle'));
      expect(screen.getByTestId('formatting-bar')).toBeInTheDocument();
      act(() => {
        textEditable.focus();
      });
      setEditableSelectionOffsets(textEditable, 0, 5);
      fireEvent.mouseUp(textEditable);
      fireEvent.click(screen.getByLabelText('Bold'));
      expect(screen.getByText('Hello').style.fontWeight).toBe('700');

      fireEvent.click(screen.getByTestId('formatting-bar-toggle'));
      expect(screen.queryByTestId('formatting-bar')).not.toBeInTheDocument();

      // 4. Toggle checklist item
      const checkbox = screen.getByRole('checkbox', { name: 'Task 1' });
      fireEvent.click(checkbox);
      expect(checkbox).toHaveAttribute('aria-checked', 'true');

      // Undo step-by-step while FormattingBar is collapsed
      await act(async () => {
        fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
      });
      expect(screen.getByRole('checkbox', { name: 'Task 1' })).toHaveAttribute('aria-checked', 'false');

      await act(async () => {
        fireEvent.keyDown(window, { key: 'z', metaKey: true });
      });
      expect(screen.getByText('Hello world!').style.fontWeight).not.toBe('700');

      await act(async () => {
        fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
      });
      expect(screen.getByText('Hello world')).toBeInTheDocument();
      expect(screen.queryByText('Hello world!')).not.toBeInTheDocument();

      await act(async () => {
        fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
      });
      expect(screen.getByDisplayValue('Start Title')).toBeInTheDocument();

      // Redo step-by-step while FormattingBar is collapsed
      await act(async () => {
        fireEvent.keyDown(window, { key: 'y', ctrlKey: true });
      });
      expect(screen.getByDisplayValue('Start Title AB')).toBeInTheDocument();

      await act(async () => {
        fireEvent.keyDown(window, { key: 'Z', metaKey: true, shiftKey: true });
      });
      expect(screen.getByText('Hello world!')).toBeInTheDocument();

      await act(async () => {
        fireEvent.keyDown(window, { key: 'Z', ctrlKey: true, shiftKey: true });
      });
      expect(screen.getByText('Hello').style.fontWeight).toBe('700');

      await act(async () => {
        fireEvent.keyDown(window, { key: 'y', ctrlKey: true });
      });
      expect(screen.getByRole('checkbox', { name: 'Task 1' })).toHaveAttribute('aria-checked', 'true');
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps pasted text as a discrete undo step after coalesced typing', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const note: NoteDto = {
        id: 'n-paste-history',
        title: 'Paste History',
        color: '#ffffff',
        position: 0,
        isPinned: false,
        isArchived: false,
        createdAt: '',
        updatedAt: '',
        blocks: [
          {
            id: 'b-paste-history',
            noteId: 'n-paste-history',
            type: 'text',
            content: { text: 'Hello', level: 'paragraph' },
            position: 0,
            createdAt: '',
            updatedAt: '',
          },
        ],
      };
      (ApiClient.getNote as any).mockResolvedValueOnce(note);

      render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
      await screen.findByText('Hello');

      const editable = screen.getByText('Hello').closest('[role="textbox"]') as HTMLElement;
      editable.textContent = 'Hello w';
      fireEvent.input(editable);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });

      editable.textContent = 'Hello world';
      fireEvent.input(editable);
      setEditableSelectionOffsets(editable, 'Hello world'.length, 'Hello world'.length);
      fireEvent.paste(editable, {
        clipboardData: { getData: (type: string) => (type === 'text/plain' ? '!' : '') },
      });
      expect(screen.getByText('Hello world!')).toBeInTheDocument();

      await act(async () => {
        fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
      });
      expect(screen.getByText('Hello world')).toBeInTheDocument();
      expect(screen.queryByText('Hello world!')).not.toBeInTheDocument();

      await act(async () => {
        fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
      });
      expect(screen.getByText('Hello')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps pasted checklist text discrete after coalesced item typing', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const note: NoteDto = {
        id: 'n-checklist-paste-history',
        title: 'Checklist Paste History',
        color: '#ffffff',
        position: 0,
        isPinned: false,
        isArchived: false,
        createdAt: '',
        updatedAt: '',
        blocks: [
          {
            id: 'b-checklist-paste-history',
            noteId: 'n-checklist-paste-history',
            type: 'checklist',
            content: { items: [{ id: 'i-paste-history', text: 'Milk', checked: false }] },
            position: 0,
            createdAt: '',
            updatedAt: '',
          },
        ],
      };
      (ApiClient.getNote as any).mockResolvedValueOnce(note);

      render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
      const editable = await screen.findByRole('textbox', { name: 'To-do item: Milk' });
      editable.textContent = 'Milk!';
      fireEvent.input(editable);
      setEditableSelectionOffsets(editable, 'Milk!'.length, 'Milk!'.length);
      fireEvent.paste(editable, {
        clipboardData: { getData: (type: string) => (type === 'text/plain' ? ' cheese' : '') },
      });
      expect(
        screen.getByRole('textbox', { name: 'To-do item: Milk! cheese' }),
      ).toBeInTheDocument();

      await act(async () => {
        fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
      });
      expect(screen.getByRole('textbox', { name: 'To-do item: Milk!' })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('undoes a slash-command block conversion directly back to the original content', async () => {
    const note: NoteDto = {
      id: 'n-slash-history',
      title: 'Slash History',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-slash-history',
          noteId: 'n-slash-history',
          type: 'text',
          content: { text: '', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };
    (ApiClient.getNote as any).mockResolvedValueOnce(note);

    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    const editable = await screen.findByPlaceholderText(
      'Type something or type "/" for commands...',
    ) as HTMLElement;
    editable.textContent = '/todo';
    setEditableSelectionOffsets(editable, '/todo'.length, '/todo'.length);
    fireEvent.input(editable);
    fireEvent.click(await screen.findByText('To-do list'));
    await screen.findByRole('checkbox');

    await act(async () => {
      fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    });

    expect(await screen.findByText('/todo')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('supports Ctrl+Z undo and Ctrl+Y redo for block reordering, Turn Into conversion, splitting columns, and block deletion', async () => {
    const note: NoteDto = {
      id: 'n-undo-struct',
      title: 'Structural Undo Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b1',
          noteId: 'n-undo-struct',
          type: 'text',
          content: { text: 'Alpha', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b2',
          noteId: 'n-undo-struct',
          type: 'text',
          content: { text: 'Beta', level: 'paragraph' },
          position: 1,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    (ApiClient.getNote as any).mockResolvedValueOnce(note);
    (ApiClient.reorderBlocks as any).mockClear();
    (ApiClient.deleteBlock as any).mockClear();
    (ApiClient.addBlock as any).mockClear();

    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    await screen.findByText('Alpha');

    // 1. Reorder b1 below b2
    const handles = screen.getAllByRole('button', { name: /drag to move or click for options/i });
    const wrappers = handles.map(h => h.closest('[data-testid="block-wrapper"]')!);
    fireEvent.dragStart(handles[0], { dataTransfer: { effectAllowed: 'move' } });
    fireEvent.dragOver(wrappers[1], { dataTransfer: { dropEffect: 'move' } });
    fireEvent.drop(wrappers[1], { dataTransfer: { dropEffect: 'move' } });
    expect(ApiClient.reorderBlocks).toHaveBeenCalledWith('n-undo-struct', ['b2', 'b1']);

    await act(async () => {
      fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    });
    await waitFor(() => {
      expect(ApiClient.reorderBlocks).toHaveBeenLastCalledWith('n-undo-struct', ['b1', 'b2']);
    });

    await act(async () => {
      fireEvent.keyDown(window, { key: 'y', ctrlKey: true });
    });
    await waitFor(() => {
      expect(ApiClient.reorderBlocks).toHaveBeenLastCalledWith('n-undo-struct', ['b2', 'b1']);
    });

    // Undo reorder back to [b1, b2]
    await act(async () => {
      fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    });
    await waitFor(() => {
      expect(ApiClient.reorderBlocks).toHaveBeenLastCalledWith('n-undo-struct', ['b1', 'b2']);
    });

    // 2. Turn Into checklist on b1
    (ApiClient.addBlock as any).mockResolvedValueOnce({
      id: 'srv-check-1',
      noteId: 'n-undo-struct',
      type: 'checklist',
      contentJson: JSON.stringify({ items: [{ id: 'ci-conv', text: 'Alpha', checked: false }] }),
      position: 0,
      createdAt: '',
      updatedAt: '',
    });
    const handlesAfterReorder = screen.getAllByRole('button', { name: /drag to move or click for options/i });
    fireEvent.click(handlesAfterReorder[0]);
    const menu1 = screen.getByTestId('block-options-menu');
    fireEvent.click(within(menu1).getByRole('button', { name: /to-do list/i }));

    await waitFor(() => {
      expect(screen.getByRole('checkbox')).toBeInTheDocument();
      expect(ApiClient.addBlock).toHaveBeenCalledWith('n-undo-struct', 'checklist', expect.any(String), 0);
    });

    // Undo Turn Into -> restores text block
    (ApiClient.addBlock as any).mockResolvedValueOnce({
      id: 'srv-text-restored',
      noteId: 'n-undo-struct',
      type: 'text',
      contentJson: JSON.stringify({ text: 'Alpha', level: 'paragraph' }),
      position: 0,
      createdAt: '',
      updatedAt: '',
    });
    await act(async () => {
      fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    });
    await waitFor(() => {
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
      expect(screen.getByText('Alpha')).toBeInTheDocument();
    });

    // Redo Turn Into -> checklist returns
    (ApiClient.addBlock as any).mockResolvedValueOnce({
      id: 'srv-check-redone',
      noteId: 'n-undo-struct',
      type: 'checklist',
      contentJson: JSON.stringify({ items: [{ id: 'ci-conv-2', text: 'Alpha', checked: false }] }),
      position: 0,
      createdAt: '',
      updatedAt: '',
    });
    await act(async () => {
      fireEvent.keyDown(window, { key: 'Z', metaKey: true, shiftKey: true });
    });
    await waitFor(() => {
      expect(screen.getByRole('checkbox')).toBeInTheDocument();
    });

    // Undo back to two text blocks
    (ApiClient.addBlock as any).mockResolvedValueOnce({
      id: 'srv-text-1b',
      noteId: 'n-undo-struct',
      type: 'text',
      contentJson: JSON.stringify({ text: 'Alpha', level: 'paragraph' }),
      position: 0,
      createdAt: '',
      updatedAt: '',
    });
    await act(async () => {
      fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    });
    await waitFor(() => {
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    });

    // 3. Split b2 onto b1's right drop zone -> columns block
    const splitHandles = screen.getAllByRole('button', { name: /drag to move or click for options/i });
    const rightDropZones = screen.getAllByTestId('block-right-drop-zone');
    const dataTransfer = {
      effectAllowed: 'move',
      dropEffect: 'move',
      setData: vi.fn(),
      getData: vi.fn((k: string) => (k === 'application/x-notebook-block-id' ? 'b2' : '')),
      types: ['application/x-notebook-block-id'],
    };
    (ApiClient.addBlock as any).mockResolvedValueOnce({
      id: 'srv-cols-1',
      noteId: 'n-undo-struct',
      type: 'columns',
      contentJson: JSON.stringify({ leftRatio: 0.5, left: [], right: [] }),
      position: 0,
      createdAt: '',
      updatedAt: '',
    });
    fireEvent.dragStart(splitHandles[1], { dataTransfer });
    fireEvent.dragOver(rightDropZones[0], { dataTransfer });
    fireEvent.drop(rightDropZones[0], { dataTransfer });

    await waitFor(() => {
      expect(screen.getByTestId('columns-block-container')).toBeInTheDocument();
    });

    // Undo split columns -> both top-level blocks return
    (ApiClient.addBlock as any)
      .mockResolvedValueOnce({
        id: 'srv-alpha-2',
        noteId: 'n-undo-struct',
        type: 'text',
        contentJson: JSON.stringify({ text: 'Alpha', level: 'paragraph' }),
        position: 0,
        createdAt: '',
        updatedAt: '',
      })
      .mockResolvedValueOnce({
        id: 'srv-beta-2',
        noteId: 'n-undo-struct',
        type: 'text',
        contentJson: JSON.stringify({ text: 'Beta', level: 'paragraph' }),
        position: 1,
        createdAt: '',
        updatedAt: '',
      });
    await act(async () => {
      fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    });
    await waitFor(() => {
      expect(screen.queryByTestId('columns-block-container')).not.toBeInTheDocument();
      expect(screen.getByText('Alpha')).toBeInTheDocument();
      expect(screen.getByText('Beta')).toBeInTheDocument();
    });

    // Redo split columns
    (ApiClient.addBlock as any).mockResolvedValueOnce({
      id: 'srv-cols-2',
      noteId: 'n-undo-struct',
      type: 'columns',
      contentJson: JSON.stringify({ leftRatio: 0.5, left: [], right: [] }),
      position: 0,
      createdAt: '',
      updatedAt: '',
    });
    await act(async () => {
      fireEvent.keyDown(window, { key: 'y', ctrlKey: true });
    });
    await waitFor(() => {
      expect(screen.getByTestId('columns-block-container')).toBeInTheDocument();
    });

    // Undo split columns back to 2 blocks
    (ApiClient.addBlock as any)
      .mockResolvedValueOnce({
        id: 'srv-alpha-3',
        noteId: 'n-undo-struct',
        type: 'text',
        contentJson: JSON.stringify({ text: 'Alpha', level: 'paragraph' }),
        position: 0,
        createdAt: '',
        updatedAt: '',
      })
      .mockResolvedValueOnce({
        id: 'srv-beta-3',
        noteId: 'n-undo-struct',
        type: 'text',
        contentJson: JSON.stringify({ text: 'Beta', level: 'paragraph' }),
        position: 1,
        createdAt: '',
        updatedAt: '',
      });
    await act(async () => {
      fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    });
    await waitFor(() => {
      expect(screen.queryByTestId('columns-block-container')).not.toBeInTheDocument();
      expect(screen.getByText('Beta')).toBeInTheDocument();
    });

    // 4. Delete Beta block, then Undo -> restored, Redo -> deleted
    const finalHandles = screen.getAllByRole('button', { name: /drag to move or click for options/i });
    fireEvent.click(finalHandles[1]);
    const deleteMenu = screen.getByTestId('block-options-menu');
    fireEvent.click(within(deleteMenu).getByRole('button', { name: /delete block/i }));
    expect(screen.queryByText('Beta')).not.toBeInTheDocument();

    (ApiClient.addBlock as any).mockResolvedValueOnce({
      id: 'srv-beta-restored',
      noteId: 'n-undo-struct',
      type: 'text',
      contentJson: JSON.stringify({ text: 'Beta', level: 'paragraph' }),
      position: 1,
      createdAt: '',
      updatedAt: '',
    });
    await act(async () => {
      fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    });
    await waitFor(() => {
      expect(screen.getByText('Beta')).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.keyDown(window, { key: 'y', ctrlKey: true });
    });
    await waitFor(() => {
      expect(screen.queryByText('Beta')).not.toBeInTheDocument();
    });
  });

  it('cancels pending 800ms debounced patchBlock and updateNote timers immediately on Ctrl+Z Undo', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const note: NoteDto = {
        id: 'n-debounce-cancel',
        title: 'Original Title',
        color: '#ffffff',
        position: 0,
        isPinned: false,
        isArchived: false,
        createdAt: '',
        updatedAt: '',
        blocks: [
          {
            id: 'b-deb-1',
            noteId: 'n-debounce-cancel',
            type: 'text',
            content: { text: 'Original body', level: 'paragraph' },
            position: 0,
            createdAt: '',
            updatedAt: '',
          },
        ],
      };
      (ApiClient.getNote as any).mockResolvedValueOnce(note);
      (ApiClient.patchBlock as any).mockClear();
      (ApiClient.updateNote as any).mockClear();

      render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
      await screen.findByText('Original body');

      // 1. Edit block text (schedules 800ms patchBlock timer) then undo before 800ms
      const editable = screen.getByText('Original body').closest('[role="textbox"]') as HTMLElement;
      editable.textContent = 'Stale unsaved body';
      fireEvent.input(editable);

      await act(async () => {
        fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
      });
      expect(screen.getByText('Original body')).toBeInTheDocument();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1500);
      });
      expect(ApiClient.patchBlock).not.toHaveBeenCalled();

      // 2. Edit title (schedules 800ms updateNote timer) then undo before 800ms
      fireEvent.change(screen.getByDisplayValue('Original Title'), {
        target: { value: 'Stale Unsaved Title' },
      });

      await act(async () => {
        fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
      });
      expect(screen.getByDisplayValue('Original Title')).toBeInTheDocument();

      // Advance past 800ms and verify no stale pre-undo payloads are sent
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1500);
      });

      expect(ApiClient.patchBlock).not.toHaveBeenCalled();
      expect(ApiClient.updateNote).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not intercept Ctrl+Z or Cmd+Z during IME composition or when altKey is pressed', async () => {
    const note: NoteDto = {
      id: 'n-ime-guard',
      title: 'IME Guard',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-ime-1',
          noteId: 'n-ime-guard',
          type: 'text',
          content: { text: 'Base text', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };
    (ApiClient.getNote as any).mockResolvedValueOnce(note);

    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    await screen.findByText('Base text');

    const editable = screen.getByText('Base text').closest('[role="textbox"]') as HTMLElement;
    editable.textContent = 'Edited text';
    fireEvent.input(editable);
    expect(screen.getByText('Edited text')).toBeInTheDocument();

    // 1. isComposing: true -> must NOT intercept or undo
    const composingEvent = new KeyboardEvent('keydown', {
      key: 'z',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(composingEvent, 'isComposing', { value: true });
    act(() => {
      window.dispatchEvent(composingEvent);
    });
    expect(composingEvent.defaultPrevented).toBe(false);
    expect(screen.getByText('Edited text')).toBeInTheDocument();

    // 2. keyCode === 229 -> must NOT intercept or undo
    const keyCode229Event = new KeyboardEvent('keydown', {
      key: 'z',
      metaKey: true,
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(keyCode229Event, 'keyCode', { value: 229 });
    act(() => {
      window.dispatchEvent(keyCode229Event);
    });
    expect(keyCode229Event.defaultPrevented).toBe(false);
    expect(screen.getByText('Edited text')).toBeInTheDocument();

    // 3. altKey: true -> must NOT intercept or undo
    const altEvent = new KeyboardEvent('keydown', {
      key: 'z',
      ctrlKey: true,
      altKey: true,
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      window.dispatchEvent(altEvent);
    });
    expect(altEvent.defaultPrevented).toBe(false);
    expect(screen.getByText('Edited text')).toBeInTheDocument();

    // 4. Clean Cmd+Z -> intercepts and undoes
    const cleanCmdZ = new KeyboardEvent('keydown', {
      key: 'z',
      metaKey: true,
      bubbles: true,
      cancelable: true,
    });
    await act(async () => {
      window.dispatchEvent(cleanCmdZ);
    });
    expect(cleanCmdZ.defaultPrevented).toBe(true);
    expect(screen.getByText('Base text')).toBeInTheDocument();
  });

  it('triggers Undo/Redo from FormattingBar buttons and ignores Pin, ColorPalette, Move to Space, and isFullWidth', async () => {
    const note: NoteDto = {
      id: 'n-bar-buttons',
      title: 'Metadata Exclusion Note',
      color: '#ffffff',
      spaceId: null,
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-doc-1',
          noteId: 'n-bar-buttons',
          type: 'text',
          content: { text: 'Initial content', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };
    const spaces = [{ id: 's-work', name: 'Work', parentSpaceId: null, position: 0, createdAt: '' }];
    (ApiClient.getNote as any).mockResolvedValueOnce(note);

    render(
      <BlockEditorModal
        note={note}
        spaces={spaces}
        onClose={() => {}}
        onNoteUpdated={() => {}}
      />
    );
    await screen.findByText('Initial content');

    fireEvent.click(screen.getByTestId('formatting-bar-toggle'));
    const undoBtn = screen.getByTestId('formatting-undo-btn');
    const redoBtn = screen.getByTestId('formatting-redo-btn');
    expect(undoBtn).toBeDisabled();
    expect(redoBtn).toBeDisabled();

    // Non-document actions: Pin, ColorPalette, Move to Space, isFullWidth
    fireEvent.click(screen.getByRole('button', { name: 'Pin note' }));
    expect(screen.getByRole('button', { name: 'Unpin' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Change color' }));
    fireEvent.click(screen.getByRole('button', { name: 'Coral' }));

    fireEvent.click(screen.getByTitle('Note options'));
    fireEvent.click(screen.getByRole('switch', { name: /toggle full width/i }));
    fireEvent.click(screen.getByRole('button', { name: /change folder/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Work' }));

    // None of those metadata/UI changes push Undo history
    expect(undoBtn).toBeDisabled();
    expect(redoBtn).toBeDisabled();

    // Document edit enables Undo
    const editable = screen.getByText('Initial content').closest('[role="textbox"]') as HTMLElement;
    editable.textContent = 'Updated content';
    fireEvent.input(editable);

    expect(undoBtn).not.toBeDisabled();
    expect(redoBtn).toBeDisabled();

    // Click Undo button in FormattingBar
    await act(async () => {
      fireEvent.click(undoBtn);
    });
    expect(screen.getByText('Initial content')).toBeInTheDocument();
    expect(undoBtn).toBeDisabled();
    expect(redoBtn).not.toBeDisabled();

    // Non-document state stayed intact
    expect(screen.getByRole('button', { name: 'Unpin' })).toBeInTheDocument();
    expect(screen.getByTestId('note-content-column')).toHaveClass('max-w-full');

    // Click Redo button in FormattingBar
    await act(async () => {
      fireEvent.click(redoBtn);
    });
    expect(screen.getByText('Updated content')).toBeInTheDocument();
    expect(undoBtn).not.toBeDisabled();
    expect(redoBtn).toBeDisabled();
  });

  it('resets undo/redo history cleanly when switching notes so Undo in Note B never restores Note A blocks', async () => {
    const noteA: NoteDto = {
      id: 'note-switch-a',
      title: 'Note A',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'ba-1',
          noteId: 'note-switch-a',
          type: 'text',
          content: { text: 'Note A block', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };
    const noteB: NoteDto = {
      id: 'note-switch-b',
      title: 'Note B',
      color: '#ffffff',
      position: 1,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'bb-1',
          noteId: 'note-switch-b',
          type: 'text',
          content: { text: 'Note B block', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    (ApiClient.getNote as any)
      .mockResolvedValueOnce(noteA)
      .mockResolvedValueOnce(noteB);

    const { rerender } = render(
      <BlockEditorModal note={noteA} onClose={() => {}} onNoteUpdated={() => {}} />
    );
    await screen.findByText('Note A block');

    // Edit Note A and open FormattingBar -> Undo enabled
    const editableA = screen.getByText('Note A block').closest('[role="textbox"]') as HTMLElement;
    editableA.textContent = 'Note A edited';
    fireEvent.input(editableA);

    fireEvent.click(screen.getByTestId('formatting-bar-toggle'));
    expect(screen.getByTestId('formatting-undo-btn')).not.toBeDisabled();

    // Switch to Note B
    rerender(<BlockEditorModal note={noteB} onClose={() => {}} onNoteUpdated={() => {}} />);
    await screen.findByText('Note B block');

    expect(screen.getByTestId('formatting-undo-btn')).toBeDisabled();
    expect(screen.getByTestId('formatting-redo-btn')).toBeDisabled();

    // Pressing Ctrl+Z in Note B must NOT restore Note A blocks or title
    await act(async () => {
      fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    });
    expect(screen.getByDisplayValue('Note B')).toBeInTheDocument();
    expect(screen.getByText('Note B block')).toBeInTheDocument();
    expect(screen.queryByText('Note A block')).not.toBeInTheDocument();
    expect(screen.queryByText('Note A edited')).not.toBeInTheDocument();
  });

  it('renders retry-sync-btn inside floating-editor-toolbar-container on reconciliation failure, preserves restored UI, and replays remaining sync on click', async () => {
    const note: NoteDto = {
      id: 'n-retry-sync',
      title: 'Retry Sync Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-keep',
          noteId: 'n-retry-sync',
          type: 'text',
          content: { text: 'Keep block', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-restore',
          noteId: 'n-retry-sync',
          type: 'text',
          content: { text: 'Restore on undo', level: 'paragraph' },
          position: 1,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    (ApiClient.getNote as any).mockResolvedValueOnce(note);
    (ApiClient.deleteBlock as any).mockClear();
    (ApiClient.addBlock as any).mockClear();

    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    await screen.findByText('Restore on undo');

    // Delete second block successfully
    const handles = screen.getAllByRole('button', { name: /drag to move or click for options/i });
    fireEvent.click(handles[1]);
    fireEvent.click(within(screen.getByTestId('block-options-menu')).getByRole('button', { name: /delete block/i }));
    await waitFor(() => {
      expect(ApiClient.deleteBlock).toHaveBeenCalledWith('b-restore');
    });
    expect(screen.queryByText('Restore on undo')).not.toBeInTheDocument();

    // Fail reconciliation addBlock on Undo
    (ApiClient.addBlock as any).mockRejectedValueOnce(new Error('Network failure'));
    await act(async () => {
      fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    });

    // Restored UI state stays intact and retry-sync-btn renders inside floating-editor-toolbar-container
    expect(screen.getByText('Restore on undo')).toBeInTheDocument();
    const retryBtn = await screen.findByTestId('retry-sync-btn');
    const floatingToolbarContainer = screen.getByTestId('floating-editor-toolbar-container');
    expect(floatingToolbarContainer).toContainElement(retryBtn);
    expect(screen.getByText('Restore on undo')).toBeInTheDocument();

    // Click Retry -> remaining addBlock replays and clears syncError
    (ApiClient.addBlock as any).mockResolvedValueOnce({
      id: 'srv-restored-b2',
      noteId: 'n-retry-sync',
      type: 'text',
      contentJson: JSON.stringify({ text: 'Restore on undo', level: 'paragraph' }),
      position: 1,
      createdAt: '',
      updatedAt: '',
    });

    await act(async () => {
      fireEvent.click(retryBtn);
    });

    await waitFor(() => {
      expect(ApiClient.addBlock).toHaveBeenCalledTimes(2);
      expect(screen.queryByTestId('retry-sync-btn')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Restore on undo')).toBeInTheDocument();
  });

  it('seeds history with loaded linked note on internal handleOpenNote without onOpenNote prop so Ctrl+Z restores linked note rather than EMPTY_SNAPSHOT', async () => {
    const sourceNote: NoteDto = {
      id: 'n-source-internal',
      title: 'Source Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-src-1',
          noteId: 'n-source-internal',
          type: 'text',
          content: { text: 'Source text', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };
    const linkedNote: NoteDto = {
      id: 'n-linked-internal',
      title: 'Linked Note',
      color: '#ffffff',
      position: 1,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-lnk-1',
          noteId: 'n-linked-internal',
          type: 'text',
          content: { text: 'Linked initial text', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    const origGetNote = (ApiClient.getNote as any).getMockImplementation();
    const origGetBacklinks = (ApiClient.getBacklinks as any).getMockImplementation();
    try {
      (ApiClient.getNote as any).mockImplementation(async (id: string) =>
        id === 'n-linked-internal' ? linkedNote : sourceNote
      );
      (ApiClient.getBacklinks as any).mockImplementation(async (id: string) =>
        id === 'n-source-internal' ? [linkedNote] : []
      );

      render(<BlockEditorModal note={sourceNote} onClose={() => {}} onNoteUpdated={() => {}} />);
      await screen.findByText('Source text');

      // Navigate internally via hero backlinks menu (no onOpenNote prop provided)
      fireEvent.click(screen.getByTestId('hero-stat-linked'));
      const backlinkBtn = await screen.findByRole('menuitem', { name: /linked note/i });
      fireEvent.click(backlinkBtn);

      await screen.findByText('Linked initial text');
      expect(screen.getByDisplayValue('Linked Note')).toBeInTheDocument();

      // Open FormattingBar: linked note starts at clean baseline (Undo disabled)
      fireEvent.click(screen.getByTestId('formatting-bar-toggle'));
      expect(screen.getByTestId('formatting-undo-btn')).toBeDisabled();

      // Edit the linked note once
      const editable = screen.getByText('Linked initial text').closest('[role="textbox"]') as HTMLElement;
      editable.textContent = 'Linked edited text';
      fireEvent.input(editable);
      expect(screen.getByText('Linked edited text')).toBeInTheDocument();
      expect(screen.getByTestId('formatting-undo-btn')).not.toBeDisabled();

      // Ctrl+Z must restore the linked note's loaded blocks & title (NOT EMPTY_SNAPSHOT)
      await act(async () => {
        fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
      });

      expect(screen.getByDisplayValue('Linked Note')).toBeInTheDocument();
      expect(screen.getByText('Linked initial text')).toBeInTheDocument();
      expect(screen.queryByText('Linked edited text')).not.toBeInTheDocument();
      expect(screen.getByTestId('formatting-undo-btn')).toBeDisabled();
    } finally {
      (ApiClient.getNote as any).mockImplementation(origGetNote);
      (ApiClient.getBacklinks as any).mockImplementation(origGetBacklinks);
    }
  });

  it('re-reconciles server back to restored snapshot when an in-flight patchBlock or updateNote resolves after Ctrl+Z Undo', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const origPatchBlock = (ApiClient.patchBlock as any).getMockImplementation();
    const origUpdateNote = (ApiClient.updateNote as any).getMockImplementation();
    try {
      const note: NoteDto = {
        id: 'n-inflight-stale',
        title: 'Original Title',
        color: '#ffffff',
        position: 0,
        isPinned: false,
        isArchived: false,
        createdAt: '',
        updatedAt: '',
        blocks: [
          {
            id: 'b-inflight-1',
            noteId: 'n-inflight-stale',
            type: 'text',
            content: { text: 'Original text', level: 'paragraph' },
            position: 0,
            createdAt: '',
            updatedAt: '',
          },
        ],
      };

      (ApiClient.getNote as any).mockResolvedValueOnce(note);
      (ApiClient.patchBlock as any).mockClear();
      (ApiClient.updateNote as any).mockClear();

      render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
      await screen.findByText('Original text');

      // Part A: in-flight patchBlock resolves AFTER Ctrl+Z
      let resolveStalePatch!: (v: unknown) => void;
      const stalePatchPromise = new Promise(resolve => {
        resolveStalePatch = resolve;
      });
      (ApiClient.patchBlock as any).mockImplementationOnce(() => stalePatchPromise);

      const editable = screen.getByText('Original text').closest('[role="textbox"]') as HTMLElement;
      editable.textContent = 'Stale in-flight text';
      fireEvent.input(editable);

      // Trigger 800ms autosave so patchBlock('b-inflight-1', ...) is in-flight
      await act(async () => {
        await vi.advanceTimersByTimeAsync(850);
      });
      expect(ApiClient.patchBlock).toHaveBeenCalledTimes(1);
      expect(ApiClient.patchBlock).toHaveBeenCalledWith('b-inflight-1', {
        contentJson: JSON.stringify({ text: 'Stale in-flight text', level: 'paragraph' }),
      });

      // Press Ctrl+Z while patchBlock is still pending
      await act(async () => {
        fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
      });
      expect(screen.getByText('Original text')).toBeInTheDocument();

      // Now resolve the stale in-flight patchBlock -> server must re-reconcile to 'Original text'
      await act(async () => {
        resolveStalePatch({});
      });

      await waitFor(() => {
        expect(ApiClient.patchBlock).toHaveBeenCalledTimes(2);
        expect(ApiClient.patchBlock).toHaveBeenLastCalledWith('b-inflight-1', {
          contentJson: JSON.stringify({ text: 'Original text', level: 'paragraph' }),
        });
      });
      expect(screen.getByText('Original text')).toBeInTheDocument();

      // Part B: in-flight updateNote (title) resolves AFTER Ctrl+Z
      let resolveStaleTitle!: (v: unknown) => void;
      const staleTitlePromise = new Promise(resolve => {
        resolveStaleTitle = resolve;
      });
      (ApiClient.updateNote as any).mockImplementationOnce(() => staleTitlePromise);

      fireEvent.change(screen.getByDisplayValue('Original Title'), {
        target: { value: 'Stale In-Flight Title' },
      });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(850);
      });
      expect(ApiClient.updateNote).toHaveBeenCalledTimes(1);
      expect(ApiClient.updateNote).toHaveBeenCalledWith('n-inflight-stale', {
        title: 'Stale In-Flight Title',
      });

      // Press Ctrl+Z while updateNote is still pending
      await act(async () => {
        fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
      });
      expect(screen.getByDisplayValue('Original Title')).toBeInTheDocument();

      // Resolve stale in-flight updateNote -> server must re-reconcile to 'Original Title'
      await act(async () => {
        resolveStaleTitle({ id: 'n-inflight-stale', title: 'Stale In-Flight Title' });
      });

      await waitFor(() => {
        expect(ApiClient.updateNote).toHaveBeenCalledTimes(2);
        expect(ApiClient.updateNote).toHaveBeenLastCalledWith('n-inflight-stale', {
          title: 'Original Title',
        });
      });
      expect(screen.getByDisplayValue('Original Title')).toBeInTheDocument();
    } finally {
      (ApiClient.patchBlock as any).mockImplementation(origPatchBlock);
      (ApiClient.updateNote as any).mockImplementation(origUpdateNote);
      vi.useRealTimers();
    }
  });

  it.each(['/todo', '/task'])(
    'creates an empty focused checklist item without copying %s when selecting To-do list',
    async (slashQuery) => {
      const note: NoteDto = {
        id: 'n-slash-todo',
        title: 'Slash Todo',
        color: '#ffffff',
        position: 0,
        isPinned: false,
        isArchived: false,
        createdAt: '',
        updatedAt: '',
        blocks: [
          {
            id: 'b-slash-todo',
            noteId: 'n-slash-todo',
            type: 'text',
            content: { text: '', level: 'paragraph' },
            position: 0,
            createdAt: '',
            updatedAt: '',
          },
        ],
      };
      (ApiClient.getNote as any).mockResolvedValueOnce(note);

      render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
      const editable = (await screen.findByPlaceholderText(
        'Type something or type "/" for commands...',
      )) as HTMLElement;
      editable.textContent = slashQuery;
      setEditableSelectionOffsets(editable, slashQuery.length, slashQuery.length);
      fireEvent.input(editable);

      fireEvent.click(await screen.findByText('To-do list'));

      const checkbox = await screen.findByRole('checkbox');
      expect(checkbox).toHaveAttribute('aria-checked', 'false');
      const todoInputs = screen.getAllByPlaceholderText('To-do item...');
      expect(todoInputs).toHaveLength(1);
      expect(todoInputs[0].getAttribute('data-value')).toBe('');
      expect(document.activeElement).toBe(todoInputs[0]);
    },
  );

  it('preserves unrelated prior text when selecting To-do list after a newline slash command', async () => {
    const note: NoteDto = {
      id: 'n-slash-preserve',
      title: 'Preserve Prior Text',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-slash-preserve',
          noteId: 'n-slash-preserve',
          type: 'text',
          content: { text: '', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };
    (ApiClient.getNote as any).mockResolvedValueOnce(note);

    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);
    const editable = (await screen.findByPlaceholderText(
      'Type something or type "/" for commands...',
    )) as HTMLElement;
    const rawText = 'Keep this note\n/todo';
    editable.textContent = rawText;
    setEditableSelectionOffsets(editable, rawText.length, rawText.length);
    fireEvent.input(editable);

    fireEvent.click(await screen.findByText('To-do list'));

    const checkbox = await screen.findByRole('checkbox');
    expect(checkbox).toHaveAttribute('aria-checked', 'false');
    expect(editable.getAttribute('data-value')).toBe('Keep this note');
    const todoInputs = screen.getAllByPlaceholderText('To-do item...');
    expect(todoInputs).toHaveLength(1);
    expect(todoInputs[0].getAttribute('data-value')).toBe('');
    expect(document.activeElement).toBe(todoInputs[0]);
  });

  it('renders hero stat pills (Tasks X/Y, N linked, W words) and desktop side2 rail with Linked from and Mentions', async () => {
    const spaces: SpaceDto[] = [
      { id: 'space-work', name: 'Work', parentSpaceId: null, position: 0, createdAt: '' },
    ];
    const targetNote: NoteDto = {
      id: 'n-target-mention',
      title: 'Survey methods',
      color: '#ffffff',
      position: 1,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [],
    };
    const noteWithMetrics: NoteDto = {
      id: 'n-metrics',
      title: 'Thesis outline',
      color: '#fff8b8',
      spaceId: 'space-work',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: new Date().toISOString(),
      blocks: [
        {
          id: 'b-text-1',
          noteId: 'n-metrics',
          type: 'text',
          content: { text: 'See [[Survey methods]] and [[Meeting notes]] for context.', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-check-1',
          noteId: 'n-metrics',
          type: 'checklist',
          content: {
            items: [
              { id: 'c1', text: 'Confirm licence', checked: true },
              { id: 'c2', text: 'Draft section', checked: false },
            ],
          },
          position: 1,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };
    (ApiClient.getNote as any).mockResolvedValueOnce(noteWithMetrics);

    render(
      <BlockEditorModal
        note={noteWithMetrics}
        spaces={spaces}
        notes={[noteWithMetrics, targetNote]}
        onClose={() => {}}
        onNoteUpdated={() => {}}
      />
    );

    const tasksStat = await screen.findByTestId('hero-stat-tasks');
    expect(tasksStat).toHaveTextContent('Tasks 1/2');
    expect(screen.getByTestId('hero-stat-linked')).toHaveTextContent('2 linked');
    expect(screen.getByTestId('hero-stat-words')).toHaveTextContent('12 words');
    expect(screen.getByRole('button', { name: /All notes/i })).toBeInTheDocument();

    const bottomLinks = screen.getByLabelText('Note links and mentions');
    expect(bottomLinks).toHaveTextContent('Mentions');
    expect(bottomLinks).toHaveTextContent('Survey methods');
    expect(bottomLinks).toHaveTextContent('[[Survey methods]]');
    expect(bottomLinks).toHaveTextContent('[[Meeting notes]]');
  });

  it('Escape closes an open ColorPicker and SlashCommandMenu without closing BlockEditorModal', async () => {
    const note: NoteDto = {
      id: 'n-esc-hierarchy',
      title: 'Escape Hierarchy',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-esc-1',
          noteId: 'n-esc-hierarchy',
          type: 'text',
          content: { text: '', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };
    (ApiClient.getNote as any).mockResolvedValueOnce(note);
    const onClose = vi.fn();

    render(<BlockEditorModal note={note} onClose={onClose} onNoteUpdated={() => {}} />);

    // 1. Open ColorPicker from header and press Escape
    fireEvent.click(screen.getByTitle('Color palette'));
    expect(screen.getByRole('button', { name: 'Sand' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('button', { name: 'Sand' })).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    // 2. Open SlashCommandMenu and press Escape
    const editable = (await screen.findByPlaceholderText(
      'Type something or type "/" for commands...'
    )) as HTMLElement;
    editable.textContent = '/';
    setEditableSelectionOffsets(editable, 1, 1);
    fireEvent.input(editable);

    expect(await screen.findByText('Basic blocks')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByText('Basic blocks')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    // 3. Pressing Escape again now closes BlockEditorModal
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps BacklinksPanel visible below the paper when isFullWidth is toggled on and remembers maximize per note', async () => {
    localStorage.removeItem('notebook_note_full_width_n-full-backlinks');
    localStorage.removeItem('notebook_note_fullscreen_n-full-backlinks');
    localStorage.removeItem('notebook_note_fullscreen_n-other-note');
    const note: NoteDto = {
      id: 'n-full-backlinks',
      title: 'Full Width Backlinks',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [],
    };
    const otherNote: NoteDto = {
      ...note,
      id: 'n-other-note',
      title: 'Other Note',
    };
    (ApiClient.getNote as any).mockResolvedValue(note);

    const { rerender } = render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);

    // Hero linked stat is present and bottom backlinks row is removed
    expect(screen.getByTestId('hero-stat-linked')).toBeInTheDocument();
    expect(screen.queryByTestId('backlinks-toggle')).not.toBeInTheDocument();

    // Toggle full width on
    fireEvent.click(screen.getByTitle('Note options'));
    fireEvent.click(screen.getByRole('switch', { name: /toggle full width/i }));
    expect(screen.getByTestId('hero-stat-linked')).toBeInTheDocument();

    // Toggle maximize (fullscreen) on for n-full-backlinks
    fireEvent.click(screen.getByRole('button', { name: 'Full screen' }));
    expect(localStorage.getItem('notebook_note_fullscreen_n-full-backlinks')).toBe('true');

    // Switching to another note does not inherit n-full-backlinks's maximize state
    rerender(<BlockEditorModal note={otherNote} onClose={() => {}} onNoteUpdated={() => {}} />);
    expect(screen.getByRole('button', { name: 'Full screen' })).toBeInTheDocument();
  });

  it('focuses newly added block for immediate typing and pins links section at bottom', async () => {
    const note: NoteDto = {
      id: 'n-autofocus-add',
      title: 'Auto Focus Add',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-existing',
          noteId: 'n-autofocus-add',
          type: 'text',
          content: { text: 'First line', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };
    (ApiClient.getNote as any).mockResolvedValueOnce(note);
    (ApiClient.addBlock as any).mockResolvedValueOnce({
      id: 'b-newly-added',
      noteId: 'n-autofocus-add',
      type: 'text',
      content: { text: '', level: 'paragraph' },
      contentJson: JSON.stringify({ text: '', level: 'paragraph' }),
      position: 1,
      createdAt: '',
      updatedAt: '',
    });

    render(<BlockEditorModal note={note} onClose={() => {}} onNoteUpdated={() => {}} />);

    await screen.findByText('First line');

    // Bottom backlinks row is removed in favor of hero-stat-linked
    expect(screen.queryByTestId('backlinks-toggle')).not.toBeInTheDocument();

    // Add a new Text block via EditorToolbar
    fireEvent.click(screen.getByTitle("Add text block (or type '/' inside note)"));

    await waitFor(() => {
      const addedWrapper = document.querySelector('[data-block-id="b-newly-added"]');
      expect(addedWrapper).not.toBeNull();
      const editable = addedWrapper!.querySelector('[contenteditable="true"]') as HTMLElement | null;
      expect(editable).not.toBeNull();
      expect(document.activeElement).toBe(editable);
    });
  });
});
