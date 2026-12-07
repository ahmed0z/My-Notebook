import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect } from 'vitest';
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

  it('renders HomePage notes and compact QuickCaptureBar without a greeting heading', () => {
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

    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    expect(screen.getByText('Pinned Note')).toBeInTheDocument();
  });

  it('renders .mini 2-column table preview and rounded-full checklist indicators on NoteCard', () => {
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

    const checklistDots = container.querySelectorAll('.rounded-full');
    expect(checklistDots.length).toBeGreaterThanOrEqual(2);
  });
});
