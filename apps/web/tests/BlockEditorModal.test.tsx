import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BlockEditorModal } from '../src/components/editor/BlockEditorModal';
import { SettingsProvider } from '../src/context/SettingsContext';
import { NoteDto } from '@notebook/shared';
import { ApiClient } from '../src/api/client';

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
    expect(await screen.findByDisplayValue('Block item content')).toBeInTheDocument();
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
    expect(await screen.findByDisplayValue('Block item content')).toBeInTheDocument();

    // Click To-Do
    const todoBtn = screen.getByRole('button', { name: /to-do/i });
    fireEvent.click(todoBtn);
    expect(await screen.findByPlaceholderText(/to-do/i)).toBeInTheDocument();

    // Click Table
    const tableBtn = screen.getByRole('button', { name: /table/i });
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
    expect(await screen.findByDisplayValue('Block 1')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Block 2')).toBeInTheDocument();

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
    expect(await screen.findByDisplayValue('Block First')).toBeInTheDocument();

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
    expect(await screen.findByDisplayValue('Convertible text')).toBeInTheDocument();

    // 1. External trash icon beside the 6-dots grip handle must NOT exist
    const blockContainer = screen.getByDisplayValue('Convertible text').closest('.group')!;
    const gripHandle = blockContainer.querySelector('button[aria-label="Drag to move or click for options"]');
    expect(gripHandle).toBeInTheDocument();

    // No sibling delete button beside grip handle in the handle bar
    const handleBar = gripHandle!.parentElement!;
    expect(handleBar.querySelectorAll('button').length).toBe(1);

    // 2. Click 6-dots grip handle to open popover menu
    fireEvent.click(gripHandle!);
    const menu = await screen.findByTestId('block-options-menu');
    expect(menu).toBeInTheDocument();

    // 3. Menu contains Turn Into options
    expect(within(menu).getByRole('button', { name: /heading 1/i })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /heading 2/i })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /to-do list/i })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: /table/i })).toBeInTheDocument();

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

    expect(await screen.findByDisplayValue('Block 1 text')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Block 2 text')).toBeInTheDocument();

    rerender(
      <BlockEditorModal
        note={{ id: 'n2', title: 'Note 2', color: '#fff', isPinned: false, isArchived: false, position: 0, createdAt: '', updatedAt: '', blocks: [] }}
        onClose={() => {}}
        onNoteUpdated={() => {}}
      />
    );

    expect(await screen.findByDisplayValue('Single block in Note 2')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('Block 1 text')).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('Block 2 text')).not.toBeInTheDocument();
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
    expect(th0).toHaveClass('bg-stone-100/70');
    expect(th1).not.toHaveClass('bg-stone-100/70');
    expect(td0).toHaveClass('bg-stone-100/70');
    expect(td1).not.toHaveClass('bg-stone-100/70');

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
    expect(table.querySelector('th[data-col-index="1"]')).not.toHaveClass('bg-stone-100/70');
    expect(table.querySelector('td[data-row-index="0"][data-col-index="0"]')).toHaveClass('bg-stone-100/70');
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
    expect(screen.getByDisplayValue('Toggle child')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Col Left')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Col Right')).toBeInTheDocument();
    expect(screen.getByRole('separator')).toBeInTheDocument();

    // Test /columns slash command on the empty text block
    const textareas = screen.getAllByPlaceholderText('Type something or type "/" for commands...');
    const emptyTextarea = textareas[textareas.length - 1];
    fireEvent.change(emptyTextarea, { target: { value: '/columns' } });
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

      const draggedTextarea = await screen.findByDisplayValue('Dragged Block');
      // Trigger a pending debounce timer on b-dragged
      fireEvent.change(draggedTextarea, { target: { value: 'Dragged Block Updated' } });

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

    await screen.findByDisplayValue('Other Block');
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

    await screen.findByDisplayValue('Top level block');
    const existingChildInput = screen.getByDisplayValue('Existing child');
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
    expect(screen.getAllByDisplayValue('Top level block')).toHaveLength(1);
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

    await screen.findByDisplayValue('Move into right col');
    const rightItem = screen.getByDisplayValue('Right item');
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
    expect(within(rightPane).getByDisplayValue('Move into right col')).toBeInTheDocument();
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

    await screen.findByDisplayValue('Toggle child');

    // 1. Move 't1' from ToggleBlock into ColumnsBlock right pane
    const rightItem = screen.getByDisplayValue('Right item');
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
    expect(within(rightPane).getByDisplayValue('Toggle child')).toBeInTheDocument();
    expect(screen.getAllByDisplayValue('Toggle child')).toHaveLength(1);

    // 2. Move 'l1' from ColumnsBlock left pane into ToggleBlock
    (ApiClient.patchBlock as any).mockClear();
    const toggleTitleInput = screen.getByDisplayValue('My Toggle');
    const toggleBlockWrapper = toggleTitleInput.closest('[data-testid="block-wrapper"]')!;
    const toggleNestedList = toggleBlockWrapper.querySelector('.space-y-2.w-full')!;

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
    expect(within(leftPane).queryByDisplayValue('Left item')).not.toBeInTheDocument();
    expect(within(toggleBlockWrapper as HTMLElement).getByDisplayValue('Left item')).toBeInTheDocument();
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
    expect(within(collapsedWrapper as HTMLElement).getByDisplayValue('Move into collapsed')).toBeInTheDocument();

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
    expect(within(innerWrapper as HTMLElement).getByDisplayValue('Move into nested')).toBeInTheDocument();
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

    await screen.findByDisplayValue('Nested child');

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

    await screen.findByDisplayValue('Keep me');

    const handleBtn = screen.getByRole('button', { name: /drag to move or click for options/i });
    fireEvent.click(handleBtn);

    const menu = screen.getByTestId('block-options-menu');
    fireEvent.click(within(menu).getByRole('button', { name: /to-do list/i }));

    expect(screen.queryByTestId('block-options-menu')).not.toBeInTheDocument();
    expect(ApiClient.deleteBlock).not.toHaveBeenCalled();
    expect(ApiClient.addBlock).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('Keep me')).toBeInTheDocument();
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

    await screen.findByDisplayValue('Left col text');

    // 1. Copy content on columns block
    const handleBtn = screen.getByRole('button', { name: /drag to move or click for options/i });
    fireEvent.click(handleBtn);
    const menu1 = screen.getByTestId('block-options-menu');
    fireEvent.click(within(menu1).getByRole('button', { name: /copy content/i }));

    expect(writeTextMock).toHaveBeenCalledWith('Left col text\nRight col text');

    // 2. Turn Into Text on columns block
    fireEvent.click(handleBtn);
    const menu2 = screen.getByTestId('block-options-menu');
    fireEvent.click(within(menu2).getByRole('button', { name: /^text$/i }));

    await waitFor(() => {
      expect(ApiClient.deleteBlock).toHaveBeenCalledWith('b-cols');
      expect(ApiClient.addBlock).toHaveBeenCalledWith(
        'note-cols-actions',
        'text',
        JSON.stringify({ text: 'Left col text\nRight col text', level: 'paragraph' }),
        0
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
    await screen.findByDisplayValue('Row 1');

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
    await screen.findByDisplayValue('Last left block');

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
    expect(screen.getByDisplayValue('Remaining right block')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Last left block')).toBeInTheDocument();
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
    await screen.findByDisplayValue('Nested to split');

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
    const nestedChildRow = screen.getByDisplayValue('Nested to split').closest('[data-nested-row="true"]')!;
    const nestedHandle = nestedChildRow.querySelector('[data-drag-handle="true"]')!;
    const rightZones = screen.getAllByTestId('block-right-drop-zone');
    const targetRightZone = rightZones[1];

    fireEvent.dragStart(nestedHandle, { dataTransfer: emptyDataTransfer });
    fireEvent.dragOver(targetRightZone, { dataTransfer: emptyDataTransfer });
    expect(targetRightZone.className).toContain('bg-blue-500/15');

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
    await screen.findByDisplayValue('Move me immediately');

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
});
