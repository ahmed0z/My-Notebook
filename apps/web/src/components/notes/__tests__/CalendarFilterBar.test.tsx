import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CalendarSummaryResponse, DueTaskItemDto, NoteDto } from '@notebook/shared';
import { CalendarFilterBar } from '../CalendarFilterBar';

const sampleNote: NoteDto = {
  id: 'note-daily-1',
  title: '10/12/2026',
  color: '#ffffff',
  position: 0,
  isPinned: false,
  isArchived: false,
  createdAt: '2026-12-10T08:00:00.000Z',
  updatedAt: '2026-12-10T08:00:00.000Z',
  blocks: [],
};

const sampleSummary: CalendarSummaryResponse = {
  month: '2026-12',
  days: [
    {
      date: '2026-12-10',
      hasDailyNote: true,
      dueTaskCount: 2,
      openTaskCount: 1,
    },
  ],
};

const sampleTasks: DueTaskItemDto[] = [
  {
    noteId: 'note-1',
    noteTitle: '8/12/2026',
    blockId: 'blk-1',
    nestedBlockId: null,
    rowId: 'row-1',
    checked: false,
    columns: ['Task'],
    cells: ['Prepare demo'],
    dueDate: '2026-12-10',
  },
];

describe('CalendarFilterBar', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('toggles collapsed/expanded state and persists to localStorage', () => {
    render(
      <CalendarFilterBar
        selectedDateIso="2026-12-10"
        onSelectDate={vi.fn()}
        monthIso="2026-12"
        onChangeMonth={vi.fn()}
        summary={sampleSummary}
        existingDailyNote={null}
        onOpenDailyNote={vi.fn()}
        onCreateDailyNote={vi.fn()}
      />
    );

    expect(screen.getByText('December 2026')).toBeInTheDocument();

    const toggleButton = screen.getByRole('button', { name: /collapse calendar/i });
    fireEvent.click(toggleButton);

    expect(localStorage.getItem('notebook-calendar-collapsed')).toBe('true');
    expect(screen.queryByText('December 2026')).not.toBeInTheDocument();

    const expandButton = screen.getByRole('button', { name: /expand calendar/i });
    fireEvent.click(expandButton);

    expect(localStorage.getItem('notebook-calendar-collapsed')).toBe('false');
    expect(screen.getByText('December 2026')).toBeInTheDocument();
  });

  it('displays selected day tasks on top of calendar and toggles circular checkbox', () => {
    const onToggleTask = vi.fn();
    const onOpenSourceNote = vi.fn();
    render(
      <CalendarFilterBar
        selectedDateIso="2026-12-10"
        onSelectDate={vi.fn()}
        monthIso="2026-12"
        onChangeMonth={vi.fn()}
        summary={sampleSummary}
        tasks={sampleTasks}
        onToggleTask={onToggleTask}
        onOpenSourceNote={onOpenSourceNote}
        existingDailyNote={sampleNote}
        onOpenDailyNote={vi.fn()}
        onCreateDailyNote={vi.fn()}
      />
    );

    expect(screen.getByText('10/12/2026')).toBeInTheDocument();
    expect(screen.getByText('Prepare demo')).toBeInTheDocument();

    const checkbox = screen.getByRole('checkbox', { name: /prepare demo/i });
    expect(checkbox.className).toContain('rounded-[5px]');
    fireEvent.click(checkbox);
    expect(onToggleTask).toHaveBeenCalledWith(sampleTasks[0]);

    fireEvent.click(screen.getByRole('button', { name: /from 8\/12\/2026/i }));
    expect(onOpenSourceNote).toHaveBeenCalledWith('note-1');
  });

  it('calls onSelectDate with ISO date when clicking a day', () => {
    const onSelectDate = vi.fn();
    render(
      <CalendarFilterBar
        selectedDateIso={null}
        onSelectDate={onSelectDate}
        monthIso="2026-12"
        onChangeMonth={vi.fn()}
        summary={sampleSummary}
        existingDailyNote={null}
        onOpenDailyNote={vi.fn()}
        onCreateDailyNote={vi.fn()}
      />
    );

    const dayButton = screen.getByRole('button', { name: '10' });
    fireEvent.click(dayButton);

    expect(onSelectDate).toHaveBeenCalledTimes(1);
    expect(onSelectDate).toHaveBeenCalledWith('2026-12-10');
  });

  it('renders Open "10/12/2026" button and calls onOpenDailyNote when existingDailyNote is provided', () => {
    const onOpenDailyNote = vi.fn();
    render(
      <CalendarFilterBar
        selectedDateIso="2026-12-10"
        onSelectDate={vi.fn()}
        monthIso="2026-12"
        onChangeMonth={vi.fn()}
        summary={sampleSummary}
        existingDailyNote={sampleNote}
        onOpenDailyNote={onOpenDailyNote}
        onCreateDailyNote={vi.fn()}
      />
    );

    const openBtn = screen.getByRole('button', { name: /open "10\/12\/2026"/i });
    expect(openBtn).toBeInTheDocument();
    fireEvent.click(openBtn);
    expect(onOpenDailyNote).toHaveBeenCalledWith(sampleNote);
  });

  it('renders Create "10/12/2026" button and calls onCreateDailyNote when existingDailyNote is null', () => {
    const onCreateDailyNote = vi.fn();
    render(
      <CalendarFilterBar
        selectedDateIso="2026-12-10"
        onSelectDate={vi.fn()}
        monthIso="2026-12"
        onChangeMonth={vi.fn()}
        summary={sampleSummary}
        existingDailyNote={null}
        onOpenDailyNote={vi.fn()}
        onCreateDailyNote={onCreateDailyNote}
      />
    );

    const createBtn = screen.getByRole('button', { name: /create "10\/12\/2026"/i });
    expect(createBtn).toBeInTheDocument();
    fireEvent.click(createBtn);
    expect(onCreateDailyNote).toHaveBeenCalledWith('2026-12-10');
  });

  it('calls onClearFilter when Clear is clicked while filtering', () => {
    const onClearFilter = vi.fn();
    render(
      <CalendarFilterBar
        selectedDateIso="2026-12-10"
        isFilteringByDate
        onSelectDate={vi.fn()}
        onClearFilter={onClearFilter}
        monthIso="2026-12"
        onChangeMonth={vi.fn()}
        summary={sampleSummary}
        existingDailyNote={sampleNote}
        onOpenDailyNote={vi.fn()}
        onCreateDailyNote={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /clear/i }));
    expect(onClearFilter).toHaveBeenCalledTimes(1);
  });

  it('auto-collapses when a note is opened (isNoteOpen becomes true)', () => {
    const { rerender } = render(
      <CalendarFilterBar
        selectedDateIso="2026-12-10"
        onSelectDate={vi.fn()}
        monthIso="2026-12"
        onChangeMonth={vi.fn()}
        summary={sampleSummary}
        existingDailyNote={sampleNote}
        onOpenDailyNote={vi.fn()}
        onCreateDailyNote={vi.fn()}
        isNoteOpen={false}
      />
    );

    expect(screen.getByText('December 2026')).toBeInTheDocument();

    rerender(
      <CalendarFilterBar
        selectedDateIso="2026-12-10"
        onSelectDate={vi.fn()}
        monthIso="2026-12"
        onChangeMonth={vi.fn()}
        summary={sampleSummary}
        existingDailyNote={sampleNote}
        onOpenDailyNote={vi.fn()}
        onCreateDailyNote={vi.fn()}
        isNoteOpen={true}
      />
    );

    expect(screen.queryByText('December 2026')).not.toBeInTheDocument();
  });

  it('toggles collapse by clicking the calendar header/icon and renders overdue bar collapsed with red counter and dismiss button', () => {
    const onDismissOverdueTask = vi.fn();
    const overdueTasks = [
      {
        noteId: 'n-old',
        noteTitle: '1/12/2026',
        blockId: 'b-old',
        nestedBlockId: null,
        rowId: 'r-old',
        checked: false,
        cells: ['Late report'],
        columns: ['Task'],
        dueDate: '2026-12-01',
      },
    ];

    render(
      <CalendarFilterBar
        selectedDateIso="2026-12-10"
        onSelectDate={vi.fn()}
        monthIso="2026-12"
        onChangeMonth={vi.fn()}
        summary={sampleSummary}
        existingDailyNote={sampleNote}
        onOpenDailyNote={vi.fn()}
        onCreateDailyNote={vi.fn()}
        overdueTasks={overdueTasks}
        onDismissOverdueTask={onDismissOverdueTask}
      />
    );

    // Overdue bar is collapsed by default with red counter
    expect(screen.getByTestId('overdue-tasks-count')).toHaveTextContent('1');
    expect(screen.queryByText('Late report')).not.toBeInTheDocument();

    // Expand overdue bar and dismiss the late task
    fireEvent.click(screen.getByRole('button', { name: /overdue tasks \(1\)/i }));
    expect(screen.getByText('Late report')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /dismiss overdue task late report/i }));
    expect(onDismissOverdueTask).toHaveBeenCalledWith(overdueTasks[0]);

    // Clicking the whole calendar header/title collapses and expands the calendar
    fireEvent.click(screen.getByText('Calendar'));
    expect(screen.queryByText('December 2026')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Calendar'));
    expect(screen.getByText('December 2026')).toBeInTheDocument();
  });

  it('minimizes calendar to week view at bottom with week-navigation arrows and resize handle between overdue and today tasks', () => {
    localStorage.clear();
    const onSelectDate = vi.fn();
    const onChangeMonth = vi.fn();
    const onPreferencesChange = vi.fn();
    const overdueTasks = [
      {
        noteId: 'n-old',
        noteTitle: '1/12/2026',
        blockId: 'b-old',
        nestedBlockId: null,
        rowId: 'r-old',
        checked: false,
        cells: ['Late report'],
        columns: ['Task'],
        dueDate: '2026-12-01',
      },
    ];

    render(
      <CalendarFilterBar
        selectedDateIso="2026-12-10"
        onSelectDate={onSelectDate}
        monthIso="2026-12"
        onChangeMonth={onChangeMonth}
        summary={sampleSummary}
        existingDailyNote={sampleNote}
        onOpenDailyNote={vi.fn()}
        onCreateDailyNote={vi.fn()}
        overdueTasks={overdueTasks}
        onPreferencesChange={onPreferencesChange}
      />
    );

    // Resize handle is hidden while overdue bar is collapsed
    expect(screen.queryByTestId('calendar-split-handle')).not.toBeInTheDocument();

    // Month mode initially: 31 days rendered and month arrows
    expect(screen.getByRole('button', { name: /previous month/i })).toBeInTheDocument();
    expect(screen.getByText('25')).toBeInTheDocument();

    // Switch to week mode -> minimized calendar pinned at bottom with mt-auto
    fireEvent.click(screen.getByTestId('calendar-view-mode-toggle'));
    expect(screen.getByTestId('calendar-grid-pane').className).toContain('mt-auto');
    expect(screen.getByRole('button', { name: /previous week/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /next week/i })).toBeInTheDocument();
    expect(screen.queryByText('25')).not.toBeInTheDocument();
    expect(screen.getByText('6')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();

    // Clicking Next week shifts selectedDateIso by +7 days (2026-12-17)
    fireEvent.click(screen.getByRole('button', { name: /next week/i }));
    expect(onSelectDate).toHaveBeenCalledWith('2026-12-17');

    // Expand overdue bar -> resize handle appears between overdue and today's tasks
    fireEvent.click(screen.getByRole('button', { name: /overdue tasks \(1\)/i }));
    const handle = screen.getByTestId('calendar-split-handle');
    expect(handle).toBeInTheDocument();

    // Dragging the split handle resizes overdue/today panes and persists preferences
    handle.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientY: 200 }));
    window.dispatchEvent(new MouseEvent('pointermove', { clientY: 260 }));
    window.dispatchEvent(new MouseEvent('pointerup'));

    expect(onPreferencesChange).toHaveBeenCalled();
    const lastCall = onPreferencesChange.mock.calls[onPreferencesChange.mock.calls.length - 1][0];
    expect(lastCall.viewMode).toBe('week');
    expect(lastCall.tasksRatio).toBeGreaterThan(0.7);
    expect(localStorage.getItem('notebook-calendar-view-mode')).toBe('week');
  });
});
