import {
  TableBlockContent,
  StyleRun,
  InlineStyle,
  BgColorToken,
  applyStyleToRange,
  normalizeRuns,
  getActiveStyleAtRange,
} from '@notebook/shared';

export interface CellCoord {
  /** -1 represents the top row (`columns`), 0..rows.length - 1 represent body rows. */
  row: number;
  /** 0..columns.length - 1 */
  col: number;
}

export interface CellRange {
  start: CellCoord;
  end: CellCoord;
}

export interface NormalizedRange {
  minR: number;
  maxR: number;
  minC: number;
  maxC: number;
}

export interface TableRangeActiveStyleResult {
  style: InlineStyle;
  mixed: Partial<Record<keyof InlineStyle, boolean>>;
  cellBg?: BgColorToken;
  cellBgMixed?: boolean;
}

type UnifiedRunRow = (StyleRun[] | undefined)[];
type UnifiedBgRow = (BgColorToken | undefined)[];

interface UnifiedTableState {
  rows: string[][];
  heights?: number[];
  widths?: number[];
  runs?: UnifiedRunRow[];
  bgs?: UnifiedBgRow[];
}

const DEFAULT_COLUMN_WIDTH = 150;
const DEFAULT_ROW_HEIGHT = 32;
const SELECTION_BORDER_COLOR = '#2383E2';
const CELL_COORD_KEY_RE = /^(-1|0|[1-9]\d*),(0|[1-9]\d*)$/;
const INLINE_STYLE_KEYS: readonly (keyof InlineStyle)[] = [
  'bold',
  'italic',
  'underline',
  'size',
  'color',
  'bg',
];

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function insertItem<T>(items: T[], index: number, value: T): T[] {
  const next = [...items];
  next.splice(index, 0, value);
  return next;
}

function moveItem<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

function cloneRuns(runs: StyleRun[] | undefined | null): StyleRun[] | undefined {
  if (!runs || runs.length === 0) return undefined;
  return runs.map((r) => ({ ...r }));
}

function rowHasRuns(row: UnifiedRunRow): boolean {
  return row.some((cell) => cell !== undefined && cell.length > 0);
}

function toUnifiedRows(content: TableBlockContent): string[][] {
  return [content.columns, ...content.rows];
}

function toUnifiedHeights(content: TableBlockContent): number[] | undefined {
  if (!content.rowHeights) return undefined;
  return [
    DEFAULT_ROW_HEIGHT,
    ...content.rows.map((_, i) => content.rowHeights![i] ?? DEFAULT_ROW_HEIGHT),
  ];
}

function normalizedColumnWidths(content: TableBlockContent): number[] | undefined {
  if (!content.columnWidths) return undefined;
  return content.columns.map((_, i) => content.columnWidths![i] ?? DEFAULT_COLUMN_WIDTH);
}

function toUnifiedRuns(content: TableBlockContent): UnifiedRunRow[] | undefined {
  if (!content.columnRuns && !content.cellRuns) return undefined;
  const colCount = content.columns.length;
  return [
    Array.from({ length: colCount }, (_, c) => cloneRuns(content.columnRuns?.[c])),
    ...content.rows.map((_, r) =>
      Array.from({ length: colCount }, (_, c) => cloneRuns(content.cellRuns?.[r]?.[c]))
    ),
  ];
}

function parseCellCoordKey(key: string): CellCoord | null {
  const match = CELL_COORD_KEY_RE.exec(key);
  if (!match) return null;
  return { row: Number(match[1]), col: Number(match[2]) };
}

function toUnifiedBackgrounds(content: TableBlockContent): UnifiedBgRow[] | undefined {
  if (!content.cellBackgrounds) return undefined;
  const rowCount = content.rows.length;
  const colCount = content.columns.length;
  const grid: UnifiedBgRow[] = Array.from({ length: rowCount + 1 }, () =>
    Array<BgColorToken | undefined>(colCount).fill(undefined)
  );
  let hasAny = false;
  for (const [key, bg] of Object.entries(content.cellBackgrounds)) {
    if (!bg || bg === 'none') continue;
    const coord = parseCellCoordKey(key);
    if (!coord || coord.row < -1 || coord.row >= rowCount || coord.col < 0 || coord.col >= colCount) {
      continue;
    }
    grid[coord.row + 1][coord.col] = bg;
    hasAny = true;
  }
  return hasAny ? grid : undefined;
}

function fromUnifiedBackgrounds(
  grid: UnifiedBgRow[] | undefined
): Record<string, BgColorToken> | undefined {
  if (!grid) return undefined;
  const result: Record<string, BgColorToken> = {};
  for (let uIdx = 0; uIdx < grid.length; uIdx++) {
    const row = grid[uIdx];
    for (let c = 0; c < row.length; c++) {
      const bg = row[c];
      if (bg && bg !== 'none') {
        result[`${uIdx - 1},${c}`] = bg;
      }
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function applyOptionalField<K extends keyof TableBlockContent>(
  target: TableBlockContent,
  key: K,
  value: TableBlockContent[K] | undefined
): void {
  if (value !== undefined) {
    target[key] = value;
  } else {
    delete target[key];
  }
}

function toUnifiedTable(content: TableBlockContent): UnifiedTableState {
  return {
    rows: toUnifiedRows(content),
    heights: toUnifiedHeights(content),
    widths: normalizedColumnWidths(content),
    runs: toUnifiedRuns(content),
    bgs: toUnifiedBackgrounds(content),
  };
}

function fromUnifiedTable(
  content: TableBlockContent,
  state: UnifiedTableState
): TableBlockContent {
  const updated: TableBlockContent = {
    ...content,
    columns: state.rows[0] ?? [],
    rows: state.rows.slice(1),
  };
  if (state.heights !== undefined) {
    updated.rowHeights = state.heights.slice(1);
  }
  if (state.widths !== undefined) {
    updated.columnWidths = state.widths;
  }

  const nextColRuns = state.runs?.[0];
  applyOptionalField(
    updated,
    'columnRuns',
    nextColRuns && rowHasRuns(nextColRuns) ? nextColRuns : undefined
  );

  const nextBodyRuns = state.runs?.slice(1);
  applyOptionalField(
    updated,
    'cellRuns',
    nextBodyRuns && nextBodyRuns.some(rowHasRuns) ? nextBodyRuns : undefined
  );

  applyOptionalField(updated, 'cellBackgrounds', fromUnifiedBackgrounds(state.bgs));

  return updated;
}

function mapUnifiedRows(
  state: UnifiedTableState,
  transformRows: <T>(rows: T[]) => T[]
): UnifiedTableState {
  return {
    ...state,
    rows: transformRows(state.rows),
    heights: state.heights ? transformRows(state.heights) : undefined,
    runs: state.runs ? transformRows(state.runs) : undefined,
    bgs: state.bgs ? transformRows(state.bgs) : undefined,
  };
}

function mapUnifiedCols(
  state: UnifiedTableState,
  transformRow: <T>(row: T[]) => T[]
): UnifiedTableState {
  return {
    ...state,
    rows: state.rows.map((row) => transformRow(row)),
    widths: state.widths ? transformRow(state.widths) : undefined,
    runs: state.runs?.map((row) => transformRow(row)),
    bgs: state.bgs?.map((row) => transformRow(row)),
  };
}

function clearMatchingCells(
  content: TableBlockContent,
  shouldClear: (r: number, c: number) => boolean
): TableBlockContent {
  const state = toUnifiedTable(content);
  return fromUnifiedTable(content, {
    ...state,
    rows: state.rows.map((row, uIdx) =>
      row.map((cell, c) => (shouldClear(uIdx - 1, c) ? '' : cell))
    ),
    runs: state.runs?.map((row, uIdx) =>
      row.map((cellRuns, c) => (shouldClear(uIdx - 1, c) ? undefined : cellRuns))
    ),
  });
}

function clampRangeToTable(
  content: TableBlockContent,
  range: CellRange
): NormalizedRange | null {
  const norm = normalizeRange(range);
  const minR = Math.max(-1, norm.minR);
  const maxR = Math.min(content.rows.length - 1, norm.maxR);
  const minC = Math.max(0, norm.minC);
  const maxC = Math.min(content.columns.length - 1, norm.maxC);
  if (minR > maxR || minC > maxC) return null;
  return { minR, maxR, minC, maxC };
}

function getEffectiveStyleValue(style: InlineStyle, key: keyof InlineStyle): string | boolean {
  switch (key) {
    case 'bold':
      return Boolean(style.bold);
    case 'italic':
      return Boolean(style.italic);
    case 'underline':
      return Boolean(style.underline);
    case 'size':
      return style.size ?? 'md';
    case 'color':
      return style.color ?? 'default';
    case 'bg':
      return style.bg ?? 'none';
  }
}

/** Normalizes any CellRange into ascending row/column bounds. */
export function normalizeRange(range: CellRange): NormalizedRange {
  return {
    minR: Math.min(range.start.row, range.end.row),
    maxR: Math.max(range.start.row, range.end.row),
    minC: Math.min(range.start.col, range.end.col),
    maxC: Math.max(range.start.col, range.end.col),
  };
}

/** Returns true when `(r, c)` lies inside `range`. */
export function isCellInRange(r: number, c: number, range: CellRange | null): boolean {
  if (!range) return false;
  const { minR, maxR, minC, maxC } = normalizeRange(range);
  return r >= minR && r <= maxR && c >= minC && c <= maxC;
}

/**
 * Computes inset box-shadow CSS for outer perimeter edges of a selected range.
 * Returns undefined for unselected cells or interior cells of a >=3x3 selection.
 */
export function computeSelectionBoxShadow(
  r: number,
  c: number,
  range: CellRange | null
): string | undefined {
  if (!range) return undefined;
  const { minR, maxR, minC, maxC } = normalizeRange(range);
  if (r < minR || r > maxR || c < minC || c > maxC) return undefined;

  const shadows: string[] = [];
  if (r === minR) shadows.push(`inset 0 2px 0 0 ${SELECTION_BORDER_COLOR}`);
  if (r === maxR) shadows.push(`inset 0 -2px 0 0 ${SELECTION_BORDER_COLOR}`);
  if (c === minC) shadows.push(`inset 2px 0 0 0 ${SELECTION_BORDER_COLOR}`);
  if (c === maxC) shadows.push(`inset -2px 0 0 0 ${SELECTION_BORDER_COLOR}`);
  return shadows.length > 0 ? shadows.join(', ') : undefined;
}

/** Escapes a single cell value for RFC 4180 TSV export. */
export function escapeTsvCell(val: string): string {
  if (val.includes('\t') || val.includes('\n') || val.includes('\r') || val.includes('"')) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

/** Serializes a rectangular CellRange (supporting row -1 and body rows) into TSV. */
export function serializeRangeToTsv(
  columns: string[],
  rows: string[][],
  range: CellRange
): string {
  const { minR, maxR, minC, maxC } = normalizeRange(range);
  const tsvLines: string[] = [];
  for (let r = minR; r <= maxR; r++) {
    const rowVals: string[] = [];
    for (let c = minC; c <= maxC; c++) {
      const val = r === -1 ? (columns[c] ?? '') : (rows[r]?.[c] ?? '');
      rowVals.push(escapeTsvCell(val));
    }
    tsvLines.push(rowVals.join('\t'));
  }
  return tsvLines.join('\n');
}

/** Inserts an empty row above or below `visualRowIndex` (-1 for top row). */
export function insertRowAt(
  content: TableBlockContent,
  visualRowIndex: number,
  position: 'above' | 'below'
): TableBlockContent {
  const state = toUnifiedTable(content);
  const uIdx = visualRowIndex + 1;
  const insertIdx = clamp(position === 'above' ? uIdx : uIdx + 1, 0, state.rows.length);
  const colCount = content.columns.length;

  return fromUnifiedTable(content, {
    ...state,
    rows: insertItem(state.rows, insertIdx, Array<string>(colCount).fill('')),
    heights: state.heights ? insertItem(state.heights, insertIdx, DEFAULT_ROW_HEIGHT) : undefined,
    runs: state.runs
      ? insertItem(state.runs, insertIdx, Array<StyleRun[] | undefined>(colCount).fill(undefined))
      : undefined,
    bgs: state.bgs
      ? insertItem(state.bgs, insertIdx, Array<BgColorToken | undefined>(colCount).fill(undefined))
      : undefined,
  });
}

/** Duplicates the row at `rowIndex` (-1 for top row) immediately below it. */
export function duplicateRowAt(
  content: TableBlockContent,
  rowIndex: number
): TableBlockContent {
  const state = toUnifiedTable(content);
  const uIdx = rowIndex + 1;
  if (uIdx < 0 || uIdx >= state.rows.length) return content;

  return fromUnifiedTable(content, {
    ...state,
    rows: insertItem(state.rows, uIdx + 1, [...state.rows[uIdx]]),
    heights: state.heights ? insertItem(state.heights, uIdx + 1, state.heights[uIdx]) : undefined,
    runs: state.runs
      ? insertItem(state.runs, uIdx + 1, state.runs[uIdx].map(cloneRuns))
      : undefined,
    bgs: state.bgs ? insertItem(state.bgs, uIdx + 1, [...state.bgs[uIdx]]) : undefined,
  });
}

/** Clears all cell values and inline runs in `rowIndex` (-1 for top row), preserving cellBackgrounds. */
export function clearRowAt(
  content: TableBlockContent,
  rowIndex: number
): TableBlockContent {
  if (rowIndex < -1 || rowIndex >= content.rows.length) return content;
  return clearMatchingCells(content, (r) => r === rowIndex);
}

/**
 * Deletes `rowIndex` (-1 promotes `rows[0]` to `columns`).
 * Returns null if total rows would drop below 1.
 */
export function deleteRowAt(
  content: TableBlockContent,
  rowIndex: number
): TableBlockContent | null {
  const state = toUnifiedTable(content);
  if (state.rows.length <= 1) return null;

  const uIdx = rowIndex + 1;
  if (uIdx < 0 || uIdx >= state.rows.length) return content;

  return fromUnifiedTable(
    content,
    mapUnifiedRows(state, (items) => items.filter((_, idx) => idx !== uIdx))
  );
}

/** Reorders a row across the unified `-1..rows.length - 1` space, keeping `rowHeights` and formatting aligned. */
export function reorderRow(
  content: TableBlockContent,
  fromIndex: number,
  toIndex: number
): TableBlockContent {
  const state = toUnifiedTable(content);
  const fromU = fromIndex + 1;
  const toU = toIndex + 1;
  if (
    fromU === toU ||
    fromU < 0 ||
    fromU >= state.rows.length ||
    toU < 0 ||
    toU >= state.rows.length
  ) {
    return content;
  }

  return fromUnifiedTable(
    content,
    mapUnifiedRows(state, (items) => moveItem(items, fromU, toU))
  );
}

/** Inserts an empty column to the left or right of `colIndex`. */
export function insertColAt(
  content: TableBlockContent,
  colIndex: number,
  side: 'left' | 'right'
): TableBlockContent {
  const state = toUnifiedTable(content);
  const insertIdx = clamp(side === 'left' ? colIndex : colIndex + 1, 0, content.columns.length);

  return fromUnifiedTable(content, {
    ...state,
    rows: state.rows.map((row) => insertItem(row, insertIdx, '')),
    widths: state.widths ? insertItem(state.widths, insertIdx, DEFAULT_COLUMN_WIDTH) : undefined,
    runs: state.runs?.map((row) => insertItem(row, insertIdx, undefined)),
    bgs: state.bgs?.map((row) => insertItem(row, insertIdx, undefined)),
  });
}

/** Duplicates column `colIndex` immediately to its right. */
export function duplicateColAt(
  content: TableBlockContent,
  colIndex: number
): TableBlockContent {
  if (colIndex < 0 || colIndex >= content.columns.length) return content;
  const state = toUnifiedTable(content);

  return fromUnifiedTable(content, {
    ...state,
    rows: state.rows.map((row) => insertItem(row, colIndex + 1, row[colIndex] ?? '')),
    widths: state.widths
      ? insertItem(state.widths, colIndex + 1, state.widths[colIndex] ?? DEFAULT_COLUMN_WIDTH)
      : undefined,
    runs: state.runs?.map((row) => insertItem(row, colIndex + 1, cloneRuns(row[colIndex]))),
    bgs: state.bgs?.map((row) => insertItem(row, colIndex + 1, row[colIndex])),
  });
}

/** Clears all cells and inline runs (including top row) in column `colIndex`, preserving cellBackgrounds. */
export function clearColAt(
  content: TableBlockContent,
  colIndex: number
): TableBlockContent {
  if (colIndex < 0 || colIndex >= content.columns.length) return content;
  return clearMatchingCells(content, (_, c) => c === colIndex);
}

/** Deletes column `colIndex`, its width, and its formatting, or returns null if `columns.length <= 1`. */
export function deleteColAt(
  content: TableBlockContent,
  colIndex: number
): TableBlockContent | null {
  if (content.columns.length <= 1) return null;
  if (colIndex < 0 || colIndex >= content.columns.length) return content;

  const state = toUnifiedTable(content);
  return fromUnifiedTable(
    content,
    mapUnifiedCols(state, (row) => row.filter((_, ci) => ci !== colIndex))
  );
}

/**
 * Sorts rows by `colIndex`. Keeps row `-1` fixed when `hasHeaderRow !== false`,
 * and includes row `-1` in the sort when `hasHeaderRow === false`.
 */
export function sortCol(
  content: TableBlockContent,
  colIndex: number,
  direction: 'asc' | 'desc'
): TableBlockContent {
  if (colIndex < 0 || colIndex >= content.columns.length) return content;

  const state = toUnifiedTable(content);
  const compare = (rowA: string[], rowB: string[]): number => {
    const cmp = (rowA[colIndex] ?? '').localeCompare(rowB[colIndex] ?? '', undefined, {
      numeric: true,
      sensitivity: 'base',
    });
    return direction === 'asc' ? cmp : -cmp;
  };

  const startIdx = content.hasHeaderRow === false ? 0 : 1;
  const indices = Array.from(
    { length: state.rows.length - startIdx },
    (_, i) => startIdx + i
  );
  indices.sort((a, b) => compare(state.rows[a], state.rows[b]));

  const order = startIdx === 1 ? [0, ...indices] : indices;

  return fromUnifiedTable(
    content,
    mapUnifiedRows(state, (items) => order.map((idx) => items[idx]))
  );
}

/** Moves column `fromIndex` to `toIndex`, updating `columns`, every row, `columnWidths`, and formatting. */
export function reorderCol(
  content: TableBlockContent,
  fromIndex: number,
  toIndex: number
): TableBlockContent {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    fromIndex >= content.columns.length ||
    toIndex < 0 ||
    toIndex >= content.columns.length
  ) {
    return content;
  }

  const state = toUnifiedTable(content);
  return fromUnifiedTable(
    content,
    mapUnifiedCols(state, (row) => moveItem(row, fromIndex, toIndex))
  );
}

/** Clears all cell values and inline runs within `range`, preserving `cellBackgrounds`. */
export function clearRangeCells(
  content: TableBlockContent,
  range: CellRange
): TableBlockContent {
  const { minR, maxR, minC, maxC } = normalizeRange(range);
  return clearMatchingCells(
    content,
    (r, c) => r >= minR && r <= maxR && c >= minC && c <= maxC
  );
}

/** Applies a partial `InlineStyle` patch across `0..cellText.length` for every cell in `range`. */
export function applyStyleToTableRange(
  content: TableBlockContent,
  range: CellRange,
  patch: Partial<InlineStyle>
): TableBlockContent {
  const bounds = clampRangeToTable(content, range);
  if (!bounds) return content;

  const state = toUnifiedTable(content);
  const colCount = content.columns.length;
  const runsGrid: UnifiedRunRow[] =
    state.runs ??
    state.rows.map(() => Array<StyleRun[] | undefined>(colCount).fill(undefined));

  for (let r = bounds.minR; r <= bounds.maxR; r++) {
    const uIdx = r + 1;
    for (let c = bounds.minC; c <= bounds.maxC; c++) {
      const cellText = state.rows[uIdx][c] ?? '';
      const nextRuns = applyStyleToRange(
        runsGrid[uIdx][c],
        0,
        cellText.length,
        patch,
        cellText.length
      );
      runsGrid[uIdx][c] = nextRuns.length > 0 ? nextRuns : undefined;
    }
  }

  return fromUnifiedTable(content, { ...state, runs: runsGrid });
}

/** Sets `cellBackgrounds["row,col"] = bg`, or deletes keys when `bg === 'none'`, pruning empty objects. */
export function applyCellBackgroundToRange(
  content: TableBlockContent,
  range: CellRange,
  bg: BgColorToken
): TableBlockContent {
  const bounds = clampRangeToTable(content, range);
  if (!bounds) return content;
  if (bg === 'none' && !content.cellBackgrounds) return content;

  const nextBg: Record<string, BgColorToken> = { ...(content.cellBackgrounds ?? {}) };
  for (let r = bounds.minR; r <= bounds.maxR; r++) {
    for (let c = bounds.minC; c <= bounds.maxC; c++) {
      const key = `${r},${c}`;
      if (bg === 'none') {
        delete nextBg[key];
      } else {
        nextBg[key] = bg;
      }
    }
  }

  const updated: TableBlockContent = { ...content };
  applyOptionalField(
    updated,
    'cellBackgrounds',
    Object.keys(nextBg).length > 0 ? nextBg : undefined
  );
  return updated;
}

/** Clears both `StyleRun[]` (`columnRuns`/`cellRuns`) and `cellBackgrounds` for every cell in `range`. */
export function clearFormattingInTableRange(
  content: TableBlockContent,
  range: CellRange
): TableBlockContent {
  const bounds = clampRangeToTable(content, range);
  if (!bounds) return content;

  const state = toUnifiedTable(content);
  if (!state.runs && !state.bgs) return content;

  for (let r = bounds.minR; r <= bounds.maxR; r++) {
    const uIdx = r + 1;
    for (let c = bounds.minC; c <= bounds.maxC; c++) {
      if (state.runs) state.runs[uIdx][c] = undefined;
      if (state.bgs) state.bgs[uIdx][c] = undefined;
    }
  }

  return fromUnifiedTable(content, state);
}

/** Aggregates inline styles (across non-empty cells) and cell backgrounds (across all cells) in `range`. */
export function getActiveStyleInTableRange(
  content: TableBlockContent,
  range: CellRange
): TableRangeActiveStyleResult {
  const bounds = clampRangeToTable(content, range);
  if (!bounds) return { style: {}, mixed: {} };

  const cellStyles: Array<{
    style: InlineStyle;
    mixed: Partial<Record<keyof InlineStyle, boolean>>;
  }> = [];
  let firstBg: BgColorToken | undefined;
  let cellBgMixed = false;

  for (let r = bounds.minR; r <= bounds.maxR; r++) {
    for (let c = bounds.minC; c <= bounds.maxC; c++) {
      const bg = content.cellBackgrounds?.[`${r},${c}`] ?? 'none';
      if (firstBg === undefined) {
        firstBg = bg;
      } else if (bg !== firstBg) {
        cellBgMixed = true;
      }

      const cellText = r === -1 ? (content.columns[c] ?? '') : (content.rows[r]?.[c] ?? '');
      if (cellText.length === 0) continue;

      const cellRuns = r === -1 ? content.columnRuns?.[c] : content.cellRuns?.[r]?.[c];
      cellStyles.push(getActiveStyleAtRange(cellRuns, 0, cellText.length));
    }
  }

  const style: InlineStyle = {};
  const mixed: Partial<Record<keyof InlineStyle, boolean>> = {};

  if (cellStyles.length > 0) {
    for (const key of INLINE_STYLE_KEYS) {
      if (cellStyles.some((cs) => cs.mixed[key])) {
        mixed[key] = true;
        continue;
      }
      const firstVal = getEffectiveStyleValue(cellStyles[0].style, key);
      const disagrees = cellStyles.some(
        (cs) => getEffectiveStyleValue(cs.style, key) !== firstVal
      );
      if (disagrees) {
        mixed[key] = true;
      } else if (
        (key === 'bold' || key === 'italic' || key === 'underline') &&
        firstVal === true
      ) {
        style[key] = true;
      } else if (key === 'size' && firstVal !== 'md') {
        style.size = firstVal as InlineStyle['size'];
      } else if (key === 'color' && firstVal !== 'default') {
        style.color = firstVal as InlineStyle['color'];
      } else if (key === 'bg' && firstVal !== 'none') {
        style.bg = firstVal as InlineStyle['bg'];
      }
    }
  }

  const result: TableRangeActiveStyleResult = { style, mixed };
  if (cellBgMixed) {
    result.cellBgMixed = true;
  } else if (firstBg && firstBg !== 'none') {
    result.cellBg = firstBg;
  }
  return result;
}

/** Clamps and prunes `columnRuns`, `cellRuns`, and out-of-bounds `cellBackgrounds` to current grid dimensions. */
export function trimTableFormatting(content: TableBlockContent): TableBlockContent {
  if (!content.columnRuns && !content.cellRuns && !content.cellBackgrounds) {
    return { ...content };
  }

  const state = toUnifiedTable(content);
  if (state.runs) {
    state.runs = state.runs.map((row, uIdx) =>
      row.map((cellRuns, c) => {
        const len = (state.rows[uIdx]?.[c] ?? '').length;
        const normalized = normalizeRuns(cellRuns, len);
        return normalized.length > 0 ? normalized : undefined;
      })
    );
  }

  return fromUnifiedTable(content, state);
}
