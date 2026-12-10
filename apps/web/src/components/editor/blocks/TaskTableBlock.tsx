import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  BgColorToken,
  DueTaskItemDto,
  InlineStyle,
  StyleRun,
  TableBlockContent,
  TaskTableBlockContent,
  TaskTableRow,
  formatDailyNoteTitle,
  getTodayIsoDate,
  resolveBgColorHex,
} from '@notebook/shared';
import { Calendar, Check, ExternalLink, GripVertical, MoreHorizontal, Plus, SlidersHorizontal } from 'lucide-react';
import { useTheme } from '../../../context/ThemeContext';
import { useFormatting } from '../formatting/formattingContext';
import { matchesShortcutKey } from '../utils/keyboardShortcuts';
import { CellNavDirection, TableCell, TableCellHandle } from './TableCell';
import { ColumnActionMenu, RowActionMenu, TableOptionsMenu } from './TableContextMenus';
import {
  CellCoord,
  CellRange,
  applyCellBackgroundToRange,
  applyStyleToTableRange,
  clearFormattingInTableRange,
  computeSelectionBoxShadow,
  getActiveStyleInTableRange,
  isCellInRange,
  normalizeRange,
  serializeRangeToTsv,
} from './tableUtils';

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

const DEFAULT_MIDDLE_COL_WIDTH = 240;
const MIN_COL_WIDTH = 60;
const MAX_COL_WIDTH = 800;
const DEFAULT_DUE_DATE_COL_WIDTH = 124;
const DEFAULT_CHECKBOX_COL_WIDTH = 52;
const CELL_BORDER_CLASS = 'border-b border-r border-notebook-line';
const HEADER_BG_CLASS = 'bg-notebook-soft';
const SELECTED_CELL_FILL = 'bg-[#2383E2]/12 dark:bg-[#2383E2]/20';

type ActiveMenu =
  | { type: 'row'; index: number; top: number; left: number }
  | { type: 'col'; index: number; top: number; left: number }
  | { type: 'options'; top: number; left: number }
  | null;

/**
 * Task table block matching TableBlock's interaction model (pill handles, outside + bars,
 * column resizing, multi-cell selection & TSV Excel copy), with circular to-do checkboxes
 * in column 0 and a compact D/M/Y date picker in the last column.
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
  const formatting = useFormatting();
  const tableId = useId();
  const tableTargetId = `task-table:${tableId}`;

  const containerRef = useRef<HTMLDivElement>(null);
  const cellRefs = useRef<Map<string, TableCellHandle>>(new Map());
  const focusedCellRef = useRef<CellCoord | null>(null);
  const resizeStateRef = useRef<{ target: 'checkbox' | 'dueDate' | number; startX: number; startWidth: number } | null>(null);
  const dragSelectingRef = useRef(false);
  const dragStartRef = useRef<CellCoord | null>(null);

  const [selectedRange, setSelectedRange] = useState<CellRange | null>(null);
  const [hoveredRow, setHoveredRow] = useState<number | null>(null);
  const [hoveredCol, setHoveredCol] = useState<number | null>(null);
  const [resizingColTarget, setResizingColTarget] = useState<'checkbox' | 'dueDate' | number | null>(null);
  const [checkboxWidth, setCheckboxWidth] = useState<number>(DEFAULT_CHECKBOX_COL_WIDTH);
  const [dueDateWidth, setDueDateWidth] = useState<number>(DEFAULT_DUE_DATE_COL_WIDTH);
  const [activeMenu, setActiveMenu] = useState<ActiveMenu>(null);

  const columns = content?.columns?.length ? content.columns : ['Task'];
  const rows = Array.isArray(content?.rows) ? content.rows : [];
  const fitToWidth = Boolean(content?.fitToWidth);
  const columnWidths = columns.map((_, idx) => content?.columnWidths?.[idx] ?? DEFAULT_MIDDLE_COL_WIDTH);
  const totalColWidth =
    checkboxWidth +
    columnWidths.reduce((sum, w) => sum + w, 0) +
    dueDateWidth;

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

  const toTableContent = useCallback(
    (): TableBlockContent => ({
      columns,
      rows: rows.map((r) => columns.map((_, ci) => r.cells[ci] ?? '')),
      columnWidths,
      hasHeaderRow: true,
      fitToWidth,
      columnRuns: content.columnRuns,
      cellRuns: rows.map((r) => columns.map((_, ci) => r.cellRuns?.[ci])),
      cellBackgrounds: content.cellBackgrounds,
    }),
    [columns, rows, columnWidths, fitToWidth, content.columnRuns, content.cellBackgrounds],
  );

  const applyTableContentUpdate = useCallback(
    (nextTable: TableBlockContent) => {
      const nextRows: TaskTableRow[] = rows.map((row, rIdx) => ({
        ...row,
        cells: columns.map((_, cIdx) => nextTable.rows[rIdx]?.[cIdx] ?? row.cells[cIdx] ?? ''),
        cellRuns: nextTable.cellRuns?.[rIdx],
      }));
      onChange({
        ...content,
        columns: nextTable.columns,
        rows: nextRows,
        columnRuns: nextTable.columnRuns,
        cellBackgrounds: nextTable.cellBackgrounds,
      });
    },
    [columns, rows, content, onChange],
  );

  const formattingRef = useRef(formatting);
  formattingRef.current = formatting;
  const selectedRangeRef = useRef(selectedRange);
  selectedRangeRef.current = selectedRange;
  const toTableContentRef = useRef(toTableContent);
  toTableContentRef.current = toTableContent;
  const applyTableContentUpdateRef = useRef(applyTableContentUpdate);
  applyTableContentUpdateRef.current = applyTableContentUpdate;

  useEffect(() => {
    const unregister = formattingRef.current.registerTarget({
      id: tableTargetId,
      getActiveState: () => {
        const range = selectedRangeRef.current;
        if (range) {
          return {
            ...getActiveStyleInTableRange(toTableContentRef.current(), range),
            hasTarget: true,
            hasSelection: true,
          };
        }
        const focused = focusedCellRef.current;
        if (focused) {
          const handle = cellRefs.current.get(`${focused.row},${focused.col}`);
          if (handle) {
            const state = handle.getActiveInlineState();
            return {
              style: state.style,
              mixed: state.mixed,
              hasTarget: true,
              hasSelection: !state.isCollapsed,
            };
          }
        }
        return { style: {}, mixed: {}, hasTarget: true, hasSelection: false };
      },
      applyStyle: (patch: Partial<InlineStyle>) => {
        const range = selectedRangeRef.current;
        if (range) {
          applyTableContentUpdateRef.current(
            applyStyleToTableRange(toTableContentRef.current(), range, patch),
          );
          return;
        }
        const focused = focusedCellRef.current;
        if (focused) {
          cellRefs.current.get(`${focused.row},${focused.col}`)?.applyInlineStyle(patch);
        }
      },
      applyBgColor: (bg: BgColorToken) => {
        const range = selectedRangeRef.current;
        if (range) {
          applyTableContentUpdateRef.current(
            applyCellBackgroundToRange(toTableContentRef.current(), range, bg),
          );
          return;
        }
        const focused = focusedCellRef.current;
        if (focused) {
          const handle = cellRefs.current.get(`${focused.row},${focused.col}`);
          if (handle) {
            const state = handle.getActiveInlineState();
            if (!state.isCollapsed) {
              handle.applyInlineStyle({ bg });
            } else {
              const singleRange: CellRange = { start: focused, end: focused };
              applyTableContentUpdateRef.current(
                applyCellBackgroundToRange(toTableContentRef.current(), singleRange, bg),
              );
            }
          }
        }
      },
      clearFormatting: () => {
        const range = selectedRangeRef.current;
        if (range) {
          applyTableContentUpdateRef.current(
            clearFormattingInTableRange(toTableContentRef.current(), range),
          );
          return;
        }
        const focused = focusedCellRef.current;
        if (focused) {
          const handle = cellRefs.current.get(`${focused.row},${focused.col}`);
          if (handle) {
            handle.clearInlineFormatting(true);
            const singleRange: CellRange = { start: focused, end: focused };
            applyTableContentUpdateRef.current(
              applyCellBackgroundToRange(toTableContentRef.current(), singleRange, 'none'),
            );
          }
        }
      },
    });
    return unregister;
  }, [tableTargetId]);

  useEffect(() => {
    if (selectedRange) {
      formattingRef.current.setActiveTarget(tableTargetId);
      formattingRef.current.notifySelectionChange();
    }
  }, [selectedRange, tableTargetId]);

  const handleCellFocus = useCallback(
    (rowIndex: number, colIndex: number) => {
      focusedCellRef.current = { row: rowIndex, col: colIndex };
      formattingRef.current.setActiveTarget(tableTargetId);
      formattingRef.current.notifySelectionChange();
    },
    [tableTargetId],
  );

  const handleCellBlur = useCallback(
    (_rowIndex: number, _colIndex: number, relatedTarget: EventTarget | null) => {
      const targetNode = relatedTarget instanceof Node ? relatedTarget : null;
      if (targetNode && containerRef.current?.contains(targetNode)) {
        return;
      }
      if (!selectedRangeRef.current) {
        focusedCellRef.current = null;
        if (formattingRef.current.activeTargetId === tableTargetId) {
          formattingRef.current.setActiveTarget(null);
        }
      }
    },
    [tableTargetId],
  );

  const handleCellSelectionStateChange = useCallback(() => {
    formattingRef.current.notifySelectionChange();
  }, []);

  const handleEscapeToSelect = useCallback(
    (rowIndex: number, colIndex: number) => {
      const coord = { row: rowIndex, col: colIndex };
      setSelectedRange({ start: coord, end: coord });
      containerRef.current?.focus();
    },
    [],
  );

  useEffect(() => {
    const handleDocMouseUp = () => {
      dragSelectingRef.current = false;
    };
    const handleDocMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setSelectedRange(null);
        setActiveMenu(null);
      }
    };
    window.addEventListener('mouseup', handleDocMouseUp);
    document.addEventListener('mousedown', handleDocMouseDown);
    return () => {
      window.removeEventListener('mouseup', handleDocMouseUp);
      document.removeEventListener('mousedown', handleDocMouseDown);
    };
  }, []);

  const getRelativeAnchor = useCallback((el: HTMLElement): { top: number; left: number } => {
    const containerRect = containerRef.current?.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    if (!containerRect) {
      return { top: 0, left: 0 };
    }
    return {
      top: Math.round(elRect.bottom - containerRect.top + 4),
      left: Math.round(elRect.left - containerRect.left),
    };
  }, []);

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

  const handleCellMouseDown = (e: React.MouseEvent, rowIndex: number, colIndex: number) => {
    if (e.button !== 0) return;
    const coord: CellCoord = { row: rowIndex, col: colIndex };
    if (e.shiftKey && dragStartRef.current) {
      setSelectedRange({ start: dragStartRef.current, end: coord });
      return;
    }
    dragStartRef.current = coord;
    dragSelectingRef.current = true;
    setSelectedRange(null);
  };

  const handleCellMouseEnter = (rowIndex: number, colIndex: number) => {
    if (rowIndex >= 0) {
      setHoveredRow(rowIndex);
    }
    setHoveredCol(colIndex);
    if (!dragSelectingRef.current || !dragStartRef.current) return;
    if (dragStartRef.current.row !== rowIndex || dragStartRef.current.col !== colIndex) {
      setSelectedRange({ start: dragStartRef.current, end: { row: rowIndex, col: colIndex } });
    }
  };

  const serializeSelectedOrFullTsv = useCallback((): string => {
    const rowMatrix = rows.map((r) => columns.map((_, ci) => r.cells[ci] ?? ''));
    if (selectedRange) {
      return serializeRangeToTsv(columns, rowMatrix, selectedRange);
    }
    const allRange: CellRange = {
      start: { row: -1, col: 0 },
      end: { row: Math.max(-1, rows.length - 1), col: columns.length - 1 },
    };
    return serializeRangeToTsv(columns, rowMatrix, allRange);
  }, [columns, rows, selectedRange]);

  const handleContainerCopy = (e: React.ClipboardEvent) => {
    if (!selectedRange) return;
    e.preventDefault();
    e.stopPropagation();
    const tsv = serializeSelectedOrFullTsv();
    e.clipboardData.setData('text/plain', tsv);
  };

  const handleContainerKeyDown = (e: React.KeyboardEvent) => {
    if (!selectedRange) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setSelectedRange(null);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && matchesShortcutKey(e, 'KeyA', 'a')) {
      e.preventDefault();
      e.stopPropagation();
      setSelectedRange({
        start: { row: -1, col: 0 },
        end: { row: Math.max(-1, rows.length - 1), col: Math.max(0, columns.length - 1) },
      });
      return;
    }
    if ((e.ctrlKey || e.metaKey) && matchesShortcutKey(e, 'KeyC', 'c')) {
      e.preventDefault();
      e.stopPropagation();
      const tsv = serializeSelectedOrFullTsv();
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(tsv).catch(() => undefined);
      }
      return;
    }
    if (
      ((e.ctrlKey || e.metaKey) && matchesShortcutKey(e, 'KeyX', 'x')) ||
      e.key === 'Delete' ||
      e.key === 'Backspace'
    ) {
      e.preventDefault();
      e.stopPropagation();
      if ((e.ctrlKey || e.metaKey) && matchesShortcutKey(e, 'KeyX', 'x')) {
        const tsv = serializeSelectedOrFullTsv();
        if (navigator.clipboard?.writeText) {
          void navigator.clipboard.writeText(tsv).catch(() => undefined);
        }
      }
      const { minR, maxR, minC, maxC } = normalizeRange(selectedRange);
      const nextRows = rows.map((row, rIdx) => {
        if (rIdx < minR || rIdx > maxR) return row;
        return {
          ...row,
          cells: row.cells.map((cell, cIdx) => (cIdx >= minC && cIdx <= maxC ? '' : cell)),
        };
      });
      emitUpdate(columns, nextRows);
    }
  };

  const handleToggleRow = (rowId: string) => {
    const nextRows = rows.map((row) =>
      row.id === rowId ? { ...row, checked: !row.checked } : row,
    );
    emitUpdate(columns, nextRows);
  };

  const handleColumnNameChange = (colIndex: number, value: string, runs?: StyleRun[]) => {
    const nextColumns = columns.map((col, idx) => (idx === colIndex ? value : col));
    let nextColumnRuns = content.columnRuns;
    if (runs !== undefined || content.columnRuns) {
      nextColumnRuns = nextColumns.map((_, idx) =>
        idx === colIndex ? runs : content.columnRuns?.[idx],
      );
    }
    onChange({
      ...content,
      columns: nextColumns,
      rows,
      ...(nextColumnRuns ? { columnRuns: nextColumnRuns } : {}),
    });
  };

  const makeEmptyRow = (dueDate = highlightDueDate ?? getTodayIsoDate()): TaskTableRow => ({
    id: createRowId(),
    checked: false,
    cells: columns.map(() => ''),
    dueDate,
  });

  const handleAddRow = () => {
    emitUpdate(columns, [...rows, makeEmptyRow()]);
  };

  const handleInsertRowAt = (index: number) => {
    const nextRows = [...rows.slice(0, index), makeEmptyRow(), ...rows.slice(index)];
    emitUpdate(columns, nextRows);
    setActiveMenu(null);
  };

  const handleDuplicateRow = (rowIndex: number) => {
    const source = rows[rowIndex];
    if (!source) return;
    const copy: TaskTableRow = {
      ...source,
      id: createRowId(),
      cells: [...source.cells],
    };
    const nextRows = [...rows.slice(0, rowIndex + 1), copy, ...rows.slice(rowIndex + 1)];
    emitUpdate(columns, nextRows);
    setActiveMenu(null);
  };

  const handleClearRow = (rowIndex: number) => {
    const nextRows = rows.map((row, idx) =>
      idx === rowIndex ? { ...row, cells: columns.map(() => ''), cellRuns: undefined } : row,
    );
    emitUpdate(columns, nextRows);
    setActiveMenu(null);
  };

  const handleDeleteRowAt = (rowIndex: number) => {
    emitUpdate(
      columns,
      rows.filter((_, idx) => idx !== rowIndex),
    );
    setActiveMenu(null);
  };

  const handleInsertColumnAt = (colIndex: number) => {
    const nextColumns = [
      ...columns.slice(0, colIndex),
      `Column ${columns.length + 1}`,
      ...columns.slice(colIndex),
    ];
    const nextWidths = [
      ...columnWidths.slice(0, colIndex),
      DEFAULT_MIDDLE_COL_WIDTH,
      ...columnWidths.slice(colIndex),
    ];
    const nextRows = rows.map((row) => ({
      ...row,
      cells: [...row.cells.slice(0, colIndex), '', ...row.cells.slice(colIndex)],
      ...(row.cellRuns
        ? {
            cellRuns: [
              ...row.cellRuns.slice(0, colIndex),
              undefined,
              ...row.cellRuns.slice(colIndex),
            ],
          }
        : {}),
    }));
    emitUpdate(nextColumns, nextRows, nextWidths);
    setActiveMenu(null);
  };

  const handleDuplicateColumn = (colIndex: number) => {
    const nextColumns = [
      ...columns.slice(0, colIndex + 1),
      `${columns[colIndex]} copy`,
      ...columns.slice(colIndex + 1),
    ];
    const nextWidths = [
      ...columnWidths.slice(0, colIndex + 1),
      columnWidths[colIndex],
      ...columnWidths.slice(colIndex + 1),
    ];
    const nextRows = rows.map((row) => ({
      ...row,
      cells: [...row.cells.slice(0, colIndex + 1), row.cells[colIndex] ?? '', ...row.cells.slice(colIndex + 1)],
    }));
    emitUpdate(nextColumns, nextRows, nextWidths);
    setActiveMenu(null);
  };

  const handleSortColumn = (colIndex: number, dir: 'asc' | 'desc') => {
    const sorted = [...rows].sort((a, b) => {
      const av = (a.cells[colIndex] ?? '').toLowerCase();
      const bv = (b.cells[colIndex] ?? '').toLowerCase();
      return dir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
    });
    emitUpdate(columns, sorted);
    setActiveMenu(null);
  };

  const handleClearColumn = (colIndex: number) => {
    const nextRows = rows.map((row) => ({
      ...row,
      cells: row.cells.map((c, idx) => (idx === colIndex ? '' : c)),
    }));
    emitUpdate(columns, nextRows);
    setActiveMenu(null);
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
    setActiveMenu(null);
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

  const handleStartColumnResize = (
    e: React.PointerEvent<HTMLDivElement>,
    target: 'checkbox' | 'dueDate' | number,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth =
      target === 'checkbox'
        ? checkboxWidth
        : target === 'dueDate'
          ? dueDateWidth
          : (columnWidths[target] ?? DEFAULT_MIDDLE_COL_WIDTH);
    resizeStateRef.current = { target, startX, startWidth };
    setResizingColTarget(target);

    const handlePointerMove = (moveEvent: PointerEvent) => {
      const state = resizeStateRef.current;
      if (!state) return;
      const minW = state.target === 'checkbox' ? 40 : state.target === 'dueDate' ? 92 : MIN_COL_WIDTH;
      const nextWidth = Math.max(
        minW,
        Math.min(MAX_COL_WIDTH, Math.round(state.startWidth + (moveEvent.clientX - state.startX))),
      );
      if (state.target === 'checkbox') {
        setCheckboxWidth(nextWidth);
      } else if (state.target === 'dueDate') {
        setDueDateWidth(nextWidth);
      } else {
        const nextWidths = columnWidths.map((w, idx) => (idx === state.target ? nextWidth : w));
        emitUpdate(columns, rows, nextWidths);
      }
    };

    const handlePointerUp = () => {
      resizeStateRef.current = null;
      setResizingColTarget(null);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  };

  const handleResetColWidth = (target: 'checkbox' | 'dueDate' | number) => {
    if (target === 'checkbox') {
      setCheckboxWidth(DEFAULT_CHECKBOX_COL_WIDTH);
      return;
    }
    if (target === 'dueDate') {
      setDueDateWidth(DEFAULT_DUE_DATE_COL_WIDTH);
      return;
    }
    const nextWidths = columnWidths.map((w, idx) =>
      idx === target ? DEFAULT_MIDDLE_COL_WIDTH : w,
    );
    emitUpdate(columns, rows, nextWidths);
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
      // Fallback to focus/click
    }
    input.focus();
    input.click();
  };

  const todayIso = getTodayIsoDate();
  const getHighlightTone = (dueDate: string, checked: boolean): 'red' | 'blue' | null => {
    if (checked) return null;
    if (dueDate < todayIso) return 'red';
    if (dueDate === todayIso || (highlightDueDate && dueDate === highlightDueDate)) return 'blue';
    return null;
  };

  const renderCircularCheckbox = (
    checked: boolean,
    label: string,
    onClick: () => void,
    highlightTone: 'red' | 'blue' | null = null,
  ) => (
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
          : highlightTone === 'red'
            ? 'border-red-500 dark:border-red-400 bg-transparent hover:border-red-600 dark:hover:border-red-300'
            : highlightTone === 'blue'
              ? 'border-notebook-accent bg-transparent hover:border-[var(--accent)]'
              : 'border-stone-600 dark:border-stone-400 bg-transparent hover:border-[var(--accent)]'
      }`}
    >
      {checked && <Check className="w-3 h-3 text-[#1c1c1e]" strokeWidth={3} />}
    </button>
  );

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onCopy={handleContainerCopy}
      onKeyDown={handleContainerKeyDown}
      className="group/task-table relative w-full my-0 outline-none select-none"
      data-testid="task-table-block"
    >
      <div className="w-full overflow-x-auto custom-scrollbar">
        <div
          onMouseLeave={() => {
            setHoveredRow(null);
            setHoveredCol(null);
          }}
          className={`relative inline-block pt-1.5 pl-4 pr-5 pb-1.5 ${
            fitToWidth ? 'min-w-full' : ''
          }`}
        >
          {/* Table Box + Right outside-edge + bar */}
          <div className="flex items-stretch">
            <div
              className={`relative rounded-[10px] border border-notebook-line bg-notebook-solid ${
                fitToWidth ? 'flex-1' : ''
              }`}
            >
              <table
                className="border-separate border-spacing-0 table-fixed text-sm"
                style={
                  fitToWidth
                    ? { width: '100%', minWidth: `${totalColWidth}px` }
                    : { width: `${totalColWidth}px` }
                }
              >
                <colgroup>
                  <col style={{ width: `${checkboxWidth}px` }} />
                  {columns.map((_, ci) => (
                    <col key={ci} style={{ width: `${columnWidths[ci]}px` }} />
                  ))}
                  <col style={{ width: `${dueDateWidth}px` }} />
                </colgroup>

                <thead>
                  <tr>
                    <th
                      scope="col"
                      aria-label="Done"
                      className={`relative px-2 py-2 text-center font-medium text-notebook-muted ${HEADER_BG_CLASS} ${CELL_BORDER_CLASS} rounded-tl-[9px]`}
                    >
                      <span className="sr-only">Done</span>
                      <div
                        role="separator"
                        aria-orientation="vertical"
                        title="Drag to resize column (Double-click to reset)"
                        onPointerDown={(e) => handleStartColumnResize(e, 'checkbox')}
                        onDoubleClick={() => handleResetColWidth('checkbox')}
                        className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize z-20 group/col-resize flex justify-center"
                      >
                        <div
                          className={`w-[2px] h-full transition-colors ${
                            resizingColTarget === 'checkbox'
                              ? 'bg-[#2383E2]'
                              : 'bg-transparent group-hover/col-resize:bg-[#2383E2]'
                          }`}
                        />
                      </div>
                    </th>

                    {columns.map((col, colIndex) => {
                      const isSelected = isCellInRange(-1, colIndex, selectedRange);
                      const boxShadow = computeSelectionBoxShadow(-1, colIndex, selectedRange);
                      const cellBgHex = resolveBgColorHex(
                        content.cellBackgrounds?.[`-1,${colIndex}`],
                        isDark,
                      );
                      const showColPill =
                        hoveredCol === colIndex ||
                        (activeMenu?.type === 'col' && activeMenu.index === colIndex);

                      return (
                        <th
                          key={`col-${colIndex}`}
                          scope="col"
                          data-row-index={-1}
                          data-col-index={colIndex}
                          style={{
                            ...(cellBgHex ? { backgroundColor: cellBgHex } : {}),
                            ...(boxShadow ? { boxShadow } : {}),
                          }}
                          onMouseDown={(e) => handleCellMouseDown(e, -1, colIndex)}
                          onMouseEnter={() => handleCellMouseEnter(-1, colIndex)}
                          className={`relative p-0 align-top text-left font-medium ${
                            !cellBgHex && !isSelected ? HEADER_BG_CLASS : ''
                          } ${CELL_BORDER_CLASS} transition-colors ${
                            !boxShadow ? 'focus-within:shadow-[inset_0_0_0_2px_var(--accent)]' : ''
                          } ${isSelected ? SELECTED_CELL_FILL : ''}`}
                        >
                          {showColPill && (
                            <button
                              type="button"
                              aria-label="Column options"
                              title="Click for column options"
                              onMouseDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                const pos = getRelativeAnchor(e.currentTarget);
                                setSelectedRange({
                                  start: { row: -1, col: colIndex },
                                  end: { row: Math.max(-1, rows.length - 1), col: colIndex },
                                });
                                setActiveMenu(
                                  activeMenu?.type === 'col' && activeMenu.index === colIndex
                                    ? null
                                    : { type: 'col', index: colIndex, top: pos.top, left: pos.left },
                                );
                              }}
                              className={`group/col-handle absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 flex items-center justify-center rounded-full border border-stone-300/90 dark:border-stone-600 bg-white dark:bg-stone-800 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 shadow-xs cursor-grab active:cursor-grabbing transition-all duration-150 ${
                                activeMenu?.type === 'col' && activeMenu.index === colIndex
                                  ? 'h-3 w-4 rounded-[3px] opacity-100'
                                  : 'h-1.5 w-3 hover:h-3 hover:w-4 hover:rounded-[3px] opacity-100'
                              }`}
                            >
                              <MoreHorizontal
                                className={`w-2.5 h-2.5 transition-opacity duration-150 ${
                                  activeMenu?.type === 'col' && activeMenu.index === colIndex
                                    ? 'opacity-100'
                                    : 'opacity-0 group-hover/col-handle:opacity-100'
                                }`}
                              />
                            </button>
                          )}

                          <TableCell
                            ref={(h) => registerCellRef(-1, colIndex, h)}
                            value={col}
                            runs={content.columnRuns?.[colIndex]}
                            rowIndex={-1}
                            colIndex={colIndex}
                            isHeaderCell
                            isDark={isDark}
                            onChange={(val, runs) => handleColumnNameChange(colIndex, val, runs)}
                            onNavigate={handleNavigateCell}
                            onEscapeToSelect={handleEscapeToSelect}
                            onFocusCell={handleCellFocus}
                            onBlurCell={handleCellBlur}
                            onSelectionStateChange={handleCellSelectionStateChange}
                            className="px-2.5 py-1.5 min-h-[1.75rem] leading-[1.45]"
                          />

                          <div
                            role="separator"
                            aria-orientation="vertical"
                            title="Drag to resize column (Double-click to reset)"
                            onPointerDown={(e) => handleStartColumnResize(e, colIndex)}
                            onDoubleClick={() => handleResetColWidth(colIndex)}
                            className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize z-20 group/col-resize flex justify-center"
                          >
                            <div
                              className={`w-[2px] h-full transition-colors ${
                                resizingColTarget === colIndex
                                  ? 'bg-[#2383E2]'
                                  : 'bg-transparent group-hover/col-resize:bg-[#2383E2]'
                              }`}
                            />
                          </div>
                        </th>
                      );
                    })}

                    <th
                      scope="col"
                      style={{ width: `${dueDateWidth}px` }}
                      className={`relative w-[124px] whitespace-nowrap px-2.5 py-2 text-center text-xs font-semibold text-notebook-ink ${HEADER_BG_CLASS} border-b border-stone-200/90 dark:border-notebook-line rounded-tr-[9px]`}
                    >
                      Due Date
                      <div
                        className={`absolute right-1 top-1 z-30 flex items-center transition-opacity duration-150 ${
                          activeMenu?.type === 'options'
                            ? 'opacity-100'
                            : 'opacity-0 group-hover/task-table:opacity-100 focus-within:opacity-100'
                        }`}
                      >
                        <button
                          type="button"
                          aria-label="Options"
                          title="Table options"
                          aria-haspopup="menu"
                          aria-expanded={activeMenu?.type === 'options'}
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            const pos = getRelativeAnchor(e.currentTarget);
                            setActiveMenu((prev) =>
                              prev?.type === 'options'
                                ? null
                                : { type: 'options', top: pos.top, left: pos.left },
                            );
                          }}
                          className="p-1 rounded text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                        >
                          <SlidersHorizontal className="w-3 h-3" />
                        </button>
                      </div>
                      <div
                        role="separator"
                        aria-orientation="vertical"
                        title="Drag to resize column (Double-click to reset)"
                        onPointerDown={(e) => handleStartColumnResize(e, 'dueDate')}
                        onDoubleClick={() => handleResetColWidth('dueDate')}
                        className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize z-20 group/col-resize flex justify-center"
                      >
                        <div
                          className={`w-[2px] h-full transition-colors ${
                            resizingColTarget === 'dueDate'
                              ? 'bg-[#2383E2]'
                              : 'bg-transparent group-hover/col-resize:bg-[#2383E2]'
                          }`}
                        />
                      </div>
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {syncedRows.map((item) => {
                    const highlightTone = getHighlightTone(item.dueDate, item.checked);
                    const primaryLabel = item.cells.filter(Boolean).join(' ') || item.noteTitle;
                    const rowTextClass = item.checked
                      ? 'line-through opacity-60 text-notebook-muted'
                      : 'text-notebook-ink';

                    return (
                      <tr
                        key={`synced-${item.noteId}-${item.blockId}-${item.rowId}`}
                        data-synced-row="true"
                        className={`group/row transition-colors ${
                          highlightTone === 'red'
                            ? 'bg-red-500/8 dark:bg-red-500/10 border-l-2 border-l-red-500'
                            : highlightTone === 'blue'
                              ? 'bg-notebook-accent/8 border-l-2 border-l-notebook-accent'
                              : 'hover:bg-notebook-soft/50'
                        }`}
                      >
                        <td
                          className={`px-2 py-2 text-center align-middle ${CELL_BORDER_CLASS} ${
                            highlightTone === 'red'
                              ? 'border-l-2 border-l-red-500'
                              : highlightTone === 'blue'
                                ? 'border-l-2 border-l-notebook-accent'
                                : ''
                          }`}
                        >
                          {renderCircularCheckbox(
                            item.checked,
                            primaryLabel,
                            () => onToggleSyncedRow?.(item),
                            highlightTone,
                          )}
                        </td>

                        {columns.map((_, colIndex) => {
                          const cellVal = item.cells[colIndex] ?? '';
                          return (
                            <td
                              key={`synced-${item.rowId}-c-${colIndex}`}
                              className={`p-0 align-top ${CELL_BORDER_CLASS} focus-within:shadow-[inset_0_0_0_2px_var(--accent)] ${rowTextClass}`}
                            >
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
                                  className="px-2.5 py-1.5 min-h-[1.75rem] leading-[1.45]"
                                />
                              ) : (
                                <span className="block px-2.5 py-1.5 min-h-[1.75rem] leading-[1.45] text-sm">{cellVal}</span>
                              )}
                            </td>
                          );
                        })}

                        <td
                          style={{ width: `${dueDateWidth}px` }}
                          className={`w-[124px] px-2.5 py-1.5 align-middle border-b border-stone-200/90 dark:border-notebook-line ${
                            highlightTone === 'red'
                              ? 'bg-red-500/5'
                              : highlightTone === 'blue'
                                ? 'bg-notebook-accent/5'
                                : ''
                          }`}
                        >
                          <div className="flex flex-col items-start min-w-0">
                            <div
                              className="relative inline-flex items-center"
                              onClick={(e) => openDatePicker(e.currentTarget)}
                            >
                              <span
                                className={`inline-flex items-center gap-1 rounded px-1 py-0.5 text-xs font-medium pointer-events-none tabular-nums whitespace-nowrap ${
                                  highlightTone === 'red'
                                    ? item.checked
                                      ? 'line-through opacity-60 text-red-600 dark:text-red-400'
                                      : 'text-red-600 dark:text-red-400'
                                    : highlightTone === 'blue'
                                      ? item.checked
                                        ? 'line-through opacity-60 text-notebook-accent'
                                        : 'text-notebook-accent'
                                      : rowTextClass
                                }`}
                              >
                                <Calendar
                                  className={`w-3 h-3 shrink-0 ${
                                    highlightTone === 'red'
                                      ? 'text-red-600 dark:text-red-400'
                                      : highlightTone === 'blue'
                                        ? 'text-notebook-accent'
                                        : 'text-notebook-muted'
                                  }`}
                                />
                                <span>{formatDailyNoteTitle(item.dueDate)}</span>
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

                            {onOpenSourceNote && (
                              <button
                                type="button"
                                onClick={() => onOpenSourceNote(item.noteId)}
                                aria-label={`From ${item.noteTitle}`}
                                title={`From ${item.noteTitle}`}
                                className="inline-flex items-center gap-0.5 pl-1 mt-0.5 max-w-full text-[10px] leading-tight text-notebook-muted hover:text-[var(--accent)] transition-colors"
                              >
                                <span className="truncate">From {item.noteTitle}</span>
                                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {rows.map((row, rowIndex) => {
                    const highlightTone = getHighlightTone(row.dueDate, row.checked);
                    const primaryLabel =
                      row.cells.find((c) => c.trim().length > 0) || `task ${rowIndex + 1}`;
                    const rowTextClass = row.checked
                      ? 'line-through opacity-60 text-notebook-muted'
                      : 'text-notebook-ink';
                    const isLastRow = rowIndex === rows.length - 1;
                    const showRowPill =
                      hoveredRow === rowIndex ||
                      (activeMenu?.type === 'row' && activeMenu.index === rowIndex);

                    return (
                      <tr
                        key={row.id}
                        className={`group/row transition-colors ${
                          highlightTone === 'red'
                            ? 'bg-red-500/8 dark:bg-red-500/10 border-l-2 border-l-red-500'
                            : highlightTone === 'blue'
                              ? 'bg-notebook-accent/8 border-l-2 border-l-notebook-accent'
                              : 'hover:bg-notebook-soft/50'
                        }`}
                      >
                        <td
                          onMouseEnter={() => setHoveredRow(rowIndex)}
                          className={`relative px-2 py-2 text-center align-middle ${CELL_BORDER_CLASS} ${
                            isLastRow ? 'border-b-0 rounded-bl-[9px]' : ''
                          } ${
                            highlightTone === 'red'
                              ? 'border-l-2 border-l-red-500'
                              : highlightTone === 'blue'
                                ? 'border-l-2 border-l-notebook-accent'
                                : ''
                          }`}
                        >
                          {showRowPill && (
                            <button
                              type="button"
                              aria-label="Row options"
                              title="Click for row options"
                              onMouseDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                const pos = getRelativeAnchor(e.currentTarget);
                                setSelectedRange({
                                  start: { row: rowIndex, col: 0 },
                                  end: { row: rowIndex, col: Math.max(0, columns.length - 1) },
                                });
                                setActiveMenu(
                                  activeMenu?.type === 'row' && activeMenu.index === rowIndex
                                    ? null
                                    : { type: 'row', index: rowIndex, top: pos.top, left: pos.left },
                                );
                              }}
                              className={`group/row-handle absolute left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 flex items-center justify-center rounded-full border border-stone-300/90 dark:border-stone-600 bg-white dark:bg-stone-800 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 shadow-xs cursor-grab active:cursor-grabbing transition-all duration-150 ${
                                activeMenu?.type === 'row' && activeMenu.index === rowIndex
                                  ? 'w-3 h-4 rounded-[3px] opacity-100'
                                  : 'w-1.5 h-3 hover:w-3 hover:h-4 hover:rounded-[3px] opacity-100'
                              }`}
                            >
                              <GripVertical
                                className={`w-2.5 h-2.5 transition-opacity duration-150 ${
                                  activeMenu?.type === 'row' && activeMenu.index === rowIndex
                                    ? 'opacity-100'
                                    : 'opacity-0 group-hover/row-handle:opacity-100'
                                }`}
                              />
                            </button>
                          )}

                          {renderCircularCheckbox(
                            row.checked,
                            primaryLabel,
                            () => handleToggleRow(row.id),
                            highlightTone,
                          )}
                        </td>

                        {columns.map((_, colIndex) => {
                          const isSelected = isCellInRange(rowIndex, colIndex, selectedRange);
                          const boxShadow = computeSelectionBoxShadow(
                            rowIndex,
                            colIndex,
                            selectedRange,
                          );
                          const cellBgHex = resolveBgColorHex(
                            content.cellBackgrounds?.[`${rowIndex},${colIndex}`],
                            isDark,
                          );

                          return (
                            <td
                              key={`${row.id}-c-${colIndex}`}
                              data-row-index={rowIndex}
                              data-col-index={colIndex}
                              style={{
                                ...(cellBgHex ? { backgroundColor: cellBgHex } : {}),
                                ...(boxShadow ? { boxShadow } : {}),
                              }}
                              onMouseDown={(e) => handleCellMouseDown(e, rowIndex, colIndex)}
                              onMouseEnter={() => handleCellMouseEnter(rowIndex, colIndex)}
                              className={`p-0 align-top ${CELL_BORDER_CLASS} ${
                                isLastRow ? 'border-b-0' : ''
                              } transition-colors ${
                                !boxShadow ? 'focus-within:shadow-[inset_0_0_0_2px_var(--accent)]' : ''
                              } ${rowTextClass} ${isSelected ? SELECTED_CELL_FILL : ''}`}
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
                                onEscapeToSelect={handleEscapeToSelect}
                                onFocusCell={handleCellFocus}
                                onBlurCell={handleCellBlur}
                                onSelectionStateChange={handleCellSelectionStateChange}
                                className="px-2.5 py-1.5 min-h-[1.75rem] leading-[1.45]"
                              />
                            </td>
                          );
                        })}

                        <td
                          onMouseEnter={() => setHoveredRow(rowIndex)}
                          style={{ width: `${dueDateWidth}px` }}
                          className={`w-[124px] whitespace-nowrap px-2.5 py-1.5 align-middle ${
                            isLastRow
                              ? 'border-b-0 rounded-br-[9px]'
                              : 'border-b border-stone-200/90 dark:border-notebook-line'
                          } ${
                            highlightTone === 'red'
                              ? 'bg-red-500/5'
                              : highlightTone === 'blue'
                                ? 'bg-notebook-accent/5'
                                : ''
                          }`}
                        >
                          <div
                            className="relative inline-flex items-center"
                            onClick={(e) => openDatePicker(e.currentTarget)}
                          >
                            <span
                              className={`inline-flex items-center gap-1 rounded px-1 py-0.5 text-xs font-medium pointer-events-none tabular-nums ${
                                highlightTone === 'red'
                                  ? row.checked
                                    ? 'line-through opacity-60 text-red-600 dark:text-red-400'
                                    : 'text-red-600 dark:text-red-400'
                                  : highlightTone === 'blue'
                                    ? row.checked
                                      ? 'line-through opacity-60 text-notebook-accent'
                                      : 'text-notebook-accent'
                                    : rowTextClass
                              }`}
                            >
                              <Calendar
                                className={`w-3 h-3 shrink-0 ${
                                  highlightTone === 'red'
                                    ? 'text-red-600 dark:text-red-400'
                                    : highlightTone === 'blue'
                                      ? 'text-notebook-accent'
                                      : 'text-notebook-muted'
                                }`}
                              />
                              <span>{formatDailyNoteTitle(row.dueDate)}</span>
                            </span>
                            <input
                              type="date"
                              aria-label="Due date"
                              value={row.dueDate}
                              onChange={(e) => handleDueDateChange(row.id, e.target.value)}
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Right outside-edge + bar (Add column, matching TableBlock) */}
            <button
              type="button"
              onClick={() => handleInsertColumnAt(columns.length)}
              aria-label="Add column"
              title="Add column"
              className="w-4 ml-1 shrink-0 rounded-full border border-notebook-line bg-notebook-soft hover:bg-notebook-soft text-notebook-muted hover:text-notebook-ink flex items-center justify-center opacity-0 hover:opacity-100 focus-visible:opacity-100 transition-all"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>

          {/* Bottom outside-edge + bar (Add row) + Corner + (Add row and column) */}
          <div className="flex items-center mt-1">
            <button
              type="button"
              onClick={handleAddRow}
              aria-label="Add row"
              title="Add row"
              className="flex-1 h-4 min-w-0 rounded-full border border-notebook-line bg-notebook-soft hover:bg-notebook-soft text-notebook-muted hover:text-notebook-ink flex items-center justify-center opacity-0 hover:opacity-100 focus-visible:opacity-100 transition-all"
            >
              <Plus className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => {
                const nextColumns = [...columns, `Column ${columns.length + 1}`];
                const nextWidths = [...columnWidths, DEFAULT_MIDDLE_COL_WIDTH];
                const nextRows = [
                  ...rows.map((r) => ({ ...r, cells: [...r.cells, ''] })),
                  {
                    id: createRowId(),
                    checked: false,
                    cells: nextColumns.map(() => ''),
                    dueDate: highlightDueDate ?? getTodayIsoDate(),
                  },
                ];
                emitUpdate(nextColumns, nextRows, nextWidths);
              }}
              aria-label="Add row and column"
              title="Add row and column"
              className="w-4 h-4 ml-1 shrink-0 rounded-full border border-notebook-line bg-notebook-soft hover:bg-notebook-soft text-notebook-muted hover:text-notebook-ink flex items-center justify-center opacity-0 hover:opacity-100 focus-visible:opacity-100 transition-all"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Floating contextual menus rendered outside overflow-x-auto to avoid clipping */}
      {activeMenu?.type === 'options' && (
        <div
          className="absolute z-50"
          style={{ top: `${activeMenu.top}px`, left: `${Math.max(0, activeMenu.left - 176)}px` }}
        >
          <TableOptionsMenu
            hasHeaderRow={true}
            hasHeaderColumn={false}
            fitToWidth={fitToWidth}
            onToggleHeaderRow={() => undefined}
            onToggleHeaderColumn={() => undefined}
            onToggleFitToWidth={() => {
              onChange({ ...content, fitToWidth: !fitToWidth });
              setActiveMenu(null);
            }}
            onCopyTable={() => {
              const tsv = serializeSelectedOrFullTsv();
              if (navigator.clipboard?.writeText) {
                void navigator.clipboard.writeText(tsv).catch(() => undefined);
              }
              setActiveMenu(null);
            }}
            onClearTable={() => {
              emitUpdate(
                columns,
                rows.map((r) => ({ ...r, cells: columns.map(() => ''), cellRuns: undefined })),
              );
              setActiveMenu(null);
            }}
            onClose={() => setActiveMenu(null)}
          />
        </div>
      )}

      {activeMenu?.type === 'row' && (
        <div
          className="absolute z-50"
          style={{ top: `${activeMenu.top}px`, left: `${activeMenu.left}px` }}
        >
          <RowActionMenu
            rowIndex={activeMenu.index}
            canDelete={rows.length > 0}
            onInsertAbove={() => handleInsertRowAt(activeMenu.index)}
            onInsertBelow={() => handleInsertRowAt(activeMenu.index + 1)}
            onDuplicate={() => handleDuplicateRow(activeMenu.index)}
            onClear={() => handleClearRow(activeMenu.index)}
            onDelete={() => handleDeleteRowAt(activeMenu.index)}
            onClose={() => setActiveMenu(null)}
          />
        </div>
      )}

      {activeMenu?.type === 'col' && (
        <div
          className="absolute z-50"
          style={{ top: `${activeMenu.top}px`, left: `${activeMenu.left}px` }}
        >
          <ColumnActionMenu
            colIndex={activeMenu.index}
            canDelete={columns.length > 1}
            onInsertLeft={() => handleInsertColumnAt(activeMenu.index)}
            onInsertRight={() => handleInsertColumnAt(activeMenu.index + 1)}
            onDuplicate={() => handleDuplicateColumn(activeMenu.index)}
            onSortAsc={() => handleSortColumn(activeMenu.index, 'asc')}
            onSortDesc={() => handleSortColumn(activeMenu.index, 'desc')}
            onClear={() => handleClearColumn(activeMenu.index)}
            onDelete={() => handleRemoveColumn(activeMenu.index)}
            onClose={() => setActiveMenu(null)}
          />
        </div>
      )}
    </div>
  );
};
