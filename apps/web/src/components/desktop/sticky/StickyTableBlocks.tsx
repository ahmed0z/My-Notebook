import React from 'react';
import {
  DueTaskItemDto,
  TableBlockContent,
  TaskTableBlockContent,
  TaskTableRow,
  getTodayIsoDate,
} from '@notebook/shared';
import { Calendar, Check, ExternalLink, Plus, X } from 'lucide-react';

function createRowId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `row-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatCompactDueDate(isoDate: string): string {
  if (!isoDate) return '';
  const today = getTodayIsoDate();
  if (isoDate === today) return 'Today';
  const parsed = Date.parse(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed)) return isoDate;
  return new Date(parsed).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export interface StickyTableBlockProps {
  content: TableBlockContent;
  readOnly?: boolean;
  onChange: (updated: TableBlockContent) => void;
}

/**
 * Sticky-native table renderer.
 * Renders 1-2 column tables as a fluid edge-to-edge card grid, and >=3 column tables
 * as a vertical Card-Stack list so sticky windows never suffer horizontal overflow.
 */
export const StickyTableBlock: React.FC<StickyTableBlockProps> = ({
  content,
  readOnly = false,
  onChange,
}) => {
  const columns = content.columns?.length ? content.columns : ['Item', 'Details'];
  const rows = Array.isArray(content.rows) ? content.rows : [];
  const hasNamedHeaders = columns.some((c) => Boolean(c?.trim()));
  const useCardStack = columns.length >= 3;

  const updateCell = (rowIndex: number, colIndex: number, value: string) => {
    const nextRows = rows.map((row, rIdx) => {
      if (rIdx !== rowIndex) return row;
      const padded = [...row];
      while (padded.length < columns.length) padded.push('');
      padded[colIndex] = value;
      return padded;
    });
    const nextCellRuns = content.cellRuns?.map((runRow, rIdx) =>
      rIdx === rowIndex
        ? runRow?.map((runs, cIdx) => (cIdx === colIndex ? undefined : runs))
        : runRow,
    );
    onChange({
      ...content,
      columns,
      rows: nextRows,
      ...(nextCellRuns ? { cellRuns: nextCellRuns } : {}),
    });
  };

  const addRow = () => {
    onChange({
      ...content,
      columns,
      rows: [...rows, columns.map(() => '')],
    });
  };

  const removeRow = (rowIndex: number) => {
    const nextRows = rows.filter((_, rIdx) => rIdx !== rowIndex);
    const nextCellRuns = content.cellRuns?.filter((_, rIdx) => rIdx !== rowIndex);
    onChange({
      ...content,
      columns,
      rows: nextRows.length > 0 ? nextRows : [columns.map(() => '')],
      ...(nextCellRuns ? { cellRuns: nextCellRuns } : {}),
    });
  };

  if (useCardStack) {
    return (
      <div
        data-testid="sticky-table-card-stack"
        className="w-full space-y-1.5 my-1"
      >
        {rows.map((row, rowIndex) => {
          const primaryLabel = columns[0]?.trim() || 'Item';
          const primaryVal = row[0] ?? '';
          return (
            <div
              key={rowIndex}
              className="group relative rounded-xl bg-white/[0.045] border border-white/[0.08] px-3 py-2 transition-colors hover:bg-white/[0.065]"
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <input
                  type="text"
                  value={primaryVal}
                  readOnly={readOnly}
                  aria-label={`${primaryLabel} row ${rowIndex + 1}`}
                  placeholder={primaryLabel}
                  onChange={(e) => updateCell(rowIndex, 0, e.target.value)}
                  className="flex-1 min-w-0 bg-transparent border-none text-[13px] font-semibold text-white placeholder:text-white/35 focus:outline-none"
                />
                {!readOnly && rows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeRow(rowIndex)}
                    aria-label={`Remove row ${rowIndex + 1}`}
                    className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-zinc-400 hover:text-red-400 transition"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-x-2.5 gap-y-1">
                {columns.slice(1).map((colName, offsetIdx) => {
                  const colIndex = offsetIdx + 1;
                  const headerLabel = colName?.trim() || `Col ${colIndex + 1}`;
                  return (
                    <div key={colIndex} className="flex flex-col min-w-0">
                      <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-400/80 truncate">
                        {headerLabel}
                      </span>
                      <input
                        type="text"
                        value={row[colIndex] ?? ''}
                        readOnly={readOnly}
                        aria-label={`${headerLabel} row ${rowIndex + 1}`}
                        placeholder="—"
                        onChange={(e) => updateCell(rowIndex, colIndex, e.target.value)}
                        className="w-full min-w-0 bg-transparent border-none text-[12px] text-zinc-200 placeholder:text-zinc-500 focus:outline-none"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {!readOnly && (
          <button
            type="button"
            onClick={addRow}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-zinc-400 hover:text-white hover:bg-white/[0.06] transition"
          >
            <Plus className="w-3 h-3" />
            <span>Add row</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      data-testid="sticky-table-compact"
      className="w-full my-1 rounded-xl border border-white/[0.09] bg-white/[0.025] overflow-hidden"
    >
      <table className="w-full table-fixed border-collapse">
        {hasNamedHeaders && (
          <thead>
            <tr className="bg-white/[0.05] border-b border-white/[0.08]">
              {columns.map((col, cIdx) => (
                <th
                  key={cIdx}
                  className="px-2.5 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-zinc-300/80 truncate"
                >
                  {col?.trim() || `Col ${cIdx + 1}`}
                </th>
              ))}
              {!readOnly && <th className="w-6" aria-hidden="true" />}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr
              key={rowIndex}
              className="group border-b border-white/[0.06] last:border-b-0 hover:bg-white/[0.03] transition-colors"
            >
              {columns.map((col, colIndex) => (
                <td key={colIndex} className="px-2.5 py-1.5 align-middle">
                  <input
                    type="text"
                    value={row[colIndex] ?? ''}
                    readOnly={readOnly}
                    aria-label={`${col?.trim() || `Column ${colIndex + 1}`} row ${rowIndex + 1}`}
                    placeholder="—"
                    onChange={(e) => updateCell(rowIndex, colIndex, e.target.value)}
                    className={`w-full min-w-0 bg-transparent border-none text-[12.5px] focus:outline-none placeholder:text-zinc-500 ${
                      colIndex === 0 ? 'font-medium text-white' : 'text-zinc-300'
                    }`}
                  />
                </td>
              ))}
              {!readOnly && (
                <td className="w-6 pr-1.5 text-right align-middle">
                  {rows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeRow(rowIndex)}
                      aria-label={`Remove row ${rowIndex + 1}`}
                      className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-zinc-500 hover:text-red-400 transition"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {!readOnly && (
        <div className="border-t border-white/[0.06] px-2 py-1">
          <button
            type="button"
            onClick={addRow}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-medium text-zinc-400 hover:text-white hover:bg-white/[0.06] transition"
          >
            <Plus className="w-3 h-3" />
            <span>Add row</span>
          </button>
        </div>
      )}
    </div>
  );
};

export interface StickyTaskTableBlockProps {
  content: TaskTableBlockContent;
  readOnly?: boolean;
  onChange: (updated: TaskTableBlockContent) => void;
  onConfirmDeleteTask?: (row: TaskTableRow) => Promise<boolean>;
  syncedRows?: DueTaskItemDto[];
  onToggleSyncedRow?: (item: DueTaskItemDto) => void;
  onOpenSourceNote?: (noteId: string) => void;
}

/**
 * Sticky-native task table view for `task_table` blocks.
 * Renders as a clean compact normal table keeping the circular checkbox and due-date pill.
 */
export const StickyTaskTableBlock: React.FC<StickyTaskTableBlockProps> = ({
  content,
  readOnly = false,
  onChange,
  onConfirmDeleteTask,
  syncedRows = [],
  onToggleSyncedRow,
  onOpenSourceNote,
}) => {
  const columns = content.columns?.length ? content.columns : ['Task'];
  const rows = Array.isArray(content.rows) ? content.rows : [];
  const today = getTodayIsoDate();

  const toggleRow = (rowId: string) => {
    if (readOnly) return;
    onChange({
      ...content,
      columns,
      rows: rows.map((r) => (r.id === rowId ? { ...r, checked: !r.checked } : r)),
    });
  };

  const updateRowCell = (rowId: string, colIndex: number, value: string) => {
    onChange({
      ...content,
      columns,
      rows: rows.map((r) => {
        if (r.id !== rowId) return r;
        const cells = [...(r.cells || [])];
        while (cells.length < columns.length) cells.push('');
        cells[colIndex] = value;
        const nextCellRuns = r.cellRuns?.map((runs, idx) => (idx === colIndex ? undefined : runs));
        return { ...r, cells, ...(nextCellRuns ? { cellRuns: nextCellRuns } : {}) };
      }),
    });
  };

  const updateRowDueDate = (rowId: string, dueDate: string) => {
    if (readOnly) return;
    onChange({
      ...content,
      columns,
      rows: rows.map((r) => (r.id === rowId ? { ...r, dueDate } : r)),
    });
  };

  const addTaskRow = () => {
    if (readOnly) return;
    const newRow: TaskTableRow = {
      id: createRowId(),
      checked: false,
      cells: columns.map(() => ''),
      dueDate: '',
    };
    onChange({
      ...content,
      columns,
      rows: [...rows, newRow],
    });
  };

  const removeTaskRow = async (row: TaskTableRow) => {
    if (readOnly) return;
    if (onConfirmDeleteTask) {
      const confirmed = await onConfirmDeleteTask(row);
      if (!confirmed) return;
    }
    onChange({
      ...content,
      columns,
      rows: rows.filter((r) => r.id !== row.id),
    });
  };

  return (
    <div
      data-testid="sticky-task-table-cards"
      className="w-full my-1 rounded-xl border border-white/[0.09] bg-white/[0.025] overflow-hidden"
    >
      <table className="w-full table-fixed border-collapse">
        <thead>
          <tr className="bg-white/[0.05] border-b border-white/[0.08]">
            <th className="w-8 px-2 py-1.5 text-center text-[11px] font-semibold text-zinc-400" aria-label="Done">
              <Check className="w-3 h-3 mx-auto opacity-60" />
            </th>
            {columns.map((col, cIdx) => (
              <th
                key={cIdx}
                className="px-2 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-zinc-300/85 truncate"
              >
                {col?.trim() || (cIdx === 0 ? 'Task' : `Col ${cIdx + 1}`)}
              </th>
            ))}
            <th className="w-[82px] px-2 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-zinc-300/85">
              Due
            </th>
            {!readOnly && <th className="w-6" aria-hidden="true" />}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const primaryText = row.cells?.[0] ?? '';
            const isToday = Boolean(row.dueDate && row.dueDate === today);
            const isOverdue = Boolean(row.dueDate && row.dueDate < today && !row.checked);

            return (
              <tr
                key={row.id}
                className={`group border-b border-white/[0.06] last:border-b-0 transition-colors hover:bg-white/[0.035] ${
                  row.checked ? 'opacity-65' : ''
                }`}
              >
                <td className="w-8 px-2 py-1.5 text-center align-middle">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={row.checked}
                    aria-label={primaryText || 'Task item'}
                    disabled={readOnly}
                    onClick={() => toggleRow(row.id)}
                    className="w-4 h-4 rounded-full border-[1.5px] inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    style={{
                      backgroundColor: row.checked ? 'var(--sticky-accent, #38bdf8)' : 'transparent',
                      borderColor: row.checked
                        ? 'var(--sticky-accent, #38bdf8)'
                        : 'rgba(152, 162, 179, 0.55)',
                    }}
                  >
                    {row.checked && <Check className="w-2.5 h-2.5 text-[#0b0d14]" strokeWidth={3} />}
                  </button>
                </td>

                {columns.map((col, colIndex) => (
                  <td key={colIndex} className="px-2 py-1.5 align-middle">
                    <input
                      type="text"
                      value={row.cells?.[colIndex] ?? ''}
                      readOnly={readOnly}
                      aria-label={
                        colIndex === 0
                          ? primaryText
                            ? `Task: ${primaryText}`
                            : 'Task title'
                          : `${col?.trim() || `Column ${colIndex + 1}`} value`
                      }
                      placeholder={colIndex === 0 ? 'Task...' : '—'}
                      onChange={(e) => updateRowCell(row.id, colIndex, e.target.value)}
                      className={`w-full min-w-0 bg-transparent border-none text-[12.5px] focus:outline-none placeholder:text-zinc-500 ${
                        colIndex === 0
                          ? row.checked
                            ? 'line-through text-zinc-400'
                            : 'font-medium text-white'
                          : 'text-zinc-300'
                      }`}
                    />
                  </td>
                ))}

                <td className="w-[82px] px-1.5 py-1.5 align-middle">
                  <label
                    className={`relative inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10.5px] font-medium shrink-0 cursor-pointer border transition-colors ${
                      isOverdue
                        ? 'bg-rose-500/15 border-rose-400/35 text-rose-300'
                        : isToday
                          ? 'bg-sky-500/15 border-sky-400/35 text-sky-300'
                          : 'bg-white/[0.05] border-white/[0.09] text-zinc-400 hover:text-zinc-200'
                    }`}
                    title={row.dueDate ? `Due ${row.dueDate}` : 'Set due date'}
                  >
                    <Calendar className="w-2.5 h-2.5 shrink-0" />
                    <span className="truncate max-w-[52px]">
                      {row.dueDate ? formatCompactDueDate(row.dueDate) : 'Date'}
                    </span>
                    {!readOnly && (
                      <input
                        type="date"
                        aria-label="Due date"
                        value={row.dueDate || ''}
                        onChange={(e) => updateRowDueDate(row.id, e.target.value)}
                        className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                      />
                    )}
                  </label>
                </td>

                {!readOnly && (
                  <td className="w-6 pr-1.5 text-right align-middle">
                    <button
                      type="button"
                      onClick={() => void removeTaskRow(row)}
                      aria-label="Delete task"
                      title="Delete task"
                      className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-zinc-500 hover:text-red-400 transition"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </td>
                )}
              </tr>
            );
          })}

          {syncedRows.map((item) => (
            <tr
              key={`${item.noteId}:${item.blockId}:${item.rowId}`}
              className="border-b border-white/[0.06] last:border-b-0 hover:bg-white/[0.03]"
            >
              <td className="w-8 px-2 py-1.5 text-center align-middle">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={item.checked}
                  aria-label={item.cells[0] || 'Synced task'}
                  disabled={readOnly}
                  onClick={() => onToggleSyncedRow?.(item)}
                  className="w-4 h-4 rounded-full border-[1.5px] inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  style={{
                    backgroundColor: item.checked ? 'var(--sticky-accent, #38bdf8)' : 'transparent',
                    borderColor: item.checked
                      ? 'var(--sticky-accent, #38bdf8)'
                      : 'rgba(152, 162, 179, 0.55)',
                  }}
                >
                  {item.checked && <Check className="w-2.5 h-2.5 text-[#0b0d14]" strokeWidth={3} />}
                </button>
              </td>
              <td className="px-2 py-1.5 align-middle" colSpan={columns.length}>
                <span
                  className={`block truncate text-[12.5px] ${
                    item.checked ? 'line-through text-zinc-500' : 'text-zinc-100'
                  }`}
                >
                  {item.cells.find(Boolean) || 'Untitled task'}
                </span>
              </td>
              <td className="w-[82px] px-1.5 py-1.5 align-middle" colSpan={!readOnly ? 2 : 1}>
                {onOpenSourceNote && (
                  <button
                    type="button"
                    onClick={() => onOpenSourceNote(item.noteId)}
                    title={`Open ${item.noteTitle || 'source note'}`}
                    className="inline-flex items-center gap-1 text-[10.5px] text-zinc-400 hover:text-white truncate max-w-[74px]"
                  >
                    <span className="truncate">{item.noteTitle || 'Note'}</span>
                    <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {!readOnly && (
        <div className="border-t border-white/[0.06] px-2 py-1">
          <button
            type="button"
            onClick={addTaskRow}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-medium text-zinc-400 hover:text-white hover:bg-white/[0.06] transition"
          >
            <Plus className="w-3 h-3" />
            <span>Add task</span>
          </button>
        </div>
      )}
    </div>
  );
};
