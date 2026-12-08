import '@testing-library/jest-dom';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { DueTaskItemDto, TaskTableBlockContent, formatTaskDate, getTodayIsoDate } from '@notebook/shared';
import { ThemeProvider } from '../../../../context/ThemeContext';
import { TaskTableBlock } from '../TaskTableBlock';

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

function makeContent(overrides: Partial<TaskTableBlockContent> = {}): TaskTableBlockContent {
  return {
    columns: ['Task'],
    rows: [
      {
        id: 'r1',
        checked: false,
        cells: ['Buy milk'],
        dueDate: '2026-12-08',
      },
    ],
    ...overrides,
  };
}

describe('TaskTableBlock', () => {
  it('renders circular checkbox column first, Task middle column, and Due Date column last', () => {
    renderWithTheme(<TaskTableBlock content={makeContent()} onChange={vi.fn()} />);

    const headers = screen.getAllByRole('columnheader');
    expect(headers).toHaveLength(3);
    expect(headers[0].getAttribute('aria-label')).toMatch(/done|complete/i);
    expect(headers[1]).toHaveTextContent('Task');
    expect(headers[2]).toHaveTextContent(/due date/i);

    const checkbox = screen.getByRole('checkbox', { name: /buy milk/i });
    expect(checkbox.className).toContain('rounded-full');
  });

  it('toggles row checkbox and applies line-through styling when checked', () => {
    const onChange = vi.fn();
    const content = makeContent();
    const { rerender } = renderWithTheme(<TaskTableBlock content={content} onChange={onChange} />);

    const checkbox = screen.getByRole('checkbox', { name: /buy milk/i });
    fireEvent.click(checkbox);

    expect(onChange).toHaveBeenCalledTimes(1);
    const updated = onChange.mock.calls[0][0] as TaskTableBlockContent;
    expect(updated.rows[0].checked).toBe(true);

    rerender(
      <ThemeProvider>
        <TaskTableBlock content={updated} onChange={onChange} />
      </ThemeProvider>,
    );
    const cellContainer = screen.getByText('Buy milk').closest('td');
    expect(cellContainer?.className).toContain('line-through');
  });

  it('inserts new middle columns before Due Date and prevents deleting the last middle column', () => {
    const onChange = vi.fn();
    const content = makeContent();
    const { rerender } = renderWithTheme(<TaskTableBlock content={content} onChange={onChange} />);

    const removeButtons = screen.getAllByRole('button', { name: /remove column/i });
    expect(removeButtons[0]).toBeDisabled();

    fireEvent.click(screen.getAllByRole('button', { name: /\+ add column/i })[0]);
    expect(onChange).toHaveBeenCalledTimes(1);
    const updated = onChange.mock.calls[0][0] as TaskTableBlockContent;
    expect(updated.columns).toEqual(['Task', 'Column 2']);
    expect(updated.rows[0].cells).toEqual(['Buy milk', '']);

    rerender(
      <ThemeProvider>
        <TaskTableBlock content={updated} onChange={onChange} />
      </ThemeProvider>,
    );
    const headers = screen.getAllByRole('columnheader');
    expect(headers).toHaveLength(4);
    expect(headers[0].getAttribute('aria-label')).toMatch(/done|complete/i);
    expect(headers[1]).toHaveTextContent('Task');
    expect(headers[2]).toHaveTextContent('Column 2');
    expect(headers[3]).toHaveTextContent(/due date/i);
  });

  it('appends a new row defaulting dueDate to today when clicking + Add task', () => {
    const onChange = vi.fn();
    renderWithTheme(<TaskTableBlock content={makeContent()} onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: /\+ add task/i }));
    expect(onChange).toHaveBeenCalledTimes(1);
    const updated = onChange.mock.calls[0][0] as TaskTableBlockContent;
    expect(updated.rows).toHaveLength(2);
    expect(updated.rows[1].dueDate).toBe(getTodayIsoDate());
    expect(updated.rows[1].checked).toBe(false);
    expect(updated.rows[1].cells).toEqual(['']);
  });

  it('displays single M/D/Y date and updates row dueDate via date input', () => {
    const onChange = vi.fn();
    renderWithTheme(<TaskTableBlock content={makeContent()} onChange={onChange} />);

    expect(screen.getAllByText(formatTaskDate('2026-12-08'))).toHaveLength(1);
    expect(screen.queryByText('8/12/2026')).not.toBeInTheDocument();

    const dateInput = screen.getByLabelText(/due date/i) as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: '2026-12-10' } });

    expect(onChange).toHaveBeenCalledTimes(1);
    const updated = onChange.mock.calls[0][0] as TaskTableBlockContent;
    expect(updated.rows[0].dueDate).toBe('2026-12-10');
  });

  it('applies thin highlight row tint when highlightDueDate matches row dueDate without Due today badge', () => {
    renderWithTheme(
      <TaskTableBlock
        content={makeContent({
          rows: [
            { id: 'r1', checked: false, cells: ['Due today task'], dueDate: '2026-12-10' },
            { id: 'r2', checked: false, cells: ['Other day task'], dueDate: '2026-12-12' },
          ],
        })}
        onChange={vi.fn()}
        highlightDueDate="2026-12-10"
      />,
    );

    expect(screen.queryByText('Due today')).not.toBeInTheDocument();
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows[0].className).toContain('border-l-notebook-accent');
    expect(rows[1].className).not.toContain('border-l-notebook-accent');
  });

  it('renders syncedRows as the first rows before local rows and handles toggle, reschedule, and source open', () => {
    const onToggleSyncedRow = vi.fn();
    const onRescheduleSyncedRow = vi.fn();
    const onOpenSourceNote = vi.fn();

    const syncedRows: DueTaskItemDto[] = [
      {
        noteId: 'n-src',
        noteTitle: '8/12/2026',
        blockId: 'b-src',
        nestedBlockId: null,
        rowId: 'sr-1',
        checked: false,
        columns: ['Task'],
        cells: ['Synced from Dec 8'],
        dueDate: '2026-12-10',
      },
    ];

    renderWithTheme(
      <TaskTableBlock
        content={makeContent({
          rows: [{ id: 'r1', checked: false, cells: ['Local Dec 10'], dueDate: '2026-12-10' }],
        })}
        onChange={vi.fn()}
        highlightDueDate="2026-12-10"
        syncedRows={syncedRows}
        onToggleSyncedRow={onToggleSyncedRow}
        onRescheduleSyncedRow={onRescheduleSyncedRow}
        onOpenSourceNote={onOpenSourceNote}
      />,
    );

    const bodyRows = screen.getAllByRole('row').slice(1);
    expect(bodyRows).toHaveLength(2);
    expect(bodyRows[0]).toHaveTextContent('Synced from Dec 8');
    expect(bodyRows[1]).toHaveTextContent('Local Dec 10');

    fireEvent.click(screen.getByRole('button', { name: /from 8\/12\/2026/i }));
    expect(onOpenSourceNote).toHaveBeenCalledWith('n-src');

    fireEvent.click(screen.getByRole('checkbox', { name: /synced from dec 8/i }));
    expect(onToggleSyncedRow).toHaveBeenCalledWith(syncedRows[0]);

    const dateInputs = screen.getAllByLabelText(/due date/i);
    fireEvent.change(dateInputs[0], { target: { value: '2026-12-15' } });
    expect(onRescheduleSyncedRow).toHaveBeenCalledWith(syncedRows[0], '2026-12-15');
  });
});
