import type { BlockContent, BlockDto, BlockType } from '../types/block.js';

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

export interface SnapshotSyncOps {
  titleChanged: boolean;
  targetTitle: string;
  deletedIds: string[];
  addedBlocks: Array<{ block: NoteSnapshotBlock; targetIndex: number }>;
  updatedBlocks: NoteSnapshotBlock[];
  finalOrderIds: string[];
  reorderNeeded: boolean;
}

type SnapshotSyncStep =
  | { type: 'title'; title: string }
  | { type: 'delete'; id: string }
  | { type: 'add'; block: NoteSnapshotBlock; targetIndex: number }
  | { type: 'patch'; block: NoteSnapshotBlock }
  | { type: 'reorder'; finalOrderIds: string[] };

const DEFAULT_COALESCE_WINDOW_MS = 700;
const DEFAULT_MAX_HISTORY_ENTRIES = 100;

function cloneSnapshotValue<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => cloneSnapshotValue(item)) as T;
  }

  if (value !== null && typeof value === 'object') {
    const clone: Record<string, unknown> = {};
    for (const [key, nestedValue] of Object.entries(value as Record<string, unknown>)) {
      if (key !== 'createdAt' && key !== 'updatedAt') {
        clone[key] = cloneSnapshotValue(nestedValue);
      }
    }
    return clone as T;
  }

  return value;
}

function cloneSnapshot(snapshot: NoteSnapshot): NoteSnapshot {
  return {
    title: snapshot.title,
    blocks: snapshot.blocks.map(cloneBlock),
  };
}

function cloneBlock(block: NoteSnapshotBlock): NoteSnapshotBlock {
  return {
    id: block.id,
    type: block.type,
    content: cloneSnapshotValue(block.content),
    position: block.position,
  };
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) {
    return true;
  }

  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    return a.every((value, index) => valuesEqual(value, b[index]));
  }

  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    return false;
  }

  const aKeys = Object.keys(a as Record<string, unknown>).sort();
  const bKeys = Object.keys(b as Record<string, unknown>).sort();
  if (aKeys.length !== bKeys.length || aKeys.some((key, index) => key !== bKeys[index])) {
    return false;
  }

  return aKeys.every((key) =>
    valuesEqual(
      (a as Record<string, unknown>)[key],
      (b as Record<string, unknown>)[key],
    ),
  );
}

function normalizeBlockPositions(blocks: NoteSnapshotBlock[]): NoteSnapshotBlock[] {
  return blocks.map((block, position) => ({ ...block, position }));
}

function trimPast(past: NoteSnapshot[], maxEntries: number): NoteSnapshot[] {
  const limit = Number.isFinite(maxEntries) ? Math.max(0, Math.floor(maxEntries)) : 0;
  return limit === 0 ? [] : past.slice(-limit);
}

export function toNoteSnapshot(
  title: string,
  blocks: Array<Pick<BlockDto, 'id' | 'type' | 'content' | 'position'> & { contentJson?: string }>,
): NoteSnapshot {
  return {
    title,
    blocks: blocks.map((block, position) => ({
      id: block.id,
      type: block.type,
      content: cloneSnapshotValue(
        block.content ?? (block.contentJson === undefined ? {} : JSON.parse(block.contentJson)),
      ) as BlockContent,
      position,
    })),
  };
}

export function areSnapshotsEqual(a: NoteSnapshot, b: NoteSnapshot): boolean {
  return valuesEqual(a, b);
}

export function createHistory(initialSnapshot: NoteSnapshot): NoteHistoryState {
  return {
    past: [],
    present: cloneSnapshot(initialSnapshot),
    future: [],
    lastCoalesceKey: null,
    lastCoalesceAt: null,
  };
}

export function resetHistory(initialSnapshot: NoteSnapshot): NoteHistoryState {
  return createHistory(initialSnapshot);
}

export function commitHistory(
  state: NoteHistoryState,
  nextSnapshot: NoteSnapshot,
  options: HistoryCommitOptions,
): NoteHistoryState {
  if (areSnapshotsEqual(state.present, nextSnapshot)) {
    return state;
  }

  const timestamp = options.timestamp ?? Date.now();
  const coalesceWindowMs = options.coalesceWindowMs ?? DEFAULT_COALESCE_WINDOW_MS;
  const canCoalesce =
    options.mode === 'coalesce' &&
    options.coalesceKey !== undefined &&
    state.lastCoalesceKey === options.coalesceKey &&
    state.lastCoalesceAt !== null &&
    timestamp - state.lastCoalesceAt <= coalesceWindowMs;
  const maxEntries = options.maxEntries ?? DEFAULT_MAX_HISTORY_ENTRIES;

  return {
    past: canCoalesce
      ? state.past
      : trimPast([...state.past, cloneSnapshot(state.present)], maxEntries),
    present: cloneSnapshot(nextSnapshot),
    future: [],
    lastCoalesceKey: options.mode === 'coalesce' ? options.coalesceKey ?? null : null,
    lastCoalesceAt:
      options.mode === 'coalesce' && options.coalesceKey !== undefined ? timestamp : null,
  };
}

export function canUndo(state: NoteHistoryState): boolean {
  return state.past.length > 0;
}

export function canRedo(state: NoteHistoryState): boolean {
  return state.future.length > 0;
}

export function undoHistory(state: NoteHistoryState): NoteHistoryState {
  if (!canUndo(state)) {
    return state;
  }

  const present = state.past[state.past.length - 1];
  return {
    past: state.past.slice(0, -1),
    present,
    future: [...state.future, state.present],
    lastCoalesceKey: null,
    lastCoalesceAt: null,
  };
}

export function redoHistory(state: NoteHistoryState): NoteHistoryState {
  if (!canRedo(state)) {
    return state;
  }

  const present = state.future[state.future.length - 1];
  return {
    past: [...state.past, state.present],
    present,
    future: state.future.slice(0, -1),
    lastCoalesceKey: null,
    lastCoalesceAt: null,
  };
}

export function remapBlockIdInSnapshot(
  snapshot: NoteSnapshot,
  oldId: string,
  newId: string,
): NoteSnapshot {
  return {
    title: snapshot.title,
    blocks: snapshot.blocks.map((block) =>
      block.id === oldId ? { ...block, id: newId } : block,
    ),
  };
}

export function remapBlockIdInHistory(
  state: NoteHistoryState,
  oldId: string,
  newId: string,
): NoteHistoryState {
  const oldKeyPrefix = `block:${oldId}`;
  const lastCoalesceKey =
    state.lastCoalesceKey === oldKeyPrefix ||
    state.lastCoalesceKey?.startsWith(`${oldKeyPrefix}:`)
      ? `block:${newId}${state.lastCoalesceKey.slice(oldKeyPrefix.length)}`
      : state.lastCoalesceKey;

  return {
    past: state.past.map((snapshot) => remapBlockIdInSnapshot(snapshot, oldId, newId)),
    present: remapBlockIdInSnapshot(state.present, oldId, newId),
    future: state.future.map((snapshot) => remapBlockIdInSnapshot(snapshot, oldId, newId)),
    lastCoalesceKey,
    lastCoalesceAt: state.lastCoalesceAt,
  };
}

export function computeSnapshotSyncOps(
  confirmed: NoteSnapshot,
  target: NoteSnapshot,
): SnapshotSyncOps {
  const confirmedById = new Map(confirmed.blocks.map((block) => [block.id, block]));
  const targetById = new Map(target.blocks.map((block) => [block.id, block]));
  const deletedIds = confirmed.blocks
    .filter((block) => {
      const targetBlock = targetById.get(block.id);
      return targetBlock === undefined || targetBlock.type !== block.type;
    })
    .map((block) => block.id);
  const addedBlocks = target.blocks.flatMap((block, targetIndex) => {
    const confirmedBlock = confirmedById.get(block.id);
    return confirmedBlock === undefined || confirmedBlock.type !== block.type
      ? [{ block, targetIndex }]
      : [];
  });
  const updatedBlocks = target.blocks.filter((block) => {
    const confirmedBlock = confirmedById.get(block.id);
    return (
      confirmedBlock !== undefined &&
      confirmedBlock.type === block.type &&
      !valuesEqual(confirmedBlock.content, block.content)
    );
  });
  const confirmedRetainedOrder = confirmed.blocks
    .filter((block) => {
      const targetBlock = targetById.get(block.id);
      return targetBlock !== undefined && targetBlock.type === block.type;
    })
    .map((block) => block.id);
  const targetRetainedOrder = target.blocks
    .filter((block) => {
      const confirmedBlock = confirmedById.get(block.id);
      return confirmedBlock !== undefined && confirmedBlock.type === block.type;
    })
    .map((block) => block.id);

  return {
    titleChanged: confirmed.title !== target.title,
    targetTitle: target.title,
    deletedIds,
    addedBlocks,
    updatedBlocks,
    finalOrderIds: target.blocks.map((block) => block.id),
    reorderNeeded: !valuesEqual(confirmedRetainedOrder, targetRetainedOrder),
  };
}

export function applySyncStepToSnapshot(
  snapshot: NoteSnapshot,
  step: SnapshotSyncStep,
): NoteSnapshot {
  switch (step.type) {
    case 'title':
      return { title: step.title, blocks: snapshot.blocks };
    case 'delete':
      return {
        title: snapshot.title,
        blocks: normalizeBlockPositions(snapshot.blocks.filter((block) => block.id !== step.id)),
      };
    case 'add': {
      const blocks = snapshot.blocks.filter((block) => block.id !== step.block.id);
      const targetIndex = Math.max(0, Math.min(step.targetIndex, blocks.length));
      blocks.splice(targetIndex, 0, cloneBlock(step.block));
      return { title: snapshot.title, blocks: normalizeBlockPositions(blocks) };
    }
    case 'patch':
      return {
        title: snapshot.title,
        blocks: normalizeBlockPositions(
          snapshot.blocks.map((block) =>
            block.id === step.block.id ? cloneBlock(step.block) : block,
          ),
        ),
      };
    case 'reorder': {
      const blocksById = new Map(snapshot.blocks.map((block) => [block.id, block]));
      const ordered = step.finalOrderIds.flatMap((id) => {
        const block = blocksById.get(id);
        if (block === undefined) {
          return [];
        }
        blocksById.delete(id);
        return [block];
      });
      ordered.push(...blocksById.values());
      return { title: snapshot.title, blocks: normalizeBlockPositions(ordered) };
    }
  }
}
