import { describe, it, expect, vi } from 'vitest';
import {
  toNoteSnapshot,
  areSnapshotsEqual,
  createHistory,
  resetHistory,
  commitHistory,
  canUndo,
  canRedo,
  undoHistory,
  redoHistory,
  remapBlockIdInSnapshot,
  remapBlockIdInHistory,
  computeSnapshotSyncOps,
  applySyncStepToSnapshot,
  reconcileSnapshotStepByStep,
  type NoteSnapshot,
  type NoteSyncApiAdapter,
  type BlockDto,
  type TextBlockContent,
  type ToggleBlockContent,
  type ColumnsBlockContent,
} from '../src/index';

function makeTextSnapshot(
  title: string,
  entries: Array<{ id: string; text: string; level?: 'paragraph' | 'h1' | 'h2' | 'h3' }>
): NoteSnapshot {
  return {
    title,
    blocks: entries.map((e, index) => ({
      id: e.id,
      type: 'text',
      content: {
        text: e.text,
        level: e.level ?? 'paragraph',
      },
      position: index,
    })),
  };
}

describe('toNoteSnapshot & areSnapshotsEqual', () => {
  it('parses content ?? contentJson, strips timestamps, deep-clones, and normalizes positions 0..n-1', () => {
    const nestedToggle: ToggleBlockContent = {
      title: 'Section',
      isOpen: true,
      children: [
        {
          id: 'child-1',
          type: 'text',
          content: { text: 'Inner', level: 'paragraph', runs: [{ start: 0, end: 5, bold: true }] },
        },
      ],
    };
    const columnsContent: ColumnsBlockContent = {
      leftRatio: 0.5,
      left: [{ id: 'col-l', type: 'text', content: { text: 'Left', level: 'paragraph' } }],
      right: [{ id: 'col-r', type: 'text', content: { text: 'Right', level: 'paragraph' } }],
    };

    const rawBlocks: Array<
      BlockDto & { contentJson?: string }
    > = [
      {
        id: 'b1',
        noteId: 'n1',
        type: 'text',
        content: undefined as unknown as TextBlockContent,
        contentJson: JSON.stringify({ text: 'From JSON', level: 'h1' }),
        position: 10,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-02T00:00:00Z',
      },
      {
        id: 'b2',
        noteId: 'n1',
        type: 'toggle',
        content: nestedToggle,
        contentJson: JSON.stringify({ title: 'Stale JSON', isOpen: false, children: [] }),
        position: 42,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-03T00:00:00Z',
      },
      {
        id: 'b3',
        noteId: 'n1',
        type: 'columns',
        content: columnsContent,
        position: 99,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-04T00:00:00Z',
      },
    ];

    const snapshot = toNoteSnapshot('My Note', rawBlocks);

    expect(snapshot.title).toBe('My Note');
    expect(snapshot.blocks).toHaveLength(3);
    expect(snapshot.blocks.map((b) => b.position)).toEqual([0, 1, 2]);
    expect(snapshot.blocks[0].content).toEqual({ text: 'From JSON', level: 'h1' });
    expect(snapshot.blocks[1].content).toEqual(nestedToggle);
    expect((snapshot.blocks[0] as unknown as Record<string, unknown>).createdAt).toBeUndefined();
    expect((snapshot.blocks[0] as unknown as Record<string, unknown>).updatedAt).toBeUndefined();
    expect((snapshot.blocks[0] as unknown as Record<string, unknown>).noteId).toBeUndefined();
    expect((snapshot.blocks[0] as unknown as Record<string, unknown>).contentJson).toBeUndefined();

    // Mutate inputs after snapshot creation
    rawBlocks.push({
      id: 'b4',
      noteId: 'n1',
      type: 'text',
      content: { text: 'Extra', level: 'paragraph' },
      position: 3,
      createdAt: '',
      updatedAt: '',
    });
    nestedToggle.title = 'Mutated';
    (nestedToggle.children[0].content as TextBlockContent).text = 'Mutated inner';
    (nestedToggle.children[0].content as TextBlockContent).runs![0].bold = false;
    (columnsContent.left[0].content as TextBlockContent).text = 'Mutated left';

    expect(snapshot.blocks).toHaveLength(3);
    const snapToggle = snapshot.blocks[1].content as ToggleBlockContent;
    expect(snapToggle.title).toBe('Section');
    expect((snapToggle.children[0].content as TextBlockContent).text).toBe('Inner');
    expect((snapToggle.children[0].content as TextBlockContent).runs![0].bold).toBe(true);
    const snapCols = snapshot.blocks[2].content as ColumnsBlockContent;
    expect((snapCols.left[0].content as TextBlockContent).text).toBe('Left');
  });

  it('safely falls back to empty object for undefined, whitespace, null, array, or malformed contentJson', () => {
    const blocks = [
      { id: 'b-undef', type: 'text' as const, position: 0 },
      { id: 'b-empty', type: 'text' as const, position: 1, contentJson: '   \n\t ' },
      { id: 'b-null', type: 'text' as const, position: 2, contentJson: 'null' },
      { id: 'b-arr', type: 'text' as const, position: 3, contentJson: '[1, 2, 3]' },
      { id: 'b-bad', type: 'text' as const, position: 4, contentJson: '{not-valid-json' },
    ];

    const snapshot = toNoteSnapshot('Fallback Test', blocks);

    expect(snapshot.blocks.map((b) => b.content)).toEqual([{}, {}, {}, {}, {}]);
  });

  it('compares snapshots deeply regardless of object key order or undefined optional fields', () => {
    const a: NoteSnapshot = {
      title: 'Note',
      blocks: [
        {
          id: 'b1',
          type: 'text',
          content: { level: 'paragraph', text: 'Hello', runs: undefined },
          position: 0,
        },
        {
          id: 'b2',
          type: 'table',
          content: {
            rows: [['a', 'b']],
            columns: ['C1', 'C2'],
            cellBackgrounds: { '0,0': 'blue', '0,1': 'green' },
          },
          position: 1,
        },
      ],
    };

    const b: NoteSnapshot = {
      title: 'Note',
      blocks: [
        {
          id: 'b1',
          type: 'text',
          content: { text: 'Hello', level: 'paragraph' },
          position: 0,
        },
        {
          id: 'b2',
          type: 'table',
          content: {
            columns: ['C1', 'C2'],
            cellBackgrounds: { '0,1': 'green', '0,0': 'blue' },
            rows: [['a', 'b']],
          },
          position: 1,
        },
      ],
    };

    expect(areSnapshotsEqual(a, b)).toBe(true);

    const changedNested: NoteSnapshot = {
      ...b,
      blocks: [
        b.blocks[0],
        {
          ...b.blocks[1],
          content: {
            columns: ['C1', 'C2'],
            cellBackgrounds: { '0,1': 'red', '0,0': 'blue' },
            rows: [['a', 'b']],
          },
        },
      ],
    };
    expect(areSnapshotsEqual(a, changedNested)).toBe(false);
  });
});

describe('createHistory, resetHistory & commitHistory', () => {
  it('ignores identical snapshots and keeps past empty', () => {
    const s0 = makeTextSnapshot('Title', [{ id: 'b1', text: 'Hello' }]);
    const h0 = createHistory(s0);

    const h1 = commitHistory(
      h0,
      {
        title: 'Title',
        blocks: [
          {
            id: 'b1',
            type: 'text',
            content: { level: 'paragraph', text: 'Hello' },
            position: 0,
          },
        ],
      },
      { mode: 'discrete' }
    );

    expect(h1).toBe(h0);
    expect(h1.past).toHaveLength(0);
    expect(canUndo(h1)).toBe(false);
    expect(canRedo(h1)).toBe(false);
  });

  it('pushes discrete steps, clears future, and seals coalesce window', () => {
    const s0 = makeTextSnapshot('Title', [{ id: 'b1', text: 'a' }]);
    const s1 = makeTextSnapshot('Title', [{ id: 'b1', text: 'ab' }]);
    const s2 = makeTextSnapshot('Title', [{ id: 'b1', text: 'abc' }]);
    const s3 = makeTextSnapshot('Title', [{ id: 'b1', text: 'xyz' }]);

    let state = createHistory(s0);
    state = commitHistory(state, s1, {
      mode: 'coalesce',
      coalesceKey: 'block:b1',
      timestamp: 1000,
    });
    expect(state.lastCoalesceKey).toBe('block:b1');

    state = commitHistory(state, s2, {
      mode: 'discrete',
      timestamp: 1100,
    });
    expect(state.past).toHaveLength(2);
    expect(state.lastCoalesceKey).toBeNull();
    expect(state.lastCoalesceAt).toBeNull();

    state = undoHistory(state);
    expect(state.future).toHaveLength(1);

    state = commitHistory(state, s3, { mode: 'discrete' });
    expect(state.future).toHaveLength(0);
    expect(state.present).toEqual(s3);
    expect(state.past).toEqual([s0, s1]);
  });

  it('coalesces continuous typing within 700ms and splits on key change or >700ms gap', () => {
    const s0 = makeTextSnapshot('T', [{ id: 'b1', text: '' }]);
    const s1 = makeTextSnapshot('T', [{ id: 'b1', text: 'h' }]);
    const s2 = makeTextSnapshot('T', [{ id: 'b1', text: 'he' }]);
    const s3 = makeTextSnapshot('T', [{ id: 'b1', text: 'hel' }]);
    const s4 = makeTextSnapshot('T', [{ id: 'b1', text: 'hell' }]);
    const s5 = makeTextSnapshot('T2', [{ id: 'b1', text: 'hell' }]);

    let state = createHistory(s0);

    // t=1000: opens coalesce window, pushes s0
    state = commitHistory(state, s1, {
      mode: 'coalesce',
      coalesceKey: 'block:b1',
      timestamp: 1000,
    });
    expect(state.past).toEqual([s0]);
    expect(state.present).toEqual(s1);

    // t=1300 (delta 300 <= 700): coalesces into s1 -> present=s2, past still [s0]
    state = commitHistory(state, s2, {
      mode: 'coalesce',
      coalesceKey: 'block:b1',
      timestamp: 1300,
    });
    expect(state.past).toEqual([s0]);
    expect(state.present).toEqual(s2);

    // t=2000 (delta 700 <= 700 boundary): still coalesces
    state = commitHistory(state, s3, {
      mode: 'coalesce',
      coalesceKey: 'block:b1',
      timestamp: 2000,
    });
    expect(state.past).toEqual([s0]);
    expect(state.present).toEqual(s3);

    // t=2701 (delta 701 > 700): splits -> pushes s3 to past
    state = commitHistory(state, s4, {
      mode: 'coalesce',
      coalesceKey: 'block:b1',
      timestamp: 2701,
    });
    expect(state.past).toEqual([s0, s3]);
    expect(state.present).toEqual(s4);

    // t=2800 with different coalesceKey ('title'): splits -> pushes s4 to past
    state = commitHistory(state, s5, {
      mode: 'coalesce',
      coalesceKey: 'title',
      timestamp: 2800,
    });
    expect(state.past).toEqual([s0, s3, s4]);
    expect(state.present).toEqual(s5);
  });

  it('caps past entries at maxEntries (default 100) and supports resetHistory', () => {
    const initial = makeTextSnapshot('0', []);
    let state = createHistory(initial);

    for (let i = 1; i <= 110; i++) {
      state = commitHistory(state, makeTextSnapshot(String(i), []), {
        mode: 'discrete',
      });
    }

    expect(state.past).toHaveLength(100);
    expect(state.past[0].title).toBe('10');
    expect(state.past[99].title).toBe('109');
    expect(state.present.title).toBe('110');

    // Explicit maxEntries = 0 keeps past empty
    const cappedZero = commitHistory(state, makeTextSnapshot('111', []), {
      mode: 'discrete',
      maxEntries: 0,
    });
    expect(cappedZero.past).toHaveLength(0);
    expect(cappedZero.present.title).toBe('111');

    const reset = resetHistory(makeTextSnapshot('Fresh', []));
    expect(reset.past).toHaveLength(0);
    expect(reset.future).toHaveLength(0);
    expect(reset.present.title).toBe('Fresh');
    expect(reset.lastCoalesceKey).toBeNull();
    expect(reset.lastCoalesceAt).toBeNull();
  });
});

describe('undoHistory & redoHistory', () => {
  it('transitions past <-> present <-> future, seals coalesce window, and is no-op on empty stacks', () => {
    const s0 = makeTextSnapshot('Note', [{ id: 'b1', text: 'one' }]);
    const s1 = makeTextSnapshot('Note', [{ id: 'b1', text: 'two' }]);
    const s2 = makeTextSnapshot('Note', [{ id: 'b1', text: 'three' }]);

    let state = createHistory(s0);
    expect(undoHistory(state)).toBe(state);
    expect(redoHistory(state)).toBe(state);

    state = commitHistory(state, s1, {
      mode: 'coalesce',
      coalesceKey: 'block:b1',
      timestamp: 1000,
    });
    state = commitHistory(state, s2, {
      mode: 'coalesce',
      coalesceKey: 'block:b1',
      timestamp: 2000,
    });

    expect(canUndo(state)).toBe(true);
    expect(canRedo(state)).toBe(false);

    state = undoHistory(state);
    expect(state.present).toEqual(s1);
    expect(state.past).toEqual([s0]);
    expect(state.future).toEqual([s2]);
    expect(state.lastCoalesceKey).toBeNull();
    expect(state.lastCoalesceAt).toBeNull();
    expect(canUndo(state)).toBe(true);
    expect(canRedo(state)).toBe(true);

    // Typing after undo starts a new past entry instead of coalescing into sealed window
    const s1b = makeTextSnapshot('Note', [{ id: 'b1', text: 'two-edited' }]);
    const afterTyping = commitHistory(state, s1b, {
      mode: 'coalesce',
      coalesceKey: 'block:b1',
      timestamp: 2100,
    });
    expect(afterTyping.past).toEqual([s0, s1]);
    expect(afterTyping.future).toEqual([]);

    state = undoHistory(state);
    expect(state.present).toEqual(s0);
    expect(state.past).toEqual([]);
    expect(state.future).toEqual([s1, s2]);
    expect(canUndo(state)).toBe(false);

    state = redoHistory(state);
    expect(state.present).toEqual(s1);
    expect(state.past).toEqual([s0]);
    expect(state.future).toEqual([s2]);

    state = redoHistory(state);
    expect(state.present).toEqual(s2);
    expect(state.past).toEqual([s0, s1]);
    expect(state.future).toEqual([]);
    expect(canRedo(state)).toBe(false);
  });
});

describe('remapBlockIdInSnapshot & remapBlockIdInHistory', () => {
  it('remaps oldId -> newId across past, present, future, and matching lastCoalesceKey without prefix collisions', () => {
    const s0 = makeTextSnapshot('Note', [{ id: 'b1', text: 'created' }, { id: 'b10', text: 'other' }]);
    const s1 = makeTextSnapshot('Note', [{ id: 'b1', text: 'edited' }, { id: 'b10', text: 'other' }]);
    const s2 = makeTextSnapshot('Note', [{ id: 'b1', text: 'edited twice' }, { id: 'b10', text: 'other' }]);

    let history = createHistory(s0);
    history = commitHistory(history, s1, {
      mode: 'coalesce',
      coalesceKey: 'block:b1:text',
      timestamp: 1000,
    });
    history = commitHistory(history, s2, {
      mode: 'coalesce',
      coalesceKey: 'block:b1:text',
      timestamp: 2000,
    });
    history = undoHistory(history);

    // Re-open coalesce key for b1 and verify prefix safety with b10 separately
    const withKey = { ...history, lastCoalesceKey: 'block:b1:text', lastCoalesceAt: 2500 };
    const remapped = remapBlockIdInHistory(withKey, 'b1', 'srv-1');

    expect(remapped.past[0].blocks.map((b) => b.id)).toEqual(['srv-1', 'b10']);
    expect(remapped.present.blocks.map((b) => b.id)).toEqual(['srv-1', 'b10']);
    expect(remapped.future[0].blocks.map((b) => b.id)).toEqual(['srv-1', 'b10']);
    expect(remapped.lastCoalesceKey).toBe('block:srv-1:text');

    // Should NOT remap block:b10:text when remapping b1 -> srv-1
    const withPrefixKey = { ...history, lastCoalesceKey: 'block:b10:text', lastCoalesceAt: 2500 };
    const remappedPrefix = remapBlockIdInHistory(withPrefixKey, 'b1', 'srv-1');
    expect(remappedPrefix.lastCoalesceKey).toBe('block:b10:text');

    // Exact match 'block:b1' also remaps
    const withExactKey = { ...history, lastCoalesceKey: 'block:b1', lastCoalesceAt: 2500 };
    expect(remapBlockIdInHistory(withExactKey, 'b1', 'srv-1').lastCoalesceKey).toBe('block:srv-1');

    // Original snapshot remains untouched
    const snapRemapped = remapBlockIdInSnapshot(s0, 'b1', 'srv-1');
    expect(snapRemapped.blocks[0].id).toBe('srv-1');
    expect(s0.blocks[0].id).toBe('b1');
  });
});

describe('computeSnapshotSyncOps & applySyncStepToSnapshot', () => {
  it('computes title, delete, add, patch, reorder ops and handles same-ID type swaps cleanly', () => {
    const confirmed: NoteSnapshot = {
      title: 'Old Title',
      blocks: [
        { id: 'b1', type: 'text', content: { text: 'Keep & edit', level: 'paragraph' }, position: 0 },
        { id: 'b2', type: 'text', content: { text: 'Will delete', level: 'paragraph' }, position: 1 },
        { id: 'b3', type: 'text', content: { text: 'Swap type', level: 'paragraph' }, position: 2 },
        { id: 'b4', type: 'text', content: { text: 'Same key order', level: 'h2' }, position: 3 },
      ],
    };

    const target: NoteSnapshot = {
      title: 'New Title',
      blocks: [
        { id: 'b4', type: 'text', content: { level: 'h2', text: 'Same key order' }, position: 0 },
        { id: 'b-new', type: 'text', content: { text: 'Inserted', level: 'paragraph' }, position: 1 },
        {
          id: 'b3',
          type: 'checklist',
          content: { items: [{ id: 'i1', text: 'Swap type', checked: false }] },
          position: 2,
        },
        { id: 'b1', type: 'text', content: { text: 'Edited!', level: 'paragraph' }, position: 3 },
      ],
    };

    const ops = computeSnapshotSyncOps(confirmed, target);

    expect(ops.titleChanged).toBe(true);
    expect(ops.targetTitle).toBe('New Title');
    expect(ops.deletedIds).toEqual(['b2', 'b3']);
    expect(ops.addedBlocks).toEqual([
      { block: target.blocks[1], targetIndex: 1 },
      { block: target.blocks[2], targetIndex: 2 },
    ]);
    expect(ops.updatedBlocks).toEqual([target.blocks[3]]);
    expect(ops.finalOrderIds).toEqual(['b4', 'b-new', 'b3', 'b1']);
    expect(ops.reorderNeeded).toBe(true);
  });

  it('sets reorderNeeded false for pure delete, pure append, single block, or empty target', () => {
    const two = makeTextSnapshot('T', [
      { id: 'a', text: 'A' },
      { id: 'b', text: 'B' },
    ]);
    const one = makeTextSnapshot('T', [{ id: 'a', text: 'A' }]);
    const three = makeTextSnapshot('T', [
      { id: 'a', text: 'A' },
      { id: 'b', text: 'B' },
      { id: 'c', text: 'C' },
    ]);
    const middleInsert = makeTextSnapshot('T', [
      { id: 'a', text: 'A' },
      { id: 'x', text: 'X' },
      { id: 'b', text: 'B' },
    ]);
    const empty = makeTextSnapshot('T', []);

    expect(computeSnapshotSyncOps(two, one).reorderNeeded).toBe(false);
    expect(computeSnapshotSyncOps(two, three).reorderNeeded).toBe(false);
    expect(computeSnapshotSyncOps(empty, one).reorderNeeded).toBe(false);
    expect(computeSnapshotSyncOps(one, empty).reorderNeeded).toBe(false);
    expect(computeSnapshotSyncOps(two, middleInsert).reorderNeeded).toBe(true);
    expect(
      computeSnapshotSyncOps(two, makeTextSnapshot('T', [{ id: 'b', text: 'B' }, { id: 'a', text: 'A' }]))
        .reorderNeeded
    ).toBe(true);
  });

  it('incrementally advances confirmed snapshot via applySyncStepToSnapshot', () => {
    let confirmed = makeTextSnapshot('Old', [
      { id: 'a', text: 'A' },
      { id: 'b', text: 'B' },
    ]);

    confirmed = applySyncStepToSnapshot(confirmed, { type: 'title', title: 'New' });
    expect(confirmed.title).toBe('New');

    confirmed = applySyncStepToSnapshot(confirmed, { type: 'delete', id: 'a' });
    expect(confirmed.blocks.map((b) => [b.id, b.position])).toEqual([['b', 0]]);

    confirmed = applySyncStepToSnapshot(confirmed, {
      type: 'add',
      block: { id: 'c', type: 'text', content: { text: 'C', level: 'paragraph' }, position: 0 },
      targetIndex: 0,
    });
    expect(confirmed.blocks.map((b) => [b.id, b.position])).toEqual([
      ['b', 0],
      ['c', 1],
    ]);

    confirmed = applySyncStepToSnapshot(confirmed, {
      type: 'patch',
      block: { id: 'b', type: 'text', content: { text: 'B2', level: 'h1' }, position: 0 },
    });
    expect(confirmed.blocks[0].content).toEqual({ text: 'B2', level: 'h1' });

    confirmed = applySyncStepToSnapshot(confirmed, {
      type: 'reorder',
      finalOrderIds: ['c', 'b'],
    });
    expect(confirmed.blocks.map((b) => [b.id, b.position])).toEqual([
      ['c', 0],
      ['b', 1],
    ]);
  });
});

describe('reconcileSnapshotStepByStep', () => {
  it('executes diffs sequentially, remaps minted IDs across target/history/confirmed, and reorders with server IDs', async () => {
    let confirmed: NoteSnapshot = makeTextSnapshot('Old', [
      { id: 'b1', text: 'One' },
      { id: 'b2', text: 'Two' },
    ]);
    let target: NoteSnapshot = makeTextSnapshot('New', [
      { id: 'local-1', text: 'Inserted' },
      { id: 'b1', text: 'One edited' },
    ]);
    let history = commitHistory(createHistory(confirmed), target, { mode: 'discrete' });

    const callOrder: string[] = [];
    const confirmedSteps: NoteSnapshot[] = [];

    const api: NoteSyncApiAdapter = {
      updateNoteTitle: vi.fn(async (title) => {
        callOrder.push(`title:${title}`);
      }),
      deleteBlock: vi.fn(async (id) => {
        callOrder.push(`delete:${id}`);
      }),
      addBlock: vi.fn(async (type, contentJson, position) => {
        callOrder.push(`add:${type}@${position}:${contentJson}`);
        return { id: 'srv-1' };
      }),
      patchBlock: vi.fn(async (id, contentJson) => {
        callOrder.push(`patch:${id}:${contentJson}`);
      }),
      reorderBlocks: vi.fn(async (ids) => {
        callOrder.push(`reorder:${ids.join(',')}`);
      }),
    };

    await reconcileSnapshotStepByStep(api, {
      getConfirmed: () => confirmed,
      setConfirmed: (next) => {
        confirmed = next;
        confirmedSteps.push(next);
      },
      getTarget: () => target,
      setTarget: (next) => {
        target = next;
      },
      onRemapId: (oldId, newId) => {
        history = remapBlockIdInHistory(history, oldId, newId);
      },
    });

    expect(callOrder).toEqual([
      'title:New',
      'delete:b2',
      'add:text@0:{"text":"Inserted","level":"paragraph"}',
      'patch:b1:{"text":"One edited","level":"paragraph"}',
      'reorder:srv-1,b1',
    ]);
    expect(confirmedSteps).toHaveLength(5);
    expect(areSnapshotsEqual(confirmed, target)).toBe(true);
    expect(target.blocks.map((b) => b.id)).toEqual(['srv-1', 'b1']);
    expect(history.present.blocks.map((b) => b.id)).toEqual(['srv-1', 'b1']);
  });

  it('preserves incremental progress on partial failure and retries ONLY remaining ops', async () => {
    let confirmed = makeTextSnapshot('Old', [
      { id: 'b1', text: 'One' },
      { id: 'b2', text: 'Two' },
    ]);
    let target = makeTextSnapshot('New', [
      { id: 'local-1', text: 'Inserted' },
      { id: 'b1', text: 'One edited' },
    ]);

    let failAdd = true;
    const api: NoteSyncApiAdapter = {
      updateNoteTitle: vi.fn(async () => {}),
      deleteBlock: vi.fn(async () => {}),
      addBlock: vi.fn(async () => {
        if (failAdd) {
          throw new Error('Network timeout');
        }
        return { id: 'srv-1' };
      }),
      patchBlock: vi.fn(async () => {}),
      reorderBlocks: vi.fn(async () => {}),
    };

    await expect(
      reconcileSnapshotStepByStep(api, {
        getConfirmed: () => confirmed,
        setConfirmed: (next) => {
          confirmed = next;
        },
        getTarget: () => target,
        setTarget: (next) => {
          target = next;
        },
      })
    ).rejects.toThrow('Network timeout');

    expect(api.updateNoteTitle).toHaveBeenCalledTimes(1);
    expect(api.deleteBlock).toHaveBeenCalledTimes(1);
    expect(api.addBlock).toHaveBeenCalledTimes(1);
    expect(api.patchBlock).not.toHaveBeenCalled();
    expect(api.reorderBlocks).not.toHaveBeenCalled();

    // Confirmed already reflects title + delete
    expect(confirmed.title).toBe('New');
    expect(confirmed.blocks.map((b) => b.id)).toEqual(['b1']);

    // Retry when network recovers: never repeats title or deleteBlock
    failAdd = false;
    await reconcileSnapshotStepByStep(api, {
      getConfirmed: () => confirmed,
      setConfirmed: (next) => {
        confirmed = next;
      },
      getTarget: () => target,
      setTarget: (next) => {
        target = next;
      },
    });

    expect(api.updateNoteTitle).toHaveBeenCalledTimes(1);
    expect(api.deleteBlock).toHaveBeenCalledTimes(1);
    expect(api.addBlock).toHaveBeenCalledTimes(2);
    expect(api.patchBlock).toHaveBeenCalledTimes(1);
    expect(api.reorderBlocks).toHaveBeenCalledTimes(1);
    expect(areSnapshotsEqual(confirmed, target)).toBe(true);
  });

  it('stops cleanly when isCancelled returns true', async () => {
    let confirmed = makeTextSnapshot('Old', [{ id: 'b1', text: 'One' }]);
    const target = makeTextSnapshot('New', [{ id: 'b1', text: 'Edited' }]);
    let cancelled = false;

    const api: NoteSyncApiAdapter = {
      updateNoteTitle: vi.fn(async () => {
        cancelled = true;
      }),
      deleteBlock: vi.fn(async () => {}),
      addBlock: vi.fn(async () => ({ id: 'srv' })),
      patchBlock: vi.fn(async () => {}),
      reorderBlocks: vi.fn(async () => {}),
    };

    await reconcileSnapshotStepByStep(api, {
      getConfirmed: () => confirmed,
      setConfirmed: (next) => {
        confirmed = next;
      },
      getTarget: () => target,
      isCancelled: () => cancelled,
    });

    expect(api.updateNoteTitle).toHaveBeenCalledTimes(1);
    expect(api.patchBlock).not.toHaveBeenCalled();
    expect(confirmed.title).toBe('New');
    expect((confirmed.blocks[0].content as TextBlockContent).text).toBe('One');
  });

  it('handles same-ID type swap with partial failure and retry without repeating deleteBlock', async () => {
    let confirmed: NoteSnapshot = makeTextSnapshot('T', [{ id: 'b1', text: 'Convert me' }]);
    let target: NoteSnapshot = {
      title: 'T',
      blocks: [
        {
          id: 'b1',
          type: 'checklist',
          content: { items: [{ id: 'i1', text: 'Convert me', checked: false }] },
          position: 0,
        },
      ],
    };

    let failAdd = true;
    const api: NoteSyncApiAdapter = {
      updateNoteTitle: vi.fn(async () => {}),
      deleteBlock: vi.fn(async () => {}),
      addBlock: vi.fn(async () => {
        if (failAdd) {
          throw new Error('Add failed');
        }
        return { id: 'srv-checklist' };
      }),
      patchBlock: vi.fn(async () => {}),
      reorderBlocks: vi.fn(async () => {}),
    };

    await expect(
      reconcileSnapshotStepByStep(api, {
        getConfirmed: () => confirmed,
        setConfirmed: (next) => {
          confirmed = next;
        },
        getTarget: () => target,
        setTarget: (next) => {
          target = next;
        },
      })
    ).rejects.toThrow('Add failed');

    expect(api.deleteBlock).toHaveBeenCalledTimes(1);
    expect(api.deleteBlock).toHaveBeenCalledWith('b1');
    expect(confirmed.blocks).toHaveLength(0);

    failAdd = false;
    await reconcileSnapshotStepByStep(api, {
      getConfirmed: () => confirmed,
      setConfirmed: (next) => {
        confirmed = next;
      },
      getTarget: () => target,
      setTarget: (next) => {
        target = next;
      },
    });

    expect(api.deleteBlock).toHaveBeenCalledTimes(1);
    expect(api.addBlock).toHaveBeenCalledTimes(2);
    expect(target.blocks[0].id).toBe('srv-checklist');
    expect(areSnapshotsEqual(confirmed, target)).toBe(true);
  });

  it('retries ONLY reorderBlocks when addBlock succeeded before reorderBlocks failed', async () => {
    let confirmed = makeTextSnapshot('T', [
      { id: 'b1', text: 'First' },
      { id: 'b2', text: 'Second' },
    ]);
    let target = makeTextSnapshot('T', [
      { id: 'b1', text: 'First' },
      { id: 'local-mid', text: 'Middle' },
      { id: 'b2', text: 'Second' },
    ]);

    let failReorder = true;
    const api: NoteSyncApiAdapter = {
      updateNoteTitle: vi.fn(async () => {}),
      deleteBlock: vi.fn(async () => {}),
      addBlock: vi.fn(async () => ({ id: 'srv-mid' })),
      patchBlock: vi.fn(async () => {}),
      reorderBlocks: vi.fn(async () => {
        if (failReorder) {
          throw new Error('Reorder failed');
        }
      }),
    };

    await expect(
      reconcileSnapshotStepByStep(api, {
        getConfirmed: () => confirmed,
        setConfirmed: (next) => {
          confirmed = next;
        },
        getTarget: () => target,
        setTarget: (next) => {
          target = next;
        },
      })
    ).rejects.toThrow('Reorder failed');

    expect(api.addBlock).toHaveBeenCalledTimes(1);
    expect(api.reorderBlocks).toHaveBeenCalledTimes(1);
    expect(api.reorderBlocks).toHaveBeenLastCalledWith(['b1', 'srv-mid', 'b2']);
    expect(confirmed.blocks.map((b) => b.id)).toEqual(['b1', 'b2', 'srv-mid']);
    expect(areSnapshotsEqual(confirmed, target)).toBe(false);

    failReorder = false;
    await reconcileSnapshotStepByStep(api, {
      getConfirmed: () => confirmed,
      setConfirmed: (next) => {
        confirmed = next;
      },
      getTarget: () => target,
      setTarget: (next) => {
        target = next;
      },
    });

    expect(api.addBlock).toHaveBeenCalledTimes(1);
    expect(api.reorderBlocks).toHaveBeenCalledTimes(2);
    expect(api.reorderBlocks).toHaveBeenLastCalledWith(['b1', 'srv-mid', 'b2']);
    expect(areSnapshotsEqual(confirmed, target)).toBe(true);
  });
});
