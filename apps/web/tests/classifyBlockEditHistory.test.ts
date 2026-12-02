import { describe, expect, it } from 'vitest';
import { classifyBlockEditHistory } from '../src/components/editor/history/classifyBlockEditHistory';

describe('classifyBlockEditHistory', () => {
  it('classifies text typing as coalesce per block and formatting/level changes as discrete', () => {
    const baseText = {
      id: 'b-text',
      type: 'text' as const,
      content: { text: 'Hello', level: 'paragraph' as const },
    };

    expect(
      classifyBlockEditHistory(baseText, { text: 'Hello!', level: 'paragraph' }),
    ).toEqual({ mode: 'coalesce', coalesceKey: 'block:b-text:text' });

    expect(
      classifyBlockEditHistory(baseText, {
        text: 'Hello',
        level: 'paragraph',
        runs: [{ start: 0, end: 5, bold: true }],
      }),
    ).toEqual({ mode: 'discrete' });

    expect(
      classifyBlockEditHistory(baseText, { text: 'Hello', level: 'h1' }),
    ).toEqual({ mode: 'discrete' });
  });

  it('classifies checklist item typing per item and checkbox/list/style edits as discrete', () => {
    const baseChecklist = {
      id: 'b-check',
      type: 'checklist' as const,
      content: {
        items: [
          { id: 'i1', text: 'Milk', checked: false },
          { id: 'i2', text: 'Eggs', checked: false },
        ],
      },
    };

    expect(
      classifyBlockEditHistory(baseChecklist, {
        items: [
          { id: 'i1', text: 'Milk!', checked: false },
          { id: 'i2', text: 'Eggs', checked: false },
        ],
      }),
    ).toEqual({ mode: 'coalesce', coalesceKey: 'block:b-check:item:i1' });

    expect(
      classifyBlockEditHistory(baseChecklist, {
        items: [
          { id: 'i1', text: 'Milk', checked: true },
          { id: 'i2', text: 'Eggs', checked: false },
        ],
      }),
    ).toEqual({ mode: 'discrete' });

    expect(
      classifyBlockEditHistory(baseChecklist, {
        items: [
          { id: 'i1', text: 'Milk', checked: false, runs: [{ start: 0, end: 4, italic: true }] },
          { id: 'i2', text: 'Eggs', checked: false },
        ],
      }),
    ).toEqual({ mode: 'discrete' });

    expect(
      classifyBlockEditHistory(baseChecklist, {
        items: [
          { id: 'i1', text: 'Milk', checked: false },
          { id: 'i2', text: 'Eggs', checked: false },
          { id: 'i3', text: '', checked: false },
        ],
      }),
    ).toEqual({ mode: 'discrete' });
  });

  it('classifies single table cell typing per coordinate and table styles/structure as discrete', () => {
    const baseTable = {
      id: 'b-table',
      type: 'table' as const,
      content: {
        columns: ['Name', 'Role'],
        rows: [['Ada', 'Eng']],
        hasHeaderRow: true,
        hasHeaderColumn: false,
        fitToWidth: false,
      },
    };

    expect(
      classifyBlockEditHistory(baseTable, {
        ...baseTable.content,
        rows: [['Ada L.', 'Eng']],
      }),
    ).toEqual({ mode: 'coalesce', coalesceKey: 'block:b-table:cell:0,0' });

    expect(
      classifyBlockEditHistory(baseTable, {
        ...baseTable.content,
        columns: ['Full Name', 'Role'],
      }),
    ).toEqual({ mode: 'coalesce', coalesceKey: 'block:b-table:cell:-1,0' });

    expect(
      classifyBlockEditHistory(baseTable, {
        ...baseTable.content,
        cellRuns: [[[{ start: 0, end: 3, bold: true }], undefined]],
      }),
    ).toEqual({ mode: 'discrete' });

    expect(
      classifyBlockEditHistory(baseTable, {
        ...baseTable.content,
        cellBackgrounds: { '0,0': 'green' },
      }),
    ).toEqual({ mode: 'discrete' });

    expect(
      classifyBlockEditHistory(baseTable, {
        ...baseTable.content,
        rows: [['Ada', 'Eng'], ['', '']],
      }),
    ).toEqual({ mode: 'discrete' });
  });

  it('classifies image captions vs URLs and nested toggle/columns edits accurately', () => {
    const baseImage = {
      id: 'b-img',
      type: 'image' as const,
      content: { url: 'https://example.com/a.png', caption: 'Fig 1' },
    };

    expect(
      classifyBlockEditHistory(baseImage, {
        url: 'https://example.com/a.png',
        caption: 'Fig 1a',
      }),
    ).toEqual({ mode: 'coalesce', coalesceKey: 'block:b-img:caption' });

    expect(
      classifyBlockEditHistory(baseImage, {
        url: 'https://example.com/b.png',
        caption: 'Fig 1',
      }),
    ).toEqual({ mode: 'discrete' });

    const baseToggle = {
      id: 'b-tog',
      type: 'toggle' as const,
      content: {
        title: 'Section',
        isOpen: true,
        children: [{ id: 'n1', type: 'text', content: { text: 'Inner', level: 'paragraph' } }],
      },
    };

    expect(
      classifyBlockEditHistory(baseToggle, {
        ...baseToggle.content,
        title: 'Section 2',
      }),
    ).toEqual({ mode: 'coalesce', coalesceKey: 'block:b-tog:toggleTitle' });

    expect(
      classifyBlockEditHistory(baseToggle, {
        ...baseToggle.content,
        isOpen: false,
      }),
    ).toEqual({ mode: 'discrete' });

    expect(
      classifyBlockEditHistory(baseToggle, {
        ...baseToggle.content,
        children: [{ id: 'n1', type: 'text', content: { text: 'Inner!', level: 'paragraph' } }],
      }),
    ).toEqual({ mode: 'coalesce', coalesceKey: 'block:b-tog:nested:n1:text' });

    const baseCols = {
      id: 'b-cols',
      type: 'columns' as const,
      content: {
        leftRatio: 0.5,
        left: [{ id: 'c1', type: 'text', content: { text: 'Left', level: 'paragraph' } }],
        right: [{ id: 'c2', type: 'checklist', content: { items: [{ id: 'ci1', text: 'Do', checked: false }] } }],
      },
    };

    expect(
      classifyBlockEditHistory(baseCols, {
        ...baseCols.content,
        left: [{ id: 'c1', type: 'text', content: { text: 'Left!', level: 'paragraph' } }],
      }),
    ).toEqual({ mode: 'coalesce', coalesceKey: 'block:b-cols:nested:c1:text' });

    expect(
      classifyBlockEditHistory(baseCols, {
        ...baseCols.content,
        right: [{ id: 'c2', type: 'checklist', content: { items: [{ id: 'ci1', text: 'Do', checked: true }] } }],
      }),
    ).toEqual({ mode: 'discrete' });

    expect(
      classifyBlockEditHistory(baseCols, {
        ...baseCols.content,
        leftRatio: 0.6,
      }),
    ).toEqual({ mode: 'discrete' });
  });
});
