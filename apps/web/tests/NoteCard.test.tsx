import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect } from 'vitest';
import { NoteCard } from '../src/components/NoteCard';
import { NoteDto } from '@notebook/shared';

describe('NoteCard (Web)', () => {
  it('renders checklist preview with circular .ck indicators and --yellow checked fill', () => {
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
    expect(screen.getByText('Checked item')).toBeInTheDocument();

    // Circular .ck checkbox preview spans
    const previewCheckboxes = container.querySelectorAll('.chk span.ck');
    expect(previewCheckboxes.length).toBe(2);

    // Unchecked item should be circular with transparent background
    expect(previewCheckboxes[0].className).toContain('rounded-full');
    expect(previewCheckboxes[0].className).toContain('bg-transparent');
    expect(previewCheckboxes[0].textContent).toBe('');

    // Checked item should be circular with --yellow fill and checkmark '✓'
    expect(previewCheckboxes[1].className).toContain('rounded-full');
    expect(previewCheckboxes[1].className).toContain('bg-[var(--yellow)]');
    expect(previewCheckboxes[1].textContent).toBe('✓');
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
