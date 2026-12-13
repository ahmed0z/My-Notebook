import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NoteDto } from '@notebook/shared';
import { BlockEditorModal } from '../BlockEditorModal';
import { NoteCard } from '../../NoteCard';
import { HomePage } from '../../../pages/HomePage';
import { ThemeProvider } from '../../../context/ThemeContext';
import { SettingsProvider } from '../../../context/SettingsContext';
import { AuthProvider } from '../../../context/AuthContext';
import { ApiClient } from '../../../api/client';

vi.mock('../../../api/client', () => ({
  ApiClient: {
    getToken: vi.fn().mockReturnValue('test-token'),
    setToken: vi.fn(),
    clearToken: vi.fn(),
    getNote: vi.fn(),
    getNotes: vi.fn().mockResolvedValue([]),
    getSpaces: vi.fn().mockResolvedValue([]),
    getBacklinks: vi.fn().mockResolvedValue([]),
    getDueTasks: vi.fn().mockResolvedValue([]),
    getCalendarSummary: vi.fn().mockResolvedValue({ dates: [] }),
    getCalendarPreferences: vi.fn().mockResolvedValue(null),
    updateCalendarPreferences: vi.fn().mockResolvedValue({}),
    patchTaskRow: vi.fn().mockResolvedValue({}),
    moveNote: vi.fn().mockResolvedValue({}),
    updateNote: vi.fn().mockResolvedValue({}),
    patchBlock: vi.fn().mockResolvedValue({}),
    reorderBlocks: vi.fn().mockResolvedValue({}),
    deleteBlock: vi.fn().mockResolvedValue(undefined),
    addBlock: vi.fn().mockResolvedValue({}),
  },
}));

const makeNote = (overrides: Partial<NoteDto> = {}): NoteDto => ({
  id: 'note-1',
  title: 'Shared Note',
  color: '#ffffff',
  position: 0,
  isPinned: false,
  isArchived: false,
  createdAt: '2026-12-13T00:00:00Z',
  updatedAt: '2026-12-13T00:00:00Z',
  blocks: [],
  ...overrides,
});

const renderEditor = (note: NoteDto) =>
  render(
    <ThemeProvider>
      <SettingsProvider>
        <BlockEditorModal
          note={note}
          onClose={vi.fn()}
          onNoteUpdated={vi.fn()}
          onDeleteNote={vi.fn()}
        />
      </SettingsProvider>
    </ThemeProvider>
  );

describe('BlockEditorModal view-only enforcement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
    vi.mocked(ApiClient.getNotes).mockResolvedValue([]);
    vi.mocked(ApiClient.getSpaces).mockResolvedValue([]);
    vi.mocked(ApiClient.getBacklinks).mockResolvedValue([]);
    vi.mocked(ApiClient.getDueTasks).mockResolvedValue([]);
  });

  it('does not auto-add starter block, ignores canvas clicks, hides FormattingBar and owner actions when accessLevel is view', async () => {
    const viewNote = makeNote({
      id: 'view-empty-1',
      accessLevel: 'view',
      ownerName: 'Alice',
      blocks: [],
    });
    vi.mocked(ApiClient.getNote).mockResolvedValue(viewNote);

    renderEditor(viewNote);

    await waitFor(() => {
      expect(ApiClient.getNote).toHaveBeenCalledWith('view-empty-1');
    });

    // Wait past the 50ms starterTimer delay
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(ApiClient.addBlock).not.toHaveBeenCalled();
    expect(screen.queryByTestId('formatting-bar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('formatting-bar-toggle')).not.toBeInTheDocument();
    expect(screen.queryByText(/Click here or type '\/' for commands/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Share note' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pin note' })).not.toBeInTheDocument();
    expect(screen.getByText('View only')).toBeInTheDocument();
    expect(screen.getByText('Shared by Alice')).toBeInTheDocument();

    const canvasArea = screen.getByTestId('block-canvas-area');
    fireEvent.click(canvasArea);
    expect(ApiClient.addBlock).not.toHaveBeenCalled();
  });

  it('marks blocks container inert/aria-readonly, hides top-level-add-block-hover, and blocks synced task mutations when accessLevel is view', async () => {
    const viewDailyNote = makeNote({
      id: 'view-daily-1',
      title: '13/12/2026',
      accessLevel: 'view',
      ownerEmail: 'alice@example.com',
      blocks: [
        {
          id: 'blk-1',
          noteId: 'view-daily-1',
          type: 'text',
          content: { text: 'Read-only text', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    });
    vi.mocked(ApiClient.getNote).mockResolvedValue(viewDailyNote);
    vi.mocked(ApiClient.getDueTasks).mockResolvedValue([
      {
        noteId: 'source-note',
        noteTitle: 'Source',
        blockId: 'task-blk-1',
        nestedBlockId: null,
        rowId: 'row-1',
        checked: false,
        columns: ['Task'],
        cells: ['Synced task'],
        dueDate: '2026-12-13',
      },
    ]);

    renderEditor(viewDailyNote);

    await waitFor(() => {
      expect(screen.getByText('Read-only text')).toBeInTheDocument();
    });

    expect(screen.queryByTestId('top-level-add-block-hover')).not.toBeInTheDocument();
    const blockWrapper = screen.getByText('Read-only text').closest('[data-block-id="blk-1"]');
    const blocksContainer = blockWrapper?.parentElement;
    expect(blocksContainer).toHaveAttribute('inert');
    expect(blocksContainer).toHaveAttribute('aria-readonly', 'true');

    // Synced task toggle should not trigger ApiClient.patchTaskRow
    const syncedTaskText = await screen.findByText('Synced task');
    const syncedContainer = syncedTaskText.closest('[aria-readonly="true"]');
    expect(syncedContainer).toBeTruthy();
    expect(syncedContainer).toHaveAttribute('inert');

    // Keyboard Ctrl+Z / Ctrl+Y should not trigger undo/redo mutations
    fireEvent.keyDown(window, { key: 'z', code: 'KeyZ', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'y', code: 'KeyY', ctrlKey: true });
    expect(ApiClient.patchBlock).not.toHaveBeenCalled();
    expect(ApiClient.addBlock).not.toHaveBeenCalled();
  });

  it('keeps full-width toggle local without calling ApiClient.updateNote when accessLevel is view', async () => {
    const viewNote = makeNote({
      id: 'view-fullwidth-1',
      accessLevel: 'view',
      isFullWidth: false,
      blocks: [
        {
          id: 'blk-1',
          noteId: 'view-fullwidth-1',
          type: 'text',
          content: { text: 'Read-only', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    });
    vi.mocked(ApiClient.getNote).mockResolvedValue(viewNote);

    renderEditor(viewNote);

    await waitFor(() => {
      expect(ApiClient.getNote).toHaveBeenCalledWith('view-fullwidth-1');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Note options' }));
    const fullWidthSwitch = screen.getByRole('switch', { name: 'Toggle full width' });
    expect(fullWidthSwitch).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(fullWidthSwitch);

    expect(fullWidthSwitch).toHaveAttribute('aria-checked', 'true');
    expect(localStorage.getItem('notebook_note_full_width_view-fullwidth-1')).toBe('true');
    expect(ApiClient.updateNote).not.toHaveBeenCalled();
  });
});

describe('NoteCard shared note badges and archive confirmation', () => {
  it('renders View only and Can edit badges with owner attribution', () => {
    const { rerender } = render(
      <NoteCard
        note={makeNote({
          id: 'n-view',
          title: 'View Note',
          accessLevel: 'view',
          ownerName: 'Alice',
        })}
        onSelect={vi.fn()}
        onPinToggle={vi.fn()}
        onArchiveToggle={vi.fn()}
        onColorChange={vi.fn()}
      />
    );

    expect(screen.getByText('View only')).toBeInTheDocument();
    expect(screen.getByText('by Alice')).toBeInTheDocument();

    rerender(
      <NoteCard
        note={makeNote({
          id: 'n-edit',
          title: 'Edit Note',
          accessLevel: 'edit',
          ownerEmail: 'bob@example.com',
        })}
        onSelect={vi.fn()}
        onPinToggle={vi.fn()}
        onArchiveToggle={vi.fn()}
        onColorChange={vi.fn()}
      />
    );

    expect(screen.getByText('Can edit')).toBeInTheDocument();
    expect(screen.getByText('by bob@example.com')).toBeInTheDocument();
  });

  it('requires confirmation before archiving an owned note with shareCount > 0', async () => {
    const onArchiveToggle = vi.fn();
    render(
      <NoteCard
        note={makeNote({
          id: 'n-owned-shared',
          title: 'Owned Shared',
          accessLevel: 'owner',
          shareCount: 3,
        })}
        onSelect={vi.fn()}
        onPinToggle={vi.fn()}
        onArchiveToggle={onArchiveToggle}
        onColorChange={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Archive shared note')).toBeInTheDocument();
    expect(within(dialog).getByText(/shared with 3 people/i)).toBeInTheDocument();
    expect(onArchiveToggle).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Archive' }));

    await waitFor(() => {
      expect(onArchiveToggle).toHaveBeenCalledTimes(1);
    });
  });
});

describe('HomePage My notes vs Shared with me filtering', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('excludes non-owned notes in My notes and shows Shared with me sectionLabel when showSharedOnly is true', async () => {
    const notes: NoteDto[] = [
      makeNote({ id: 'owned-1', title: 'Owned Note', accessLevel: 'owner' }),
      makeNote({ id: 'shared-1', title: 'Shared Note', accessLevel: 'view', ownerName: 'Alice' }),
    ];

    const { rerender } = render(
      <ThemeProvider>
        <AuthProvider>
          <HomePage
            notes={notes}
            loading={false}
            onSelectNote={vi.fn()}
            activeSpaceId={null}
            showSharedOnly={false}
          />
        </AuthProvider>
      </ThemeProvider>
    );

    await waitFor(() => {
      expect(ApiClient.getCalendarSummary).toHaveBeenCalled();
    });

    expect(screen.getByText('Owned Note')).toBeInTheDocument();
    expect(screen.queryByText('Shared Note')).not.toBeInTheDocument();

    rerender(
      <ThemeProvider>
        <AuthProvider>
          <HomePage
            notes={notes}
            loading={false}
            onSelectNote={vi.fn()}
            activeSpaceId={null}
            showSharedOnly={true}
          />
        </AuthProvider>
      </ThemeProvider>
    );

    expect(screen.queryByText('Owned Note')).not.toBeInTheDocument();
    expect(screen.getByText('Shared Note')).toBeInTheDocument();
    expect(screen.getByRole('banner')).toHaveTextContent('Shared with me');
  });
});
