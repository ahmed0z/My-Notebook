import React, { useState } from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi } from 'vitest';
import { TaskTableBlockContent, getTodayIsoDate } from '@notebook/shared';
import { TaskTableBlock } from '../TaskTableBlock';

const StatefulTaskTableHarness: React.FC<{
  initial: TaskTableBlockContent;
  highlightDueDate?: string | null;
  onChangeSpy?: (next: TaskTableBlockContent) => void;
}> = ({ initial, highlightDueDate, onChangeSpy }) => {
  const [content, setContent] = useState<TaskTableBlockContent>(initial);
  return (
    <TaskTableBlock
      content={content}
      highlightDueDate={highlightDueDate}
      onChange={(next) => {
        setContent(next);
        onChangeSpy?.(next);
      }}
    />
  );
};

const baseContent: TaskTableBlockContent = {
  columns: ['Task'],
  rows: [
    {
      id: 'row-1',
      checked: false,
      cells: ['Write unit tests'],
      dueDate: '2026-12-08',
    },
  ],
};

describe('TaskTableBlock', () => {
  it('renders checkbox col first, Task middle col, and Due Date col last', () => {
    render(<TaskTableBlock content={baseContent} onChange={vi.fn()} />);

    const headers = screen.getAllByRole('columnheader');
    expect(headers).toHaveLength(3);
    expect(headers[0]).toHaveAttribute('aria-label', 'Done');
    expect(within(headers[1]).getByDisplayValue('Task')).toBeInTheDocument();
    expect(headers[2]).toHaveTextContent('Due Date');
  });

  it('toggles row checkbox and applies line-through styling when checked', () => {
    const onChangeSpy = vi.fn();
    render(<StatefulTaskTableHarness initial={baseContent} onChangeSpy={onChangeSpy} />);

    const checkbox = screen.getByRole('checkbox');
    expect(checkbox).not.toBeChecked();

    const taskInput = screen.getByDisplayValue('Write unit tests');
    expect(taskInput).not.toHaveClass('line-through');

    fireEvent.click(checkbox);

    expect(onChangeSpy).toHaveBeenCalledTimes(1);
    expect(onChangeSpy.mock.calls[0][0].rows[0].checked).toBe(true);
    expect(checkbox).toBeChecked();
    expect(taskInput).toHaveClass('line-through');
    expect(taskInput).toHaveClass('opacity-60');
  });

  it('inserts a middle column before Due Date when clicking + Add column and prevents deleting the last middle column', () => {
    const onChangeSpy = vi.fn();
    render(<StatefulTaskTableHarness initial={baseContent} onChangeSpy={onChangeSpy} />);

    const initialRemoveBtn = screen.getByRole('button', { name: /remove column/i });
    expect(initialRemoveBtn).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /\+ add column/i }));

    expect(onChangeSpy).toHaveBeenCalledTimes(1);
    const updated = onChangeSpy.mock.calls[0][0];
    expect(updated.columns).toHaveLength(2);
    expect(updated.rows[0].cells).toEqual(['Write unit tests', '']);

    const headers = screen.getAllByRole('columnheader');
    expect(headers).toHaveLength(4);
    expect(headers[0]).toHaveAttribute('aria-label', 'Done');
    expect(headers[3]).toHaveTextContent('Due Date');

    const removeButtons = screen.getAllByRole('button', { name: /remove column/i });
    expect(removeButtons).toHaveLength(2);
    expect(removeButtons[0]).not.toBeDisabled();

    fireEvent.click(removeButtons[1]);
    expect(screen.getAllByRole('columnheader')).toHaveLength(3);
    expect(screen.getByRole('button', { name: /remove column/i })).toBeDisabled();
  });

  it('appends a new row defaulting dueDate to getTodayIsoDate() when clicking + Add task', () => {
    const onChangeSpy = vi.fn();
    render(<StatefulTaskTableHarness initial={baseContent} onChangeSpy={onChangeSpy} />);

    fireEvent.click(screen.getByRole('button', { name: /\+ add task/i }));

    expect(onChangeSpy).toHaveBeenCalledTimes(1);
    const next = onChangeSpy.mock.calls[0][0];
    expect(next.rows).toHaveLength(2);
    expect(next.rows[1].checked).toBe(false);
    expect(next.rows[1].cells).toEqual(['']);
    expect(next.rows[1].dueDate).toBe(getTodayIsoDate());
  });

  it('updates row.dueDate when the date input changes', () => {
    const onChangeSpy = vi.fn();
    render(<StatefulTaskTableHarness initial={baseContent} onChangeSpy={onChangeSpy} />);

    const dateInput = screen.getByLabelText('Due date');
    fireEvent.change(dateInput, { target: { value: '2026-12-15' } });

    expect(onChangeSpy).toHaveBeenCalledTimes(1);
    expect(onChangeSpy.mock.calls[0][0].rows[0].dueDate).toBe('2026-12-15');
    expect(screen.getByText('15/12/2026')).toBeInTheDocument();
  });

  it('renders Due today highlight badge when highlightDueDate matches row.dueDate', () => {
    render(
      <TaskTableBlock
        content={baseContent}
        onChange={vi.fn()}
        highlightDueDate="2026-12-08"
      />,
    );

    expect(screen.getByText('Due today')).toBeInTheDocument();
  });
});
