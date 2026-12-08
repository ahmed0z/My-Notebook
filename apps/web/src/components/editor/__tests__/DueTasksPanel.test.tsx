import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi } from 'vitest';
import { DueTaskItemDto } from '@notebook/shared';
import { DueTasksPanel } from '../DueTasksPanel';

const makeDueTask = (overrides: Partial<DueTaskItemDto> = {}): DueTaskItemDto => ({
  noteId: 'note-source-1',
  noteTitle: '8/12/2026',
  blockId: 'block-1',
  nestedBlockId: null,
  rowId: 'row-1',
  checked: false,
  columns: ['Task', 'Owner'],
  cells: ['Review PR', 'Alice'],
  dueDate: '2026-12-10',
  ...overrides,
});

describe('DueTasksPanel', () => {
  it('renders incoming due tasks with "Due on 10/12/2026", "Due today" highlight, and "From 8/12/2026" source note chip', () => {
    const item = makeDueTask();
    render(
      <DueTasksPanel
        dailyDateIso="2026-12-10"
        items={[item]}
        onToggleTask={vi.fn()}
        onRescheduleTask={vi.fn()}
        onOpenSourceNote={vi.fn()}
      />
    );

    expect(screen.getByText('Due on 10/12/2026')).toBeInTheDocument();
    expect(screen.getAllByText('Due today').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Review PR · Alice')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'From 8/12/2026' })).toBeInTheDocument();
  });

  it('toggling checkbox calls onToggleTask(item) and shows line-through when checked is true', () => {
    const onToggleTask = vi.fn();
    const uncheckedItem = makeDueTask({ checked: false });
    const { rerender } = render(
      <DueTasksPanel
        dailyDateIso="2026-12-10"
        items={[uncheckedItem]}
        onToggleTask={onToggleTask}
        onRescheduleTask={vi.fn()}
      />
    );

    const checkbox = screen.getByRole('checkbox');
    expect(checkbox).not.toBeChecked();
    fireEvent.click(checkbox);
    expect(onToggleTask).toHaveBeenCalledTimes(1);
    expect(onToggleTask).toHaveBeenCalledWith(uncheckedItem);

    const checkedItem = makeDueTask({ checked: true });
    rerender(
      <DueTasksPanel
        dailyDateIso="2026-12-10"
        items={[checkedItem]}
        onToggleTask={onToggleTask}
        onRescheduleTask={vi.fn()}
      />
    );

    expect(screen.getByRole('checkbox')).toBeChecked();
    expect(screen.getByText('Review PR · Alice')).toHaveClass('line-through');
  });

  it('changing date picker calls onRescheduleTask(item, newDate)', () => {
    const onRescheduleTask = vi.fn();
    const item = makeDueTask();
    render(
      <DueTasksPanel
        dailyDateIso="2026-12-10"
        items={[item]}
        onToggleTask={vi.fn()}
        onRescheduleTask={onRescheduleTask}
      />
    );

    const dateInput = screen.getByLabelText('Due date for Review PR');
    fireEvent.change(dateInput, { target: { value: '2026-12-15' } });
    expect(onRescheduleTask).toHaveBeenCalledTimes(1);
    expect(onRescheduleTask).toHaveBeenCalledWith(item, '2026-12-15');
  });

  it('clicking "From 8/12/2026" calls onOpenSourceNote(item.noteId)', () => {
    const onOpenSourceNote = vi.fn();
    const item = makeDueTask({ noteId: 'note-abc', noteTitle: '8/12/2026' });
    render(
      <DueTasksPanel
        dailyDateIso="2026-12-10"
        items={[item]}
        onToggleTask={vi.fn()}
        onRescheduleTask={vi.fn()}
        onOpenSourceNote={onOpenSourceNote}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'From 8/12/2026' }));
    expect(onOpenSourceNote).toHaveBeenCalledTimes(1);
    expect(onOpenSourceNote).toHaveBeenCalledWith('note-abc');
  });

  it('renders nothing when items is empty and not loading', () => {
    const { container } = render(
      <DueTasksPanel
        dailyDateIso="2026-12-10"
        items={[]}
        isLoading={false}
        onToggleTask={vi.fn()}
        onRescheduleTask={vi.fn()}
      />
    );

    expect(container.firstChild).toBeNull();
  });
});
