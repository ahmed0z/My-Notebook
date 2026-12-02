import { describe, it, expect } from 'vitest';
import { validateBlockContent } from '../src/validation/blockValidator';

describe('validateBlockContent', () => {
  it('validates a valid text block', () => {
    const res = validateBlockContent('text', { text: 'Hello', level: 'paragraph' });
    expect(res.valid).toBe(true);
  });
  it('rejects text block with invalid level', () => {
    const res = validateBlockContent('text', { text: 'Hello', level: 'h5' });
    expect(res.valid).toBe(false);
  });
  it('validates checklist block with items', () => {
    const res = validateBlockContent('checklist', { items: [{ id: '1', text: 'Task', checked: false }] });
    expect(res.valid).toBe(true);
  });
  it('rejects malformed table block with non-matching row columns', () => {
    const res = validateBlockContent('table', { columns: ['A', 'B'], rows: [['1']] });
    expect(res.valid).toBe(false);
  });
  it('validates a valid table block with optional columnWidths and rowHeights', () => {
    const res = validateBlockContent('table', {
      columns: ['A', 'B'],
      rows: [['1', '2']],
      columnWidths: [150, 200],
      rowHeights: [40],
    });
    expect(res.valid).toBe(true);
  });
  it('rejects table block with invalid columnWidths or rowHeights', () => {
    const resWidth = validateBlockContent('table', {
      columns: ['A'],
      rows: [['1']],
      columnWidths: [-50],
    });
    expect(resWidth.valid).toBe(false);

    const resHeight = validateBlockContent('table', {
      columns: ['A'],
      rows: [['1']],
      rowHeights: [0],
    });
    expect(resHeight.valid).toBe(false);
  });

  it('validates table block with optional boolean header and fitToWidth flags', () => {
    const res = validateBlockContent('table', {
      columns: ['A', 'B'],
      rows: [['1', '2']],
      hasHeaderRow: true,
      hasHeaderColumn: false,
      fitToWidth: true,
    });
    expect(res.valid).toBe(true);
  });

  it('rejects table block when hasHeaderRow, hasHeaderColumn, or fitToWidth is not a boolean', () => {
    const resHeaderRow = validateBlockContent('table', {
      columns: ['A'],
      rows: [['1']],
      hasHeaderRow: 'true',
    });
    expect(resHeaderRow.valid).toBe(false);

    const resHeaderCol = validateBlockContent('table', {
      columns: ['A'],
      rows: [['1']],
      hasHeaderColumn: 1,
    });
    expect(resHeaderCol.valid).toBe(false);

    const resFitToWidth = validateBlockContent('table', {
      columns: ['A'],
      rows: [['1']],
      fitToWidth: null,
    });
    expect(resFitToWidth.valid).toBe(false);
  });

  describe('image block validation', () => {
    it('validates a valid image block with url only', () => {
      const res = validateBlockContent('image' as any, { url: '/uploads/sample.png' });
      expect(res.valid).toBe(true);
    });

    it('validates a valid image block with all fields', () => {
      const res = validateBlockContent('image' as any, {
        url: 'https://example.com/photo.jpg',
        caption: 'Vacation photo',
        width: 1200,
        height: 800
      });
      expect(res.valid).toBe(true);
    });

    it('rejects image block missing url', () => {
      const res = validateBlockContent('image' as any, { caption: 'No url here' });
      expect(res.valid).toBe(false);
    });

    it('accepts image block with empty url for initial upload dropzone state', () => {
      const res = validateBlockContent('image' as any, { url: '' });
      expect(res.valid).toBe(true);
    });

    it('rejects image block with non-string url', () => {
      const res = validateBlockContent('image' as any, { url: 12345 });
      expect(res.valid).toBe(false);
    });

    it('rejects image block with non-string caption', () => {
      const res = validateBlockContent('image' as any, { url: '/uploads/img.png', caption: 12345 });
      expect(res.valid).toBe(false);
    });

    it('rejects image block with non-positive dimensions', () => {
      const resWidth = validateBlockContent('image' as any, { url: '/uploads/img.png', width: -10 });
      expect(resWidth.valid).toBe(false);

      const resHeight = validateBlockContent('image' as any, { url: '/uploads/img.png', height: 0 });
      expect(resHeight.valid).toBe(false);
    });
  });

  describe('toggle block validation', () => {
    it('validates a toggle block with nested text, table, checklist, image, and nested toggle', () => {
      const res = validateBlockContent('toggle' as any, {
        title: 'Section 1',
        isOpen: true,
        children: [
          { id: 'c1', type: 'text', content: { text: 'Hello', level: 'paragraph' } },
          { id: 'c2', type: 'table', content: { columns: ['A'], rows: [['1']] } },
          { id: 'c3', type: 'checklist', content: { items: [{ id: 'i1', text: 'Item', checked: false }] } },
          { id: 'c4', type: 'image', content: { url: '/uploads/img.png' } },
          {
            id: 'c5',
            type: 'toggle',
            content: {
              title: 'Nested Toggle',
              isOpen: false,
              children: [
                { id: 'c6', type: 'text', content: { text: 'Deep text', level: 'h2' } },
              ],
            },
          },
        ],
      });
      expect(res.valid).toBe(true);
    });

    it('rejects toggle block when title is not a string', () => {
      const res = validateBlockContent('toggle' as any, {
        title: 123,
        isOpen: true,
        children: [],
      });
      expect(res.valid).toBe(false);
    });

    it('rejects toggle block when isOpen is not a boolean', () => {
      const res = validateBlockContent('toggle' as any, {
        title: 'Toggle',
        isOpen: 'true',
        children: [],
      });
      expect(res.valid).toBe(false);
    });

    it('rejects toggle block when children is not an array', () => {
      const res = validateBlockContent('toggle' as any, {
        title: 'Toggle',
        isOpen: false,
        children: {},
      });
      expect(res.valid).toBe(false);
    });

    it('rejects toggle block when a child has type columns', () => {
      const res = validateBlockContent('toggle' as any, {
        title: 'Toggle',
        isOpen: true,
        children: [
          {
            id: 'col1',
            type: 'columns',
            content: { leftRatio: 0.5, left: [], right: [] },
          },
        ],
      });
      expect(res.valid).toBe(false);
    });

    it('rejects toggle block when a child is malformed or has invalid nested content', () => {
      const missingId = validateBlockContent('toggle' as any, {
        title: 'Toggle',
        isOpen: true,
        children: [{ type: 'text', content: { text: 'Hi', level: 'paragraph' } }],
      });
      expect(missingId.valid).toBe(false);

      const invalidChildContent = validateBlockContent('toggle' as any, {
        title: 'Toggle',
        isOpen: true,
        children: [{ id: 'c1', type: 'text', content: { text: 'Hi', level: 'invalid' } }],
      });
      expect(invalidChildContent.valid).toBe(false);
    });

    it('allows toggle nesting up to depth 10 and rejects nesting exceeding depth 10', () => {
      const buildNestedToggle = (levels: number): any => {
        let current: any = { title: 'Leaf', isOpen: true, children: [] };
        for (let i = 0; i < levels; i++) {
          current = {
            title: `Level ${i}`,
            isOpen: true,
            children: [{ id: `t-${i}`, type: 'toggle', content: current }],
          };
        }
        return current;
      };

      // depth 0 -> ... -> depth 10 (10 nested levels) is valid
      expect(validateBlockContent('toggle' as any, buildNestedToggle(10)).valid).toBe(true);
      // depth 0 -> ... -> depth 11 (exceeds depth 10) is invalid
      expect(validateBlockContent('toggle' as any, buildNestedToggle(11)).valid).toBe(false);
    });
  });

  describe('columns block validation', () => {
    it('validates a columns block with leftRatio 0.5 and nested text and toggle', () => {
      const res = validateBlockContent('columns' as any, {
        leftRatio: 0.5,
        left: [
          { id: 'l1', type: 'text', content: { text: 'Left', level: 'paragraph' } },
        ],
        right: [
          {
            id: 'r1',
            type: 'toggle',
            content: {
              title: 'Right Toggle',
              isOpen: false,
              children: [
                { id: 'rt1', type: 'text', content: { text: 'Inside', level: 'paragraph' } },
              ],
            },
          },
        ],
      });
      expect(res.valid).toBe(true);
    });

    it('validates columns leftRatio boundary values 0.2 and 0.8', () => {
      expect(
        validateBlockContent('columns' as any, { leftRatio: 0.2, left: [], right: [] }).valid
      ).toBe(true);
      expect(
        validateBlockContent('columns' as any, { leftRatio: 0.8, left: [], right: [] }).valid
      ).toBe(true);
    });

    it('rejects columns block when leftRatio is < 0.2, > 0.8, NaN, or non-number', () => {
      expect(
        validateBlockContent('columns' as any, { leftRatio: 0.19, left: [], right: [] }).valid
      ).toBe(false);
      expect(
        validateBlockContent('columns' as any, { leftRatio: 0.81, left: [], right: [] }).valid
      ).toBe(false);
      expect(
        validateBlockContent('columns' as any, { leftRatio: NaN, left: [], right: [] }).valid
      ).toBe(false);
      expect(
        validateBlockContent('columns' as any, { leftRatio: Infinity, left: [], right: [] }).valid
      ).toBe(false);
      expect(
        validateBlockContent('columns' as any, { leftRatio: '0.5', left: [], right: [] }).valid
      ).toBe(false);
    });

    it('rejects columns block when left or right is not an array', () => {
      expect(
        validateBlockContent('columns' as any, { leftRatio: 0.5, left: null, right: [] }).valid
      ).toBe(false);
      expect(
        validateBlockContent('columns' as any, { leftRatio: 0.5, left: [], right: {} }).valid
      ).toBe(false);
    });

    it('rejects columns block when left or right contains type columns', () => {
      const resLeft = validateBlockContent('columns' as any, {
        leftRatio: 0.5,
        left: [{ id: 'c1', type: 'columns', content: { leftRatio: 0.5, left: [], right: [] } }],
        right: [],
      });
      expect(resLeft.valid).toBe(false);

      const resRight = validateBlockContent('columns' as any, {
        leftRatio: 0.5,
        left: [],
        right: [{ id: 'c2', type: 'columns', content: { leftRatio: 0.5, left: [], right: [] } }],
      });
      expect(resRight.valid).toBe(false);
    });

    it('rejects columns block when left or right contains invalid nested block content', () => {
      const res = validateBlockContent('columns' as any, {
        leftRatio: 0.5,
        left: [{ id: 'l1', type: 'text', content: { text: 42, level: 'paragraph' } }],
        right: [],
      });
      expect(res.valid).toBe(false);
    });
  });

  describe('inline and table formatting validation', () => {
    it('validates text block with valid runs and empty runs', () => {
      const res = validateBlockContent('text', {
        text: 'Hello world',
        level: 'paragraph',
        runs: [
          { start: 0, end: 5, bold: true, italic: false, underline: true, size: 'lg', color: 'blue', bg: 'yellow' },
          { start: 6, end: 11, size: 'sm', color: 'default', bg: 'none' },
        ],
      });
      expect(res.valid).toBe(true);

      const emptyRes = validateBlockContent('text', {
        text: '',
        level: 'h1',
        runs: [],
      });
      expect(emptyRes.valid).toBe(true);
    });

    it('validates checklist block with mixed formatted and unformatted items', () => {
      const res = validateBlockContent('checklist', {
        items: [
          {
            id: '1',
            text: 'Buy milk',
            checked: false,
            runs: [{ start: 0, end: 3, bold: true, color: 'green' }],
          },
          { id: '2', text: 'Call Mom', checked: true },
        ],
      });
      expect(res.valid).toBe(true);
    });

    it('validates table block with columnRuns, cellRuns, and cellBackgrounds', () => {
      const res = validateBlockContent('table', {
        columns: ['Name', 'Role'],
        rows: [
          ['Alice', 'Engineer'],
          ['Bob', 'Designer'],
        ],
        columnRuns: [
          [{ start: 0, end: 4, bold: true }],
          null,
        ],
        cellRuns: [
          [undefined, [{ start: 0, end: 8, italic: true, bg: 'blue' }]],
          null,
        ],
        cellBackgrounds: {
          '-1,0': 'gray',
          '0,1': 'green',
          '1,0': 'none',
        },
      });
      expect(res.valid).toBe(true);
    });

    it('rejects text block when runs is not an array or contains invalid bounds/tokens', () => {
      expect(
        validateBlockContent('text', { text: 'Hello', level: 'paragraph', runs: 'bad' }).valid
      ).toBe(false);
      expect(
        validateBlockContent('text', { text: 'Hello', level: 'paragraph', runs: null }).valid
      ).toBe(false);
      expect(
        validateBlockContent('text', {
          text: 'Hello',
          level: 'paragraph',
          runs: [{ start: -1, end: 2, bold: true }],
        }).valid
      ).toBe(false);
      expect(
        validateBlockContent('text', {
          text: 'Hello',
          level: 'paragraph',
          runs: [{ start: 2, end: 2, bold: true }],
        }).valid
      ).toBe(false);
      expect(
        validateBlockContent('text', {
          text: 'Hello',
          level: 'paragraph',
          runs: [{ start: 3, end: 1, bold: true }],
        }).valid
      ).toBe(false);
      expect(
        validateBlockContent('text', {
          text: 'Hello',
          level: 'paragraph',
          runs: [{ start: 0, end: 6, bold: true }],
        }).valid
      ).toBe(false);
      expect(
        validateBlockContent('text', {
          text: 'Hello',
          level: 'paragraph',
          runs: [{ start: 0.5, end: 2, bold: true }],
        }).valid
      ).toBe(false);
      expect(
        validateBlockContent('text', {
          text: 'Hello',
          level: 'paragraph',
          runs: [{ start: 0, end: 2, bold: 'yes' }],
        }).valid
      ).toBe(false);
      expect(
        validateBlockContent('text', {
          text: 'Hello',
          level: 'paragraph',
          runs: [{ start: 0, end: 2, size: 'xl' }],
        }).valid
      ).toBe(false);
      expect(
        validateBlockContent('text', {
          text: 'Hello',
          level: 'paragraph',
          runs: [{ start: 0, end: 2, color: 'pink' }],
        }).valid
      ).toBe(false);
      expect(
        validateBlockContent('text', {
          text: 'Hello',
          level: 'paragraph',
          runs: [{ start: 0, end: 2, bg: 'orange' }],
        }).valid
      ).toBe(false);
    });

    it('rejects checklist item with out-of-bounds runs or invalid token', () => {
      const res = validateBlockContent('checklist', {
        items: [
          {
            id: '1',
            text: 'Hi',
            checked: false,
            runs: [{ start: 0, end: 3, color: 'blue' }],
          },
        ],
      });
      expect(res.valid).toBe(false);
    });

    it('rejects table with invalid columnRuns shape or bounds', () => {
      expect(
        validateBlockContent('table', {
          columns: ['A', 'B'],
          rows: [['1', '2']],
          columnRuns: [[{ start: 0, end: 1, bold: true }]],
        }).valid
      ).toBe(false);

      expect(
        validateBlockContent('table', {
          columns: ['A', 'B'],
          rows: [['1', '2']],
          columnRuns: [[{ start: 0, end: 2, bold: true }], null],
        }).valid
      ).toBe(false);

      expect(
        validateBlockContent('table', {
          columns: ['A', 'B'],
          rows: [['1', '2']],
          columnRuns: 'bad',
        }).valid
      ).toBe(false);
    });

    it('rejects table with invalid cellRuns shape or bounds', () => {
      expect(
        validateBlockContent('table', {
          columns: ['A', 'B'],
          rows: [['1', '2']],
          cellRuns: [],
        }).valid
      ).toBe(false);

      expect(
        validateBlockContent('table', {
          columns: ['A', 'B'],
          rows: [['1', '2']],
          cellRuns: [[[{ start: 0, end: 1, bold: true }]]],
        }).valid
      ).toBe(false);

      expect(
        validateBlockContent('table', {
          columns: ['A', 'B'],
          rows: [['1', '2']],
          cellRuns: [[[{ start: 0, end: 2, bold: true }], null]],
        }).valid
      ).toBe(false);
    });

    it('rejects table with invalid cellBackgrounds container, keys, bounds, or tokens', () => {
      expect(
        validateBlockContent('table', {
          columns: ['A'],
          rows: [['1']],
          cellBackgrounds: ['gray'],
        }).valid
      ).toBe(false);

      expect(
        validateBlockContent('table', {
          columns: ['A'],
          rows: [['1']],
          cellBackgrounds: { '-2,0': 'gray' },
        }).valid
      ).toBe(false);

      expect(
        validateBlockContent('table', {
          columns: ['A'],
          rows: [['1']],
          cellBackgrounds: { '1,0': 'gray' },
        }).valid
      ).toBe(false);

      expect(
        validateBlockContent('table', {
          columns: ['A'],
          rows: [['1']],
          cellBackgrounds: { '0,1': 'gray' },
        }).valid
      ).toBe(false);

      expect(
        validateBlockContent('table', {
          columns: ['A'],
          rows: [['1']],
          cellBackgrounds: { '01,0': 'gray' },
        }).valid
      ).toBe(false);

      expect(
        validateBlockContent('table', {
          columns: ['A'],
          rows: [['1']],
          cellBackgrounds: { '0,0\n': 'gray' },
        }).valid
      ).toBe(false);

      expect(
        validateBlockContent('table', {
          columns: ['A'],
          rows: [['1']],
          cellBackgrounds: { '١,0': 'gray' },
        }).valid
      ).toBe(false);

      expect(
        validateBlockContent('table', {
          columns: ['A'],
          rows: [['1']],
          cellBackgrounds: { '0,0': 'orange' },
        }).valid
      ).toBe(false);
    });
  });
});

