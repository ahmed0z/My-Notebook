import { useEffect } from 'react';
import { act, render, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NoteSnapshot, TextBlockContent } from '@notebook/shared';
import { ApiClient } from '../src/api/client';
import { useWebNoteHistory } from '../src/components/editor/history/useWebNoteHistory';

vi.mock('../src/api/client', () => ({
  ApiClient: {
    updateNote: vi.fn().mockResolvedValue({}),
    patchBlock: vi.fn().mockResolvedValue({}),
    addBlock: vi.fn(),
    deleteBlock: vi.fn().mockResolvedValue(undefined),
    reorderBlocks: vi.fn().mockResolvedValue(undefined),
  },
}));

function makeSnapshot(
  title: string,
  entries: Array<{ id: string; text: string; level?: 'paragraph' | 'h1' | 'h2' | 'h3' }>
): NoteSnapshot {
  return {
    title,
    blocks: entries.map((entry, index) => ({
      id: entry.id,
      type: 'text',
      content: {
        text: entry.text,
        level: entry.level ?? 'paragraph',
      } satisfies TextBlockContent,
      position: index,
    })),
  };
}

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function flushMicrotasks(rounds: number = 6) {
  for (let i = 0; i < rounds; i++) {
    await Promise.resolve();
  }
}

describe('useWebNoteHistory', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(ApiClient.updateNote).mockResolvedValue({} as never);
    vi.mocked(ApiClient.patchBlock).mockResolvedValue({} as never);
    vi.mocked(ApiClient.deleteBlock).mockResolvedValue(undefined);
    vi.mocked(ApiClient.reorderBlocks).mockResolvedValue(undefined);
    vi.mocked(ApiClient.addBlock).mockResolvedValue({
      id: 'srv-default',
      noteId: 'note-1',
      type: 'text',
      content: { text: '', level: 'paragraph' },
      position: 0,
      createdAt: '',
      updatedAt: '',
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('seeds empty history on initialize/resetBaseline, coalesces vs pushes discrete commits, and isolates noteId switches', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-02T10:00:00.000Z'));

    const onBlocksRemapped = vi.fn();
    const onSyncSettled = vi.fn();

    const { result, rerender } = renderHook(
      ({ noteId }) =>
        useWebNoteHistory({
          noteId,
          onBlocksRemapped,
          onSyncSettled,
          retryDelaysMs: [10, 20],
        }),
      { initialProps: { noteId: 'note-1' } }
    );

    const s0 = makeSnapshot('Title', [{ id: 'b1', text: 'a' }]);
    const s1 = makeSnapshot('Title', [{ id: 'b1', text: 'ab' }]);
    const s2 = makeSnapshot('Title', [{ id: 'b1', text: 'abc' }]);
    const s3 = makeSnapshot('Title', [{ id: 'b1', text: 'abcd' }]);
    const s4 = makeSnapshot('Title', [{ id: 'b1', text: 'abcd!' }]);

    act(() => {
      result.current.initialize(s0);
    });

    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);
    expect(result.current.isSyncing).toBe(false);
    expect(result.current.syncError).toBe(false);

    // Coalesce within 700ms on same coalesceKey -> single undo step
    act(() => {
      result.current.recordSnapshot(s1, 'coalesce', 'block:b1');
    });
    expect(result.current.canUndo).toBe(true);

    act(() => {
      vi.advanceTimersByTime(300);
      result.current.recordSnapshot(s2, 'coalesce', 'block:b1');
    });

    // Undo once should restore s0 directly because s1 and s2 coalesced
    let restored: NoteSnapshot | null = null;
    await act(async () => {
      restored = result.current.undo();
      await flushMicrotasks();
    });
    expect(restored).toEqual(s0);
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(true);

    // Beyond 700ms and discrete mode push separate entries
    act(() => {
      result.current.initialize(s0);
      result.current.recordSnapshot(s1, 'coalesce', 'block:b1');
      vi.advanceTimersByTime(750);
      result.current.recordSnapshot(s2, 'coalesce', 'block:b1');
      result.current.recordSnapshot(s3, 'discrete');
      result.current.recordSnapshot(s4, 'discrete');
    });

    // Should be able to undo 4 discrete/split steps back to s0
    const undoneSnapshots: NoteSnapshot[] = [];
    await act(async () => {
      let next = result.current.undo();
      while (next !== null) {
        undoneSnapshots.push(next);
        next = result.current.undo();
      }
      await flushMicrotasks();
    });
    expect(undoneSnapshots).toEqual([s3, s2, s1, s0]);
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(true);

    // resetBaseline clears stacks
    act(() => {
      result.current.resetBaseline(s2);
    });
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);

    onSyncSettled.mockClear();
    onBlocksRemapped.mockClear();

    // Switch noteId while an in-flight addBlock from note-1 is pending and later rejects
    const sWithBlock = makeSnapshot('Note 1', [
      { id: 'b1', text: 'keep' },
      { id: 'b2', text: 'restore me' },
    ]);
    const sDeleted = makeSnapshot('Note 1', [{ id: 'b1', text: 'keep' }]);

    act(() => {
      result.current.initialize(sWithBlock);
      result.current.recordSnapshot(sDeleted, 'discrete');
      result.current.markConfirmedStep({ type: 'delete', id: 'b2' });
    });

    const staleAddDeferred = createDeferred<{
      id: string;
      noteId: string;
      type: string;
      content: unknown;
      position: number;
      createdAt: string;
      updatedAt: string;
    }>();
    vi.mocked(ApiClient.addBlock).mockReturnValueOnce(staleAddDeferred.promise as never);

    const staleStructuralTask = vi.fn().mockResolvedValue(undefined);
    let structuralPromise!: Promise<void>;

    await act(async () => {
      result.current.undo();
      structuralPromise = result.current.enqueueStructuralOp(staleStructuralTask);
      await flushMicrotasks();
    });

    expect(ApiClient.addBlock).toHaveBeenCalledTimes(1);
    expect(result.current.isSyncing).toBe(true);

    // Switch to note-2 before note-1's addBlock resolves or fails
    act(() => {
      rerender({ noteId: 'note-2' });
    });

    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);
    expect(result.current.isSyncing).toBe(false);
    expect(result.current.syncError).toBe(false);

    // Even if stale note-1 addBlock resolves with a minted ID, it must not remap or settle note-2
    await act(async () => {
      staleAddDeferred.resolve({
        id: 'srv-stale',
        noteId: 'note-1',
        type: 'text',
        content: { text: 'restore me', level: 'paragraph' },
        position: 1,
        createdAt: '',
        updatedAt: '',
      });
      await structuralPromise;
      await flushMicrotasks();
    });

    expect(onBlocksRemapped).not.toHaveBeenCalled();
    expect(staleStructuralTask).not.toHaveBeenCalled();
    expect(onSyncSettled).not.toHaveBeenCalled();
    expect(result.current.syncError).toBe(false);
    expect(result.current.isSyncing).toBe(false);

    // Also verify a rejecting in-flight request from note-2 does not set syncError on note-3
    act(() => {
      result.current.initialize(sWithBlock);
      result.current.recordSnapshot(sDeleted, 'discrete');
      result.current.markConfirmedStep({ type: 'delete', id: 'b2' });
    });

    const staleRejectDeferred = createDeferred<never>();
    vi.mocked(ApiClient.addBlock).mockReturnValueOnce(staleRejectDeferred.promise as never);

    await act(async () => {
      result.current.undo();
      await flushMicrotasks();
    });

    expect(ApiClient.addBlock).toHaveBeenCalledTimes(2);

    act(() => {
      rerender({ noteId: 'note-3' });
    });

    await act(async () => {
      staleRejectDeferred.reject(new Error('Stale network failure'));
      await flushMicrotasks();
      await vi.advanceTimersByTimeAsync(50);
    });

    expect(result.current.syncError).toBe(false);
    expect(result.current.isSyncing).toBe(false);
    expect(onSyncSettled).not.toHaveBeenCalled();
    // Stale note-2 failure must not schedule or execute backoff retries on note-3
    expect(ApiClient.addBlock).toHaveBeenCalledTimes(2);
  });

  it('invokes onBeforeReconcile synchronously before undo() and redo() return the target NoteSnapshot', async () => {
    const events: string[] = [];
    const timerCancelMock = vi.fn(() => {
      events.push('onBeforeReconcile');
    });

    const deferredPatch = createDeferred<Record<string, unknown>>();
    vi.mocked(ApiClient.patchBlock).mockImplementation(() => {
      events.push('ApiClient.patchBlock');
      return deferredPatch.promise as never;
    });

    const { result } = renderHook(() =>
      useWebNoteHistory({
        noteId: 'note-1',
        onBeforeReconcile: timerCancelMock,
      })
    );

    const s0 = makeSnapshot('Title', [{ id: 'b1', text: 'first' }]);
    const s1 = makeSnapshot('Title', [{ id: 'b1', text: 'second' }]);

    act(() => {
      result.current.initialize(s0);
      result.current.recordSnapshot(s1, 'discrete');
      result.current.markConfirmedStep({
        type: 'patch',
        block: s1.blocks[0],
      });
    });

    // No-op redo should return null and not trigger onBeforeReconcile
    let noopRedo: NoteSnapshot | null = null;
    act(() => {
      noopRedo = result.current.redo();
    });
    expect(noopRedo).toBeNull();
    expect(timerCancelMock).not.toHaveBeenCalled();

    let undoTarget: NoteSnapshot | null = null;
    await act(async () => {
      undoTarget = result.current.undo();
      events.push('undo:returned');
      await flushMicrotasks();
    });

    expect(undoTarget).toEqual(s0);
    expect(events).toEqual([
      'onBeforeReconcile',
      'undo:returned',
      'ApiClient.patchBlock',
    ]);
    expect(timerCancelMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      deferredPatch.resolve({});
      await flushMicrotasks();
    });

    events.length = 0;
    const deferredRedoPatch = createDeferred<Record<string, unknown>>();
    vi.mocked(ApiClient.patchBlock).mockImplementation(() => {
      events.push('ApiClient.patchBlock:redo');
      return deferredRedoPatch.promise as never;
    });

    let redoTarget: NoteSnapshot | null = null;
    await act(async () => {
      redoTarget = result.current.redo();
      events.push('redo:returned');
      await flushMicrotasks();
    });

    expect(redoTarget).toEqual(s1);
    expect(timerCancelMock).toHaveBeenCalledTimes(2);
    expect(events).toEqual([
      'onBeforeReconcile',
      'redo:returned',
      'ApiClient.patchBlock:redo',
    ]);

    await act(async () => {
      deferredRedoPatch.resolve({});
      await flushMicrotasks();
    });

    // No-op undo at base returns null without firing onBeforeReconcile again
    act(() => {
      result.current.undo();
    });
    await act(async () => {
      await flushMicrotasks();
    });
    let noopUndo: NoteSnapshot | null = null;
    act(() => {
      noopUndo = result.current.undo();
    });
    expect(noopUndo).toBeNull();
    expect(timerCancelMock).toHaveBeenCalledTimes(3);
  });

  it('remaps server-minted block ID on undo(delete) and uses the remapped ID on subsequent redo()', async () => {
    const onBlocksRemapped = vi.fn();
    const onSyncSettled = vi.fn();

    vi.mocked(ApiClient.addBlock).mockResolvedValueOnce({
      id: 'srv-2',
      noteId: 'note-1',
      type: 'text',
      content: { text: 'Second', level: 'paragraph' },
      position: 1,
      createdAt: '',
      updatedAt: '',
    });

    const { result } = renderHook(() =>
      useWebNoteHistory({
        noteId: 'note-1',
        onBlocksRemapped,
        onSyncSettled,
      })
    );

    const s0 = makeSnapshot('Title', [
      { id: 'b1', text: 'First' },
      { id: 'b2', text: 'Second v1' },
    ]);
    const s1 = makeSnapshot('Title', [
      { id: 'b1', text: 'First' },
      { id: 'b2', text: 'Second v2' },
    ]);
    const s2 = makeSnapshot('Title', [{ id: 'b1', text: 'First' }]);

    act(() => {
      result.current.initialize(s0);
      result.current.recordSnapshot(s1, 'discrete');
      result.current.recordSnapshot(s2, 'discrete');
      result.current.markConfirmedStep({ type: 'patch', block: s1.blocks[1] });
      result.current.markConfirmedStep({ type: 'delete', id: 'b2' });
    });

    let undone: NoteSnapshot | null = null;
    await act(async () => {
      undone = result.current.undo();
      await flushMicrotasks();
    });

    expect(undone).toEqual(s1);
    expect(ApiClient.addBlock).toHaveBeenCalledTimes(1);
    expect(ApiClient.addBlock).toHaveBeenCalledWith(
      'note-1',
      'text',
      JSON.stringify({ text: 'Second v2', level: 'paragraph' }),
      1
    );
    expect(onBlocksRemapped).toHaveBeenCalledTimes(1);
    expect(onBlocksRemapped).toHaveBeenCalledWith('b2', 'srv-2');
    expect(onSyncSettled).toHaveBeenCalledTimes(1);

    // Subsequent undo() to s0 must use remapped 'srv-2' from history (patchBlock, not delete+add)
    let undoneToS0: NoteSnapshot | null = null;
    await act(async () => {
      undoneToS0 = result.current.undo();
      await flushMicrotasks();
    });

    expect(undoneToS0).toEqual(
      makeSnapshot('Title', [
        { id: 'b1', text: 'First' },
        { id: 'srv-2', text: 'Second v1' },
      ])
    );
    expect(ApiClient.patchBlock).toHaveBeenCalledTimes(1);
    expect(ApiClient.patchBlock).toHaveBeenCalledWith('srv-2', {
      contentJson: JSON.stringify({ text: 'Second v1', level: 'paragraph' }),
    });
    expect(ApiClient.deleteBlock).not.toHaveBeenCalled();
    expect(ApiClient.addBlock).toHaveBeenCalledTimes(1);

    // Redo back to s1 patches 'srv-2', then redo to s2 deletes 'srv-2'
    await act(async () => {
      result.current.redo();
      await flushMicrotasks();
    });
    expect(ApiClient.patchBlock).toHaveBeenCalledTimes(2);
    expect(ApiClient.patchBlock).toHaveBeenLastCalledWith('srv-2', {
      contentJson: JSON.stringify({ text: 'Second v2', level: 'paragraph' }),
    });

    let redone: NoteSnapshot | null = null;
    await act(async () => {
      redone = result.current.redo();
      await flushMicrotasks();
    });

    expect(redone).toEqual(s2);
    expect(ApiClient.deleteBlock).toHaveBeenCalledTimes(1);
    expect(ApiClient.deleteBlock).toHaveBeenCalledWith('srv-2');
    expect(onSyncSettled).toHaveBeenCalledTimes(4);
  });

  it('serializes rapid undo() followed immediately by redo() through queueRef as addBlock -> remap -> deleteBlock', async () => {
    const executionLog: string[] = [];
    const addDeferred = createDeferred<{
      id: string;
      noteId: string;
      type: string;
      content: unknown;
      position: number;
      createdAt: string;
      updatedAt: string;
    }>();

    vi.mocked(ApiClient.addBlock).mockImplementation(() => {
      executionLog.push('addBlock:start');
      return addDeferred.promise as never;
    });
    vi.mocked(ApiClient.deleteBlock).mockImplementation(async (id: string) => {
      executionLog.push(`deleteBlock:${id}`);
    });

    const onBlocksRemapped = vi.fn((oldId: string, newId: string) => {
      executionLog.push(`remap:${oldId}->${newId}`);
    });
    const onSyncSettled = vi.fn(() => {
      executionLog.push('settled');
    });

    const { result } = renderHook(() =>
      useWebNoteHistory({
        noteId: 'note-1',
        onBlocksRemapped,
        onSyncSettled,
      })
    );

    const s0 = makeSnapshot('Title', [
      { id: 'b1', text: 'First' },
      { id: 'b2', text: 'Second' },
    ]);
    const s1 = makeSnapshot('Title', [{ id: 'b1', text: 'First' }]);

    act(() => {
      result.current.initialize(s0);
      result.current.recordSnapshot(s1, 'discrete');
      result.current.markConfirmedStep({ type: 'delete', id: 'b2' });
    });

    let structuralPromise!: Promise<void>;
    await act(async () => {
      result.current.undo();
      result.current.redo();
      structuralPromise = result.current.enqueueStructuralOp(async () => {
        executionLog.push('structuralOp');
      });
      await flushMicrotasks();
    });

    // While addBlock is still pending, neither deleteBlock nor structuralOp may execute
    expect(executionLog).toEqual(['addBlock:start']);
    expect(ApiClient.deleteBlock).not.toHaveBeenCalled();
    expect(result.current.isSyncing).toBe(true);

    await act(async () => {
      addDeferred.resolve({
        id: 'srv-2',
        noteId: 'note-1',
        type: 'text',
        content: { text: 'Second', level: 'paragraph' },
        position: 1,
        createdAt: '',
        updatedAt: '',
      });
      await structuralPromise;
      await flushMicrotasks();
    });

    expect(executionLog).toEqual([
      'addBlock:start',
      'remap:b2->srv-2',
      'deleteBlock:srv-2',
      'settled',
      'structuralOp',
    ]);
    expect(result.current.isSyncing).toBe(false);
    expect(result.current.syncError).toBe(false);
  });

  it('preserves partial reconciliation progress on failure, auto-retries remaining ops via backoff, and completes via manual retrySync()', async () => {
    vi.useFakeTimers();

    const onBlocksRemapped = vi.fn();
    const onSyncSettled = vi.fn();

    // Confirmed state has [b1, b3]; target undo state has [b2, b1]
    // -> deleteBlock('b3') succeeds, addBlock('b2') fails initially + 2 auto-retries, then manual retrySync() finishes addBlock -> 'srv-2' + reorderBlocks(['srv-2', 'b1'])
    let addAttempts = 0;
    vi.mocked(ApiClient.addBlock).mockImplementation(async () => {
      addAttempts += 1;
      if (addAttempts <= 3) {
        throw new Error(`Transient error #${addAttempts}`);
      }
      return {
        id: 'srv-2',
        noteId: 'note-1',
        type: 'text',
        content: { text: 'Restored top block', level: 'paragraph' },
        position: 0,
        createdAt: '',
        updatedAt: '',
      };
    });

    const { result } = renderHook(() =>
      useWebNoteHistory({
        noteId: 'note-1',
        onBlocksRemapped,
        onSyncSettled,
        retryDelaysMs: [10, 20],
      })
    );

    const s0 = makeSnapshot('Title', [
      { id: 'b2', text: 'Restored top block' },
      { id: 'b1', text: 'Base block' },
    ]);
    const s1 = makeSnapshot('Title', [
      { id: 'b1', text: 'Base block' },
      { id: 'b3', text: 'Replaced block' },
    ]);

    act(() => {
      result.current.initialize(s0);
      result.current.recordSnapshot(s1, 'discrete');
      result.current.markConfirmedStep({ type: 'delete', id: 'b2' });
      result.current.markConfirmedStep({
        type: 'add',
        block: s1.blocks[1],
        targetIndex: 1,
      });
      result.current.markConfirmedStep({
        type: 'reorder',
        finalOrderIds: ['b1', 'b3'],
      });
    });

    // Initial undo attempt: deleteBlock('b3') succeeds, addBlock fails
    await act(async () => {
      result.current.undo();
      await flushMicrotasks();
    });

    expect(ApiClient.deleteBlock).toHaveBeenCalledTimes(1);
    expect(ApiClient.deleteBlock).toHaveBeenCalledWith('b3');
    expect(ApiClient.addBlock).toHaveBeenCalledTimes(1);
    expect(ApiClient.reorderBlocks).not.toHaveBeenCalled();
    expect(result.current.syncError).toBe(true);
    expect(result.current.isSyncing).toBe(false);
    expect(onSyncSettled).not.toHaveBeenCalled();

    // Auto-retry #1 at 10ms: must NOT repeat deleteBlock('b3')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
      await flushMicrotasks();
    });

    expect(ApiClient.deleteBlock).toHaveBeenCalledTimes(1);
    expect(ApiClient.addBlock).toHaveBeenCalledTimes(2);
    expect(ApiClient.reorderBlocks).not.toHaveBeenCalled();
    expect(result.current.syncError).toBe(true);

    // Auto-retry #2 at +20ms: must NOT repeat deleteBlock('b3')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20);
      await flushMicrotasks();
    });

    expect(ApiClient.deleteBlock).toHaveBeenCalledTimes(1);
    expect(ApiClient.addBlock).toHaveBeenCalledTimes(3);
    expect(ApiClient.reorderBlocks).not.toHaveBeenCalled();
    expect(result.current.syncError).toBe(true);

    // Auto-retries exhausted: advancing further triggers no more attempts
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
      await flushMicrotasks();
    });

    expect(ApiClient.addBlock).toHaveBeenCalledTimes(3);
    expect(result.current.syncError).toBe(true);
    expect(onSyncSettled).not.toHaveBeenCalled();

    // Manual retrySync() completes remaining addBlock + reorderBlocks cleanly
    await act(async () => {
      await result.current.retrySync();
      await flushMicrotasks();
    });

    expect(ApiClient.deleteBlock).toHaveBeenCalledTimes(1);
    expect(ApiClient.addBlock).toHaveBeenCalledTimes(4);
    expect(onBlocksRemapped).toHaveBeenCalledWith('b2', 'srv-2');
    expect(ApiClient.reorderBlocks).toHaveBeenCalledTimes(1);
    expect(ApiClient.reorderBlocks).toHaveBeenCalledWith('note-1', ['srv-2', 'b1']);
    expect(result.current.syncError).toBe(false);
    expect(result.current.isSyncing).toBe(false);
    expect(onSyncSettled).toHaveBeenCalledTimes(1);
  });

  it('advances confirmed snapshot via markConfirmedStep so retry after failure preserves confirmed prior writes', async () => {
    const onSyncSettled = vi.fn();

    let failAdd = true;
    vi.mocked(ApiClient.addBlock).mockImplementation(async () => {
      if (failAdd) {
        throw new Error('Temporary outage');
      }
      return {
        id: 'srv-2',
        noteId: 'note-1',
        type: 'text',
        content: { text: 'Second', level: 'paragraph' },
        position: 1,
        createdAt: '',
        updatedAt: '',
      };
    });

    const { result } = renderHook(() =>
      useWebNoteHistory({
        noteId: 'note-1',
        onSyncSettled,
        retryDelaysMs: [],
      })
    );

    const s0 = makeSnapshot('Initial Title', [
      { id: 'b1', text: 'First' },
      { id: 'b2', text: 'Second' },
    ]);
    const s1 = makeSnapshot('Initial Title', [{ id: 'b1', text: 'First' }]);
    const s2 = makeSnapshot('Updated Title', [{ id: 'b1', text: 'First edited' }]);

    // Initialize at s0, delete b2 -> confirmed moves to s1, then undo() fails to re-add b2
    act(() => {
      result.current.initialize(s0);
      result.current.recordSnapshot(s1, 'discrete');
      result.current.markConfirmedStep({ type: 'delete', id: 'b2' });
    });

    await act(async () => {
      result.current.undo();
      await flushMicrotasks();
    });

    expect(result.current.syncError).toBe(true);
    expect(ApiClient.addBlock).toHaveBeenCalledTimes(1);

    // Normal edit happens on title + b1 and its autosave confirms via markConfirmedStep
    const s2WithPendingB2 = makeSnapshot('Updated Title', [
      { id: 'b1', text: 'First edited' },
      { id: 'b2', text: 'Second' },
    ]);

    act(() => {
      result.current.recordSnapshot(s2WithPendingB2, 'discrete');
      result.current.markConfirmedStep({ type: 'title', title: s2.title });
      result.current.markConfirmedStep({ type: 'patch', block: s2.blocks[0] });
    });

    // Network recovers -> manual retrySync() should ONLY add b2, never re-patching b1 or updating title
    failAdd = false;
    await act(async () => {
      await result.current.retrySync();
      await flushMicrotasks();
    });

    expect(ApiClient.updateNote).not.toHaveBeenCalled();
    expect(ApiClient.patchBlock).not.toHaveBeenCalled();
    expect(ApiClient.addBlock).toHaveBeenCalledTimes(2);
    expect(ApiClient.reorderBlocks).not.toHaveBeenCalled();
    expect(result.current.syncError).toBe(false);
    expect(onSyncSettled).toHaveBeenCalledTimes(1);
  });

  it('auto-retry recovery clears syncError, unmount cancels pending retry timer, and enqueueStructuralOp preserves pending auto-retry', async () => {
    vi.useFakeTimers();
    const onSyncSettled = vi.fn();

    let addAttempt = 0;
    vi.mocked(ApiClient.addBlock).mockImplementation(async () => {
      addAttempt += 1;
      if (addAttempt === 1) {
        throw new Error('First failure');
      }
      return {
        id: 'srv-recovered',
        noteId: 'note-1',
        type: 'text',
        content: { text: 'Second', level: 'paragraph' },
        position: 1,
        createdAt: '',
        updatedAt: '',
      };
    });

    const { result, unmount } = renderHook(() =>
      useWebNoteHistory({
        noteId: 'note-1',
        onSyncSettled,
        retryDelaysMs: [25, 50],
      })
    );

    const s0 = makeSnapshot('Title', [
      { id: 'b1', text: 'First' },
      { id: 'b2', text: 'Second' },
    ]);
    const s1 = makeSnapshot('Title', [{ id: 'b1', text: 'First' }]);
    const s2 = makeSnapshot('Title', [{ id: 'b1', text: 'First updated' }]);

    act(() => {
      result.current.initialize(s0);
      result.current.recordSnapshot(s1, 'discrete');
      result.current.markConfirmedStep({ type: 'delete', id: 'b2' });
    });

    // Initial undo fails -> schedules auto-retry at 25ms
    await act(async () => {
      result.current.undo();
      await flushMicrotasks();
    });

    expect(result.current.syncError).toBe(true);
    expect(ApiClient.addBlock).toHaveBeenCalledTimes(1);

    // Running a structural/queued op while a backoff retry timer is pending must NOT cancel the pending auto-retry
    const s0Updated = makeSnapshot('Title', [
      { id: 'b1', text: 'First updated' },
      { id: 'b2', text: 'Second' },
    ]);
    await act(async () => {
      result.current.recordSnapshot(s0Updated, 'discrete');
      await result.current.enqueueStructuralOp(async () => {
        await ApiClient.patchBlock('b1', {
          contentJson: JSON.stringify(s2.blocks[0].content),
        });
        result.current.markConfirmedStep({ type: 'patch', block: s2.blocks[0] });
      });
    });

    expect(ApiClient.patchBlock).toHaveBeenCalledTimes(1);

    // Advancing 25ms triggers the preserved auto-retry, which succeeds and clears syncError
    await act(async () => {
      await vi.advanceTimersByTimeAsync(25);
      await flushMicrotasks();
    });

    expect(ApiClient.addBlock).toHaveBeenCalledTimes(2);
    expect(result.current.syncError).toBe(false);
    expect(result.current.isSyncing).toBe(false);
    expect(onSyncSettled).toHaveBeenCalledTimes(1);

    // Now test unmount cancels a pending retry timer
    const sWithB3 = makeSnapshot('Title', [
      { id: 'b1', text: 'First updated' },
      { id: 'b3', text: 'Third' },
    ]);
    act(() => {
      result.current.initialize(s1);
      result.current.recordSnapshot(sWithB3, 'discrete');
      result.current.markConfirmedStep({
        type: 'add',
        block: sWithB3.blocks[1],
        targetIndex: 1,
      });
    });

    vi.mocked(ApiClient.deleteBlock).mockRejectedValueOnce(new Error('Transient delete error'));
    await act(async () => {
      result.current.undo();
      await flushMicrotasks();
    });

    expect(ApiClient.deleteBlock).toHaveBeenCalledTimes(1);
    expect(result.current.syncError).toBe(true);

    unmount();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
      await flushMicrotasks();
    });

    expect(ApiClient.deleteBlock).toHaveBeenCalledTimes(1);
  });

  it('preserves child-effect initialize() on noteId switch, caps history at 100 entries, and tracks title edits', async () => {
    function ChildLoader({
      noteId,
      snapshot,
      onInitialize,
    }: {
      noteId: string;
      snapshot: NoteSnapshot;
      onInitialize: (snap: NoteSnapshot) => void;
    }) {
      useEffect(() => {
        onInitialize(snapshot);
      }, [noteId, snapshot, onInitialize]);
      return null;
    }

    let latestController!: ReturnType<typeof useWebNoteHistory>;
    function Host({
      noteId,
      snapshot,
    }: {
      noteId: string;
      snapshot: NoteSnapshot;
    }) {
      const controller = useWebNoteHistory({ noteId });
      latestController = controller;
      return (
        <ChildLoader
          noteId={noteId}
          snapshot={snapshot}
          onInitialize={controller.initialize}
        />
      );
    }

    const note1Snap = makeSnapshot('Note 1', [{ id: 'b1', text: 'one' }]);
    const note2Snap = makeSnapshot('Note 2', [{ id: 'b2', text: 'two' }]);

    const { rerender } = render(<Host noteId="note-1" snapshot={note1Snap} />);
    rerender(<Host noteId="note-2" snapshot={note2Snap} />);

    // Child useEffect ran before parent useEffect; note2Snap baseline must NOT be wiped to empty
    const editedNote2 = makeSnapshot('Note 2 Renamed', [{ id: 'b2', text: 'two' }]);
    act(() => {
      latestController.recordSnapshot(editedNote2, 'discrete');
      latestController.markConfirmedStep({ type: 'title', title: 'Note 2 Renamed' });
    });

    let undone: NoteSnapshot | null = null;
    await act(async () => {
      undone = latestController.undo();
      await flushMicrotasks();
    });

    expect(undone).toEqual(note2Snap);
    expect(ApiClient.updateNote).toHaveBeenCalledWith('note-2', { title: 'Note 2' });
    expect(ApiClient.deleteBlock).not.toHaveBeenCalled();

    // Verify maxEntries = 100 cap in useWebNoteHistory
    act(() => {
      latestController.initialize(makeSnapshot('Base', [{ id: 'b2', text: 'v0' }]));
      for (let i = 1; i <= 105; i++) {
        latestController.recordSnapshot(
          makeSnapshot('Base', [{ id: 'b2', text: `v${i}` }]),
          'discrete'
        );
      }
    });

    let undoCount = 0;
    let earliest: NoteSnapshot | null = null;
    await act(async () => {
      let step = latestController.undo();
      while (step !== null) {
        earliest = step;
        undoCount += 1;
        step = latestController.undo();
      }
      await flushMicrotasks();
    });

    expect(undoCount).toBe(100);
    expect(earliest).toEqual(makeSnapshot('Base', [{ id: 'b2', text: 'v5' }]));
  });
});
