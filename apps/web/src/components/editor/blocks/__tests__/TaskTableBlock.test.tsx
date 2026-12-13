import '@testing-library/jest-dom';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import {
  DueTaskItemDto,
  TaskTableBlockContent,
  formatDailyNoteTitle,
  getTodayIsoDate,
} from '@notebook/shared';
import { ThemeProvider } from '../../../../context/ThemeContext';
import { FormattingProvider, useFormatting } from '../../formatting/formattingContext';
import { TaskTableBlock } from '../TaskTableBlock';

function renderWithTheme(ui: React.ReactElement) {
  return render(
    <ThemeProvider>
      <FormattingProvider>{ui}</FormattingProvider>
    </ThemeProvider>,
  );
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
  it('renders circular checkbox column first, Task middle column, and compact Due Date column last', () => {
    renderWithTheme(<TaskTableBlock content={makeContent()} onChange={vi.fn()} />);

    const headers = screen.getAllByRole('columnheader');
    expect(headers).toHaveLength(3);
    expect(headers[0].getAttribute('aria-label')).toMatch(/done|complete/i);
    expect(headers[1]).toHaveTextContent('Task');
    expect(headers[2]).toHaveTextContent(/due date/i);
    expect(headers[2].className).toContain('w-[124px]');

    const checkbox = screen.getByRole('checkbox', { name: /buy milk/i });
    expect(checkbox.className).toContain('rounded-full');
  });

  it('toggles row checkbox and applies line-through styling when checked', () => {
    const onChange = vi.fn();
    const content = makeContent();
    const { rerender } = renderWithTheme(<TaskTableBlock content={content} onChange={onChange} />);

    fireEvent.click(screen.getByRole('checkbox', { name: /buy milk/i }));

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

  it('inserts new middle columns before Due Date via the TableBlock-style + bar and removes via column pill menu', () => {
    const onChange = vi.fn();
    const content = makeContent();
    const { rerender } = renderWithTheme(<TaskTableBlock content={content} onChange={onChange} />);

    expect(screen.queryByRole('button', { name: /remove column/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /add column/i }));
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
    expect(headers[1]).toHaveTextContent('Task');
    expect(headers[2]).toHaveTextContent('Column 2');
    expect(headers[3]).toHaveTextContent(/due date/i);
  });

  it('appends a new row defaulting dueDate to today via the TableBlock-style Add row bar', () => {
    const onChange = vi.fn();
    renderWithTheme(<TaskTableBlock content={makeContent()} onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: /^add row$/i }));
    expect(onChange).toHaveBeenCalledTimes(1);
    const updated = onChange.mock.calls[0][0] as TaskTableBlockContent;
    expect(updated.rows).toHaveLength(2);
    expect(updated.rows[1].dueDate).toBe(getTodayIsoDate());
    expect(updated.rows[1].checked).toBe(false);
    expect(updated.rows[1].cells).toEqual(['']);
  });

  it('displays single D/M/Y date and updates row dueDate via date input', () => {
    const onChange = vi.fn();
    renderWithTheme(<TaskTableBlock content={makeContent()} onChange={onChange} />);

    expect(screen.getAllByText(formatDailyNoteTitle('2026-12-08'))).toHaveLength(1);
    expect(screen.queryByText('12/8/2026')).not.toBeInTheDocument();

    const dateInput = screen.getByLabelText(/due date/i) as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: '2026-12-10' } });

    expect(onChange).toHaveBeenCalledTimes(1);
    const updated = onChange.mock.calls[0][0] as TaskTableBlockContent;
    expect(updated.rows[0].dueDate).toBe('2026-12-10');
  });

  it('highlights note-date and today tasks in accent blue, and overdue tasks in red', () => {
    const todayIso = getTodayIsoDate();
    const todayFormatted = formatDailyNoteTitle(todayIso);
    const noteDateIso = '2099-12-10';
    const overdueIso = '2020-01-01';
    const otherDateIso = '2099-12-12';

    renderWithTheme(
      <TaskTableBlock
        content={makeContent({
          rows: [
            { id: 'r1', checked: false, cells: ['Note date task'], dueDate: noteDateIso },
            { id: 'r2', checked: false, cells: ['Real today task'], dueDate: todayIso },
            { id: 'r3', checked: false, cells: ['Overdue task'], dueDate: overdueIso },
            { id: 'r4', checked: false, cells: ['Other day task'], dueDate: otherDateIso },
          ],
        })}
        onChange={vi.fn()}
        highlightDueDate={noteDateIso}
      />,
    );

    expect(screen.queryByText('Due today')).not.toBeInTheDocument();
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows[0].className).toContain('border-l-notebook-accent');
    expect(rows[1].className).toContain('border-l-notebook-accent');
    expect(rows[2].className).toContain('border-l-red-500');
    expect(rows[3].className).not.toContain('border-l-notebook-accent');
    expect(rows[3].className).not.toContain('border-l-red-500');

    const noteCheckbox = screen.getByRole('checkbox', { name: 'Note date task' });
    const todayCheckbox = screen.getByRole('checkbox', { name: 'Real today task' });
    const overdueCheckbox = screen.getByRole('checkbox', { name: 'Overdue task' });
    const otherCheckbox = screen.getByRole('checkbox', { name: 'Other day task' });
    expect(noteCheckbox.className).toContain('border-notebook-accent');
    expect(todayCheckbox.className).toContain('border-notebook-accent');
    expect(overdueCheckbox.className).toContain('border-red-500');
    expect(otherCheckbox.className).not.toContain('border-notebook-accent');
    expect(otherCheckbox.className).not.toContain('border-red-500');

    const noteDateBadge = screen.getByText('10/12/2099').parentElement;
    const todayDateBadge = screen.getByText(todayFormatted).parentElement;
    const overdueDateBadge = screen.getByText('1/1/2020').parentElement;
    const otherDateBadge = screen.getByText('12/12/2099').parentElement;
    expect(noteDateBadge?.className).toContain('text-notebook-accent');
    expect(todayDateBadge?.className).toContain('text-notebook-accent');
    expect(overdueDateBadge?.className).toContain('text-red-600');
    expect(otherDateBadge?.className).not.toContain('text-notebook-accent');
    expect(otherDateBadge?.className).not.toContain('text-red-600');
  });

  it('removes highlight when a due-today or overdue task is marked complete', () => {
    const todayIso = getTodayIsoDate();
    const todayFormatted = formatDailyNoteTitle(todayIso);
    const overdueIso = '2020-01-01';

    renderWithTheme(
      <TaskTableBlock
        content={makeContent({
          rows: [
            { id: 'r1', checked: true, cells: ['Completed today task'], dueDate: todayIso },
            { id: 'r2', checked: false, cells: ['Open today task'], dueDate: todayIso },
            { id: 'r3', checked: true, cells: ['Completed overdue task'], dueDate: overdueIso },
          ],
        })}
        onChange={vi.fn()}
      />,
    );

    const rows = screen.getAllByRole('row').slice(1);
    expect(rows[0].className).not.toContain('border-l-notebook-accent');
    expect(rows[1].className).toContain('border-l-notebook-accent');
    expect(rows[2].className).not.toContain('border-l-red-500');

    const dateBadges = screen.getAllByText(todayFormatted).map((el) => el.parentElement);
    expect(dateBadges[0]?.className).not.toContain('text-notebook-accent');
    expect(dateBadges[1]?.className).toContain('text-notebook-accent');
  });

  it('renders syncedRows first with source note link below the due date in mini text', () => {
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

    // Source note link is inside the Due Date cell (last cell) in mini text, below the due date
    const firstRowCells = within(bodyRows[0]).getAllByRole('cell');
    const dueDateCell = firstRowCells[firstRowCells.length - 1];
    const sourceBtn = within(dueDateCell).getByRole('button', { name: /from 8\/12\/2026/i });
    expect(sourceBtn.className).toContain('text-[10px]');
    fireEvent.click(sourceBtn);
    expect(onOpenSourceNote).toHaveBeenCalledWith('n-src');

    fireEvent.click(screen.getByRole('checkbox', { name: /synced from dec 8/i }));
    expect(onToggleSyncedRow).toHaveBeenCalledWith(syncedRows[0]);

    const dateInputs = screen.getAllByLabelText(/due date/i);
    fireEvent.change(dateInputs[0], { target: { value: '2026-12-15' } });
    expect(onRescheduleSyncedRow).toHaveBeenCalledWith(syncedRows[0], '2026-12-15');
  });

  it('supports multi-cell selection and TSV copy for pasting into Excel', () => {
    renderWithTheme(
      <TaskTableBlock
        content={makeContent({
          columns: ['Task', 'Owner'],
          rows: [
            { id: 'r1', checked: false, cells: ['Buy milk', 'Alex'], dueDate: '2026-12-08' },
            { id: 'r2', checked: false, cells: ['Pay rent', 'Sam'], dueDate: '2026-12-09' },
          ],
        })}
        onChange={vi.fn()}
      />,
    );

    const cell00 = screen.getByText('Buy milk').closest('td')!;
    const cell11 = screen.getByText('Sam').closest('td')!;

    fireEvent.mouseDown(cell00, { button: 0 });
    fireEvent.mouseEnter(cell11);
    fireEvent.mouseUp(window);

    const setData = vi.fn();
    fireEvent.copy(screen.getByTestId('task-table-block'), {
      clipboardData: { setData },
    });

    expect(setData).toHaveBeenCalledWith('text/plain', 'Buy milk\tAlex\nPay rent\tSam');
  });

  it('selects the entire row or column when clicking the row or column pill handle', () => {
    renderWithTheme(
      <TaskTableBlock
        content={makeContent({
          columns: ['Task', 'Owner'],
          rows: [
            { id: 'r1', checked: false, cells: ['Buy milk', 'Alex'], dueDate: '2026-12-08' },
            { id: 'r2', checked: false, cells: ['Pay rent', 'Sam'], dueDate: '2026-12-09' },
          ],
        })}
        onChange={vi.fn()}
      />,
    );

    const row1Cell = screen.getByText('Buy milk').closest('td')!;
    fireEvent.mouseEnter(row1Cell);
    fireEvent.click(screen.getByRole('button', { name: /row options/i }));

    const setData = vi.fn();
    fireEvent.copy(screen.getByTestId('task-table-block'), { clipboardData: { setData } });
    expect(setData).toHaveBeenCalledWith('text/plain', 'Buy milk\tAlex');

    const col2Header = screen.getByText('Owner').closest('th')!;
    fireEvent.mouseEnter(col2Header);
    fireEvent.click(screen.getByRole('button', { name: /column options/i }));

    const setDataCol = vi.fn();
    fireEvent.copy(screen.getByTestId('task-table-block'), { clipboardData: { setData: setDataCol } });
    expect(setDataCol).toHaveBeenCalledWith('text/plain', 'Owner\nAlex\nSam');
  });

  it('supports Ctrl+C in non-English keyboard layout (e.code KeyC) and FormattingProvider range bold/background', () => {
    const onChange = vi.fn();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    const FormattingTrigger: React.FC = () => {
      const fmt = useFormatting();
      return (
        <>
          <button type="button" onClick={() => fmt.applyStyle({ bold: true })}>
            Apply Bold
          </button>
          <button type="button" onClick={() => fmt.applyBgColor('yellow')}>
            Apply Yellow
          </button>
        </>
      );
    };

    renderWithTheme(
      <>
        <FormattingTrigger />
        <TaskTableBlock
          content={makeContent({
            columns: ['Task'],
            rows: [{ id: 'r1', checked: false, cells: ['Buy milk'], dueDate: '2026-12-09' }],
          })}
          onChange={onChange}
        />
      </>,
    );

    const cell = screen.getByText('Buy milk').closest('td')!;
    fireEvent.mouseEnter(cell);
    fireEvent.click(screen.getByRole('button', { name: /row options/i }));

    // Simulate Arabic layout Ctrl+C where e.key is 'ؤ' and e.code is 'KeyC'
    fireEvent.keyDown(screen.getByTestId('task-table-block'), {
      ctrlKey: true,
      key: 'ؤ',
      code: 'KeyC',
    });
    expect(writeText).toHaveBeenCalledWith('Buy milk');

    fireEvent.click(screen.getByRole('button', { name: 'Apply Bold' }));
    expect(onChange).toHaveBeenCalled();
    const boldUpdated = onChange.mock.calls[0][0] as TaskTableBlockContent;
    expect(boldUpdated.rows[0].cellRuns?.[0]).toEqual([{ start: 0, end: 8, bold: true }]);

    fireEvent.click(screen.getByRole('button', { name: 'Apply Yellow' }));
    const bgUpdated = onChange.mock.calls[1][0] as TaskTableBlockContent;
    expect(bgUpdated.cellBackgrounds).toEqual({ '0,0': 'yellow' });
  });

  it('vertically centers data cells containing TableCell with align-middle', () => {
    const syncedRows: DueTaskItemDto[] = [
      {
        noteId: 'n-src',
        noteTitle: '8/12/2026',
        blockId: 'b-src',
        nestedBlockId: null,
        rowId: 'sr-1',
        checked: false,
        columns: ['Task'],
        cells: ['Synced task'],
        dueDate: '2026-12-10',
      },
    ];

    renderWithTheme(
      <TaskTableBlock
        content={makeContent()}
        onChange={vi.fn()}
        syncedRows={syncedRows}
        onEditSyncedRowCells={vi.fn()}
      />,
    );

    const localCellTd = screen.getByText('Buy milk').closest('td')!;
    expect(localCellTd.className).toContain('align-middle');
    expect(localCellTd.className).not.toContain('align-top');

    const syncedCellTd = screen.getByText('Synced task').closest('td')!;
    expect(syncedCellTd.className).toContain('align-middle');
    expect(syncedCellTd.className).not.toContain('align-top');
  });

  it('renders Table options button inside the first header th at left-1 top-1 and opens menu without left clipping', () => {
    const { container } = renderWithTheme(
      <TaskTableBlock content={makeContent()} onChange={vi.fn()} />,
    );

    const headers = screen.getAllByRole('columnheader');
    const firstHeader = headers[0];
    const lastHeader = headers[headers.length - 1];

    const optionsBtn = within(firstHeader).getByRole('button', { name: 'Options' });
    expect(optionsBtn).toHaveAttribute('title', 'Table options');
    expect(optionsBtn.parentElement?.className).toContain('left-1');
    expect(optionsBtn.parentElement?.className).toContain('top-1');
    expect(optionsBtn.parentElement?.className).not.toContain('right-1');
    expect(within(lastHeader).queryByRole('button', { name: 'Options' })).not.toBeInTheDocument();

    // Mock rects to simulate a non-zero left inset for the first column trigger
    const blockEl = container.querySelector('[data-testid="task-table-block"]') as HTMLElement;
    vi.spyOn(blockEl, 'getBoundingClientRect').mockReturnValue({
      top: 100,
      left: 50,
      right: 550,
      bottom: 300,
      width: 500,
      height: 200,
      x: 50,
      y: 100,
      toJSON: () => ({}),
    });
    vi.spyOn(optionsBtn, 'getBoundingClientRect').mockReturnValue({
      top: 110,
      left: 70,
      right: 90,
      bottom: 130,
      width: 20,
      height: 20,
      x: 70,
      y: 110,
      toJSON: () => ({}),
    });

    fireEvent.click(optionsBtn);
    const menu = screen.getByRole('menu', { name: 'Table options' });
    const menuWrapper = menu.parentElement as HTMLElement;
    expect(menuWrapper.style.left).toBe('20px');
  });
});
