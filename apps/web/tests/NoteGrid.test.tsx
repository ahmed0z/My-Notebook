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

  it('renders HomePage greeting hero with pinned and open-task summary', () => {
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
        blocks: [
          {
            id: 'b1',
            noteId: '1',
            type: 'checklist',
            content: {
              items: [
                { id: 'i1', text: 'Open task 1', checked: false },
                { id: 'i2', text: 'Done task', checked: true },
                { id: 'i3', text: 'Open task 2', checked: false },
              ],
            },
            position: 0,
            createdAt: '',
            updatedAt: '',
          },
        ],
      },
    ];

    render(<HomePage notes={notes} onSelectNote={() => {}} />);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Good (morning|afternoon|evening), /);
    expect(screen.getByText('You have 1 pinned notes and 2 open tasks.')).toBeInTheDocument();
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
