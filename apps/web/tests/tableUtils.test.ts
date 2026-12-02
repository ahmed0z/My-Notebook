import { describe, it, expect } from 'vitest';
import { TableBlockContent, StyleRun } from '@notebook/shared';
import {
  CellCoord,
  CellRange,
  NormalizedRange,
  normalizeRange,
  isCellInRange,
  computeSelectionBoxShadow,
  escapeTsvCell,
  serializeRangeToTsv,
  insertRowAt,
  duplicateRowAt,
  clearRowAt,
  deleteRowAt,
  reorderRow,
  insertColAt,
  duplicateColAt,
  clearColAt,
  deleteColAt,
  sortCol,
  reorderCol,
  clearRangeCells,
  applyStyleToTableRange,
  applyCellBackgroundToRange,
  clearFormattingInTableRange,
  getActiveStyleInTableRange,
  trimTableFormatting,
} from '../src/components/editor/blocks/tableUtils';

const makeSampleTable = (overrides: Partial<TableBlockContent> = {}): TableBlockContent => ({
  columns: ['Name', 'Age', 'Role'],
  rows: [
    ['Alice', '30', 'Eng'],
    ['Bob', '25', 'PM'],
    ['Cara', '35', 'Design'],
  ],
  ...overrides,
});

describe('tableUtils', () => {
  describe('selection geometry', () => {
    it('normalizeRange orders reversed start/end coordinates', () => {
      const start: CellCoord = { row: 2, col: 2 };
      const end: CellCoord = { row: -1, col: 0 };
      const range: CellRange = { start, end };
      const expected: NormalizedRange = {
        minR: -1,
        maxR: 2,
        minC: 0,
        maxC: 2,
      };
      expect(normalizeRange(range)).toEqual(expected);
    });

    it('isCellInRange handles null and inclusive boundaries', () => {
      expect(isCellInRange(0, 0, null)).toBe(false);

      const range: CellRange = {
        start: { row: 1, col: 2 },
        end: { row: -1, col: 1 },
      };
      expect(isCellInRange(-1, 1, range)).toBe(true);
      expect(isCellInRange(0, 2, range)).toBe(true);
      expect(isCellInRange(1, 2, range)).toBe(true);
      expect(isCellInRange(0, 0, range)).toBe(false);
      expect(isCellInRange(2, 1, range)).toBe(false);
    });

    it('computeSelectionBoxShadow draws inset 2px #2383E2 only on outer edges of a 2x2 selection', () => {
      const range: CellRange = {
        start: { row: 0, col: 1 },
        end: { row: 1, col: 2 },
      };

      expect(computeSelectionBoxShadow(0, 0, range)).toBeUndefined();
      expect(computeSelectionBoxShadow(0, 1, null)).toBeUndefined();

      // Top-left of 2x2: top + left
      expect(computeSelectionBoxShadow(0, 1, range)).toBe(
        'inset 0 2px 0 0 #2383E2, inset 2px 0 0 0 #2383E2'
      );
      // Top-right of 2x2: top + right
      expect(computeSelectionBoxShadow(0, 2, range)).toBe(
        'inset 0 2px 0 0 #2383E2, inset -2px 0 0 0 #2383E2'
      );
      // Bottom-left of 2x2: bottom + left
      expect(computeSelectionBoxShadow(1, 1, range)).toBe(
        'inset 0 -2px 0 0 #2383E2, inset 2px 0 0 0 #2383E2'
      );
      // Bottom-right of 2x2: bottom + right
      expect(computeSelectionBoxShadow(1, 2, range)).toBe(
        'inset 0 -2px 0 0 #2383E2, inset -2px 0 0 0 #2383E2'
      );
    });

    it('computeSelectionBoxShadow returns all 4 edges for 1x1 cell and undefined for interior cell of 3x3', () => {
      const single: CellRange = { start: { row: -1, col: 0 }, end: { row: -1, col: 0 } };
      expect(computeSelectionBoxShadow(-1, 0, single)).toBe(
        'inset 0 2px 0 0 #2383E2, inset 0 -2px 0 0 #2383E2, inset 2px 0 0 0 #2383E2, inset -2px 0 0 0 #2383E2'
      );

      const threeByThree: CellRange = { start: { row: -1, col: 0 }, end: { row: 1, col: 2 } };
      expect(computeSelectionBoxShadow(0, 1, threeByThree)).toBeUndefined();
    });
  });

  describe('TSV serialization', () => {
    it('escapeTsvCell quotes tabs, newlines, and double quotes per RFC 4180', () => {
      expect(escapeTsvCell('plain')).toBe('plain');
      expect(escapeTsvCell('a\tb')).toBe('"a\tb"');
      expect(escapeTsvCell('line1\nline2')).toBe('"line1\nline2"');
      expect(escapeTsvCell('say "hi"')).toBe('"say ""hi"""');
    });

    it('serializeRangeToTsv serializes ranges spanning row -1 and body rows', () => {
      const columns = ['Col\t1', 'Col 2', 'Col 3'];
      const rows = [
        ['A', 'B\n2', 'C'],
        ['D', 'E"F', 'G'],
      ];
      const range: CellRange = {
        start: { row: 0, col: 1 },
        end: { row: -1, col: 0 },
      };

      expect(serializeRangeToTsv(columns, rows, range)).toBe(
        '"Col\t1"\tCol 2\nA\t"B\n2"'
      );
    });
  });

  describe('row operations', () => {
    it('insertRowAt inserts above/below row -1 and body rows with empty strings and aligned rowHeights', () => {
      const table = makeSampleTable({ rowHeights: [40, 50, 60] });

      // Above row -1: new empty row becomes columns, old columns moves to rows[0] with height 32
      const aboveHeader = insertRowAt(table, -1, 'above');
      expect(aboveHeader.columns).toEqual(['', '', '']);
      expect(aboveHeader.rows).toEqual([
        ['Name', 'Age', 'Role'],
        ['Alice', '30', 'Eng'],
        ['Bob', '25', 'PM'],
        ['Cara', '35', 'Design'],
      ]);
      expect(aboveHeader.rowHeights).toEqual([32, 40, 50, 60]);

      // Below row -1: inserts empty row at rows[0] with height 32
      const belowHeader = insertRowAt(table, -1, 'below');
      expect(belowHeader.columns).toEqual(['Name', 'Age', 'Role']);
      expect(belowHeader.rows).toEqual([
        ['', '', ''],
        ['Alice', '30', 'Eng'],
        ['Bob', '25', 'PM'],
        ['Cara', '35', 'Design'],
      ]);
      expect(belowHeader.rowHeights).toEqual([32, 40, 50, 60]);

      // Above body row 1
      const aboveBody = insertRowAt(table, 1, 'above');
      expect(aboveBody.rows).toEqual([
        ['Alice', '30', 'Eng'],
        ['', '', ''],
        ['Bob', '25', 'PM'],
        ['Cara', '35', 'Design'],
      ]);
      expect(aboveBody.rowHeights).toEqual([40, 32, 50, 60]);

      // Below body row 1 without rowHeights
      const noHeights = makeSampleTable();
      const belowBody = insertRowAt(noHeights, 1, 'below');
      expect(belowBody.rows).toEqual([
        ['Alice', '30', 'Eng'],
        ['Bob', '25', 'PM'],
        ['', '', ''],
        ['Cara', '35', 'Design'],
      ]);
      expect(belowBody.rowHeights).toBeUndefined();
    });

    it('duplicateRowAt duplicates row -1 or body rows and keeps rowHeights aligned', () => {
      const table = makeSampleTable({ rowHeights: [40, 50, 60] });

      const dupHeader = duplicateRowAt(table, -1);
      expect(dupHeader.columns).toEqual(['Name', 'Age', 'Role']);
      expect(dupHeader.rows[0]).toEqual(['Name', 'Age', 'Role']);
      expect(dupHeader.rows).toHaveLength(4);
      expect(dupHeader.rowHeights).toEqual([32, 40, 50, 60]);

      const dupBody = duplicateRowAt(table, 1);
      expect(dupBody.rows).toEqual([
        ['Alice', '30', 'Eng'],
        ['Bob', '25', 'PM'],
        ['Bob', '25', 'PM'],
        ['Cara', '35', 'Design'],
      ]);
      expect(dupBody.rowHeights).toEqual([40, 50, 50, 60]);
    });

    it('clearRowAt clears row -1 or a body row without changing structure', () => {
      const table = makeSampleTable({ rowHeights: [40, 50, 60] });

      const clearedHeader = clearRowAt(table, -1);
      expect(clearedHeader.columns).toEqual(['', '', '']);
      expect(clearedHeader.rows).toEqual(table.rows);

      const clearedBody = clearRowAt(table, 1);
      expect(clearedBody.columns).toEqual(table.columns);
      expect(clearedBody.rows[1]).toEqual(['', '', '']);
      expect(clearedBody.rowHeights).toEqual([40, 50, 60]);
    });

    it('deleteRowAt promotes rows[0] when deleting row -1 and returns null on a 1-row table', () => {
      const table = makeSampleTable({ rowHeights: [40, 50, 60] });

      const deletedHeader = deleteRowAt(table, -1);
      expect(deletedHeader).not.toBeNull();
      expect(deletedHeader?.columns).toEqual(['Alice', '30', 'Eng']);
      expect(deletedHeader?.rows).toEqual([
        ['Bob', '25', 'PM'],
        ['Cara', '35', 'Design'],
      ]);
      expect(deletedHeader?.rowHeights).toEqual([50, 60]);

      const deletedBody = deleteRowAt(table, 1);
      expect(deletedBody?.columns).toEqual(['Name', 'Age', 'Role']);
      expect(deletedBody?.rows).toEqual([
        ['Alice', '30', 'Eng'],
        ['Cara', '35', 'Design'],
      ]);
      expect(deletedBody?.rowHeights).toEqual([40, 60]);

      const singleRowTable: TableBlockContent = {
        columns: ['Only', 'Row'],
        rows: [],
      };
      expect(deleteRowAt(singleRowTable, -1)).toBeNull();

      const twoRowTable: TableBlockContent = {
        columns: ['Top', 'Row'],
        rows: [['Body', 'Row']],
        rowHeights: [42],
      };
      const reduced = deleteRowAt(twoRowTable, -1);
      expect(reduced?.columns).toEqual(['Body', 'Row']);
      expect(reduced?.rows).toEqual([]);
      expect(reduced?.rowHeights).toEqual([]);
    });

    it('reorderRow moves across unified -1..rows.length-1 space and syncs rowHeights', () => {
      const table = makeSampleTable({ rowHeights: [40, 50, 60] });

      // Move row -1 ('Name') down to index 1
      const movedHeaderDown = reorderRow(table, -1, 1);
      expect(movedHeaderDown.columns).toEqual(['Alice', '30', 'Eng']);
      expect(movedHeaderDown.rows).toEqual([
        ['Bob', '25', 'PM'],
        ['Name', 'Age', 'Role'],
        ['Cara', '35', 'Design'],
      ]);
      expect(movedHeaderDown.rowHeights).toEqual([50, 32, 60]);

      // Move body row 2 ('Cara') up to row -1
      const movedBodyToTop = reorderRow(table, 2, -1);
      expect(movedBodyToTop.columns).toEqual(['Cara', '35', 'Design']);
      expect(movedBodyToTop.rows).toEqual([
        ['Name', 'Age', 'Role'],
        ['Alice', '30', 'Eng'],
        ['Bob', '25', 'PM'],
      ]);
      expect(movedBodyToTop.rowHeights).toEqual([32, 40, 50]);
    });
  });

  describe('column operations', () => {
    it('insertColAt inserts empty cells left/right and 150 width when columnWidths is defined', () => {
      const table = makeSampleTable({ columnWidths: [120, 180, 200] });

      const left = insertColAt(table, 1, 'left');
      expect(left.columns).toEqual(['Name', '', 'Age', 'Role']);
      expect(left.rows[0]).toEqual(['Alice', '', '30', 'Eng']);
      expect(left.columnWidths).toEqual([120, 150, 180, 200]);

      const right = insertColAt(table, 2, 'right');
      expect(right.columns).toEqual(['Name', 'Age', 'Role', '']);
      expect(right.rows[1]).toEqual(['Bob', '25', 'PM', '']);
      expect(right.columnWidths).toEqual([120, 180, 200, 150]);

      const noWidths = makeSampleTable();
      expect(insertColAt(noWidths, 0, 'left').columnWidths).toBeUndefined();
    });

    it('duplicateColAt duplicates header, cells, and columnWidth', () => {
      const table = makeSampleTable({ columnWidths: [120, 180, 200] });
      const dup = duplicateColAt(table, 1);
      expect(dup.columns).toEqual(['Name', 'Age', 'Age', 'Role']);
      expect(dup.rows).toEqual([
        ['Alice', '30', '30', 'Eng'],
        ['Bob', '25', '25', 'PM'],
        ['Cara', '35', '35', 'Design'],
      ]);
      expect(dup.columnWidths).toEqual([120, 180, 180, 200]);
    });

    it('clearColAt empties column header and body cells while keeping widths', () => {
      const table = makeSampleTable({ columnWidths: [120, 180, 200] });
      const cleared = clearColAt(table, 1);
      expect(cleared.columns).toEqual(['Name', '', 'Role']);
      expect(cleared.rows).toEqual([
        ['Alice', '', 'Eng'],
        ['Bob', '', 'PM'],
        ['Cara', '', 'Design'],
      ]);
      expect(cleared.columnWidths).toEqual([120, 180, 200]);
    });

    it('deleteColAt removes column and width, and returns null for 1-column tables', () => {
      const table = makeSampleTable({ columnWidths: [120, 180, 200] });
      const deleted = deleteColAt(table, 1);
      expect(deleted).not.toBeNull();
      expect(deleted?.columns).toEqual(['Name', 'Role']);
      expect(deleted?.rows).toEqual([
        ['Alice', 'Eng'],
        ['Bob', 'PM'],
        ['Cara', 'Design'],
      ]);
      expect(deleted?.columnWidths).toEqual([120, 200]);

      const singleCol: TableBlockContent = {
        columns: ['Only'],
        rows: [['A']],
      };
      expect(deleteColAt(singleCol, 0)).toBeNull();
    });

    it('reorderCol updates columns, every row, and columnWidths', () => {
      const table = makeSampleTable({ columnWidths: [120, 180, 200] });
      const moved = reorderCol(table, 2, 0);
      expect(moved.columns).toEqual(['Role', 'Name', 'Age']);
      expect(moved.rows).toEqual([
        ['Eng', 'Alice', '30'],
        ['PM', 'Bob', '25'],
        ['Design', 'Cara', '35'],
      ]);
      expect(moved.columnWidths).toEqual([200, 120, 180]);
    });
  });

  describe('sortCol', () => {
    it('sorts ascending/descending with header fixed when hasHeaderRow is true or undefined and aligns rowHeights', () => {
      const table: TableBlockContent = {
        columns: ['Item', 'Count'],
        rows: [
          ['Banana', '10'],
          ['Apple', '2'],
          ['Cherry', '30'],
        ],
        rowHeights: [40, 50, 60],
        hasHeaderRow: true,
      };

      const asc = sortCol(table, 1, 'asc');
      expect(asc.columns).toEqual(['Item', 'Count']);
      expect(asc.rows).toEqual([
        ['Apple', '2'],
        ['Banana', '10'],
        ['Cherry', '30'],
      ]);
      expect(asc.rowHeights).toEqual([50, 40, 60]);

      const desc = sortCol({ ...table, hasHeaderRow: undefined }, 1, 'desc');
      expect(desc.columns).toEqual(['Item', 'Count']);
      expect(desc.rows).toEqual([
        ['Cherry', '30'],
        ['Banana', '10'],
        ['Apple', '2'],
      ]);
      expect(desc.rowHeights).toEqual([60, 40, 50]);
    });

    it('includes row -1 in sort when hasHeaderRow is false and keeps rowHeights aligned', () => {
      const table: TableBlockContent = {
        columns: ['Zebra', '100'],
        rows: [
          ['Apple', '2'],
          ['Mango', '50'],
        ],
        rowHeights: [44, 55],
        hasHeaderRow: false,
      };

      const asc = sortCol(table, 0, 'asc');
      expect(asc.columns).toEqual(['Apple', '2']);
      expect(asc.rows).toEqual([
        ['Mango', '50'],
        ['Zebra', '100'],
      ]);
      expect(asc.rowHeights).toEqual([55, 32]);

      const desc = sortCol(table, 1, 'desc');
      expect(desc.columns).toEqual(['Zebra', '100']);
      expect(desc.rows).toEqual([
        ['Mango', '50'],
        ['Apple', '2'],
      ]);
      expect(desc.rowHeights).toEqual([55, 44]);
    });
  });

  describe('clearRangeCells', () => {
    it('clears cells spanning row -1 and body rows without mutating original content', () => {
      const table = makeSampleTable();
      const range: CellRange = {
        start: { row: -1, col: 1 },
        end: { row: 1, col: 2 },
      };

      const cleared = clearRangeCells(table, range);
      expect(cleared.columns).toEqual(['Name', '', '']);
      expect(cleared.rows).toEqual([
        ['Alice', '', ''],
        ['Bob', '', ''],
        ['Cara', '35', 'Design'],
      ]);
      // Original unchanged
      expect(table.columns).toEqual(['Name', 'Age', 'Role']);
      expect(table.rows[0]).toEqual(['Alice', '30', 'Eng']);
    });
  });

  describe('structural formatting sync (columnRuns, cellRuns, cellBackgrounds)', () => {
    const boldRun = (end: number): StyleRun[] => [{ start: 0, end, bold: true }];
    const italicRun = (end: number): StyleRun[] => [{ start: 0, end, italic: true }];

    const makeFormattedTable = (): TableBlockContent =>
      makeSampleTable({
        columnRuns: [boldRun(4), undefined, italicRun(4)],
        cellRuns: [
          [italicRun(5), undefined, boldRun(3)],
          [undefined, boldRun(2), undefined],
          [boldRun(4), italicRun(2), undefined],
        ],
        cellBackgrounds: {
          '-1,0': 'blue',
          '0,2': 'green',
          '1,1': 'yellow',
          '2,0': 'red',
        },
      });

    it('insertRowAt shifts columnRuns, cellRuns, and cellBackgrounds cleanly', () => {
      const table = makeFormattedTable();

      // Above row -1 moves old header into body row 0
      const aboveHeader = insertRowAt(table, -1, 'above');
      expect(aboveHeader.columnRuns).toBeUndefined();
      expect(aboveHeader.cellRuns).toEqual([
        [boldRun(4), undefined, italicRun(4)],
        [italicRun(5), undefined, boldRun(3)],
        [undefined, boldRun(2), undefined],
        [boldRun(4), italicRun(2), undefined],
      ]);
      expect(aboveHeader.cellBackgrounds).toEqual({
        '0,0': 'blue',
        '1,2': 'green',
        '2,1': 'yellow',
        '3,0': 'red',
      });

      // Below body row 0 keeps header and shifts rows >= 1
      const belowBody0 = insertRowAt(table, 0, 'below');
      expect(belowBody0.columnRuns).toEqual(table.columnRuns);
      expect(belowBody0.cellRuns).toEqual([
        [italicRun(5), undefined, boldRun(3)],
        [undefined, undefined, undefined],
        [undefined, boldRun(2), undefined],
        [boldRun(4), italicRun(2), undefined],
      ]);
      expect(belowBody0.cellBackgrounds).toEqual({
        '-1,0': 'blue',
        '0,2': 'green',
        '2,1': 'yellow',
        '3,0': 'red',
      });

      // Legacy table without formatting keys does not gain them
      const legacy = insertRowAt(makeSampleTable(), 0, 'below');
      expect('columnRuns' in legacy).toBe(false);
      expect('cellRuns' in legacy).toBe(false);
      expect('cellBackgrounds' in legacy).toBe(false);
    });

    it('duplicateRowAt clones runs and backgrounds for row -1 and body rows', () => {
      const table = makeFormattedTable();

      const dupHeader = duplicateRowAt(table, -1);
      expect(dupHeader.columnRuns).toEqual(table.columnRuns);
      expect(dupHeader.cellRuns?.[0]).toEqual(table.columnRuns);
      expect(dupHeader.cellRuns?.[1]).toEqual(table.cellRuns?.[0]);
      // Mutating cloned run does not affect original
      dupHeader.cellRuns![0][0]![0].bold = false;
      expect(table.columnRuns![0]![0].bold).toBe(true);
      expect(dupHeader.cellBackgrounds).toEqual({
        '-1,0': 'blue',
        '0,0': 'blue',
        '1,2': 'green',
        '2,1': 'yellow',
        '3,0': 'red',
      });

      const dupBody0 = duplicateRowAt(table, 0);
      expect(dupBody0.cellRuns).toEqual([
        [italicRun(5), undefined, boldRun(3)],
        [italicRun(5), undefined, boldRun(3)],
        [undefined, boldRun(2), undefined],
        [boldRun(4), italicRun(2), undefined],
      ]);
      expect(dupBody0.cellBackgrounds).toEqual({
        '-1,0': 'blue',
        '0,2': 'green',
        '1,2': 'green',
        '2,1': 'yellow',
        '3,0': 'red',
      });
    });

    it('deleteRowAt promotes row 0 formatting on row -1 delete and shifts remaining rows', () => {
      const table = makeFormattedTable();

      const delHeader = deleteRowAt(table, -1);
      expect(delHeader?.columnRuns).toEqual([italicRun(5), undefined, boldRun(3)]);
      expect(delHeader?.cellRuns).toEqual([
        [undefined, boldRun(2), undefined],
        [boldRun(4), italicRun(2), undefined],
      ]);
      expect(delHeader?.cellBackgrounds).toEqual({
        '-1,2': 'green',
        '0,1': 'yellow',
        '1,0': 'red',
      });

      const delBody1 = deleteRowAt(table, 1);
      expect(delBody1?.columnRuns).toEqual(table.columnRuns);
      expect(delBody1?.cellRuns).toEqual([
        [italicRun(5), undefined, boldRun(3)],
        [boldRun(4), italicRun(2), undefined],
      ]);
      expect(delBody1?.cellBackgrounds).toEqual({
        '-1,0': 'blue',
        '0,2': 'green',
        '1,0': 'red',
      });

      // Deleting the only row with runs prunes empty cellRuns/cellBackgrounds
      const headerOnlyStyled = makeSampleTable({
        columnRuns: [boldRun(4), undefined, undefined],
        cellBackgrounds: { '-1,0': 'blue' },
      });
      const promotedEmpty = deleteRowAt(headerOnlyStyled, -1);
      expect(promotedEmpty?.columnRuns).toBeUndefined();
      expect(promotedEmpty?.cellRuns).toBeUndefined();
      expect(promotedEmpty?.cellBackgrounds).toBeUndefined();
    });

    it('reorderRow keeps columnRuns, cellRuns, and cellBackgrounds aligned', () => {
      const table = makeFormattedTable();

      // Move row -1 down to body index 1
      const movedDown = reorderRow(table, -1, 1);
      expect(movedDown.columnRuns).toEqual([italicRun(5), undefined, boldRun(3)]);
      expect(movedDown.cellRuns).toEqual([
        [undefined, boldRun(2), undefined],
        [boldRun(4), undefined, italicRun(4)],
        [boldRun(4), italicRun(2), undefined],
      ]);
      expect(movedDown.cellBackgrounds).toEqual({
        '-1,2': 'green',
        '0,1': 'yellow',
        '1,0': 'blue',
        '2,0': 'red',
      });

      // Move body row 2 up to row -1
      const movedUp = reorderRow(table, 2, -1);
      expect(movedUp.columnRuns).toEqual([boldRun(4), italicRun(2), undefined]);
      expect(movedUp.cellRuns).toEqual([
        [boldRun(4), undefined, italicRun(4)],
        [italicRun(5), undefined, boldRun(3)],
        [undefined, boldRun(2), undefined],
      ]);
      expect(movedUp.cellBackgrounds).toEqual({
        '-1,0': 'red',
        '0,0': 'blue',
        '1,2': 'green',
        '2,1': 'yellow',
      });
    });

    it('insertColAt, duplicateColAt, deleteColAt, and reorderCol keep column formatting synced', () => {
      const table = makeFormattedTable();

      const inserted = insertColAt(table, 1, 'left');
      expect(inserted.columnRuns).toEqual([boldRun(4), undefined, undefined, italicRun(4)]);
      expect(inserted.cellRuns?.[0]).toEqual([italicRun(5), undefined, undefined, boldRun(3)]);
      expect(inserted.cellBackgrounds).toEqual({
        '-1,0': 'blue',
        '0,3': 'green',
        '1,2': 'yellow',
        '2,0': 'red',
      });

      const duped = duplicateColAt(table, 0);
      expect(duped.columnRuns).toEqual([boldRun(4), boldRun(4), undefined, italicRun(4)]);
      expect(duped.cellRuns?.[0]).toEqual([italicRun(5), italicRun(5), undefined, boldRun(3)]);
      expect(duped.cellBackgrounds).toEqual({
        '-1,0': 'blue',
        '-1,1': 'blue',
        '0,3': 'green',
        '1,2': 'yellow',
        '2,0': 'red',
        '2,1': 'red',
      });

      const deleted = deleteColAt(table, 0);
      expect(deleted?.columnRuns).toEqual([undefined, italicRun(4)]);
      expect(deleted?.cellRuns).toEqual([
        [undefined, boldRun(3)],
        [boldRun(2), undefined],
        [italicRun(2), undefined],
      ]);
      expect(deleted?.cellBackgrounds).toEqual({
        '0,1': 'green',
        '1,0': 'yellow',
      });

      const reordered = reorderCol(table, 2, 0);
      expect(reordered.columnRuns).toEqual([italicRun(4), boldRun(4), undefined]);
      expect(reordered.cellRuns).toEqual([
        [boldRun(3), italicRun(5), undefined],
        [undefined, undefined, boldRun(2)],
        [undefined, boldRun(4), italicRun(2)],
      ]);
      expect(reordered.cellBackgrounds).toEqual({
        '-1,1': 'blue',
        '0,0': 'green',
        '1,2': 'yellow',
        '2,1': 'red',
      });
    });

    it('sortCol syncs columnRuns, cellRuns, and cellBackgrounds for hasHeaderRow true and false', () => {
      const table: TableBlockContent = {
        columns: ['Zebra', '100'],
        rows: [
          ['Apple', '2'],
          ['Mango', '50'],
        ],
        columnRuns: [boldRun(5), undefined],
        cellRuns: [
          [italicRun(5), undefined],
          [undefined, boldRun(2)],
        ],
        cellBackgrounds: {
          '-1,0': 'blue',
          '0,1': 'green',
          '1,0': 'yellow',
        },
        hasHeaderRow: true,
      };

      // Sort body rows asc by col 1: row 0 ('Apple', '2') stays 0, row 1 ('Mango', '50') stays 1; desc swaps them
      const descFixedHeader = sortCol(table, 1, 'desc');
      expect(descFixedHeader.columnRuns).toEqual([boldRun(5), undefined]);
      expect(descFixedHeader.cellRuns).toEqual([
        [undefined, boldRun(2)],
        [italicRun(5), undefined],
      ]);
      expect(descFixedHeader.cellBackgrounds).toEqual({
        '-1,0': 'blue',
        '0,0': 'yellow',
        '1,1': 'green',
      });

      // hasHeaderRow: false includes row -1 in sort
      const ascAllRows = sortCol({ ...table, hasHeaderRow: false }, 0, 'asc');
      // Sorted order by col 0 asc: Apple (old 0), Mango (old 1), Zebra (old -1)
      expect(ascAllRows.columns).toEqual(['Apple', '2']);
      expect(ascAllRows.rows).toEqual([
        ['Mango', '50'],
        ['Zebra', '100'],
      ]);
      expect(ascAllRows.columnRuns).toEqual([italicRun(5), undefined]);
      expect(ascAllRows.cellRuns).toEqual([
        [undefined, boldRun(2)],
        [boldRun(5), undefined],
      ]);
      expect(ascAllRows.cellBackgrounds).toEqual({
        '-1,1': 'green',
        '0,0': 'yellow',
        '1,0': 'blue',
      });
    });

    it('clearRowAt, clearColAt, and clearRangeCells clear StyleRuns while preserving cellBackgrounds', () => {
      const table = makeFormattedTable();

      const clearedHeader = clearRowAt(table, -1);
      expect(clearedHeader.columnRuns).toBeUndefined();
      expect(clearedHeader.cellRuns).toEqual(table.cellRuns);
      expect(clearedHeader.cellBackgrounds).toEqual(table.cellBackgrounds);

      const clearedBodyRow = clearRowAt(table, 0);
      expect(clearedBodyRow.cellRuns?.[0]).toEqual([undefined, undefined, undefined]);
      expect(clearedBodyRow.cellBackgrounds).toEqual(table.cellBackgrounds);

      const clearedCol0 = clearColAt(table, 0);
      expect(clearedCol0.columnRuns).toEqual([undefined, undefined, italicRun(4)]);
      expect(clearedCol0.cellRuns).toEqual([
        [undefined, undefined, boldRun(3)],
        [undefined, boldRun(2), undefined],
        [undefined, italicRun(2), undefined],
      ]);
      expect(clearedCol0.cellBackgrounds).toEqual(table.cellBackgrounds);

      const clearedRange = clearRangeCells(table, {
        start: { row: -1, col: 0 },
        end: { row: 0, col: 1 },
      });
      expect(clearedRange.columnRuns).toEqual([undefined, undefined, italicRun(4)]);
      expect(clearedRange.cellRuns).toEqual([
        [undefined, undefined, boldRun(3)],
        [undefined, boldRun(2), undefined],
        [boldRun(4), italicRun(2), undefined],
      ]);
      expect(clearedRange.cellBackgrounds).toEqual(table.cellBackgrounds);
    });
  });

  describe('range formatting helpers', () => {
    it('applyStyleToTableRange applies style patches across cells, skips empty cells, and prunes when cleared', () => {
      const table = makeSampleTable({
        rows: [
          ['Alice', '', 'Eng'],
          ['Bob', '25', 'PM'],
          ['Cara', '35', 'Design'],
        ],
      });

      const styled = applyStyleToTableRange(
        table,
        { start: { row: 0, col: 1 }, end: { row: -1, col: 0 } },
        { bold: true, color: 'red' }
      );

      expect(styled.columnRuns).toEqual([
        [{ start: 0, end: 4, bold: true, color: 'red' }],
        [{ start: 0, end: 3, bold: true, color: 'red' }],
        undefined,
      ]);
      expect(styled.cellRuns).toEqual([
        [[{ start: 0, end: 5, bold: true, color: 'red' }], undefined, undefined],
        [undefined, undefined, undefined],
        [undefined, undefined, undefined],
      ]);

      // Removing styles prunes empty columnRuns/cellRuns
      const reset = applyStyleToTableRange(
        styled,
        { start: { row: -1, col: 0 }, end: { row: 0, col: 1 } },
        { bold: false, color: 'default' }
      );
      expect(reset.columnRuns).toBeUndefined();
      expect(reset.cellRuns).toBeUndefined();
    });

    it('applyCellBackgroundToRange sets, updates, deletes on none, and prunes empty cellBackgrounds', () => {
      const table = makeSampleTable();

      // Calling 'none' on legacy table does not add cellBackgrounds
      const noop = applyCellBackgroundToRange(
        table,
        { start: { row: -1, col: 0 }, end: { row: 0, col: 0 } },
        'none'
      );
      expect('cellBackgrounds' in noop).toBe(false);

      const tinted = applyCellBackgroundToRange(
        table,
        { start: { row: -1, col: 1 }, end: { row: 0, col: 2 } },
        'blue'
      );
      expect(tinted.cellBackgrounds).toEqual({
        '-1,1': 'blue',
        '-1,2': 'blue',
        '0,1': 'blue',
        '0,2': 'blue',
      });

      const partialClear = applyCellBackgroundToRange(
        tinted,
        { start: { row: -1, col: 1 }, end: { row: -1, col: 2 } },
        'none'
      );
      expect(partialClear.cellBackgrounds).toEqual({
        '0,1': 'blue',
        '0,2': 'blue',
      });

      const fullClear = applyCellBackgroundToRange(
        partialClear,
        { start: { row: 0, col: 1 }, end: { row: 0, col: 2 } },
        'none'
      );
      expect(fullClear.cellBackgrounds).toBeUndefined();
    });

    it('clearFormattingInTableRange clears both runs and cellBackgrounds inside range while keeping cell text', () => {
      const table = makeSampleTable({
        columnRuns: [[{ start: 0, end: 4, bold: true }], undefined, undefined],
        cellRuns: [
          [[{ start: 0, end: 5, italic: true }], [{ start: 0, end: 2, underline: true }], undefined],
          [undefined, undefined, undefined],
          [undefined, undefined, [{ start: 0, end: 6, color: 'blue' }]],
        ],
        cellBackgrounds: {
          '-1,0': 'red',
          '0,1': 'yellow',
          '2,2': 'green',
        },
      });

      const cleared = clearFormattingInTableRange(table, {
        start: { row: -1, col: 0 },
        end: { row: 0, col: 1 },
      });

      expect(cleared.columns).toEqual(table.columns);
      expect(cleared.rows).toEqual(table.rows);
      expect(cleared.columnRuns).toBeUndefined();
      expect(cleared.cellRuns).toEqual([
        [undefined, undefined, undefined],
        [undefined, undefined, undefined],
        [undefined, undefined, [{ start: 0, end: 6, color: 'blue' }]],
      ]);
      expect(cleared.cellBackgrounds).toEqual({
        '2,2': 'green',
      });
    });

    it('getActiveStyleInTableRange aggregates inline styles, mixed states, and cellBackgrounds', () => {
      const table = makeSampleTable({
        rows: [
          ['Alice', '', 'Eng'],
          ['Bob', '25', 'PM'],
          ['Cara', '35', 'Design'],
        ],
        columnRuns: [
          [{ start: 0, end: 4, bold: true, color: 'blue' }],
          [{ start: 0, end: 3, bold: true, color: 'red' }],
          undefined,
        ],
        cellRuns: [
          [
            [{ start: 0, end: 2, bold: true }, { start: 2, end: 5, bold: true, italic: true }],
            undefined,
            undefined,
          ],
          [undefined, undefined, undefined],
          [undefined, undefined, undefined],
        ],
        cellBackgrounds: {
          '-1,0': 'yellow',
          '-1,1': 'yellow',
          '0,0': 'yellow',
          '0,1': 'green',
        },
      });

      // Uniform across row -1 cols 0..1 for bold and cellBg, mixed for color
      const headerPair = getActiveStyleInTableRange(table, {
        start: { row: -1, col: 0 },
        end: { row: -1, col: 1 },
      });
      expect(headerPair).toEqual({
        style: { bold: true },
        mixed: { color: true },
        cellBg: 'yellow',
      });

      // Cell (0,0) has partial italic; (0,1) is empty so skipped for text style, but has green cellBg
      const mixedWithEmpty = getActiveStyleInTableRange(table, {
        start: { row: 0, col: 0 },
        end: { row: 0, col: 1 },
      });
      expect(mixedWithEmpty).toEqual({
        style: { bold: true },
        mixed: { italic: true },
        cellBgMixed: true,
      });

      // Unstyled empty cell only
      const emptyOnly = getActiveStyleInTableRange(table, {
        start: { row: 0, col: 1 },
        end: { row: 0, col: 1 },
      });
      expect(emptyOnly).toEqual({
        style: {},
        mixed: {},
        cellBg: 'green',
      });

      // Unstyled cells without background
      const plain = getActiveStyleInTableRange(table, {
        start: { row: 1, col: 0 },
        end: { row: 1, col: 1 },
      });
      expect(plain).toEqual({
        style: {},
        mixed: {},
      });
    });

    it('trimTableFormatting clamps runs to text lengths and prunes out-of-bounds formatting', () => {
      const oversized: TableBlockContent = {
        columns: ['A', 'BC'],
        rows: [['XY', '']],
        columnRuns: [
          [{ start: 0, end: 10, bold: true }],
          [{ start: 0, end: 2, italic: true }],
          [{ start: 0, end: 3, underline: true }],
        ],
        cellRuns: [
          [
            [{ start: 0, end: 5, color: 'red' }],
            [{ start: 0, end: 4, bold: true }],
            [{ start: 0, end: 2, bold: true }],
          ],
          [[{ start: 0, end: 3, bold: true }], undefined, undefined],
        ],
        cellBackgrounds: {
          '-1,0': 'blue',
          '-1,2': 'red',
          '0,1': 'none',
          '1,0': 'green',
          'invalid': 'yellow',
        },
      };

      const trimmed = trimTableFormatting(oversized);
      expect(trimmed.columnRuns).toEqual([
        [{ start: 0, end: 1, bold: true }],
        [{ start: 0, end: 2, italic: true }],
      ]);
      expect(trimmed.cellRuns).toEqual([
        [[{ start: 0, end: 2, color: 'red' }], undefined],
      ]);
      expect(trimmed.cellBackgrounds).toEqual({
        '-1,0': 'blue',
      });

      // Legacy table remains untouched
      const legacy = trimTableFormatting(makeSampleTable());
      expect('columnRuns' in legacy).toBe(false);
      expect('cellRuns' in legacy).toBe(false);
      expect('cellBackgrounds' in legacy).toBe(false);
    });
  });
});
