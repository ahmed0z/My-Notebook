import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi } from 'vitest';
import { NoteGrid } from '../src/components/NoteGrid';
import { NoteCard } from '../src/components/NoteCard';
import { HomePage } from '../src/pages/HomePage';
import { NoteDto } from '@notebook/shared';

describe('NoteGrid', () => {
  it('renders pinned and unpinned note sections correctly', () => {
    const notes: NoteDto[] = [
      { id: '1', title: 'Pinned Note', color: '#ffffff', position: 0, isPinned: true, isArchived: false, createdAt: '', updatedAt: '' },
      { id: '2', title: 'Regular Note', color: '#fff475', position: 1, isPinned: false, isArchived: false, createdAt: '', updatedAt: '' }
    ];
    render(<NoteGrid notes={notes} onSelectNote={() => {}} onPinToggle={() => {}} onArchiveToggle={() => {}} onColorChange={() => {}} />);
    expect(screen.getByText('Pinned Note')).toBeInTheDocument();
    expect(screen.getByText('Regular Note')).toBeInTheDocument();
  });

  it('renders HomePage notes and compact QuickCaptureBar with the Anchor workspace heading', () => {
    const notes: NoteDto[] = [
      {
        id: '1',
        title: 'Pinned Note',
        color: '#ffffff',
        position: 0,
        isPinned: true,
        isArchived: false,
        createdAt: '',
        updatedAt: '',
      },
    ];

    render(<HomePage notes={notes} onSelectNote={() => {}} />);

    expect(screen.getByRole('heading', { name: 'Notes', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Pinned Note')).toBeInTheDocument();
  });

  it('renders .mini 2-column table preview and rounded-[6px] checklist indicators on NoteCard', () => {
    const note: NoteDto = {
      id: '3',
      title: 'Table & Checklist Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-table',
          noteId: '3',
          type: 'table',
          content: {
            columns: ['Item', 'Status'],
            rows: [['Design', 'Done']],
          },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-chk',
          noteId: '3',
          type: 'checklist',
          content: {
            items: [
              { id: 'i1', text: 'First item', checked: false },
              { id: 'i2', text: 'Second item', checked: true },
            ],
          },
          position: 1,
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

    const miniTable = container.querySelector('.mini');
    expect(miniTable).toBeInTheDocument();
    expect(miniTable).toHaveTextContent('Item');
    expect(miniTable).toHaveTextContent('Status');
    expect(miniTable).toHaveTextContent('Design');
    expect(miniTable).toHaveTextContent('Done');

    const checklistDots = container.querySelectorAll('.chk span.ck');
    expect(checklistDots.length).toBe(1);
    expect(screen.getByText('1 done')).toBeInTheDocument();
  });

  it('reorders notes within the same section via drag and drop and ignores cross-section drops', () => {
    const onReorderNotes = vi.fn();
    const notes: NoteDto[] = [
      { id: 'p1', title: 'Pinned 1', color: '#ffffff', position: 0, isPinned: true, isArchived: false, createdAt: '', updatedAt: '' },
      { id: 'n1', title: 'Note A', color: '#ffffff', position: 0, isPinned: false, isArchived: false, createdAt: '', updatedAt: '' },
      { id: 'n2', title: 'Note B', color: '#ffffff', position: 1, isPinned: false, isArchived: false, createdAt: '', updatedAt: '' },
    ];

    render(
      <NoteGrid
        notes={notes}
        onSelectNote={() => {}}
        onPinToggle={() => {}}
        onArchiveToggle={() => {}}
        onColorChange={() => {}}
        onReorderNotes={onReorderNotes}
      />,
    );

    const cardA = screen.getByText('Note A').closest('.nc')!;
    const cardB = screen.getByText('Note B').closest('.nc')!;
    const pinnedCard = screen.getByText('Pinned 1').closest('.nc')!;
    const dataTransfer = { effectAllowed: '', dropEffect: '', setData: vi.fn(), getData: () => 'n1' };

    fireEvent.dragStart(cardA, { dataTransfer });
    fireEvent.dragOver(cardB, { dataTransfer });
    fireEvent.drop(cardB, { dataTransfer });

    expect(onReorderNotes).toHaveBeenCalledTimes(1);
    expect(onReorderNotes.mock.calls[0][0].map((n: NoteDto) => n.id)).toEqual(['n2', 'n1']);

    // Cross-section drop (Note A onto Pinned 1) should be ignored
    fireEvent.dragStart(cardA, { dataTransfer });
    fireEvent.drop(pinnedCard, { dataTransfer });
    expect(onReorderNotes).toHaveBeenCalledTimes(1);
  });
});
