import { describe, expect, it } from 'vitest';
import {
  applySyncStepToSnapshot,
  areSnapshotsEqual,
  canRedo,
  canUndo,
  commitHistory,
  computeSnapshotSyncOps,
  createHistory,
  redoHistory,
  remapBlockIdInHistory,
  remapBlockIdInSnapshot,
  resetHistory,
  toNoteSnapshot,
  undoHistory,
} from '../src/index';
import type { BlockContent, NoteSnapshot, NoteSnapshotBlock } from '../src/index';

const textContent = (text: string): BlockContent => ({ text, level: 'paragraph' });

const block = (
  id: string,
  text: string,
  position: number,
  type: NoteSnapshotBlock['type'] = 'text',
): NoteSnapshotBlock => ({
  id,
  type,
  content: textContent(text),
  position,
});

const snapshot = (title: string, ...blocks: NoteSnapshotBlock[]): NoteSnapshot => ({
  title,
  blocks,
});

describe('toNoteSnapshot', () => {
  it('parses content or contentJson, strips server timestamps, deep-clones, and normalizes positions', () => {
    const sourceContent = {
      text: 'first',
      level: 'paragraph' as const,
      createdAt: 'volatile',
      nested: { updatedAt: 'volatile', value: 1 },
    };
    const source = [
      {
        id: 'one',
        type: 'text' as const,
        content: sourceContent,
        contentJson: '{"text":"ignored","level":"h1"}',
        position: 9,
        createdAt: 'server-created',
        updatedAt: 'server-updated',
      },
      {
        id: 'two',
        type: 'text' as const,
        content: undefined,
        contentJson: '{"text":"second","level":"h2","updatedAt":"volatile"}',
        position: 42,
      },
    ];

    const result = toNoteSnapshot('Title', source);
    sourceContent.nested.value = 2;
    source[0].id = 'mutated';
    source.push({
      id: 'three',
      type: 'text',
      content: textContent('third') as typeof source[0]['content'],
      contentJson: undefined,
      position: 12,
    });

    expect(result).toEqual({
      title: 'Title',
      blocks: [
        {
          id: 'one',
          type: 'text',
          content: {
            text: 'first',
            level: 'paragraph',
            nested: { value: 1 },
          },
          position: 0,
        },
        {
          id: 'two',
          type: 'text',
          content: { text: 'second', level: 'h2' },
          position: 1,
        },
      ],
    });
  });
});

describe('snapshot equality', () => {
  it('compares nested object keys independent of insertion order', () => {
    const first = snapshot('Title', {
      id: 'one',
      type: 'text',
      content: { text: 'same', level: 'paragraph', details: { a: 1, b: [2, 3] } } as BlockContent,
      position: 0,
    });
    const second = snapshot('Title', {
      id: 'one',
      type: 'text',
      content: { details: { b: [2, 3], a: 1 }, level: 'paragraph', text: 'same' } as BlockContent,
      position: 0,
    });

    expect(areSnapshotsEqual(first, second)).toBe(true);
    expect(areSnapshotsEqual(first, snapshot('Different title', ...first.blocks))).toBe(false);
    expect(areSnapshotsEqual(first, snapshot('Title', { ...first.blocks[0], position: 1 }))).toBe(false);
  });
});

describe('history transitions', () => {
  const initial = snapshot('Initial', block('a', 'one', 0));
  const edited = snapshot('Edited', block('a', 'two', 0));
  const later = snapshot('Later', block('a', 'three', 0));

  it('creates and resets an empty history around a cloned initial snapshot', () => {
    const history = createHistory(initial);
    expect(history).toEqual({
      past: [],
      present: initial,
      future: [],
      lastCoalesceKey: null,
      lastCoalesceAt: null,
    });
    expect(resetHistory(edited)).toEqual(createHistory(edited));
    const positioned = snapshot('Positioned', block('a', 'one', 7));
    expect(createHistory(positioned).present.blocks[0].position).toBe(7);
  });

  it('ignores identical snapshots and records discrete commits while clearing redo history', () => {
    const history = createHistory(initial);
    const unchanged = commitHistory(history, snapshot('Initial', block('a', 'one', 0)), {
      mode: 'discrete',
    });
    expect(areSnapshotsEqual(unchanged.present, initial)).toBe(true);
    expect(unchanged.past).toHaveLength(0);

    const withFuture = { ...history, future: [later] };
    const committed = commitHistory(withFuture, edited, { mode: 'discrete' });
    expect(committed.past).toEqual([initial]);
    expect(committed.present).toEqual(edited);
    expect(committed.future).toEqual([]);
    expect(committed.lastCoalesceKey).toBeNull();
  });

  it('coalesces same-key edits through 700ms and updates the coalescing timestamp', () => {
    const first = commitHistory(createHistory(initial), edited, {
      mode: 'coalesce',
      coalesceKey: 'block:a:text',
      timestamp: 1000,
    });
    const coalesced = commitHistory(first, later, {
      mode: 'coalesce',
      coalesceKey: 'block:a:text',
      timestamp: 1700,
    });

    expect(first.past).toEqual([initial]);
    expect(coalesced.past).toEqual([initial]);
    expect(coalesced.present).toEqual(later);
    expect(coalesced.lastCoalesceAt).toBe(1700);
    expect(coalesced.lastCoalesceKey).toBe('block:a:text');
  });

  it('starts a new history step when the key changes or the coalescing window expires', () => {
    const initialCommit = commitHistory(createHistory(initial), edited, {
      mode: 'coalesce',
      coalesceKey: 'block:a:text',
      timestamp: 1000,
    });
    const changedKey = commitHistory(initialCommit, later, {
      mode: 'coalesce',
      coalesceKey: 'block:b:text',
      timestamp: 1100,
    });
    expect(changedKey.past).toEqual([initial, edited]);

    const expired = commitHistory(initialCommit, later, {
      mode: 'coalesce',
      coalesceKey: 'block:a:text',
      timestamp: 1701,
    });
    expect(expired.past).toEqual([initial, edited]);
  });

  it('enforces explicit and default past-history limits', () => {
    let history = createHistory(initial);
    for (let index = 1; index <= 4; index += 1) {
      history = commitHistory(history, snapshot(`step ${index}`), {
        mode: 'discrete',
        maxEntries: 2,
      });
    }
    expect(history.past).toHaveLength(2);
    expect(history.past.map(({ title }) => title)).toEqual(['step 2', 'step 3']);

    history = createHistory(initial);
    for (let index = 1; index <= 101; index += 1) {
      history = commitHistory(history, snapshot(`step ${index}`), { mode: 'discrete' });
    }
    expect(history.past).toHaveLength(100);
  });

  it('moves snapshots between past, present, and future and seals coalescing windows', () => {
    const first = commitHistory(createHistory(initial), edited, {
      mode: 'coalesce',
      coalesceKey: 'block:a:text',
      timestamp: 1000,
    });
    const second = commitHistory(first, later, {
      mode: 'discrete',
    });

    expect(canUndo(second)).toBe(true);
    expect(canRedo(second)).toBe(false);
    const undone = undoHistory(second);
    expect(undone.present).toEqual(edited);
    expect(undone.past).toEqual([initial]);
    expect(undone.future).toEqual([later]);
    expect(undone.lastCoalesceKey).toBeNull();
    expect(undone.lastCoalesceAt).toBeNull();
    expect(canUndo(undone)).toBe(true);
    expect(canRedo(undone)).toBe(true);

    const redone = redoHistory(undone);
    expect(redone.present).toEqual(later);
    expect(redone.past).toEqual([initial, edited]);
    expect(redone.future).toEqual([]);
    expect(canRedo(redone)).toBe(false);
    const empty = createHistory(initial);
    expect(undoHistory(empty)).toBe(empty);
    expect(redoHistory(empty)).toBe(empty);
  });
});

describe('block ID remapping', () => {
  it('remaps block IDs throughout history and in the active coalescing key', () => {
    const oldSnapshot = snapshot('Old', block('old', 'before', 0));
    const newSnapshot = snapshot('New', block('old', 'after', 0));
    const history = {
      past: [oldSnapshot],
      present: newSnapshot,
      future: [oldSnapshot],
      lastCoalesceKey: 'block:old:content',
      lastCoalesceAt: 123,
    };

    expect(remapBlockIdInHistory(history, 'old', 'server-id')).toEqual({
      past: [snapshot('Old', block('server-id', 'before', 0))],
      present: snapshot('New', block('server-id', 'after', 0)),
      future: [snapshot('Old', block('server-id', 'before', 0))],
      lastCoalesceKey: 'block:server-id:content',
      lastCoalesceAt: 123,
    });
    expect(remapBlockIdInSnapshot(oldSnapshot, 'old', 'server-id')).toEqual(
      snapshot('Old', block('server-id', 'before', 0)),
    );
    expect(oldSnapshot.blocks[0].id).toBe('old');
  });
});

describe('snapshot sync operations', () => {
  it('detects titles, deletions, additions, content patches, type replacement, and target order', () => {
    const confirmed = snapshot(
      'Before',
      block('keep', 'old', 0),
      block('change-type', 'same', 1),
      block('delete', 'gone', 2),
      block('move-a', 'a', 3),
      block('move-b', 'b', 4),
    );
    const target = snapshot(
      'After',
      block('move-b', 'b', 0),
      block('keep', 'new', 1),
      block('added', 'new block', 2),
      block('change-type', 'same', 3, 'checklist'),
      block('move-a', 'a', 4),
    );

    expect(computeSnapshotSyncOps(confirmed, target)).toEqual({
      titleChanged: true,
      targetTitle: 'After',
      deletedIds: ['change-type', 'delete'],
      addedBlocks: [
        { block: target.blocks[2], targetIndex: 2 },
        { block: target.blocks[3], targetIndex: 3 },
      ],
      updatedBlocks: [target.blocks[1]],
      finalOrderIds: ['move-b', 'keep', 'added', 'change-type', 'move-a'],
      reorderNeeded: true,
    });
  });

  it('applies each sync step immutably and updates the confirmed snapshot', () => {
    const initial = snapshot('Before', block('a', 'old', 0), block('b', 'stay', 1));
    const targetBlock = block('a', 'new', 1);
    const deleted = applySyncStepToSnapshot(initial, { type: 'delete', id: 'b' });
    const added = applySyncStepToSnapshot(deleted, {
      type: 'add',
      block: block('c', 'added', 1),
      targetIndex: 1,
    });
    const patched = applySyncStepToSnapshot(added, { type: 'patch', block: targetBlock });
    const titled = applySyncStepToSnapshot(patched, { type: 'title', title: 'After' });
    const reordered = applySyncStepToSnapshot(titled, {
      type: 'reorder',
      finalOrderIds: ['c', 'a'],
    });

    expect(reordered).toEqual(snapshot('After', block('c', 'added', 0), { ...targetBlock, position: 1 }));
    expect(initial).toEqual(snapshot('Before', block('a', 'old', 0), block('b', 'stay', 1)));
  });

  it('re-diffs after partial completion without repeating a completed delete or add', () => {
    const initial = snapshot('Before', block('a', 'a', 0), block('b', 'b', 1), block('c', 'c', 2));
    const target = snapshot('After', block('c', 'c', 0), block('b', 'b', 1), block('new', 'new', 2));
    const originalOps = computeSnapshotSyncOps(initial, target);
    expect(originalOps.deletedIds).toEqual(['a']);

    const afterDelete = applySyncStepToSnapshot(initial, { type: 'delete', id: 'a' });
    const remaining = computeSnapshotSyncOps(afterDelete, target);
    expect(remaining.deletedIds).toEqual([]);
    expect(remaining.addedBlocks).toEqual([{ block: target.blocks[2], targetIndex: 2 }]);
    expect(remaining.reorderNeeded).toBe(true);

    const afterAdd = applySyncStepToSnapshot(afterDelete, {
      type: 'add',
      block: target.blocks[2],
      targetIndex: 2,
    });
    const afterAddOps = computeSnapshotSyncOps(afterAdd, target);
    expect(afterAddOps.deletedIds).toEqual([]);
    expect(afterAddOps.addedBlocks).toEqual([]);
    expect(afterAddOps.reorderNeeded).toBe(true);

    const afterReorder = applySyncStepToSnapshot(afterAdd, {
      type: 'reorder',
      finalOrderIds: target.blocks.map(({ id }) => id),
    });
    expect(computeSnapshotSyncOps(afterReorder, target).reorderNeeded).toBe(false);
  });
});
