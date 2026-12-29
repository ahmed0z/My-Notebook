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
    ['yellow', '#fff3ca', '#372904'],
    ['coral', '#ffe8e4', '#431f1d'],
    ['blue', '#e0f3ff', '#102e45'],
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
    expect(screen.getByRole('heading', { name: 'Color note' })).toHaveClass('text-[var(--ink)]');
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

    expect(darkBackground).toBe('#1c1d21');
    expect(getContrastRatio('#edf1ff', darkBackground)).toBeGreaterThanOrEqual(4.5);
    expect(note.color).toBe('#fff475');
  });

  it('shows the docked Calendar sidebar expanded by default on the main page and allows collapsing it', () => {
    render(
      <HomePage
        notes={[makeNote('n1', 'Full width note')]}
        onNoteCreated={vi.fn()}
        onSelectNote={vi.fn()}
      />
    );

    expect(screen.getByTestId('calendar-sidebar')).toBeInTheDocument();
    expect(screen.getByText('Full width note')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /collapse calendar/i })).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(screen.getByRole('button', { name: /collapse calendar/i }));
    expect(screen.getByRole('button', { name: /expand calendar/i })).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(screen.getByRole('button', { name: /expand calendar/i }));
    expect(screen.getByRole('button', { name: /collapse calendar/i })).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(screen.getByTestId('floating-calendar-btn'));
    expect(screen.getByTestId('calendar-drawer')).toBeInTheDocument();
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

  it('displays the visible note count in the flat workspace header', () => {
    const notes = [
      makeNote('n1', 'First'),
      makeNote('n2', 'Second'),
      { ...makeNote('n3', 'Archived'), isArchived: true },
    ];

    render(<HomePage notes={notes} onSelectNote={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Notes' })).toBeInTheDocument();
    expect(screen.getByTestId('header-note-count')).toHaveTextContent('2');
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
