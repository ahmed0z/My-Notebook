import { describe, expect, it } from 'vitest';
import {
  formatDailyNoteTitle,
  formatTaskDate,
  getTodayIsoDate,
  parseDailyNoteTitle,
  validateBlockContent,
} from '../index.js';

describe('dailyDate helpers', () => {
  it('formats ISO date to D/M/YYYY without zero padding for daily note titles', () => {
    expect(formatDailyNoteTitle('2026-12-08')).toBe('8/12/2026');
    expect(formatDailyNoteTitle('2026-01-15')).toBe('15/1/2026');
    expect(formatDailyNoteTitle('2026-02-03')).toBe('3/2/2026');
  });

  it('formats ISO date to M/D/YYYY without zero padding for task dates', () => {
    expect(formatTaskDate('2026-12-08')).toBe('12/8/2026');
    expect(formatTaskDate('2026-01-15')).toBe('1/15/2026');
    expect(formatTaskDate('2026-02-03')).toBe('2/3/2026');
  });

  it('parses valid D/M/YYYY titles with optional whitespace and rejects invalid dates', () => {
    expect(parseDailyNoteTitle('8/12/2026')).toBe('2026-12-08');
    expect(parseDailyNoteTitle(' 10/12/2026 ')).toBe('2026-12-10');
    expect(parseDailyNoteTitle('29/2/2024')).toBe('2024-02-29');
    expect(parseDailyNoteTitle('29/2/2026')).toBeNull();
    expect(parseDailyNoteTitle('31/2/2026')).toBeNull();
    expect(parseDailyNoteTitle('10/13/2026')).toBeNull();
    expect(parseDailyNoteTitle('0/12/2026')).toBeNull();
    expect(parseDailyNoteTitle('10/0/2026')).toBeNull();
    expect(parseDailyNoteTitle('Project Notes')).toBeNull();
  });

  it('returns local today as YYYY-MM-DD', () => {
    const today = getTodayIsoDate();
    expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const now = new Date();
    const expected = `${String(now.getFullYear()).padStart(4, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    expect(today).toBe(expected);
  });
});

describe('task_table validation', () => {
  it('accepts a valid task_table block with optional fields and cellRuns', () => {
    const res = validateBlockContent('task_table', {
      columns: ['Task', 'Owner'],
      rows: [
        {
          id: 'r1',
          checked: false,
          cells: ['Buy milk', 'Alex'],
          dueDate: '2026-12-08',
          cellRuns: [[{ start: 0, end: 3, bold: true }], undefined],
        },
      ],
      columnWidths: [200, 120],
      hasHeaderRow: true,
      fitToWidth: false,
      columnRuns: [[{ start: 0, end: 4, bold: true }], undefined],
      cellBackgrounds: { '-1,0': 'blue', '0,1': 'yellow' },
    });
    expect(res.valid).toBe(true);

    expect(
      validateBlockContent('task_table', {
        columns: ['Task'],
        rows: [{ id: 'r1', checked: false, cells: ['A'], dueDate: '2026-12-08' }],
        cellBackgrounds: { '2,0': 'blue' },
      }).valid
    ).toBe(false);
  });

  it('accepts task_table nested inside toggle and columns blocks', () => {
    const taskTable = {
      id: 'nt1',
      type: 'task_table',
      content: {
        columns: ['Task'],
        rows: [{ id: 'r1', checked: true, cells: ['Done'], dueDate: '2026-12-08' }],
      },
    };
    expect(
      validateBlockContent('toggle', {
        title: 'Sprint tasks',
        isOpen: true,
        children: [taskTable],
      }).valid
    ).toBe(true);
    expect(
      validateBlockContent('columns', {
        leftRatio: 0.5,
        left: [taskTable],
        right: [],
      }).valid
    ).toBe(true);
  });

  it('rejects task_table with empty columns, mismatched cells, or bad dueDate', () => {
    expect(validateBlockContent('task_table', { columns: [], rows: [] }).valid).toBe(false);
    expect(
      validateBlockContent('task_table', {
        columns: ['Task', 'Owner'],
        rows: [{ id: 'r1', checked: false, cells: ['Only one'], dueDate: '2026-12-08' }],
      }).valid
    ).toBe(false);
    expect(
      validateBlockContent('task_table', {
        columns: ['Task'],
        rows: [{ id: 'r1', checked: false, cells: ['Task'], dueDate: '08-12-2026' }],
      }).valid
    ).toBe(false);
    expect(
      validateBlockContent('task_table', {
        columns: ['Task'],
        rows: [{ id: 'r1', checked: false, cells: ['Task'], dueDate: '2026-02-31' }],
      }).valid
    ).toBe(false);
  });

  it('rejects task_table with invalid row id, checked flag, or cellRuns', () => {
    expect(
      validateBlockContent('task_table', {
        columns: ['Task'],
        rows: [{ id: '', checked: false, cells: ['Task'], dueDate: '2026-12-08' }],
      }).valid
    ).toBe(false);
    expect(
      validateBlockContent('task_table', {
        columns: ['Task'],
        rows: [{ id: 'r1', checked: 'no', cells: ['Task'], dueDate: '2026-12-08' }],
      }).valid
    ).toBe(false);
    expect(
      validateBlockContent('task_table', {
        columns: ['Task'],
        rows: [
          {
            id: 'r1',
            checked: false,
            cells: ['Hi'],
            dueDate: '2026-12-08',
            cellRuns: [[{ start: 0, end: 10, bold: true }]],
          },
        ],
      }).valid
    ).toBe(false);
  });
});
