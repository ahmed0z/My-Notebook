import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NoteDto } from '@notebook/shared';
import { ApiClient } from '../src/api/client';
import { NoteCard } from '../src/components/NoteCard';
import { ThemeProvider, THEME_STORAGE_KEY } from '../src/context/ThemeContext';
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
  localStorage.clear();
  document.documentElement.classList.remove('dark');
});

describe('HomePage note workspace', () => {
  it.each([
    ['yellow', '#fff8b8', '#423d0e'],
    ['coral', '#faafa8', '#492321'],
    ['blue', '#b4ddd3', '#163b36'],
  ])('renders legacy %s note colors softly in both themes without changing picker values', (storedColor, lightColor, darkColor) => {
    const note = { ...makeNote('colored-note', 'Color note'), color: storedColor };
    const onColorChange = vi.fn();

    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    const lightRender = render(
      <ThemeProvider>
        <NoteCard
          note={note}
          onSelect={vi.fn()}
          onPinToggle={vi.fn()}
          onArchiveToggle={vi.fn()}
          onColorChange={onColorChange}
        />
      </ThemeProvider>
    );

    expect(lightRender.container.firstElementChild).toHaveStyle({ backgroundColor: lightColor });
    fireEvent.click(screen.getByRole('button', { name: 'Change color' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sand' }));
    expect(onColorChange).toHaveBeenCalledWith(note, '#fff8b8');
    expect(note.color).toBe(storedColor);
    lightRender.unmount();

    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    const darkRender = render(
      <ThemeProvider>
        <NoteCard
          note={note}
          onSelect={vi.fn()}
          onPinToggle={vi.fn()}
          onArchiveToggle={vi.fn()}
          onColorChange={onColorChange}
        />
      </ThemeProvider>
    );

    expect(darkRender.container.firstElementChild).toHaveStyle({ backgroundColor: darkColor });
  });

  it('uses the existing muted palette for recent folders and keeps folder selection', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    const onSelectSpace = vi.fn();
    const spaces = [
      { id: 'space-1', name: 'Movie Reviews', parentSpaceId: null, position: 0, createdAt: '' },
      { id: 'space-2', name: 'Class Notes', parentSpaceId: null, position: 1, createdAt: '' },
      { id: 'space-3', name: 'Book Lists', parentSpaceId: null, position: 2, createdAt: '' },
    ];
    const { unmount } = render(
      <ThemeProvider>
        <HomePage notes={[]} spaces={spaces} onSelectSpace={onSelectSpace} onSelectNote={vi.fn()} />
      </ThemeProvider>
    );

    expect(screen.getByRole('button', { name: 'Open folder Movie Reviews' })).toHaveStyle({
      backgroundColor: '#aeccdc',
    });
    expect(screen.getByRole('button', { name: 'Open folder Class Notes' })).toHaveStyle({
      backgroundColor: '#faafa8',
    });
    expect(screen.getByRole('button', { name: 'Open folder Book Lists' })).toHaveStyle({
      backgroundColor: '#fff8b8',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Open folder Movie Reviews' }));
    expect(onSelectSpace).toHaveBeenCalledWith('space-1');
    unmount();

    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    const darkRender = render(
      <ThemeProvider>
        <HomePage notes={[]} spaces={spaces} onSelectSpace={onSelectSpace} onSelectNote={vi.fn()} />
      </ThemeProvider>
    );
    expect(screen.getByRole('button', { name: 'Open folder Movie Reviews' })).toHaveStyle({
      backgroundColor: '#1e293b',
    });
    darkRender.unmount();
  });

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
