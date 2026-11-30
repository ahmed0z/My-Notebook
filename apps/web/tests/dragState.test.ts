import { describe, it, expect, beforeEach } from 'vitest';
import {
  setActiveDrag,
  getActiveDrag,
  clearActiveDrag,
  computeInsertIndexFromPointer,
  computeInsertIndexFromContainer,
  isNoOpInsert,
  computeDropTargetIndex,
  containsNestedBlockId,
} from '../src/components/editor/utils/dragState';

describe('dragState utilities', () => {
  beforeEach(() => {
    clearActiveDrag();
  });

  it('manages active drag state lifecycle (set, get, clear)', () => {
    expect(getActiveDrag()).toBeNull();

    setActiveDrag({
      kind: 'top-level',
      blockId: 'b-1',
      blockType: 'text',
      index: 2,
    });
    expect(getActiveDrag()).toEqual({
      kind: 'top-level',
      blockId: 'b-1',
      blockType: 'text',
      index: 2,
    });

    setActiveDrag({
      kind: 'nested',
      block: {
        id: 'n-1',
        type: 'text',
        content: { text: 'Nested', level: 'paragraph' },
      },
    });
    expect(getActiveDrag()).toEqual({
      kind: 'nested',
      block: {
        id: 'n-1',
        type: 'text',
        content: { text: 'Nested', level: 'paragraph' },
      },
    });

    clearActiveDrag();
    expect(getActiveDrag()).toBeNull();
  });

  it('computeInsertIndexFromPointer uses midpoint when rect.height > 0 and falls back in jsdom when rect.height === 0', () => {
    // Layout mode (rect.height > 0): top=100, height=40 -> midpoint=120
    expect(computeInsertIndexFromPointer(110, { top: 100, height: 40 }, 2, 0)).toBe(2);
    expect(computeInsertIndexFromPointer(120, { top: 100, height: 40 }, 2, 0)).toBe(3);
    expect(computeInsertIndexFromPointer(135, { top: 100, height: 40 }, 2, 4)).toBe(3);

    // jsdom fallback (rect.height === 0)
    expect(computeInsertIndexFromPointer(0, { top: 0, height: 0 }, 2, 0)).toBe(3);
    expect(computeInsertIndexFromPointer(0, { top: 0, height: 0 }, 1, 3)).toBe(1);
    expect(computeInsertIndexFromPointer(0, { top: 0, height: 0 }, 1, null)).toBe(1);
  });

  it('isNoOpInsert returns true only when insertIndex is draggedIndex or draggedIndex + 1', () => {
    expect(isNoOpInsert(null, 0)).toBe(false);
    expect(isNoOpInsert(1, 0)).toBe(false);
    expect(isNoOpInsert(1, 1)).toBe(true);
    expect(isNoOpInsert(1, 2)).toBe(true);
    expect(isNoOpInsert(1, 3)).toBe(false);
  });

  it('computeDropTargetIndex adjusts insertIndex when dragging downward', () => {
    // Dragging item 0 before index 2 -> lands at index 1
    expect(computeDropTargetIndex(0, 2)).toBe(1);
    // Dragging item 0 to end (index 3) -> lands at index 2
    expect(computeDropTargetIndex(0, 3)).toBe(2);
    // Dragging item 2 before index 0 -> lands at index 0
    expect(computeDropTargetIndex(2, 0)).toBe(0);
  });

  it('computeInsertIndexFromContainer finds nearest insertion index across gaps without jumping to end', () => {
    const rows = [
      { getBoundingClientRect: () => ({ top: 100, height: 40 }) }, // mid 120
      { getBoundingClientRect: () => ({ top: 152, height: 40 }) }, // mid 172 (gap 140..152)
      { getBoundingClientRect: () => ({ top: 204, height: 40 }) }, // mid 224 (gap 192..204)
    ];

    expect(computeInsertIndexFromContainer(90, rows)).toBe(0);
    // Gap between row 0 and row 1 -> index 1
    expect(computeInsertIndexFromContainer(146, rows)).toBe(1);
    // Gap between row 1 and row 2 -> index 2
    expect(computeInsertIndexFromContainer(198, rows)).toBe(2);
    // Below last row -> index 3
    expect(computeInsertIndexFromContainer(260, rows)).toBe(3);

    // jsdom (all height 0) -> returns rows.length
    const jsdomRows = [
      { getBoundingClientRect: () => ({ top: 0, height: 0 }) },
      { getBoundingClientRect: () => ({ top: 0, height: 0 }) },
    ];
    expect(computeInsertIndexFromContainer(0, jsdomRows)).toBe(2);
    expect(computeInsertIndexFromContainer(0, [])).toBe(0);
  });

  it('containsNestedBlockId traverses nested toggle trees', () => {
    const tree = [
      {
        id: 't1',
        type: 'toggle' as const,
        content: {
          title: 'Outer',
          isOpen: true,
          children: [
            {
              id: 't2',
              type: 'toggle' as const,
              content: {
                title: 'Inner',
                isOpen: true,
                children: [
                  { id: 'leaf', type: 'text' as const, content: { text: 'Leaf', level: 'paragraph' as const } },
                ],
              },
            },
          ],
        },
      },
    ];
    expect(containsNestedBlockId(tree, 't1')).toBe(true);
    expect(containsNestedBlockId(tree, 't2')).toBe(true);
    expect(containsNestedBlockId(tree, 'leaf')).toBe(true);
    expect(containsNestedBlockId(tree, 'missing')).toBe(false);
  });
});
