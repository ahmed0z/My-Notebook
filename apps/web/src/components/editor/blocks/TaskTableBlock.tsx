import React, { useRef } from 'react';
import {
  TaskTableBlockContent,
  TaskTableRow,
  formatDailyNoteTitle,
  getTodayIsoDate,
} from '@notebook/shared';
import { Check, Plus, Trash2, X } from 'lucide-react';

export interface TaskTableBlockProps {
  content: TaskTableBlockContent;
  onChange: (next: TaskTableBlockContent) => void;
  highlightDueDate?: string | null;
}

function createRowId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `row-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const CELL_BORDER_CLASS = 'border-b border-r border-stone-200/90 dark:border-notebook-line';
const HEADER_BG_CLASS = 'bg-notebook-soft';

/**
 * Interactive task table block with a fixed leading checkbox column,
 * expandable middle text columns, and a fixed trailing due-date column.
 */
export const TaskTableBlock: React.FC<TaskTableBlockProps> = ({
  content,
  onChange,
  highlightDueDate,
}) => {
  const dateInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const columns = content?.columns?.length ? content.columns : ['Task'];
  const rows = Array.isArray(content?.rows) ? content.rows : [];

  const emitUpdate = (nextColumns: string[], nextRows: TaskTableRow[]) => {
    onChange({
      ...content,
      columns: nextColumns,
      rows: nextRows,
    });
  };

  const handleToggleRow = (rowId: string) => {
    const nextRows = rows.map((row) =>
      row.id === rowId ? { ...row, checked: !row.checked } : row,
    );
    emitUpdate(columns, nextRows);
  };

  const handleColumnNameChange = (colIndex: number, value: string) => {
    const nextColumns = columns.map((col, idx) => (idx === colIndex ? value : col));
    emitUpdate(nextColumns, rows);
  };

  const handleAddColumn = () => {
    const nextColumns = [...columns, `Column ${columns.length + 1}`];
    const nextRows = rows.map((row) => ({
      ...row,
      cells: [...row.cells, ''],
    }));
    emitUpdate(nextColumns, nextRows);
  };

  const handleRemoveColumn = (colIndex: number) => {
    if (columns.length <= 1) return;
    const nextColumns = columns.filter((_, idx) => idx !== colIndex);
    const nextRows = rows.map((row) => ({
      ...row,
      cells: row.cells.filter((_, idx) => idx !== colIndex),
    }));
    emitUpdate(nextColumns, nextRows);
  };

  const handleCellChange = (rowId: string, colIndex: number, value: string) => {
    const nextRows = rows.map((row) => {
      if (row.id !== rowId) return row;
      const nextCells = columns.map((_, idx) =>
        idx === colIndex ? value : (row.cells[idx] ?? ''),
      );
      return { ...row, cells: nextCells };
    });
    emitUpdate(columns, nextRows);
  };

  const handleDueDateChange = (rowId: string, nextDueDate: string) => {
    if (!nextDueDate) return;
    const nextRows = rows.map((row) =>
      row.id === rowId ? { ...row, dueDate: nextDueDate } : row,
    );
    emitUpdate(columns, nextRows);
  };

  const handleAddTask = () => {
    const newRow: TaskTableRow = {
      id: createRowId(),
      checked: false,
      cells: columns.map(() => ''),
      dueDate: getTodayIsoDate(),
    };
    emitUpdate(columns, [...rows, newRow]);
  };

  const handleDeleteRow = (rowId: string) => {
    emitUpdate(
      columns,
      rows.filter((row) => row.id !== rowId),
    );
  };

  const openDatePicker = (rowId: string) => {
    const input = dateInputRefs.current[rowId];
    if (!input) return;
    input.focus();
    const pickerInput = input as HTMLInputElement & { showPicker?: () => void };
    if (typeof pickerInput.showPicker === 'function') {
      try {
        pickerInput.showPicker();
      } catch {
        // Ignore browsers/environments that disallow programmatic showPicker
      }
    }
  };

  return (
    <div className="w-full my-0 select-none">
      <div className="w-full overflow-x-auto custom-scrollbar">
        <div className="rounded-[10px] border border-notebook-line bg-notebook-solid overflow-hidden">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th
                  scope="col"
                  aria-label="Done"
                  className={`w-10 px-2 py-2 text-center font-medium text-notebook-muted ${HEADER_BG_CLASS} ${CELL_BORDER_CLASS} ${
                    rows.length === 0 ? 'border-b-0' : ''
                  }`}
                >
                  <span className="inline-flex items-center justify-center">
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </th>

                {columns.map((colName, colIdx) => (
                  <th
                    key={colIdx}
                    scope="col"
                    className={`min-w-[140px] px-2.5 py-1.5 text-left font-medium ${HEADER_BG_CLASS} ${CELL_BORDER_CLASS} ${
                      rows.length === 0 ? 'border-b-0' : ''
                    }`}
                  >
                    <div className="group/col flex items-center gap-1">
                      <input
                        type="text"
                        value={colName}
                        aria-label={`Column ${colIdx + 1} name`}
                        placeholder={`Column ${colIdx + 1}`}
                        onChange={(e) => handleColumnNameChange(colIdx, e.target.value)}
                        className="w-full bg-transparent text-xs font-semibold text-notebook-ink placeholder:text-notebook-muted focus:outline-none focus:ring-1 focus:ring-[var(--accent)] rounded px-1 py-0.5"
                      />
                      <button
                        type="button"
                        disabled={columns.length <= 1}
                        onClick={() => handleRemoveColumn(colIdx)}
                        aria-label={`Remove column ${colName || colIdx + 1}`}
                        title={
                          columns.length <= 1
                            ? 'At least one task column is required'
                            : 'Remove column'
                        }
                        className="p-0.5 rounded text-notebook-muted hover:text-red-500 disabled:opacity-30 disabled:pointer-events-none transition-colors shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </th>
                ))}

                <th
                  scope="col"
                  className={`w-[220px] px-3 py-2 text-left text-xs font-semibold text-notebook-ink ${HEADER_BG_CLASS} ${CELL_BORDER_CLASS} border-r-0 ${
                    rows.length === 0 ? 'border-b-0' : ''
                  }`}
                >
                  Due Date
                </th>
              </tr>
            </thead>

            <tbody>
              {rows.map((row, rowIdx) => {
                const isLastRow = rowIdx === rows.length - 1;
                const isHighlighted = Boolean(
                  highlightDueDate && row.dueDate === highlightDueDate,
                );
                const rowTextClass = row.checked
                  ? 'line-through opacity-60 text-notebook-muted'
                  : 'text-notebook-ink';

                return (
                  <tr
                    key={row.id}
                    className={`group/row transition-colors ${
                      isHighlighted ? 'bg-[var(--accent)]/10' : 'hover:bg-notebook-soft/50'
                    }`}
                  >
                    <td
                      className={`px-2 py-2 text-center align-middle ${CELL_BORDER_CLASS} ${
                        isLastRow ? 'border-b-0' : ''
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={row.checked}
                        aria-label={`Mark task ${rowIdx + 1} complete`}
                        onChange={() => handleToggleRow(row.id)}
                        className="h-4 w-4 rounded border-stone-400 dark:border-stone-600 accent-[var(--accent)] cursor-pointer align-middle"
                      />
                    </td>

                    {columns.map((_, colIdx) => (
                      <td
                        key={colIdx}
                        className={`px-2.5 py-1.5 align-middle ${CELL_BORDER_CLASS} ${
                          isLastRow ? 'border-b-0' : ''
                        }`}
                      >
                        <input
                          type="text"
                          value={row.cells[colIdx] ?? ''}
                          aria-label={`Row ${rowIdx + 1} ${columns[colIdx] || `Column ${colIdx + 1}`}`}
                          placeholder="Enter value..."
                          onChange={(e) => handleCellChange(row.id, colIdx, e.target.value)}
                          className={`w-full bg-transparent text-sm placeholder:text-notebook-muted focus:outline-none focus:ring-1 focus:ring-[var(--accent)] rounded px-1 py-0.5 ${rowTextClass}`}
                        />
                      </td>
                    ))}

                    <td
                      className={`px-2.5 py-1.5 align-middle ${CELL_BORDER_CLASS} border-r-0 ${
                        isLastRow ? 'border-b-0' : ''
                      } ${isHighlighted ? 'bg-[var(--accent)]/15' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => openDatePicker(row.id)}
                            className={`text-xs font-medium px-2 py-0.5 rounded-full border border-notebook-line bg-notebook-soft hover:border-[var(--accent)] transition-colors shrink-0 ${rowTextClass}`}
                          >
                            {formatDailyNoteTitle(row.dueDate)}
                          </button>
                          <input
                            ref={(el) => {
                              dateInputRefs.current[row.id] = el;
                            }}
                            type="date"
                            aria-label="Due date"
                            value={row.dueDate}
                            onChange={(e) => handleDueDateChange(row.id, e.target.value)}
                            className="w-[115px] bg-transparent text-xs text-notebook-muted focus:outline-none focus:ring-1 focus:ring-[var(--accent)] rounded px-1 py-0.5"
                          />
                          {isHighlighted && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--accent)] text-white shrink-0">
                              Due today
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteRow(row.id)}
                          aria-label={`Delete task ${rowIdx + 1}`}
                          title="Delete task"
                          className="opacity-0 group-hover/row:opacity-100 focus:opacity-100 p-1 rounded text-notebook-muted hover:text-red-500 transition-opacity shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-2 flex items-center gap-3">
        <button
          type="button"
          onClick={handleAddTask}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-notebook-muted hover:text-notebook-ink hover:bg-notebook-soft transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>+ Add task</span>
        </button>

        <button
          type="button"
          onClick={handleAddColumn}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-notebook-muted hover:text-notebook-ink hover:bg-notebook-soft transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>+ Add column</span>
        </button>
      </div>
    </div>
  );
};
