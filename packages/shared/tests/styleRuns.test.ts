import { describe, it, expect } from 'vitest';
import {
  TEXT_COLOR_OPTIONS,
  BG_COLOR_OPTIONS,
  resolveTextColorHex,
  resolveBgColorHex,
  hasAnyStyle,
  normalizeRuns,
  applyStyleToRange,
  adjustRunsForTextChange,
  getActiveStyleAtRange,
  splitTextByRuns,
} from '../src/index';
import type {
  TextSizeToken,
  TextColorToken,
  BgColorToken,
  InlineStyle,
  StyleRun,
  TextBlockContent,
  ChecklistItem,
  TableBlockContent,
} from '../src/index';

describe('colors', () => {
  it('exposes ordered 7-entry TEXT_COLOR_OPTIONS and BG_COLOR_OPTIONS', () => {
    expect(TEXT_COLOR_OPTIONS.map((o) => o.token)).toEqual([
      'default',
      'gray',
      'red',
      'orange',
      'green',
      'blue',
      'purple',
    ]);
    expect(BG_COLOR_OPTIONS.map((o) => o.token)).toEqual([
      'none',
      'gray',
      'red',
      'yellow',
      'green',
      'blue',
      'purple',
    ]);
    for (const opt of [...TEXT_COLOR_OPTIONS, ...BG_COLOR_OPTIONS]) {
      expect(typeof opt.label).toBe('string');
      expect(opt.label.length).toBeGreaterThan(0);
    }
  });

  it('resolveTextColorHex returns undefined for default/undefined and distinct light/dark hex strings for named colors', () => {
    expect(resolveTextColorHex(undefined, false)).toBeUndefined();
    expect(resolveTextColorHex(undefined, true)).toBeUndefined();
    expect(resolveTextColorHex('default', false)).toBeUndefined();
    expect(resolveTextColorHex('default', true)).toBeUndefined();

    const named: TextColorToken[] = ['gray', 'red', 'orange', 'green', 'blue', 'purple'];
    for (const token of named) {
      const light = resolveTextColorHex(token, false);
      const dark = resolveTextColorHex(token, true);
      expect(light).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(dark).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(light).not.toBe(dark);
    }
  });

  it('resolveBgColorHex returns undefined for none/undefined and distinct light/dark hex strings for named colors', () => {
    expect(resolveBgColorHex(undefined, false)).toBeUndefined();
    expect(resolveBgColorHex(undefined, true)).toBeUndefined();
    expect(resolveBgColorHex('none', false)).toBeUndefined();
    expect(resolveBgColorHex('none', true)).toBeUndefined();

    const named: BgColorToken[] = ['gray', 'red', 'yellow', 'green', 'blue', 'purple'];
    for (const token of named) {
      const light = resolveBgColorHex(token, false);
      const dark = resolveBgColorHex(token, true);
      expect(light).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(dark).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(light).not.toBe(dark);
    }
  });
});

describe('hasAnyStyle', () => {
  it('returns false for null, undefined, empty, and default-only styles', () => {
    expect(hasAnyStyle(undefined)).toBe(false);
    expect(hasAnyStyle(null)).toBe(false);
    expect(hasAnyStyle({})).toBe(false);
    expect(
      hasAnyStyle({
        bold: false,
        italic: false,
        underline: false,
        size: 'md',
        color: 'default',
        bg: 'none',
      }),
    ).toBe(false);
  });

  it('returns true when at least one non-default style is set', () => {
    expect(hasAnyStyle({ bold: true })).toBe(true);
    expect(hasAnyStyle({ italic: true })).toBe(true);
    expect(hasAnyStyle({ underline: true })).toBe(true);
    expect(hasAnyStyle({ size: 'sm' })).toBe(true);
    expect(hasAnyStyle({ size: 'lg' })).toBe(true);
    expect(hasAnyStyle({ color: 'blue' })).toBe(true);
    expect(hasAnyStyle({ bg: 'yellow' })).toBe(true);
  });
});

describe('normalizeRuns', () => {
  it('returns empty array for undefined, empty runs, or non-positive textLength', () => {
    expect(normalizeRuns(undefined, 10)).toEqual([]);
    expect(normalizeRuns([], 10)).toEqual([]);
    expect(normalizeRuns([{ start: 0, end: 5, bold: true }], 0)).toEqual([]);
    expect(normalizeRuns([{ start: 0, end: 5, bold: true }], -3)).toEqual([]);
  });

  it('clamps out-of-bounds runs and drops start >= end', () => {
    const runs: StyleRun[] = [
      { start: -5, end: 3, bold: true },
      { start: 7, end: 20, italic: true },
      { start: 10, end: 15, underline: true },
      { start: 5, end: 5, bold: true },
      { start: 6, end: 4, bold: true },
    ];
    expect(normalizeRuns(runs, 10)).toEqual([
      { start: 0, end: 3, bold: true },
      { start: 7, end: 10, italic: true },
    ]);
  });

  it('drops default-only and false-boolean styles and strips default fields from active runs', () => {
    const runs: StyleRun[] = [
      { start: 0, end: 3, bold: false, size: 'md', color: 'default', bg: 'none' },
      { start: 3, end: 6, bold: true, italic: false, size: 'md', color: 'default', bg: 'none' },
    ];
    expect(normalizeRuns(runs, 10)).toEqual([{ start: 3, end: 6, bold: true }]);
  });

  it('sorts unsorted runs and merges adjacent equal runs', () => {
    const runs: StyleRun[] = [
      { start: 5, end: 8, bold: true, color: 'red' },
      { start: 0, end: 2, italic: true },
      { start: 2, end: 5, bold: true, color: 'red', size: 'md' },
      { start: 8, end: 10, bold: true, color: 'red', underline: false },
    ];
    expect(normalizeRuns(runs, 10)).toEqual([
      { start: 0, end: 2, italic: true },
      { start: 2, end: 10, bold: true, color: 'red' },
    ]);
  });
});

describe('applyStyleToRange', () => {
  it('applies style to an unstyled range and clamps to textLength', () => {
    expect(applyStyleToRange(undefined, 2, 15, { bold: true, color: 'blue' }, 8)).toEqual([
      { start: 2, end: 8, bold: true, color: 'blue' },
    ]);
  });

  it('ignores empty or reversed ranges', () => {
    const initial: StyleRun[] = [{ start: 0, end: 5, bold: true }];
    expect(applyStyleToRange(initial, 3, 3, { italic: true }, 10)).toEqual(initial);
    expect(applyStyleToRange(initial, 5, 2, { italic: true }, 10)).toEqual(initial);
  });

  it('splits partial runs at [start, end] and merges additional styles', () => {
    const initial: StyleRun[] = [{ start: 0, end: 10, bold: true, size: 'lg' }];
    expect(applyStyleToRange(initial, 3, 7, { italic: true, color: 'green' }, 10)).toEqual([
      { start: 0, end: 3, bold: true, size: 'lg' },
      { start: 3, end: 7, bold: true, italic: true, size: 'lg', color: 'green' },
      { start: 7, end: 10, bold: true, size: 'lg' },
    ]);
  });

  it('clears booleans and strips default tokens (md, default, none)', () => {
    const initial: StyleRun[] = [
      { start: 0, end: 10, bold: true, italic: true, underline: true, size: 'sm', color: 'red', bg: 'yellow' },
    ];
    const after = applyStyleToRange(
      initial,
      2,
      8,
      { bold: false, underline: false, size: 'md', color: 'default', bg: 'none' },
      10,
    );
    expect(after).toEqual([
      { start: 0, end: 2, bold: true, italic: true, underline: true, size: 'sm', color: 'red', bg: 'yellow' },
      { start: 2, end: 8, italic: true },
      { start: 8, end: 10, bold: true, italic: true, underline: true, size: 'sm', color: 'red', bg: 'yellow' },
    ]);
  });

  it('drops run completely when all styles are cleared and merges adjacent identical runs', () => {
    const initial: StyleRun[] = [
      { start: 0, end: 4, bold: true },
      { start: 4, end: 8, bold: true, italic: true },
      { start: 8, end: 10, bold: true },
    ];
    expect(applyStyleToRange(initial, 4, 8, { italic: false }, 10)).toEqual([
      { start: 0, end: 10, bold: true },
    ]);
    expect(applyStyleToRange([{ start: 0, end: 10, bold: true }], 0, 10, { bold: false }, 10)).toEqual([]);
  });
});

describe('adjustRunsForTextChange', () => {
  it('expands adjacent preceding run on insertion when pendingStyle is not provided', () => {
    const runs: StyleRun[] = [{ start: 0, end: 5, bold: true }];
    expect(adjustRunsForTextChange(runs, 'Hello', 'Hello world')).toEqual([
      { start: 0, end: 11, bold: true },
    ]);
  });

  it('expands containing run and shifts downstream runs on mid-text insertion', () => {
    const runs: StyleRun[] = [
      { start: 0, end: 5, bold: true },
      { start: 6, end: 11, italic: true },
    ];
    expect(adjustRunsForTextChange(runs, 'Hello world', 'HeXXXllo world')).toEqual([
      { start: 0, end: 8, bold: true },
      { start: 9, end: 14, italic: true },
    ]);
  });

  it('does not inherit from following run when inserting before its start', () => {
    const runs: StyleRun[] = [{ start: 3, end: 8, bold: true }];
    // Insert 'XX' at index 3 (after unstyled 'abc' -> 'abcXXdefgh')
    expect(adjustRunsForTextChange(runs, 'abcdefgh', 'abcXXdefgh')).toEqual([
      { start: 5, end: 10, bold: true },
    ]);
  });

  it('applies pendingStyle on insertion, overriding adjacent run inheritance', () => {
    const runs: StyleRun[] = [{ start: 0, end: 5, bold: true }];
    expect(
      adjustRunsForTextChange(runs, 'Hello', 'Hello world', { italic: true, color: 'purple' }),
    ).toEqual([
      { start: 0, end: 5, bold: true },
      { start: 5, end: 11, italic: true, color: 'purple' },
    ]);

    // Empty/cleared pendingStyle stops inheritance from preceding bold run
    expect(adjustRunsForTextChange(runs, 'Hello', 'Hello world', {})).toEqual([
      { start: 0, end: 5, bold: true },
    ]);
  });

  it('shrinks and shifts downstream runs cleanly when deleting text', () => {
    const runs: StyleRun[] = [
      { start: 0, end: 5, bold: true },
      { start: 6, end: 11, italic: true },
    ];
    // Delete 'lo w' [3..7] from 'Hello world' -> 'Helorld'
    expect(adjustRunsForTextChange(runs, 'Hello world', 'Helorld')).toEqual([
      { start: 0, end: 3, bold: true },
      { start: 3, end: 7, italic: true },
    ]);
  });

  it('drops runs completely removed by deletion and clears all on empty text', () => {
    const runs: StyleRun[] = [
      { start: 2, end: 5, bold: true },
      { start: 7, end: 10, italic: true },
    ];
    expect(adjustRunsForTextChange(runs, '0123456789', '016789')).toEqual([
      { start: 3, end: 6, italic: true },
    ]);
    expect(adjustRunsForTextChange(runs, '0123456789', '')).toEqual([]);
  });

  it('adjusts boundaries cleanly when replacing a range', () => {
    const runs: StyleRun[] = [
      { start: 0, end: 5, bold: true },
      { start: 6, end: 11, italic: true },
    ];
    // Replace 'wor' [6..9] with 'PLANET' -> 'Hello PLANETld'
    expect(adjustRunsForTextChange(runs, 'Hello world', 'Hello PLANETld')).toEqual([
      { start: 0, end: 5, bold: true },
      { start: 6, end: 14, italic: true },
    ]);

    // Replace with pendingStyle override
    expect(
      adjustRunsForTextChange(runs, 'Hello world', 'Hello PLANETld', { underline: true }),
    ).toEqual([
      { start: 0, end: 5, bold: true },
      { start: 6, end: 12, underline: true },
      { start: 12, end: 14, italic: true },
    ]);
  });
});

describe('getActiveStyleAtRange', () => {
  it('returns character style before collapsed caret and empty at index 0', () => {
    const runs: StyleRun[] = [
      { start: 0, end: 4, bold: true, color: 'red' },
      { start: 6, end: 10, italic: true },
    ];
    expect(getActiveStyleAtRange(runs, 0, 0)).toEqual({ style: {}, mixed: {} });
    expect(getActiveStyleAtRange(runs, 2, 2)).toEqual({
      style: { bold: true, color: 'red' },
      mixed: {},
    });
    expect(getActiveStyleAtRange(runs, 4, 4)).toEqual({
      style: { bold: true, color: 'red' },
      mixed: {},
    });
    expect(getActiveStyleAtRange(runs, 5, 5)).toEqual({ style: {}, mixed: {} });
    expect(getActiveStyleAtRange(runs, 7, 7)).toEqual({
      style: { italic: true },
      mixed: {},
    });
  });

  it('merges pendingStyle on collapsed caret', () => {
    const runs: StyleRun[] = [{ start: 0, end: 5, bold: true, color: 'red' }];
    expect(
      getActiveStyleAtRange(runs, 5, 5, { italic: true, bold: false, color: 'default' }),
    ).toEqual({
      style: { italic: true },
      mixed: {},
    });
    expect(getActiveStyleAtRange(runs, 0, 0, { underline: true, size: 'lg' })).toEqual({
      style: { underline: true, size: 'lg' },
      mixed: {},
    });
  });

  it('returns uniform style without mixed when multi-char selection is uniform', () => {
    const runs: StyleRun[] = [{ start: 0, end: 8, bold: true, size: 'sm' as TextSizeToken }];
    expect(getActiveStyleAtRange(runs, 1, 6, { italic: true })).toEqual({
      style: { bold: true, size: 'sm' },
      mixed: {},
    });
  });

  it('flags mixed properties when multi-char selection spans differing styles or unstyled gaps', () => {
    const runs: StyleRun[] = [
      { start: 0, end: 4, bold: true, color: 'red', bg: 'yellow' },
      { start: 4, end: 8, bold: true, italic: true, color: 'blue' },
    ];
    expect(getActiveStyleAtRange(runs, 2, 7)).toEqual({
      style: { bold: true },
      mixed: { italic: true, color: true, bg: true },
    });

    // Spanning styled and unstyled gap
    expect(getActiveStyleAtRange([{ start: 0, end: 3, underline: true, size: 'lg' }], 0, 5)).toEqual({
      style: {},
      mixed: { underline: true, size: true },
    });
  });
});

describe('splitTextByRuns', () => {
  it('returns empty array for empty string', () => {
    expect(splitTextByRuns('', undefined)).toEqual([]);
    expect(splitTextByRuns('', [{ start: 0, end: 3, bold: true }])).toEqual([]);
  });

  it('partitions full string with unstyled gaps and styled segments', () => {
    const runs: StyleRun[] = [
      { start: 2, end: 5, bold: true, color: 'blue' },
      { start: 7, end: 11, italic: true, bg: 'green' },
    ];
    expect(splitTextByRuns('01234567890', runs)).toEqual([
      { text: '01', start: 0, end: 2, style: {} },
      { text: '234', start: 2, end: 5, style: { bold: true, color: 'blue' } },
      { text: '56', start: 5, end: 7, style: {} },
      { text: '7890', start: 7, end: 11, style: { italic: true, bg: 'green' } },
    ]);
  });

  it('returns single unstyled segment when runs are undefined or empty', () => {
    expect(splitTextByRuns('hello', undefined)).toEqual([
      { text: 'hello', start: 0, end: 5, style: {} },
    ]);
  });
});

describe('additional edge cases & block type compatibility', () => {
  it('flattens overlapping runs in normalizeRuns with later-run precedence', () => {
    const runs: StyleRun[] = [
      { start: 0, end: 6, bold: true, color: 'red' },
      { start: 3, end: 9, italic: true, color: 'blue' },
    ];
    expect(normalizeRuns(runs, 10)).toEqual([
      { start: 0, end: 3, bold: true, color: 'red' },
      { start: 3, end: 6, bold: true, italic: true, color: 'blue' },
      { start: 6, end: 9, italic: true, color: 'blue' },
    ]);
  });

  it('applies patch across multiple runs and unstyled gaps cleanly', () => {
    const initial: StyleRun[] = [
      { start: 0, end: 2, bold: true },
      { start: 5, end: 8, italic: true },
    ];
    expect(applyStyleToRange(initial, 1, 7, { underline: true }, 10)).toEqual([
      { start: 0, end: 1, bold: true },
      { start: 1, end: 2, bold: true, underline: true },
      { start: 2, end: 5, underline: true },
      { start: 5, end: 7, italic: true, underline: true },
      { start: 7, end: 8, italic: true },
    ]);
  });

  it('handles reversed selection bounds in getActiveStyleAtRange', () => {
    const runs: StyleRun[] = [{ start: 0, end: 3, bold: true }];
    expect(getActiveStyleAtRange(runs, 5, 1)).toEqual({
      style: {},
      mixed: { bold: true },
    });
  });

  it('preserves backward compatibility on TextBlockContent, ChecklistItem, and TableBlockContent', () => {
    const legacyText: TextBlockContent = { text: 'Plain', level: 'paragraph' };
    const formattedText: TextBlockContent = {
      text: 'Bold',
      level: 'h1',
      runs: [{ start: 0, end: 4, bold: true }],
    };
    const item: ChecklistItem = { id: '1', text: 'Task', checked: false, runs: undefined };
    const table: TableBlockContent = {
      columns: ['A'],
      rows: [['B']],
      columnRuns: [undefined],
      cellRuns: [[[{ start: 0, end: 1, color: 'green' }]]],
      cellBackgrounds: { '0:0': 'yellow' },
    };

    expect(legacyText.runs).toBeUndefined();
    expect(formattedText.runs?.length).toBe(1);
    expect(item.runs).toBeUndefined();
    expect(table.cellBackgrounds?.['0:0']).toBe('yellow');
  });
});
