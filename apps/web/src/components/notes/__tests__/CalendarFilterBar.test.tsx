import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CalendarSummaryResponse, NoteDto } from '@notebook/shared';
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

describe('CalendarFilterBar', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('toggles collapsed/expanded state and persists to localStorage', () => {
    render(
      <CalendarFilterBar
        selectedDateIso={null}
        onSelectDate={vi.fn()}
        monthIso="2026-12"
        onChangeMonth={vi.fn()}
        summary={sampleSummary}
        existingDailyNote={null}
        onOpenDailyNote={vi.fn()}
        onCreateDailyNote={vi.fn()}
      />
    );

    // Expanded by default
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

    const openBtn = screen.getByRole('button', { name: 'Open "10/12/2026"' });
    expect(openBtn).toBeInTheDocument();
    fireEvent.click(openBtn);

    expect(onOpenDailyNote).toHaveBeenCalledTimes(1);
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

    const createBtn = screen.getByRole('button', { name: 'Create "10/12/2026"' });
    expect(createBtn).toBeInTheDocument();
    fireEvent.click(createBtn);

    expect(onCreateDailyNote).toHaveBeenCalledTimes(1);
    expect(onCreateDailyNote).toHaveBeenCalledWith('2026-12-10');
  });

  it('calls onSelectDate(null) when clicking Clear', () => {
    const onSelectDate = vi.fn();
    render(
      <CalendarFilterBar
        selectedDateIso="2026-12-10"
        onSelectDate={onSelectDate}
        monthIso="2026-12"
        onChangeMonth={vi.fn()}
        summary={sampleSummary}
        existingDailyNote={sampleNote}
        onOpenDailyNote={vi.fn()}
        onCreateDailyNote={vi.fn()}
      />
    );

    const clearBtn = screen.getByRole('button', { name: /clear/i });
    fireEvent.click(clearBtn);

    expect(onSelectDate).toHaveBeenCalledTimes(1);
    expect(onSelectDate).toHaveBeenCalledWith(null);
  });
});
