import type { BlockContent, BlockDto, BlockType } from '../types/block.js';
import { deepEqual, isPlainObject } from './valueEquality.js';

export interface NoteSnapshotBlock {
  id: string;
  type: BlockType;
  content: BlockContent;
  position: number;
}

export interface NoteSnapshot {
  title: string;
  blocks: NoteSnapshotBlock[];
}

export type HistoryCommitMode = 'coalesce' | 'discrete';

export interface HistoryCommitOptions {
  mode: HistoryCommitMode;
  coalesceKey?: string;
  timestamp?: number;
  coalesceWindowMs?: number;
  maxEntries?: number;
}

export interface NoteHistoryState {
  past: NoteSnapshot[];
  present: NoteSnapshot;
  future: NoteSnapshot[];
  lastCoalesceKey: string | null;
  lastCoalesceAt: number | null;
}

export type ConfirmedSyncStep =
  | { type: 'title'; title: string }
  | { type: 'delete'; id: string }
  | { type: 'add'; block: NoteSnapshotBlock; targetIndex: number }
  | { type: 'patch'; block: NoteSnapshotBlock }
  | { type: 'reorder'; finalOrderIds: string[] };

export interface SnapshotSyncOps {
  titleChanged: boolean;
  targetTitle: string;
  deletedIds: string[];
  addedBlocks: Array<{ block: NoteSnapshotBlock; targetIndex: number }>;
  updatedBlocks: NoteSnapshotBlock[];
  finalOrderIds: string[];
  reorderNeeded: boolean;
}

export interface NoteSyncApiAdapter {
  updateNoteTitle: (title: string) => Promise<void>;
  deleteBlock: (id: string) => Promise<void>;
  addBlock: (type: BlockType, contentJson: string, position: number) => Promise<{ id: string }>;
  patchBlock: (id: string, contentJson: string) => Promise<void>;
  reorderBlocks: (blockIds: string[]) => Promise<void>;
}

export interface ReconcileSnapshotCallbacks {
  getConfirmed: () => NoteSnapshot;
  setConfirmed: (next: NoteSnapshot) => void;
  getTarget: () => NoteSnapshot;
  setTarget?: (next: NoteSnapshot) => void;
  onRemapId?: (oldId: string, newId: string) => void;
  isCancelled?: () => boolean;
}

export type NoteSnapshotInputBlock = Pick<BlockDto, 'id' | 'type' | 'position'> & {
  content?: BlockContent;
  contentJson?: string;
};

const DEFAULT_COALESCE_WINDOW_MS = 700;
const DEFAULT_MAX_ENTRIES = 100;

function deepClone<T>(value: T): T {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => deepClone(item)) as unknown as T;
  }
  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (entry !== undefined) {
      result[key] = deepClone(entry);
    }
  }
  return result as T;
}

function cloneBlock(block: NoteSnapshotBlock): NoteSnapshotBlock {
  return {
    id: block.id,
    type: block.type,
    content: deepClone(block.content),
    position: block.position,
  };
}

function cloneSnapshot(snapshot: NoteSnapshot): NoteSnapshot {
  return {
    title: snapshot.title,
    blocks: snapshot.blocks.map(cloneBlock),
  };
}

function parseBlockContent(block: NoteSnapshotInputBlock): BlockContent {
  if (isPlainObject(block.content)) {
    return deepClone(block.content) as unknown as BlockContent;
  }
  if (typeof block.contentJson === 'string') {
    const trimmed = block.contentJson.trim();
    if (trimmed.length > 0) {
      try {
        const parsed: unknown = JSON.parse(trimmed);
        if (isPlainObject(parsed)) {
          return deepClone(parsed) as unknown as BlockContent;
        }
      } catch {
        // Fall through to empty object fallback on malformed contentJson.
      }
    }
  }
  return {} as BlockContent;
}

function capPastEntries(past: NoteSnapshot[], maxEntries: number): NoteSnapshot[] {
  if (maxEntries <= 0) {
    return [];
  }
  if (past.length <= maxEntries) {
    return past;
  }
  return past.slice(past.length - maxEntries);
}

function remapCoalesceKey(
  coalesceKey: string | null,
  oldId: string,
  newId: string
): string | null {
  if (!coalesceKey) {
    return coalesceKey;
  }
  const exact = `block:${oldId}`;
  if (coalesceKey === exact) {
    return `block:${newId}`;
  }
  const prefix = `block:${oldId}:`;
  if (coalesceKey.startsWith(prefix)) {
    return `block:${newId}:${coalesceKey.slice(prefix.length)}`;
  }
  return coalesceKey;
}

/**
 * Normalizes note title and blocks into a self-contained, deeply cloned snapshot.
 */
export function toNoteSnapshot(
  title: string,
  blocks: NoteSnapshotInputBlock[]
): NoteSnapshot {
  return {
    title,
    blocks: blocks.map((block, index) => ({
      id: block.id,
      type: block.type,
      content: parseBlockContent(block),
      position: index,
    })),
  };
}

/**
 * Checks deep structural equality between two note snapshots regardless of object key order.
 */
export function areSnapshotsEqual(a: NoteSnapshot, b: NoteSnapshot): boolean {
  if (a.title !== b.title || a.blocks.length !== b.blocks.length) {
    return false;
  }
  for (let i = 0; i < a.blocks.length; i++) {
    const blockA = a.blocks[i];
    const blockB = b.blocks[i];
    if (
      blockA.id !== blockB.id ||
      blockA.type !== blockB.type ||
      blockA.position !== blockB.position ||
      !deepEqual(blockA.content, blockB.content)
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Initializes an empty in-memory undo/redo history anchored at `initialSnapshot`.
 */
export function createHistory(initialSnapshot: NoteSnapshot): NoteHistoryState {
  return {
    past: [],
    present: cloneSnapshot(initialSnapshot),
    future: [],
    lastCoalesceKey: null,
    lastCoalesceAt: null,
  };
}

/**
 * Resets history to a fresh initial snapshot (e.g., on note switch or close).
 */
export function resetHistory(initialSnapshot: NoteSnapshot): NoteHistoryState {
  return createHistory(initialSnapshot);
}

/**
 * Commits a new snapshot onto history, coalescing continuous typing within `coalesceWindowMs`.
 */
export function commitHistory(
  state: NoteHistoryState,
  nextSnapshot: NoteSnapshot,
  options: HistoryCommitOptions
): NoteHistoryState {
  if (areSnapshotsEqual(state.present, nextSnapshot)) {
    return state;
  }

  const clonedNext = cloneSnapshot(nextSnapshot);
  const timestamp = options.timestamp ?? Date.now();
  const coalesceWindowMs = options.coalesceWindowMs ?? DEFAULT_COALESCE_WINDOW_MS;
  const maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
  const coalesceKey = options.coalesceKey;

  const shouldCoalesce =
    options.mode === 'coalesce' &&
    typeof coalesceKey === 'string' &&
    coalesceKey.length > 0 &&
    state.lastCoalesceKey === coalesceKey &&
    state.lastCoalesceAt !== null &&
    timestamp - state.lastCoalesceAt >= 0 &&
    timestamp - state.lastCoalesceAt <= coalesceWindowMs;

  if (shouldCoalesce) {
    return {
      past: capPastEntries(state.past, maxEntries),
      present: clonedNext,
      future: [],
      lastCoalesceKey: coalesceKey,
      lastCoalesceAt: timestamp,
    };
  }

  const nextPast = capPastEntries([...state.past, state.present], maxEntries);
  const hasCoalesceKey =
    options.mode === 'coalesce' && typeof coalesceKey === 'string' && coalesceKey.length > 0;

  return {
    past: nextPast,
    present: clonedNext,
    future: [],
    lastCoalesceKey: hasCoalesceKey ? coalesceKey : null,
    lastCoalesceAt: hasCoalesceKey ? timestamp : null,
  };
}

export function canUndo(state: NoteHistoryState): boolean {
  return state.past.length > 0;
}

export function canRedo(state: NoteHistoryState): boolean {
  return state.future.length > 0;
}

/**
 * Steps backward one history entry and seals any open coalesce window.
 */
export function undoHistory(state: NoteHistoryState): NoteHistoryState {
  if (!canUndo(state)) {
    return state;
  }
  const previous = state.past[state.past.length - 1];
  return {
    past: state.past.slice(0, -1),
    present: previous,
    future: [state.present, ...state.future],
    lastCoalesceKey: null,
    lastCoalesceAt: null,
  };
}

/**
 * Steps forward one history entry and seals any open coalesce window.
 */
export function redoHistory(state: NoteHistoryState): NoteHistoryState {
  if (!canRedo(state)) {
    return state;
  }
  const [next, ...restFuture] = state.future;
  return {
    past: [...state.past, state.present],
    present: next,
    future: restFuture,
    lastCoalesceKey: null,
    lastCoalesceAt: null,
  };
}

/**
 * Replaces `oldId` with `newId` in a snapshot without mutating the original.
 */
export function remapBlockIdInSnapshot(
  snapshot: NoteSnapshot,
  oldId: string,
  newId: string
): NoteSnapshot {
  if (oldId === newId || !snapshot.blocks.some((b) => b.id === oldId)) {
    return snapshot;
  }
  return {
    title: snapshot.title,
    blocks: snapshot.blocks.map((block) =>
      block.id === oldId ? { ...cloneBlock(block), id: newId } : cloneBlock(block)
    ),
  };
}

/**
 * Replaces `oldId` with `newId` across `past`, `present`, `future`, and matching `lastCoalesceKey`.
 */
export function remapBlockIdInHistory(
  state: NoteHistoryState,
  oldId: string,
  newId: string
): NoteHistoryState {
  if (oldId === newId) {
    return state;
  }
  return {
    past: state.past.map((snap) => remapBlockIdInSnapshot(snap, oldId, newId)),
    present: remapBlockIdInSnapshot(state.present, oldId, newId),
    future: state.future.map((snap) => remapBlockIdInSnapshot(snap, oldId, newId)),
    lastCoalesceKey: remapCoalesceKey(state.lastCoalesceKey, oldId, newId),
    lastCoalesceAt: state.lastCoalesceAt,
  };
}

/**
 * Diffs `confirmed` against `target` into ordered backend sync operations.
 */
export function computeSnapshotSyncOps(
  confirmed: NoteSnapshot,
  target: NoteSnapshot
): SnapshotSyncOps {
  const confirmedById = new Map(confirmed.blocks.map((b) => [b.id, b]));
  const targetById = new Map(target.blocks.map((b) => [b.id, b]));

  const deletedIds: string[] = [];
  for (const confirmedBlock of confirmed.blocks) {
    const targetBlock = targetById.get(confirmedBlock.id);
    // Backend PATCH cannot change block.type, so same-ID type swaps become delete + add.
    if (!targetBlock || targetBlock.type !== confirmedBlock.type) {
      deletedIds.push(confirmedBlock.id);
    }
  }

  const deletedSet = new Set(deletedIds);
  const addedBlocks: Array<{ block: NoteSnapshotBlock; targetIndex: number }> = [];
  const updatedBlocks: NoteSnapshotBlock[] = [];

  for (let i = 0; i < target.blocks.length; i++) {
    const targetBlock = target.blocks[i];
    const confirmedBlock = confirmedById.get(targetBlock.id);
    if (!confirmedBlock || deletedSet.has(targetBlock.id)) {
      addedBlocks.push({ block: cloneBlock(targetBlock), targetIndex: i });
    } else if (!deepEqual(confirmedBlock.content, targetBlock.content)) {
      updatedBlocks.push(cloneBlock(targetBlock));
    }
  }

  const finalOrderIds = target.blocks.map((b) => b.id);
  const simulatedIds = confirmed.blocks
    .filter((b) => !deletedSet.has(b.id))
    .map((b) => b.id);
  for (const { block } of addedBlocks) {
    simulatedIds.push(block.id);
  }

  const orderDiffersAfterAppends =
    simulatedIds.length !== finalOrderIds.length ||
    simulatedIds.some((id, idx) => id !== finalOrderIds[idx]);
  // Combined delete + add can leave stale server Position gaps that collide with new positions.
  const hasDeleteAndAdd = deletedIds.length > 0 && addedBlocks.length > 0;
  const reorderNeeded =
    finalOrderIds.length > 1 && (orderDiffersAfterAppends || hasDeleteAndAdd);

  return {
    titleChanged: confirmed.title !== target.title,
    targetTitle: target.title,
    deletedIds,
    addedBlocks,
    updatedBlocks,
    finalOrderIds,
    reorderNeeded,
  };
}

/**
 * Incrementally applies one confirmed server mutation step to a confirmed snapshot.
 */
export function applySyncStepToSnapshot(
  snapshot: NoteSnapshot,
  step: ConfirmedSyncStep
): NoteSnapshot {
  switch (step.type) {
    case 'title':
      return {
        title: step.title,
        blocks: snapshot.blocks.map(cloneBlock),
      };

    case 'delete':
      return {
        title: snapshot.title,
        blocks: snapshot.blocks
          .filter((b) => b.id !== step.id)
          .map((b, idx) => ({ ...cloneBlock(b), position: idx })),
      };

    case 'add': {
      // Server AddBlock appends without shifting existing rows, so model pre-reorder order here
      // to ensure failed/cancelled reorderBlocks is still detected and retried.
      const nextBlocks = snapshot.blocks
        .filter((b) => b.id !== step.block.id)
        .map(cloneBlock);
      nextBlocks.push(cloneBlock(step.block));
      return {
        title: snapshot.title,
        blocks: nextBlocks.map((b, idx) => ({ ...b, position: idx })),
      };
    }

    case 'patch':
      return {
        title: snapshot.title,
        blocks: snapshot.blocks.map((b, idx) =>
          b.id === step.block.id
            ? { ...cloneBlock(b), content: deepClone(step.block.content), position: idx }
            : { ...cloneBlock(b), position: idx }
        ),
      };

    case 'reorder': {
      const byId = new Map(snapshot.blocks.map((b) => [b.id, b]));
      const seen = new Set<string>();
      const ordered: NoteSnapshotBlock[] = [];
      for (const id of step.finalOrderIds) {
        const block = byId.get(id);
        if (block && !seen.has(id)) {
          seen.add(id);
          ordered.push(cloneBlock(block));
        }
      }
      for (const block of snapshot.blocks) {
        if (!seen.has(block.id)) {
          ordered.push(cloneBlock(block));
        }
      }
      return {
        title: snapshot.title,
        blocks: ordered.map((b, idx) => ({ ...b, position: idx })),
      };
    }
  }
}

/**
 * Sequentially reconciles `confirmed` toward `target` via `api`, advancing `setConfirmed`
 * after each successful call and remapping server-minted block IDs cleanly.
 */
export async function reconcileSnapshotStepByStep(
  api: NoteSyncApiAdapter,
  callbacks: ReconcileSnapshotCallbacks
): Promise<void> {
  if (callbacks.isCancelled?.()) {
    return;
  }

  const ops = computeSnapshotSyncOps(callbacks.getConfirmed(), callbacks.getTarget());
  const idMap = new Map<string, string>();

  if (ops.titleChanged) {
    if (callbacks.isCancelled?.()) {
      return;
    }
    await api.updateNoteTitle(ops.targetTitle);
    callbacks.setConfirmed(
      applySyncStepToSnapshot(callbacks.getConfirmed(), {
        type: 'title',
        title: ops.targetTitle,
      })
    );
  }

  for (const id of ops.deletedIds) {
    if (callbacks.isCancelled?.()) {
      return;
    }
    await api.deleteBlock(id);
    callbacks.setConfirmed(
      applySyncStepToSnapshot(callbacks.getConfirmed(), { type: 'delete', id })
    );
  }

  for (const { block, targetIndex } of ops.addedBlocks) {
    if (callbacks.isCancelled?.()) {
      return;
    }
    const created = await api.addBlock(
      block.type,
      JSON.stringify(block.content),
      targetIndex
    );
    const nextBlock: NoteSnapshotBlock = {
      ...cloneBlock(block),
      id: created.id,
    };
    if (created.id !== block.id) {
      idMap.set(block.id, created.id);
      if (callbacks.setTarget) {
        callbacks.setTarget(
          remapBlockIdInSnapshot(callbacks.getTarget(), block.id, created.id)
        );
      }
      callbacks.onRemapId?.(block.id, created.id);
    }
    callbacks.setConfirmed(
      applySyncStepToSnapshot(callbacks.getConfirmed(), {
        type: 'add',
        block: nextBlock,
        targetIndex,
      })
    );
  }

  for (const block of ops.updatedBlocks) {
    if (callbacks.isCancelled?.()) {
      return;
    }
    const liveId = idMap.get(block.id) ?? block.id;
    const liveBlock = liveId === block.id ? block : { ...block, id: liveId };
    await api.patchBlock(liveId, JSON.stringify(liveBlock.content));
    callbacks.setConfirmed(
      applySyncStepToSnapshot(callbacks.getConfirmed(), {
        type: 'patch',
        block: liveBlock,
      })
    );
  }

  if (ops.reorderNeeded && ops.finalOrderIds.length > 0) {
    if (callbacks.isCancelled?.()) {
      return;
    }
    const mappedFinalOrderIds = ops.finalOrderIds.map((id) => idMap.get(id) ?? id);
    await api.reorderBlocks(mappedFinalOrderIds);
    callbacks.setConfirmed(
      applySyncStepToSnapshot(callbacks.getConfirmed(), {
        type: 'reorder',
        finalOrderIds: mappedFinalOrderIds,
      })
    );
  }
}
