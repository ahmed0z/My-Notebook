import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NoteDto } from '@notebook/shared';
import { ApiClient } from '../src/api/client';
import { HomePage } from '../src/pages/HomePage';

const makeNote = (id: string, title: string): NoteDto => ({
  id,
  title,
  color: '#fff8b8',
  position: 0,
  isPinned: false,
  isArchived: false,
  createdAt: '',
  updatedAt: '',
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('HomePage note workspace', () => {
  it('creates a note in the active space and selects it', async () => {
    const newNote = makeNote('new-note', 'Draft');
    const createNote = vi.spyOn(ApiClient, 'createNote').mockResolvedValue(newNote);
    const onNoteCreated = vi.fn();
    const onSelectNote = vi.fn();

    render(
      <HomePage
        notes={[]}
        activeSpaceId="space-1"
        onNoteCreated={onNoteCreated}
        onSelectNote={onSelectNote}
      />
    );

    fireEvent.change(screen.getByRole('textbox', { name: 'Take a note' }), {
      target: { value: 'Draft' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create note' }));

    await waitFor(() => {
      expect(createNote).toHaveBeenCalledWith('Draft', undefined, 'space-1');
      expect(onNoteCreated).toHaveBeenCalledWith(newNote);
      expect(onSelectNote).toHaveBeenCalledWith(newNote);
    });
  });

  it('shows search results and restores the normal list when search is cleared', async () => {
    vi.useFakeTimers();
    const regularNote = makeNote('regular', 'Everyday note');
    const matchingNote = makeNote('matching', 'Meeting notes');
    const searchNotes = vi.spyOn(ApiClient, 'searchNotes').mockResolvedValue([matchingNote]);

    render(<HomePage notes={[regularNote]} onSelectNote={vi.fn()} />);

    fireEvent.change(screen.getByRole('textbox', { name: 'Search notes' }), {
      target: { value: 'meeting' },
    });
    await act(async () => {
      vi.advanceTimersByTime(300);
      await Promise.resolve();
    });

    expect(searchNotes).toHaveBeenCalledWith('meeting');
    expect(screen.getByText('Meeting notes')).toBeInTheDocument();
    expect(screen.queryByText('Everyday note')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));

    expect(screen.getByText('Everyday note')).toBeInTheDocument();
    expect(screen.queryByText('Meeting notes')).not.toBeInTheDocument();
  });

  it('preserves the archive action and reports the updated note', async () => {
    const note = makeNote('archive-me', 'Archive me');
    vi.spyOn(ApiClient, 'updateNote').mockResolvedValue({ ...note, isArchived: true });
    const onNoteUpdated = vi.fn();

    render(
      <HomePage
        notes={[note]}
        onNoteUpdated={onNoteUpdated}
        onSelectNote={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));

    await waitFor(() => {
      expect(onNoteUpdated).toHaveBeenCalledWith({ ...note, isArchived: true });
    });
  });
});
