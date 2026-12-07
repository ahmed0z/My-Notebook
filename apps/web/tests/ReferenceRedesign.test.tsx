import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

const getContrastRatio = (foreground: string, background: string) => {
  const luminance = (color: string) => {
    const channels = color.match(/[a-f\d]{2}/gi)!.map((channel) => parseInt(channel, 16) / 255);
    const [red, green, blue] = channels.map((channel) =>
      channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    );
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
};

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
  document.documentElement.classList.remove('dark');
});

describe('HomePage note workspace', () => {
  it.each([
    ['yellow', '#fff8b8', '#453b20'],
    ['coral', '#faafa8', '#432a3d'],
    ['blue', '#b4ddd3', '#1f3b3d'],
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

    const lightCard = lightRender.container.firstElementChild as HTMLElement;
    expect(lightCard.style.getPropertyValue('--notebook-card-light-bg')).toBe(lightColor);
    expect(getContrastRatio('#1c1917', lightColor)).toBeGreaterThanOrEqual(4.5);
    fireEvent.click(screen.getByRole('button', { name: 'Change color' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sand' }));
    expect(onColorChange).toHaveBeenCalledWith(note, '#fff8b8');
    expect(note.color).toBe(storedColor);
    document.documentElement.classList.add('dark');
    expect(lightCard.className).toContain('dark:bg-[var(--notebook-card-dark-bg)]');
    expect(lightCard.style.getPropertyValue('--notebook-card-dark-bg')).toBe(darkColor);
    expect(screen.getByRole('heading', { name: 'Color note' })).toHaveClass('dark:text-stone-100');
    expect(getContrastRatio('#edf1ff', darkColor)).toBeGreaterThanOrEqual(4.5);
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

    expect((darkRender.container.firstElementChild as HTMLElement).style.getPropertyValue('--notebook-card-dark-bg'))
      .toBe(darkColor);
  });

  it('uses a high-contrast dark surface for stored colors without a dark palette mapping', () => {
    const note = { ...makeNote('custom-color', 'Custom color'), color: '#fff475' };
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');

    const { container } = render(
      <ThemeProvider>
        <NoteCard
          note={note}
          onSelect={vi.fn()}
          onPinToggle={vi.fn()}
          onArchiveToggle={vi.fn()}
          onColorChange={vi.fn()}
        />
      </ThemeProvider>
    );
    const card = container.firstElementChild as HTMLElement;
    const darkBackground = card.style.getPropertyValue('--notebook-card-dark-bg');

    expect(darkBackground).toBe('#141b2d');
    expect(getContrastRatio('#edf1ff', darkBackground)).toBeGreaterThanOrEqual(4.5);
    expect(note.color).toBe('#fff475');
  });

  it('uses the existing muted palette for recent folders and keeps folder selection', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    const onSelectSpace = vi.fn();
    const spaces = [
      { id: 'space-1', name: 'Movie Reviews', parentSpaceId: null, position: 0, createdAt: '' },
      { id: 'space-2', name: 'Class Notes', parentSpaceId: null, position: 1, createdAt: '' },
      { id: 'space-3', name: 'Book Lists', parentSpaceId: null, position: 2, createdAt: '' },
      { id: 'space-4', name: '日本語の長いフォルダー名 Personal Archive', parentSpaceId: null, position: 3, createdAt: '' },
    ];
    const { unmount } = render(
      <ThemeProvider>
        <HomePage notes={[]} spaces={spaces} onSelectSpace={onSelectSpace} onSelectNote={vi.fn()} />
      </ThemeProvider>
    );

    const movieFolder = screen.getByRole('button', { name: 'Open folder Movie Reviews' });
    const classFolder = screen.getByRole('button', { name: 'Open folder Class Notes' });
    const bookFolder = screen.getByRole('button', { name: 'Open folder Book Lists' });
    const longNameFolder = screen.getByRole('button', { name: 'Open folder 日本語の長いフォルダー名 Personal Archive' });
    expect(movieFolder).toHaveClass('rounded-full', 'px-3', 'py-1.5');
    expect(longNameFolder).toHaveClass('rounded-full', 'px-3', 'py-1.5');
    expect(within(longNameFolder).getByText('日本語の長いフォルダー名 Personal Archive')).toHaveClass('truncate');
    expect(movieFolder.style.getPropertyValue('--notebook-card-light-bg')).toBe('#aeccdc');
    expect(classFolder.style.getPropertyValue('--notebook-card-light-bg')).toBe('#faafa8');
    expect(bookFolder.style.getPropertyValue('--notebook-card-light-bg')).toBe('#fff8b8');
    expect(movieFolder).toHaveClass('dark:bg-[var(--notebook-card-dark-bg)]');
    expect(within(movieFolder).getByText('Movie Reviews')).toHaveClass('text-notebook-ink');
    expect(within(movieFolder).getByText('0 notes')).toHaveClass('dark:text-stone-200');
    expect(getContrastRatio('#17252d', '#aeccdc')).toBeGreaterThanOrEqual(4.5);
    expect(movieFolder.style.getPropertyValue('--notebook-card-dark-bg')).toBe('#24344b');
    expect(classFolder.style.getPropertyValue('--notebook-card-dark-bg')).toBe('#432a3d');
    expect(bookFolder.style.getPropertyValue('--notebook-card-dark-bg')).toBe('#453b20');
    for (const darkBackground of [
      movieFolder.style.getPropertyValue('--notebook-card-dark-bg'),
      classFolder.style.getPropertyValue('--notebook-card-dark-bg'),
      bookFolder.style.getPropertyValue('--notebook-card-dark-bg'),
    ]) {
      expect(getContrastRatio('#edf1ff', darkBackground)).toBeGreaterThanOrEqual(4.5);
    }
    fireEvent.click(movieFolder);
    expect(onSelectSpace).toHaveBeenCalledWith('space-1');
    unmount();

    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    const darkRender = render(
      <ThemeProvider>
        <HomePage notes={[]} spaces={spaces} onSelectSpace={onSelectSpace} onSelectNote={vi.fn()} />
      </ThemeProvider>
    );
    const darkMovieFolder = screen.getByRole('button', { name: 'Open folder Movie Reviews' });
    expect(darkMovieFolder.style.getPropertyValue('--notebook-card-dark-bg')).toBe('#24344b');
    expect(getContrastRatio('#edf1ff', '#24344b')).toBeGreaterThanOrEqual(4.5);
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
