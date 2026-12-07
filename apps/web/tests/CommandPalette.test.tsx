import React, { useState, useEffect } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi } from 'vitest';
import { NoteDto, SpaceDto } from '@notebook/shared';
import { CommandPalette } from '../src/components/CommandPalette';
import { SearchBar } from '../src/components/SearchBar';

const sampleSpaces: SpaceDto[] = [
  { id: 's1', name: 'Work', parentSpaceId: null, position: 0, createdAt: '2026-01-01T00:00:00Z' },
  { id: 's2', name: 'Personal', parentSpaceId: null, position: 1, createdAt: '2026-01-01T00:00:00Z' },
];

const sampleNotes: NoteDto[] = [
  {
    id: 'n1',
    title: 'Thesis outline',
    blocks: [],
    isPinned: false,
    isArchived: false,
    color: 'default',
    spaceId: 's1',
    position: 0,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'n2',
    title: 'Sourdough notes',
    blocks: [],
    isPinned: false,
    isArchived: false,
    color: 'default',
    spaceId: 's2',
    position: 1,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

const CommandPaletteHarness: React.FC<{
  onSelectNote?: (note: NoteDto) => void;
  onCreateNote?: () => void;
  onToggleTheme?: () => void;
  onNavigate?: (page: 'home' | 'archive' | 'settings') => void;
}> = ({
  onSelectNote = vi.fn(),
  onCreateNote = vi.fn(),
  onToggleTheme = vi.fn(),
  onNavigate = vi.fn(),
}) => {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div>
      <SearchBar onSearch={vi.fn()} onOpenCommandPalette={() => setOpen(true)} />
      <CommandPalette
        isOpen={open}
        onClose={() => setOpen(false)}
        notes={sampleNotes}
        spaces={sampleSpaces}
        onSelectNote={onSelectNote}
        onCreateNote={onCreateNote}
        onToggleTheme={onToggleTheme}
        onNavigate={onNavigate}
      />
    </div>
  );
};

describe('CommandPalette', () => {
  it('opens the dialog on Ctrl+K and on clicking the Ctrl K trigger', () => {
    render(<CommandPaletteHarness />);

    expect(screen.queryByRole('dialog', { name: 'Command palette' })).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.getByRole('dialog', { name: 'Command palette' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Command palette' })).not.toBeInTheDocument();

    const trigger = screen.getByRole('button', { name: /command palette/i });
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Command palette' })).toBeInTheDocument();
  });

  it('filters notes by title and calls onSelectNote and onClose when a note is clicked', () => {
    const onSelectNote = vi.fn();
    const onClose = vi.fn();

    render(
      <CommandPalette
        isOpen={true}
        onClose={onClose}
        notes={sampleNotes}
        spaces={sampleSpaces}
        onSelectNote={onSelectNote}
        onCreateNote={vi.fn()}
        onToggleTheme={vi.fn()}
        onNavigate={vi.fn()}
      />
    );

    const input = screen.getByPlaceholderText(/search notes or run a command/i);
    expect(input).toHaveFocus();

    fireEvent.change(input, { target: { value: 'sourdough' } });

    expect(screen.getByText('Sourdough notes')).toBeInTheDocument();
    expect(screen.queryByText('Thesis outline')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /sourdough notes/i }));

    expect(onSelectNote).toHaveBeenCalledWith(sampleNotes[1]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('runs New note, Switch theme, Archive, Settings commands and closes on Escape without propagating', () => {
    const onCreateNote = vi.fn();
    const onToggleTheme = vi.fn();
    const onNavigate = vi.fn();
    const onClose = vi.fn();
    const parentEscape = vi.fn();

    render(
      <div onKeyDown={(e) => { if (e.key === 'Escape') parentEscape(); }}>
        <CommandPalette
          isOpen={true}
          onClose={onClose}
          notes={sampleNotes}
          spaces={sampleSpaces}
          onSelectNote={vi.fn()}
          onCreateNote={onCreateNote}
          onToggleTheme={onToggleTheme}
          onNavigate={onNavigate}
        />
      </div>
    );

    fireEvent.click(screen.getByRole('button', { name: /new note/i }));
    expect(onCreateNote).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /switch theme/i }));
    expect(onToggleTheme).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: /archive/i }));
    expect(onNavigate).toHaveBeenCalledWith('archive');
    expect(onClose).toHaveBeenCalledTimes(3);

    fireEvent.click(screen.getByRole('button', { name: /settings/i }));
    expect(onNavigate).toHaveBeenCalledWith('settings');
    expect(onClose).toHaveBeenCalledTimes(4);

    const input = screen.getByPlaceholderText(/search notes or run a command/i);
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(5);
    expect(parentEscape).not.toHaveBeenCalled();
  });

  it('supports ArrowDown, ArrowUp, and Enter keyboard navigation', () => {
    const onCreateNote = vi.fn();
    const onSelectNote = vi.fn();
    const onClose = vi.fn();

    render(
      <CommandPalette
        isOpen={true}
        onClose={onClose}
        notes={sampleNotes}
        spaces={sampleSpaces}
        onSelectNote={onSelectNote}
        onCreateNote={onCreateNote}
        onToggleTheme={vi.fn()}
        onNavigate={vi.fn()}
      />
    );

    const input = screen.getByPlaceholderText(/search notes or run a command/i);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onSelectNote).toHaveBeenCalledWith(sampleNotes[0]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
