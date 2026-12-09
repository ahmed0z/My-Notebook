import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DueTaskItemDto, NoteDto } from '@notebook/shared';
import { BlockEditorModal } from '../BlockEditorModal';
import { ThemeProvider } from '../../../context/ThemeContext';
import { SettingsProvider } from '../../../context/SettingsContext';
import { ApiClient } from '../../../api/client';

vi.mock('../../../api/client', () => ({
  ApiClient: {
    getNote: vi.fn(),
    getNotes: vi.fn().mockResolvedValue([]),
    getSpaces: vi.fn().mockResolvedValue([]),
    getBacklinks: vi.fn().mockResolvedValue([]),
    getDueTasks: vi.fn().mockResolvedValue([]),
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
  id: 'daily-10',
  title: '10/12/2026',
  color: '#ffffff',
  position: 0,
  isPinned: false,
  isArchived: false,
  createdAt: '',
  updatedAt: '',
  blocks: [
    {
      id: 'b-daily-1',
      noteId: 'daily-10',
      type: 'text',
      content: { text: 'Daily block 1', level: 'paragraph' },
      position: 0,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'b-daily-2',
      noteId: 'daily-10',
      type: 'text',
      content: { text: 'Daily block 2', level: 'paragraph' },
      position: 1,
      createdAt: '',
      updatedAt: '',
    },
  ],
  ...overrides,
});

const makeDueTask = (overrides: Partial<DueTaskItemDto> = {}): DueTaskItemDto => ({
  noteId: 'source-8',
  noteTitle: '8/12/2026',
  blockId: 'task-block-1',
  nestedBlockId: null,
  rowId: 'row-1',
  checked: false,
  columns: ['Task'],
  cells: ['Review PR'],
  dueDate: '2026-12-10',
  ...overrides,
});

const renderModal = (props: React.ComponentProps<typeof BlockEditorModal>) =>
  render(
    <ThemeProvider>
      <SettingsProvider>
        <BlockEditorModal {...props} />
      </SettingsProvider>
    </ThemeProvider>
  );

describe('BlockEditorModal DueTasks integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
    vi.mocked(ApiClient.getNotes).mockResolvedValue([]);
    vi.mocked(ApiClient.getSpaces).mockResolvedValue([]);
    vi.mocked(ApiClient.getBacklinks).mockResolvedValue([]);
    vi.mocked(ApiClient.getDueTasks).mockResolvedValue([]);
    vi.mocked(ApiClient.patchTaskRow).mockResolvedValue({} as any);
  });

  it('calls ApiClient.getDueTasks for daily note, excludes tasks from note.id, and clears previous tasks when switching daily notes', async () => {
    const dailyNote10 = makeNote({ id: 'daily-10', title: '10/12/2026' });
    const dailyNote11 = makeNote({
      id: 'daily-11',
      title: '11/12/2026',
      blocks: [
        {
          id: 'b-11-1',
          noteId: 'daily-11',
          type: 'text',
          content: { text: 'Day 11 block', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    });

    vi.mocked(ApiClient.getNote).mockImplementation(async (id: string) =>
      id === 'daily-11' ? dailyNote11 : dailyNote10
    );

    const selfTask = makeDueTask({
      noteId: 'daily-10',
      noteTitle: '10/12/2026',
      rowId: 'row-self',
      cells: ['Self task should be excluded'],
    });
    const externalTask = makeDueTask({
      noteId: 'source-8',
      noteTitle: '8/12/2026',
      rowId: 'row-ext',
      cells: ['External task'],
    });

    let resolveDay11Tasks!: (items: DueTaskItemDto[]) => void;
    vi.mocked(ApiClient.getDueTasks).mockImplementation((isoDate: string) => {
      if (isoDate === '2026-12-10') {
        return Promise.resolve([selfTask, externalTask]);
      }
      return new Promise((resolve) => {
        resolveDay11Tasks = resolve;
      });
    });

    const { rerender } = renderModal({
      note: dailyNote10,
      onClose: vi.fn(),
      onNoteUpdated: vi.fn(),
    });

    await waitFor(() => {
      expect(ApiClient.getDueTasks).toHaveBeenCalledWith('2026-12-10');
      expect(screen.getByText('External task')).toBeInTheDocument();
      expect(screen.getByTestId('task-table-block')).toBeInTheDocument();
    });
    expect(screen.queryByText('Due on 10/12/2026')).not.toBeInTheDocument();
    expect(screen.queryByText('Self task should be excluded')).not.toBeInTheDocument();

    // Switch to 11/12/2026 while getDueTasks('2026-12-11') is still pending
    rerender(
      <ThemeProvider>
        <SettingsProvider>
          <BlockEditorModal
            note={dailyNote11}
            onClose={vi.fn()}
            onNoteUpdated={vi.fn()}
          />
        </SettingsProvider>
      </ThemeProvider>
    );

    await waitFor(() => {
      expect(ApiClient.getDueTasks).toHaveBeenCalledWith('2026-12-11');
      expect(screen.getByText('Day 11 block')).toBeInTheDocument();
    });
    // Previous day's task must not flash while loading the new daily note
    expect(screen.queryByText('External task')).not.toBeInTheDocument();

    resolveDay11Tasks([]);
  });

  it('toggling a synced task calls patchTaskRow and rolls back only the failed item on rejection', async () => {
    const dailyNote10 = makeNote({ id: 'daily-10', title: '10/12/2026' });
    vi.mocked(ApiClient.getNote).mockResolvedValue(dailyNote10);

    const task1 = makeDueTask({
      rowId: 'row-1',
      cells: ['Failing task'],
      checked: false,
    });
    const task2 = makeDueTask({
      rowId: 'row-2',
      cells: ['Succeeding task'],
      checked: false,
    });
    vi.mocked(ApiClient.getDueTasks).mockResolvedValue([task1, task2]);

    let rejectTask1!: (err: Error) => void;
    let resolveTask2!: () => void;
    vi.mocked(ApiClient.patchTaskRow).mockImplementation((_noteId, _blockId, rowId) => {
      if (rowId === 'row-1') {
        return new Promise((_resolve, reject) => {
          rejectTask1 = reject;
        });
      }
      return new Promise((resolve) => {
        resolveTask2 = () => resolve({} as any);
      });
    });

    renderModal({
      note: dailyNote10,
      onClose: vi.fn(),
      onNoteUpdated: vi.fn(),
    });

    await waitFor(() => {
      expect(screen.getByText('Failing task')).toBeInTheDocument();
      expect(screen.getByText('Succeeding task')).toBeInTheDocument();
    });

    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[0]);
    fireEvent.click(checkboxes[1]);

    expect(ApiClient.patchTaskRow).toHaveBeenCalledWith('source-8', 'task-block-1', 'row-1', {
      checked: true,
    });
    expect(ApiClient.patchTaskRow).toHaveBeenCalledWith('source-8', 'task-block-1', 'row-2', {
      checked: true,
    });

    // Optimistically both are checked
    expect(checkboxes[0]).toBeChecked();
    expect(checkboxes[1]).toBeChecked();

    // task2 succeeds, task1 fails -> only task1 should roll back
    resolveTask2();
    rejectTask1(new Error('Network error'));

    await waitFor(() => {
      const updatedCheckboxes = screen.getAllByRole('checkbox');
      expect(updatedCheckboxes[0]).not.toBeChecked();
      expect(updatedCheckboxes[1]).toBeChecked();
    });
  });

  it('clicking "From 8/12/2026" calls async onOpenNote(sourceNoteId) and replaces blocks cleanly', async () => {
    const dailyNote10 = makeNote({ id: 'daily-10', title: '10/12/2026' });
    const sourceNote8 = makeNote({
      id: 'source-8',
      title: '8/12/2026',
      blocks: [
        {
          id: 'b-src-1',
          noteId: 'source-8',
          type: 'text',
          content: { text: 'Source note unique content', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    });

    vi.mocked(ApiClient.getNote).mockImplementation(async (id: string) =>
      id === 'source-8' ? sourceNote8 : dailyNote10
    );

    const externalTask = makeDueTask({
      noteId: 'source-8',
      noteTitle: '8/12/2026',
      cells: ['Review PR'],
    });
    vi.mocked(ApiClient.getDueTasks).mockImplementation(async (isoDate: string) =>
      isoDate === '2026-12-10' ? [externalTask] : []
    );

    const Harness = () => {
      const [selected, setSelected] = React.useState<NoteDto>(dailyNote10);
      const handleOpenNote = async (targetId: string) => {
        const next = await ApiClient.getNote(targetId);
        setSelected(next);
      };
      return (
        <ThemeProvider>
          <SettingsProvider>
            <BlockEditorModal
              note={selected}
              onClose={vi.fn()}
              onNoteUpdated={vi.fn()}
              onOpenNote={handleOpenNote}
            />
          </SettingsProvider>
        </ThemeProvider>
      );
    };

    render(<Harness />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'From 8/12/2026' })).toBeInTheDocument();
      expect(screen.getByText('Daily block 1')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'From 8/12/2026' }));

    await waitFor(() => {
      expect(screen.getByText('Source note unique content')).toBeInTheDocument();
    });
    expect(screen.queryByText('Daily block 1')).not.toBeInTheDocument();
  });

  it('opens a floating backlinks menu from the hero status linked button and closes on outside click', async () => {
    const note = makeNote({ id: 'n-main', title: 'Main Note' });
    const backlinkNote = makeNote({ id: 'n-ref', title: 'Referencing Note' });
    vi.mocked(ApiClient.getNote).mockResolvedValue(note);
    vi.mocked(ApiClient.getBacklinks).mockResolvedValue([backlinkNote]);

    const onOpenNote = vi.fn();
    renderModal({
      note,
      onClose: vi.fn(),
      onNoteUpdated: vi.fn(),
      onOpenNote,
    });

    const linkedBtn = await screen.findByTestId('hero-stat-linked');
    fireEvent.click(linkedBtn);

    await waitFor(() => {
      expect(screen.getByRole('menu', { name: /backlinked notes/i })).toBeInTheDocument();
      expect(screen.getByRole('menuitem', { name: /referencing note/i })).toBeInTheDocument();
    });

    // Clicking backdrop closes the menu
    fireEvent.click(screen.getByTestId('hero-backlinks-backdrop'));
    expect(screen.queryByRole('menu', { name: /backlinked notes/i })).not.toBeInTheDocument();

    // Re-open and click the backlinked note
    fireEvent.click(linkedBtn);
    await waitFor(() => {
      expect(screen.getByRole('menuitem', { name: /referencing note/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('menuitem', { name: /referencing note/i }));
    expect(onOpenNote).toHaveBeenCalledWith('n-ref');
  });
});
