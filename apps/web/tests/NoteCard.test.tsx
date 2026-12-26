import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, beforeEach } from 'vitest';
import { NoteCard } from '../src/components/NoteCard';
import { ThemeProvider, THEME_STORAGE_KEY } from '../src/context/ThemeContext';
import { NoteDto, SpaceDto } from '@notebook/shared';

describe('NoteCard (Web)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('renders checklist preview with 14px rounded-[6px] .ck indicators and --accent checked fill', () => {
    const note: NoteDto = {
      id: '1',
      title: 'Note with Checklist',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b1',
          noteId: '1',
          type: 'checklist',
          content: {
            items: [
              { id: 'i1', text: 'Unchecked item', checked: false },
              { id: 'i2', text: 'Checked item', checked: true },
            ],
          },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    const { container } = render(
      <NoteCard
        note={note}
        onSelect={() => {}}
        onPinToggle={() => {}}
        onArchiveToggle={() => {}}
        onColorChange={() => {}}
      />
    );

    expect(screen.getByText('Unchecked item')).toBeInTheDocument();
    expect(screen.getByText('1 done')).toBeInTheDocument();

    // Anchor card checklist shows open items with 14px rounded-[6px] .ck indicators + done summary chip
    const previewCheckboxes = container.querySelectorAll('.chk span.ck');
    expect(previewCheckboxes.length).toBe(1);
    expect(previewCheckboxes[0].className).toContain('rounded-[6px]');
    expect(previewCheckboxes[0].className).toContain('h-[14px]');
    expect(previewCheckboxes[0].className).toContain('w-[14px]');
    expect(previewCheckboxes[0].className).toContain('bg-transparent');
    expect(previewCheckboxes[0].textContent).toBe('');
  });

  it('renders checked items with --accent fill when all checklist items are done', () => {
    const note: NoteDto = {
      id: '1b',
      title: 'All Done Checklist',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b1',
          noteId: '1b',
          type: 'checklist',
          content: {
            items: [{ id: 'i2', text: 'Checked item', checked: true }],
          },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    const { container } = render(
      <NoteCard
        note={note}
        onSelect={() => {}}
        onPinToggle={() => {}}
        onArchiveToggle={() => {}}
        onColorChange={() => {}}
      />
    );

    expect(screen.getByText('Checked item')).toBeInTheDocument();
    const previewCheckboxes = container.querySelectorAll('.chk span.ck');
    expect(previewCheckboxes.length).toBe(1);
    expect(previewCheckboxes[0].className).toContain('rounded-[6px]');
    expect(previewCheckboxes[0].className).toContain('bg-[var(--accent)]');
    expect(previewCheckboxes[0].className).toContain('text-[var(--check-mark)]');
    expect(previewCheckboxes[0].textContent).toBe('✓');
  });

  it('renders Charcoal (#2c2c2e) note card with light Anchor paper palette and no forced .dark class', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    const spaces: SpaceDto[] = [
      { id: 'space-1', name: 'Work', parentSpaceId: null, position: 0, createdAt: '' },
    ];
    const note: NoteDto = {
      id: 'charcoal-1',
      title: 'Charcoal Note',
      color: '#2c2c2e',
      spaceId: 'space-1',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [],
    };

    const { container } = render(
      <ThemeProvider>
        <NoteCard
          note={note}
          spaces={spaces}
          onSelect={() => {}}
          onPinToggle={() => {}}
          onArchiveToggle={() => {}}
          onColorChange={() => {}}
        />
      </ThemeProvider>
    );

    const card = container.firstElementChild as HTMLElement;
    expect(card).not.toHaveClass('dark');
    expect(card).toHaveStyle({
      backgroundColor: '#eef0f3',
      borderColor: '#cad4df',
    });

    const spaceChip = screen.getByText('Work').closest('[data-testid="note-space-chip"]') as HTMLElement;
    expect(spaceChip).toBeInTheDocument();
    expect(spaceChip).toHaveStyle({ backgroundColor: '#dde6ef' });
  });

  it('renders clean previews for toggle and columns blocks', () => {
    const note: NoteDto = {
      id: '2',
      title: 'Note with Toggle and Columns',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-toggle',
          noteId: '2',
          type: 'toggle',
          content: {
            title: 'My Toggle Section',
            isOpen: true,
            children: [
              { id: 'c1', type: 'text', content: { text: 'Inside toggle', level: 'paragraph' } },
            ],
          },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-columns',
          noteId: '2',
          type: 'columns',
          content: {
            leftRatio: 0.5,
            left: [{ id: 'l1', type: 'text', content: { text: 'Left col item', level: 'paragraph' } }],
            right: [{ id: 'r1', type: 'text', content: { text: 'Right col item', level: 'paragraph' } }],
          },
          position: 1,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    render(
      <NoteCard
        note={note}
        onSelect={() => {}}
        onPinToggle={() => {}}
        onArchiveToggle={() => {}}
        onColorChange={() => {}}
      />
    );

    expect(screen.getByText('My Toggle Section')).toBeInTheDocument();
    expect(screen.getByText('Left col item')).toBeInTheDocument();
    expect(screen.getByText('Right col item')).toBeInTheDocument();
  });
});
