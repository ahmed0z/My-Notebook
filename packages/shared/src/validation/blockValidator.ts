import { BlockType } from '../types/block.js';
import { BG_COLOR_OPTIONS, TEXT_COLOR_OPTIONS } from '../formatting/colors.js';
import { isValidIsoDate } from '../utils/dailyDate.js';

export const MAX_BLOCK_DEPTH = 10;
export const MIN_COLUMNS_LEFT_RATIO = 0.2;
export const MAX_COLUMNS_LEFT_RATIO = 0.8;

const VALID_TEXT_SIZES = new Set<string>(['sm', 'md', 'lg']);
const VALID_TEXT_COLORS = new Set<string>(TEXT_COLOR_OPTIONS.map((o) => o.token));
const VALID_BG_COLORS = new Set<string>(BG_COLOR_OPTIONS.map((o) => o.token));
const CELL_COORD_KEY_RE = /^(-1|0|[1-9]\d*),(0|[1-9]\d*)$/;

export function validateRuns(
  runs: unknown,
  textLength: number,
  fieldName = 'runs'
): { valid: boolean; error?: string } {
  if (!Array.isArray(runs)) {
    return { valid: false, error: `${fieldName} must be an array` };
  }

  for (const run of runs) {
    if (!run || typeof run !== 'object' || Array.isArray(run)) {
      return { valid: false, error: `Each item in ${fieldName} must be a non-null object` };
    }
    const r = run as Record<string, unknown>;
    if (typeof r.start !== 'number' || !Number.isInteger(r.start) || r.start < 0) {
      return { valid: false, error: `${fieldName} entry start must be a non-negative integer` };
    }
    if (typeof r.end !== 'number' || !Number.isInteger(r.end) || r.end <= r.start || r.end > textLength) {
      return {
        valid: false,
        error: `${fieldName} entry end must be an integer with start < end <= ${textLength}`,
      };
    }
    for (const flag of ['bold', 'italic', 'underline'] as const) {
      if (r[flag] !== undefined && typeof r[flag] !== 'boolean') {
        return { valid: false, error: `${fieldName} entry ${flag} must be a boolean` };
      }
    }
    if (r.size !== undefined && (typeof r.size !== 'string' || !VALID_TEXT_SIZES.has(r.size))) {
      return { valid: false, error: `${fieldName} entry has invalid size token` };
    }
    if (r.color !== undefined && (typeof r.color !== 'string' || !VALID_TEXT_COLORS.has(r.color))) {
      return { valid: false, error: `${fieldName} entry has invalid color token` };
    }
    if (r.bg !== undefined && (typeof r.bg !== 'string' || !VALID_BG_COLORS.has(r.bg))) {
      return { valid: false, error: `${fieldName} entry has invalid bg token` };
    }
  }

  return { valid: true };
}

export function validateCellBackgrounds(
  cellBackgrounds: unknown,
  rowCount: number,
  colCount: number
): { valid: boolean; error?: string } {
  if (!cellBackgrounds || typeof cellBackgrounds !== 'object' || Array.isArray(cellBackgrounds)) {
    return { valid: false, error: 'Table cellBackgrounds must be a non-null object' };
  }

  for (const [key, value] of Object.entries(cellBackgrounds as Record<string, unknown>)) {
    const match = CELL_COORD_KEY_RE.exec(key);
    if (!match) {
      return { valid: false, error: `Invalid cellBackgrounds key format: ${key}` };
    }
    const row = Number(match[1]);
    const col = Number(match[2]);
    if (row < -1 || row >= rowCount || col < 0 || col >= colCount) {
      return { valid: false, error: `cellBackgrounds key out of bounds: ${key}` };
    }
    if (typeof value !== 'string' || !VALID_BG_COLORS.has(value)) {
      return { valid: false, error: `Invalid cellBackgrounds bg token for ${key}` };
    }
  }

  return { valid: true };
}

/**
 * Validates the content payload of a `task_table` block.
 */
export function validateTaskTableBlock(
  c: Record<string, unknown>
): { valid: boolean; error?: string } {
  if (!Array.isArray(c.columns) || c.columns.length === 0) {
    return { valid: false, error: 'Task table block requires a non-empty columns array' };
  }
  for (const col of c.columns) {
    if (typeof col !== 'string') {
      return { valid: false, error: 'Task table columns must be strings' };
    }
  }
  if (!Array.isArray(c.rows)) {
    return { valid: false, error: 'Task table block requires rows array' };
  }
  const expectedColCount = c.columns.length;
  for (let ri = 0; ri < c.rows.length; ri++) {
    const row = c.rows[ri];
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      return { valid: false, error: 'Each task table row must be a non-null object' };
    }
    const r = row as Record<string, unknown>;
    if (typeof r.id !== 'string' || r.id.trim().length === 0) {
      return { valid: false, error: 'Task table row id must be a non-empty string' };
    }
    if (typeof r.checked !== 'boolean') {
      return { valid: false, error: 'Task table row checked must be a boolean' };
    }
    if (!Array.isArray(r.cells)) {
      return { valid: false, error: 'Task table row cells must be an array' };
    }
    if (r.cells.length !== expectedColCount) {
      return {
        valid: false,
        error: `Task table row cells length (${r.cells.length}) does not match columns length (${expectedColCount})`,
      };
    }
    for (const cell of r.cells) {
      if (typeof cell !== 'string') {
        return { valid: false, error: 'Task table cell values must be strings' };
      }
    }
    if (typeof r.dueDate !== 'string' || !isValidIsoDate(r.dueDate)) {
      return { valid: false, error: 'Task table row dueDate must be a valid YYYY-MM-DD date' };
    }
    if (r.cellRuns !== undefined) {
      if (!Array.isArray(r.cellRuns)) {
        return { valid: false, error: 'Task table row cellRuns must be an array' };
      }
      if (r.cellRuns.length !== expectedColCount) {
        return {
          valid: false,
          error: `Task table row cellRuns length (${r.cellRuns.length}) does not match columns length (${expectedColCount})`,
        };
      }
      for (let ci = 0; ci < expectedColCount; ci++) {
        const entry = r.cellRuns[ci];
        if (entry === null || entry === undefined) {
          continue;
        }
        const cellRunsRes = validateRuns(
          entry,
          (r.cells[ci] as string).length,
          `Task table row[${ri}].cellRuns[${ci}]`
        );
        if (!cellRunsRes.valid) {
          return cellRunsRes;
        }
      }
    }
  }
  if (c.columnWidths !== undefined) {
    if (!Array.isArray(c.columnWidths)) {
      return { valid: false, error: 'Task table columnWidths must be an array' };
    }
    for (const w of c.columnWidths) {
      if (typeof w !== 'number' || !Number.isFinite(w) || w <= 0) {
        return { valid: false, error: 'Task table column widths must be positive numbers' };
      }
    }
  }
  for (const flag of ['hasHeaderRow', 'fitToWidth'] as const) {
    if (c[flag] !== undefined && typeof c[flag] !== 'boolean') {
      return { valid: false, error: `Task table ${flag} must be a boolean` };
    }
  }
  if (c.columnRuns !== undefined) {
    if (!Array.isArray(c.columnRuns)) {
      return { valid: false, error: 'Task table columnRuns must be an array' };
    }
    if (c.columnRuns.length !== expectedColCount) {
      return {
        valid: false,
        error: `Task table columnRuns length (${c.columnRuns.length}) does not match columns length (${expectedColCount})`,
      };
    }
    for (let ci = 0; ci < expectedColCount; ci++) {
      const entry = c.columnRuns[ci];
      if (entry === null || entry === undefined) {
        continue;
      }
      const runsRes = validateRuns(
        entry,
        (c.columns[ci] as string).length,
        `Task table columnRuns[${ci}]`
      );
      if (!runsRes.valid) {
        return runsRes;
      }
    }
  }
  if (c.cellBackgrounds !== undefined) {
    const bgRes = validateCellBackgrounds(c.cellBackgrounds, c.rows.length, expectedColCount);
    if (!bgRes.valid) {
      return bgRes;
    }
  }
  return { valid: true };
}

function validateNestedBlockList(
  items: unknown,
  fieldName: string,
  depth: number
): { valid: boolean; error?: string } {
  if (!Array.isArray(items)) {
    return { valid: false, error: `${fieldName} must be an array` };
  }

  for (const child of items) {
    if (!child || typeof child !== 'object' || Array.isArray(child)) {
      return { valid: false, error: `Each item in ${fieldName} must be a non-null object` };
    }
    const childObj = child as Record<string, unknown>;
    if (typeof childObj.id !== 'string') {
      return { valid: false, error: `Each item in ${fieldName} requires id as string` };
    }
    if (typeof childObj.type !== 'string') {
      return { valid: false, error: `Each item in ${fieldName} requires type as string` };
    }
    if (childObj.type === 'columns') {
      return { valid: false, error: 'Columns blocks cannot be nested inside another block' };
    }
    const childRes = validateBlockContent(childObj.type as BlockType, childObj.content, depth + 1);
    if (!childRes.valid) {
      return childRes;
    }
  }

  return { valid: true };
}

export function validateBlockContent(
  type: BlockType,
  content: unknown,
  depth = 0
): { valid: boolean; error?: string } {
  if (depth > MAX_BLOCK_DEPTH) {
    return { valid: false, error: `Maximum block nesting depth (${MAX_BLOCK_DEPTH}) exceeded` };
  }

  if (!content || typeof content !== 'object' || Array.isArray(content)) {
    return { valid: false, error: 'Content must be a non-null object' };
  }

  const c = content as Record<string, unknown>;

  if (type === 'text') {
    if (typeof c.text !== 'string') {
      return { valid: false, error: 'Text block requires text property as string' };
    }
    const validLevels = ['paragraph', 'h1', 'h2', 'h3'];
    if (!validLevels.includes(c.level as string)) {
      return { valid: false, error: `Text block level must be one of: ${validLevels.join(', ')}` };
    }
    if (c.runs !== undefined) {
      const runsRes = validateRuns(c.runs, c.text.length, 'Text runs');
      if (!runsRes.valid) {
        return runsRes;
      }
    }
    return { valid: true };
  }

  if (type === 'checklist') {
    if (!Array.isArray(c.items)) {
      return { valid: false, error: 'Checklist block requires items array' };
    }
    for (const item of c.items) {
      if (!item || typeof item !== 'object') {
        return { valid: false, error: 'Checklist item must be an object' };
      }
      if (typeof item.id !== 'string' || typeof item.text !== 'string' || typeof item.checked !== 'boolean') {
        return { valid: false, error: 'Checklist item must contain id (string), text (string), and checked (boolean)' };
      }
      if (item.runs !== undefined) {
        const runsRes = validateRuns(item.runs, item.text.length, 'Checklist item runs');
        if (!runsRes.valid) {
          return runsRes;
        }
      }
    }
    return { valid: true };
  }

  if (type === 'table') {
    if (!Array.isArray(c.columns)) {
      return { valid: false, error: 'Table block requires columns array' };
    }
    for (const col of c.columns) {
      if (typeof col !== 'string') {
        return { valid: false, error: 'Table columns must be strings' };
      }
    }
    if (!Array.isArray(c.rows)) {
      return { valid: false, error: 'Table block requires rows array' };
    }
    const expectedColCount = c.columns.length;
    for (const row of c.rows) {
      if (!Array.isArray(row)) {
        return { valid: false, error: 'Each table row must be an array' };
      }
      if (row.length !== expectedColCount) {
        return { valid: false, error: `Table row column count (${row.length}) does not match columns length (${expectedColCount})` };
      }
      for (const cell of row) {
        if (typeof cell !== 'string') {
          return { valid: false, error: 'Table cell values must be strings' };
        }
      }
    }
    if (c.columnWidths !== undefined) {
      if (!Array.isArray(c.columnWidths)) {
        return { valid: false, error: 'Table columnWidths must be an array' };
      }
      for (const w of c.columnWidths) {
        if (typeof w !== 'number' || isNaN(w) || w <= 0) {
          return { valid: false, error: 'Table column widths must be positive numbers' };
        }
      }
    }
    if (c.rowHeights !== undefined) {
      if (!Array.isArray(c.rowHeights)) {
        return { valid: false, error: 'Table rowHeights must be an array' };
      }
      for (const h of c.rowHeights) {
        if (typeof h !== 'number' || isNaN(h) || h <= 0) {
          return { valid: false, error: 'Table row heights must be positive numbers' };
        }
      }
    }
    for (const flag of ['hasHeaderRow', 'hasHeaderColumn', 'fitToWidth'] as const) {
      if (c[flag] !== undefined && typeof c[flag] !== 'boolean') {
        return { valid: false, error: `Table ${flag} must be a boolean` };
      }
    }
    if (c.columnRuns !== undefined) {
      if (!Array.isArray(c.columnRuns)) {
        return { valid: false, error: 'Table columnRuns must be an array' };
      }
      if (c.columnRuns.length !== expectedColCount) {
        return {
          valid: false,
          error: `Table columnRuns length (${c.columnRuns.length}) does not match columns length (${expectedColCount})`,
        };
      }
      for (let ci = 0; ci < expectedColCount; ci++) {
        const entry = c.columnRuns[ci];
        if (entry === null || entry === undefined) {
          continue;
        }
        const colRunsRes = validateRuns(entry, (c.columns[ci] as string).length, `Table columnRuns[${ci}]`);
        if (!colRunsRes.valid) {
          return colRunsRes;
        }
      }
    }
    if (c.cellRuns !== undefined) {
      if (!Array.isArray(c.cellRuns)) {
        return { valid: false, error: 'Table cellRuns must be an array' };
      }
      if (c.cellRuns.length !== c.rows.length) {
        return {
          valid: false,
          error: `Table cellRuns row count (${c.cellRuns.length}) does not match rows length (${c.rows.length})`,
        };
      }
      for (let ri = 0; ri < c.rows.length; ri++) {
        const rowEntry = c.cellRuns[ri];
        if (rowEntry === null || rowEntry === undefined) {
          continue;
        }
        if (!Array.isArray(rowEntry)) {
          return { valid: false, error: `Table cellRuns[${ri}] must be an array or null` };
        }
        if (rowEntry.length !== expectedColCount) {
          return {
            valid: false,
            error: `Table cellRuns[${ri}] length (${rowEntry.length}) does not match columns length (${expectedColCount})`,
          };
        }
        const dataRow = c.rows[ri] as string[];
        for (let ci = 0; ci < expectedColCount; ci++) {
          const cellEntry = rowEntry[ci];
          if (cellEntry === null || cellEntry === undefined) {
            continue;
          }
          const cellRunsRes = validateRuns(cellEntry, dataRow[ci].length, `Table cellRuns[${ri}][${ci}]`);
          if (!cellRunsRes.valid) {
            return cellRunsRes;
          }
        }
      }
    }
    if (c.cellBackgrounds !== undefined) {
      const bgRes = validateCellBackgrounds(c.cellBackgrounds, c.rows.length, expectedColCount);
      if (!bgRes.valid) {
        return bgRes;
      }
    }
    return { valid: true };
  }

  if (type === 'task_table') {
    return validateTaskTableBlock(c);
  }

  if (type === 'image') {
    if (typeof c.url !== 'string') {
      return { valid: false, error: 'Image block requires a url string' };
    }
    if (c.caption !== undefined && typeof c.caption !== 'string') {
      return { valid: false, error: 'Image caption must be a string if provided' };
    }
    if (c.width !== undefined && (typeof c.width !== 'number' || isNaN(c.width) || c.width <= 0)) {
      return { valid: false, error: 'Image width must be a positive number if provided' };
    }
    if (c.height !== undefined && (typeof c.height !== 'number' || isNaN(c.height) || c.height <= 0)) {
      return { valid: false, error: 'Image height must be a positive number if provided' };
    }
    return { valid: true };
  }

  if (type === 'toggle') {
    if (typeof c.title !== 'string') {
      return { valid: false, error: 'Toggle block requires title property as string' };
    }
    if (typeof c.isOpen !== 'boolean') {
      return { valid: false, error: 'Toggle block requires isOpen property as boolean' };
    }
    return validateNestedBlockList(c.children, 'Toggle children', depth);
  }

  if (type === 'columns') {
    if (depth > 0) {
      return { valid: false, error: 'Columns blocks cannot be nested inside another block' };
    }
    if (
      typeof c.leftRatio !== 'number' ||
      !Number.isFinite(c.leftRatio) ||
      c.leftRatio < MIN_COLUMNS_LEFT_RATIO ||
      c.leftRatio > MAX_COLUMNS_LEFT_RATIO
    ) {
      return {
        valid: false,
        error: `Columns block leftRatio must be a number between ${MIN_COLUMNS_LEFT_RATIO} and ${MAX_COLUMNS_LEFT_RATIO}`,
      };
    }
    const leftRes = validateNestedBlockList(c.left, 'Columns left', depth);
    if (!leftRes.valid) {
      return leftRes;
    }
    return validateNestedBlockList(c.right, 'Columns right', depth);
  }

  return { valid: false, error: `Unknown block type: ${type}` };
}
