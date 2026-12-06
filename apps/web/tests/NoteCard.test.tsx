import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect } from 'vitest';
import { NoteCard } from '../src/components/NoteCard';
import { NoteDto } from '@notebook/shared';

describe('NoteCard (Web)', () => {
  it('renders checklist preview with curved corners and transparent background', () => {
    const note = {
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
        note={note as NoteDto}
        onSelect={() => {}}
        onPinToggle={() => {}}
        onArchiveToggle={() => {}}
        onColorChange={() => {}}
      />
    );

    expect(screen.getByText('Unchecked item')).toBeInTheDocument();
    expect(screen.getByText('Checked item')).toBeInTheDocument();

    // Checkbox preview spans
    const previewCheckboxes = container.querySelectorAll('.space-y-0\\.5 span.w-3\\.5');
    expect(previewCheckboxes.length).toBe(2);

    // Both should have curved corners (rounded-md) and transparent background (bg-transparent)
    expect(previewCheckboxes[0].className).toContain('rounded-md');
    expect(previewCheckboxes[0].className).toContain('bg-transparent');
    expect(previewCheckboxes[0].className).not.toContain('bg-stone-700');
    expect(previewCheckboxes[0].textContent).toBe('');

    // Checked one should have checkmark text '✓' and still have bg-transparent (no solid background)
    expect(previewCheckboxes[1].className).toContain('rounded-md');
    expect(previewCheckboxes[1].className).toContain('bg-transparent');
    expect(previewCheckboxes[1].className).not.toContain('bg-stone-700');
    expect(previewCheckboxes[1].textContent).toBe('✓');
  });

  it('renders clean previews for toggle and columns blocks', () => {
    const note = {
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
        note={note as NoteDto}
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

  it('renders with rounded-[24px], 160deg pastel gradient background, and tag/space pill styling', () => {
    const note = {
      id: '3',
      title: 'Pastel Lilac Note',
      color: '#EFEAFF',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      tags: ['Work'],
      blocks: [
        {
          id: 'b1',
          noteId: '3',
          type: 'text',
          content: { text: 'Some excerpt text here', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    const { container } = render(
      <NoteCard
        note={note as NoteDto}
        onSelect={() => {}}
        onPinToggle={() => {}}
        onArchiveToggle={() => {}}
        onColorChange={() => {}}
      />
    );

    const card = container.firstElementChild as HTMLElement;
    expect(card.className).toContain('rounded-[24px]');
    expect(card.style.background).toContain('160deg');
    expect(screen.getByText('Work').className).toContain('rounded-full');
  });
});
