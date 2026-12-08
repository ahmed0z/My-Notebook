import React, { useCallback, useRef } from 'react';
import {
  DueTaskItemDto,
  StyleRun,
  TaskTableBlockContent,
  TaskTableRow,
  formatTaskDate,
  getTodayIsoDate,
} from '@notebook/shared';
import { Calendar, Check, ExternalLink, Plus, Trash2, X } from 'lucide-react';
import { useTheme } from '../../../context/ThemeContext';
import { CellNavDirection, TableCell, TableCellHandle } from './TableCell';

export interface TaskTableBlockProps {
  content: TaskTableBlockContent;
  onChange: (next: TaskTableBlockContent) => void;
  highlightDueDate?: string | null;
  syncedRows?: DueTaskItemDto[];
  onToggleSyncedRow?: (item: DueTaskItemDto) => void;
  onRescheduleSyncedRow?: (item: DueTaskItemDto, nextDueDate: string) => void;
  onEditSyncedRowCells?: (item: DueTaskItemDto, nextCells: string[]) => void;
  onOpenSourceNote?: (noteId: string) => void;
}

function createRowId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `row-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const DEFAULT_MIDDLE_COL_WIDTH = 200;
const MIN_COL_WIDTH = 96;
const MAX_COL_WIDTH = 560;
const CELL_BORDER_CLASS = 'border-b border-r border-stone-200/90 dark:border-notebook-line';
const HEADER_BG_CLASS = 'bg-notebook-soft';

/**
 * Interactive task table block styled and behaving like TableBlock,
 * with ChecklistBlock circular checkboxes in column 0, resizable rich TableCell
 * middle columns, and a single M/D/Y date picker in the last column.
 */
export const TaskTableBlock: React.FC<TaskTableBlockProps> = ({
  content,
  onChange,
  highlightDueDate,
  syncedRows = [],
  onToggleSyncedRow,
  onRescheduleSyncedRow,
  onEditSyncedRowCells,
  onOpenSourceNote,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const cellRefs = useRef<Map<string, TableCellHandle>>(new Map());
  const resizeStateRef = useRef<{ colIndex: number; startX: number; startWidth: number } | null>(null);

  const columns = content?.columns?.length ? content.columns : ['Task'];
  const rows = Array.isArray(content?.rows) ? content.rows : [];
  const columnWidths = columns.map((_, idx) => content?.columnWidths?.[idx] ?? DEFAULT_MIDDLE_COL_WIDTH);

  const emitUpdate = useCallback(
    (nextColumns: string[], nextRows: TaskTableRow[], nextWidths?: number[]) => {
      onChange({
        ...content,
        columns: nextColumns,
        rows: nextRows,
        ...(nextWidths ? { columnWidths: nextWidths } : {}),
      });
    },
    [content, onChange],
  );

  const registerCellRef = useCallback((rowIdx: number, colIdx: number, handle: TableCellHandle | null) => {
    const key = `${rowIdx},${colIdx}`;
    if (handle) {
      cellRefs.current.set(key, handle);
    } else {
      cellRefs.current.delete(key);
    }
  }, []);

  const handleNavigateCell = useCallback(
    (direction: CellNavDirection, rowIndex: number, colIndex: number) => {
      const totalBodyRows = rows.length;
      let targetRow = rowIndex;
      let targetCol = colIndex;

      if (direction === 'next' || direction === 'right') {
        if (colIndex + 1 < columns.length) {
          targetCol = colIndex + 1;
        } else if (rowIndex + 1 < totalBodyRows) {
          targetRow = rowIndex + 1;
          targetCol = 0;
        }
      } else if (direction === 'prev' || direction === 'left') {
        if (colIndex - 1 >= 0) {
          targetCol = colIndex - 1;
        } else if (rowIndex - 1 >= -1) {
          targetRow = rowIndex - 1;
          targetCol = columns.length - 1;
        }
      } else if (direction === 'down') {
        if (rowIndex + 1 < totalBodyRows) {
          targetRow = rowIndex + 1;
        }
      } else if (direction === 'up') {
        if (rowIndex - 1 >= -1) {
          targetRow = rowIndex - 1;
        }
      }

      const handle = cellRefs.current.get(`${targetRow},${targetCol}`);
      handle?.focus(direction === 'prev' || direction === 'left' ? 'end' : 'start');
    },
    [columns.length, rows.length],
  );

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
    const nextWidths = [...columnWidths, DEFAULT_MIDDLE_COL_WIDTH];
    const nextRows = rows.map((row) => ({
      ...row,
      cells: [...row.cells, ''],
      ...(row.cellRuns ? { cellRuns: [...row.cellRuns, undefined] } : {}),
    }));
    emitUpdate(nextColumns, nextRows, nextWidths);
  };

  const handleRemoveColumn = (colIndex: number) => {
    if (columns.length <= 1) return;
    const nextColumns = columns.filter((_, idx) => idx !== colIndex);
    const nextWidths = columnWidths.filter((_, idx) => idx !== colIndex);
    const nextRows = rows.map((row) => ({
      ...row,
      cells: row.cells.filter((_, idx) => idx !== colIndex),
      ...(row.cellRuns
        ? { cellRuns: row.cellRuns.filter((_, idx) => idx !== colIndex) }
        : {}),
    }));
    emitUpdate(nextColumns, nextRows, nextWidths);
  };

  const handleCellChange = (rowId: string, colIndex: number, value: string, runs?: StyleRun[]) => {
    const nextRows = rows.map((row) => {
      if (row.id !== rowId) return row;
      const nextCells = columns.map((_, idx) =>
        idx === colIndex ? value : (row.cells[idx] ?? ''),
      );
      let nextCellRuns = row.cellRuns;
      if (runs !== undefined || row.cellRuns) {
        nextCellRuns = columns.map((_, idx) =>
          idx === colIndex ? runs : row.cellRuns?.[idx],
        );
      }
      return {
        ...row,
        cells: nextCells,
        ...(nextCellRuns ? { cellRuns: nextCellRuns } : {}),
      };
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
      dueDate: highlightDueDate ?? getTodayIsoDate(),
    };
    emitUpdate(columns, [...rows, newRow]);
  };

  const handleDeleteRow = (rowId: string) => {
    emitUpdate(
      columns,
      rows.filter((row) => row.id !== rowId),
    );
  };

  const handleStartColumnResize = (e: React.PointerEvent<HTMLDivElement>, colIndex: number) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = columnWidths[colIndex] ?? DEFAULT_MIDDLE_COL_WIDTH;
    resizeStateRef.current = { colIndex, startX, startWidth };

    const handlePointerMove = (moveEvent: PointerEvent) => {
      const state = resizeStateRef.current;
      if (!state) return;
      const nextWidth = Math.max(
        MIN_COL_WIDTH,
        Math.min(MAX_COL_WIDTH, Math.round(state.startWidth + (moveEvent.clientX - state.startX))),
      );
      const nextWidths = columnWidths.map((w, idx) => (idx === state.colIndex ? nextWidth : w));
      emitUpdate(columns, rows, nextWidths);
    };

    const handlePointerUp = () => {
      resizeStateRef.current = null;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  };

  const openDatePicker = (container: HTMLElement | null) => {
    const input = container?.querySelector('input[type="date"]') as HTMLInputElement | null;
    if (!input) return;
    try {
      if (typeof input.showPicker === 'function') {
        input.showPicker();
        return;
      }
    } catch {
      // Fallback to focus/click when browser blocks programmatic showPicker
    }
    input.focus();
    input.click();
  };

  const renderCircularCheckbox = (checked: boolean, label: string, onClick: () => void) => (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          onClick();
        }
      }}
      className={`w-[22px] h-[22px] rounded-full border-[1.5px] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${
        checked
          ? 'bg-[var(--yellow)] border-[var(--yellow)]'
          : 'border-stone-600 dark:border-stone-400 bg-transparent hover:border-[var(--accent)]'
      }`}
    >
      {checked && <Check className="w-3 h-3 text-[#1c1c1e]" strokeWidth={3} />}
    </button>
  );

  return (
    <div className="group/task-table relative my-1" data-testid="task-table-block">
      <div className="relative overflow-x-auto rounded-xl border border-stone-200/90 dark:border-notebook-line bg-notebook-card/60">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th
                scope="col"
                aria-label="Done"
                className={`w-11 px-2 py-2 text-center font-medium text-notebook-muted ${HEADER_BG_CLASS} ${CELL_BORDER_CLASS} rounded-tl-xl`}
              >
                <span className="sr-only">Done</span>
              </th>

              {columns.map((col, colIndex) => (
                <th
                  key={`col-${colIndex}`}
                  scope="col"
                  style={{ width: `${columnWidths[colIndex]}px`, minWidth: `${MIN_COL_WIDTH}px` }}
                  className={`relative px-2.5 py-1.5 text-left font-medium ${HEADER_BG_CLASS} ${CELL_BORDER_CLASS} group/col`}
                >
                  <div className="flex items-center gap-1">
                    <div className="flex-1 min-w-0">
                      <TableCell
                        ref={(h) => registerCellRef(-1, colIndex, h)}
                        value={col}
                        rowIndex={-1}
                        colIndex={colIndex}
                        isHeaderCell
                        isDark={isDark}
                        onChange={(val) => handleColumnNameChange(colIndex, val)}
                        onNavigate={handleNavigateCell}
                        onEscapeToSelect={() => undefined}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveColumn(colIndex)}
                      disabled={columns.length <= 1}
                      aria-label={`Remove column ${col || colIndex + 1}`}
                      title={columns.length <= 1 ? 'Keep at least one column' : 'Remove column'}
                      className="p-0.5 rounded text-notebook-muted hover:text-red-500 disabled:opacity-25 disabled:pointer-events-none opacity-0 group-hover/col:opacity-100 focus:opacity-100 transition-opacity"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div
                    role="separator"
                    aria-orientation="vertical"
                    onPointerDown={(e) => handleStartColumnResize(e, colIndex)}
                    className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-[var(--accent)]/40 transition-colors"
                  />
                </th>
              ))}

              <th
                scope="col"
                className={`w-[152px] px-3 py-2 text-left text-xs font-semibold text-notebook-ink ${HEADER_BG_CLASS} border-b border-stone-200/90 dark:border-notebook-line rounded-tr-xl`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span>Due Date</span>
                  <button
                    type="button"
                    onClick={handleAddColumn}
                    aria-label="+ Add column"
                    title="Add column before Due Date"
                    className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-notebook-muted hover:text-notebook-ink hover:bg-notebook-card transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Col</span>
                  </button>
                </div>
              </th>
            </tr>
          </thead>

          <tbody>
            {syncedRows.map((item) => {
              const isHighlighted = Boolean(highlightDueDate && item.dueDate === highlightDueDate);
              const primaryLabel = item.cells.filter(Boolean).join(' ') || item.noteTitle;
              const rowTextClass = item.checked ? 'line-through opacity-60 text-notebook-muted' : 'text-notebook-ink';

              return (
                <tr
                  key={`synced-${item.noteId}-${item.blockId}-${item.rowId}`}
                  data-synced-row="true"
                  className={`group/row transition-colors ${
                    isHighlighted
                      ? 'bg-notebook-accent/8 border-l-2 border-l-notebook-accent'
                      : 'hover:bg-notebook-soft/50'
                  }`}
                >
                  <td
                    className={`px-2 py-2 text-center align-middle ${CELL_BORDER_CLASS} ${
                      isHighlighted ? 'border-l-2 border-l-notebook-accent' : ''
                    }`}
                  >
                    {renderCircularCheckbox(item.checked, primaryLabel, () =>
                      onToggleSyncedRow?.(item),
                    )}
                  </td>

                  {columns.map((_, colIndex) => {
                    const cellVal = item.cells[colIndex] ?? '';
                    return (
                      <td
                        key={`synced-${item.rowId}-c-${colIndex}`}
                        className={`px-2.5 py-1.5 align-middle ${CELL_BORDER_CLASS} ${rowTextClass}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            {onEditSyncedRowCells ? (
                              <TableCell
                                value={cellVal}
                                rowIndex={0}
                                colIndex={colIndex}
                                isDark={isDark}
                                onChange={(val) => {
                                  const nextCells = columns.map((_, idx) =>
                                    idx === colIndex ? val : (item.cells[idx] ?? ''),
                                  );
                                  onEditSyncedRowCells(item, nextCells);
                                }}
                                onNavigate={() => undefined}
                                onEscapeToSelect={() => undefined}
                              />
                            ) : (
                              <span className="text-sm">{cellVal}</span>
                            )}
                          </div>
                          {colIndex === 0 && (
                            <button
                              type="button"
                              onClick={() => onOpenSourceNote?.(item.noteId)}
                              aria-label={`From ${item.noteTitle}`}
                              className="inline-flex items-center gap-1 shrink-0 rounded-md border border-notebook-line/80 bg-notebook-soft/80 px-1.5 py-0.5 text-[11px] font-medium text-notebook-muted hover:text-notebook-ink transition-colors"
                            >
                              <span>From {item.noteTitle}</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    );
                  })}

                  <td
                    className={`px-2.5 py-1.5 align-middle border-b border-stone-200/90 dark:border-notebook-line ${
                      isHighlighted ? 'bg-notebook-accent/5' : ''
                    }`}
                  >
                    <div
                      className="relative inline-flex items-center"
                      onClick={(e) => openDatePicker(e.currentTarget)}
                    >
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium pointer-events-none ${rowTextClass}`}
                      >
                        <Calendar className="w-3.5 h-3.5 text-notebook-muted shrink-0" />
                        <span>{formatTaskDate(item.dueDate)}</span>
                      </span>
                      <input
                        type="date"
                        aria-label={`Due date for ${primaryLabel}`}
                        value={item.dueDate}
                        onChange={(e) => {
                          if (e.target.value) {
                            onRescheduleSyncedRow?.(item, e.target.value);
                          }
                        }}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </div>
                  </td>
                </tr>
              );
            })}

            {rows.map((row, rowIndex) => {
              const isHighlighted = Boolean(highlightDueDate && row.dueDate === highlightDueDate);
              const primaryLabel = row.cells.find((c) => c.trim().length > 0) || `task ${rowIndex + 1}`;
              const rowTextClass = row.checked
                ? 'line-through opacity-60 text-notebook-muted'
                : 'text-notebook-ink';

              return (
                <tr
                  key={row.id}
                  className={`group/row transition-colors ${
                    isHighlighted
                      ? 'bg-notebook-accent/8 border-l-2 border-l-notebook-accent'
                      : 'hover:bg-notebook-soft/50'
                  }`}
                >
                  <td
                    className={`px-2 py-2 text-center align-middle ${CELL_BORDER_CLASS} ${
                      isHighlighted ? 'border-l-2 border-l-notebook-accent' : ''
                    }`}
                  >
                    {renderCircularCheckbox(row.checked, primaryLabel, () => handleToggleRow(row.id))}
                  </td>

                  {columns.map((_, colIndex) => (
                    <td
                      key={`${row.id}-c-${colIndex}`}
                      className={`px-2.5 py-1.5 align-middle ${CELL_BORDER_CLASS} ${rowTextClass}`}
                    >
                      <TableCell
                        ref={(h) => registerCellRef(rowIndex, colIndex, h)}
                        value={row.cells[colIndex] ?? ''}
                        runs={row.cellRuns?.[colIndex]}
                        rowIndex={rowIndex}
                        colIndex={colIndex}
                        isDark={isDark}
                        onChange={(val, runs) => handleCellChange(row.id, colIndex, val, runs)}
                        onNavigate={handleNavigateCell}
                        onEscapeToSelect={() => undefined}
                      />
                    </td>
                  ))}

                  <td
                    className={`px-2.5 py-1.5 align-middle border-b border-stone-200/90 dark:border-notebook-line ${
                      isHighlighted ? 'bg-notebook-accent/5' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div
                        className="relative inline-flex items-center"
                        onClick={(e) => openDatePicker(e.currentTarget)}
                      >
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium pointer-events-none ${rowTextClass}`}
                        >
                          <Calendar className="w-3.5 h-3.5 text-notebook-muted shrink-0" />
                          <span>{formatTaskDate(row.dueDate)}</span>
                        </span>
                        <input
                          type="date"
                          aria-label="Due date"
                          value={row.dueDate}
                          onChange={(e) => handleDueDateChange(row.id, e.target.value)}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteRow(row.id)}
                        aria-label={`Delete task ${rowIndex + 1}`}
                        title="Delete task"
                        className="p-1 rounded text-notebook-muted hover:text-red-500 opacity-0 group-hover/row:opacity-100 focus:opacity-100 transition-opacity"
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

      <div className="mt-2 flex items-center gap-2">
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
