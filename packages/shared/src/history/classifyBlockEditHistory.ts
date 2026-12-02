import type { BlockDto, NestedBlock } from '../types/block.js';
import type { HistoryCommitMode } from './noteHistory.js';
import { deepEqual, isPlainObject } from './valueEquality.js';

export interface ClassifiedBlockEdit {
  mode: HistoryCommitMode;
  coalesceKey?: string;
}

type BlockLike = Pick<BlockDto, 'id' | 'type'> & {
  content?: unknown;
  contentJson?: string;
};

function parseBlockContentObject(block: BlockLike): Record<string, unknown> {
  if (isPlainObject(block.content)) {
    return block.content;
  }
  if (typeof block.contentJson === 'string') {
    try {
      const parsed: unknown = JSON.parse(block.contentJson);
      if (isPlainObject(parsed)) {
        return parsed;
      }
    } catch {
      // Ignore malformed JSON and treat as empty content object
    }
  }
  return {};
}

function classifyTextEdit(
  prevContent: Record<string, unknown>,
  nextContent: Record<string, unknown>,
  targetPrefix: string,
): ClassifiedBlockEdit {
  const prevLevel = typeof prevContent.level === 'string' ? prevContent.level : 'paragraph';
  const nextLevel = typeof nextContent.level === 'string' ? nextContent.level : 'paragraph';
  if (prevLevel !== nextLevel) {
    return { mode: 'discrete' };
  }

  const prevText = typeof prevContent.text === 'string' ? prevContent.text : '';
  const nextText = typeof nextContent.text === 'string' ? nextContent.text : '';
  if (prevText === nextText) {
    return { mode: 'discrete' };
  }

  return { mode: 'coalesce', coalesceKey: `${targetPrefix}:text` };
}

function classifyChecklistEdit(
  prevContent: Record<string, unknown>,
  nextContent: Record<string, unknown>,
  targetPrefix: string,
): ClassifiedBlockEdit {
  const prevItems = Array.isArray(prevContent.items) ? prevContent.items : [];
  const nextItems = Array.isArray(nextContent.items) ? nextContent.items : [];
  if (prevItems.length !== nextItems.length) {
    return { mode: 'discrete' };
  }

  let changedIdx: number | null = null;
  for (let i = 0; i < prevItems.length; i++) {
    const prevItem = prevItems[i] as Record<string, unknown> | undefined;
    const nextItem = nextItems[i] as Record<string, unknown> | undefined;
    if (!prevItem || !nextItem || prevItem.id !== nextItem.id) {
      return { mode: 'discrete' };
    }
    if (Boolean(prevItem.checked) !== Boolean(nextItem.checked)) {
      return { mode: 'discrete' };
    }
    const textChanged = (prevItem.text ?? '') !== (nextItem.text ?? '');
    const runsChanged = !deepEqual(
      Array.isArray(prevItem.runs) ? prevItem.runs : [],
      Array.isArray(nextItem.runs) ? nextItem.runs : [],
    );
    if (textChanged || runsChanged) {
      if (changedIdx !== null) {
        return { mode: 'discrete' };
      }
      changedIdx = i;
    }
  }

  if (changedIdx === null) {
    return { mode: 'discrete' };
  }

  const prevTarget = prevItems[changedIdx] as Record<string, unknown>;
  const nextTarget = nextItems[changedIdx] as Record<string, unknown>;
  if ((prevTarget.text ?? '') === (nextTarget.text ?? '')) {
    return { mode: 'discrete' };
  }

  return {
    mode: 'coalesce',
    coalesceKey: `${targetPrefix}:item:${String(nextTarget.id)}`,
  };
}

function classifyTableEdit(
  prevContent: Record<string, unknown>,
  nextContent: Record<string, unknown>,
  targetPrefix: string,
): ClassifiedBlockEdit {
  const prevCols = Array.isArray(prevContent.columns) ? (prevContent.columns as string[]) : [];
  const nextCols = Array.isArray(nextContent.columns) ? (nextContent.columns as string[]) : [];
  const prevRows = Array.isArray(prevContent.rows) ? (prevContent.rows as string[][]) : [];
  const nextRows = Array.isArray(nextContent.rows) ? (nextContent.rows as string[][]) : [];

  if (prevCols.length !== nextCols.length || prevRows.length !== nextRows.length) {
    return { mode: 'discrete' };
  }
  if (Boolean(prevContent.hasHeaderRow ?? true) !== Boolean(nextContent.hasHeaderRow ?? true)) {
    return { mode: 'discrete' };
  }
  if (Boolean(prevContent.hasHeaderColumn ?? false) !== Boolean(nextContent.hasHeaderColumn ?? false)) {
    return { mode: 'discrete' };
  }
  if (Boolean(prevContent.fitToWidth ?? false) !== Boolean(nextContent.fitToWidth ?? false)) {
    return { mode: 'discrete' };
  }
  if (
    !deepEqual(prevContent.columnWidths ?? [], nextContent.columnWidths ?? []) ||
    !deepEqual(prevContent.rowHeights ?? [], nextContent.rowHeights ?? []) ||
    !deepEqual(prevContent.cellBackgrounds ?? {}, nextContent.cellBackgrounds ?? {})
  ) {
    return { mode: 'discrete' };
  }

  const prevColRuns = Array.isArray(prevContent.columnRuns) ? prevContent.columnRuns : [];
  const nextColRuns = Array.isArray(nextContent.columnRuns) ? nextContent.columnRuns : [];
  const prevCellRuns = Array.isArray(prevContent.cellRuns) ? prevContent.cellRuns : [];
  const nextCellRuns = Array.isArray(nextContent.cellRuns) ? nextContent.cellRuns : [];

  let changedCell: { r: number; c: number; textChanged: boolean } | null = null;

  for (let c = 0; c < prevCols.length; c++) {
    const textChanged = (prevCols[c] ?? '') !== (nextCols[c] ?? '');
    const runsChanged = !deepEqual(prevColRuns[c] ?? [], nextColRuns[c] ?? []);
    if (textChanged || runsChanged) {
      if (changedCell !== null) {
        return { mode: 'discrete' };
      }
      changedCell = { r: -1, c, textChanged };
    }
  }

  for (let r = 0; r < prevRows.length; r++) {
    const prevRow = Array.isArray(prevRows[r]) ? prevRows[r] : [];
    const nextRow = Array.isArray(nextRows[r]) ? nextRows[r] : [];
    if (prevRow.length !== nextRow.length) {
      return { mode: 'discrete' };
    }
    for (let c = 0; c < prevRow.length; c++) {
      const textChanged = (prevRow[c] ?? '') !== (nextRow[c] ?? '');
      const prevRunsRow = Array.isArray(prevCellRuns[r]) ? (prevCellRuns[r] as unknown[]) : [];
      const nextRunsRow = Array.isArray(nextCellRuns[r]) ? (nextCellRuns[r] as unknown[]) : [];
      const runsChanged = !deepEqual(prevRunsRow[c] ?? [], nextRunsRow[c] ?? []);
      if (textChanged || runsChanged) {
        if (changedCell !== null) {
          return { mode: 'discrete' };
        }
        changedCell = { r, c, textChanged };
      }
    }
  }

  if (!changedCell || !changedCell.textChanged) {
    return { mode: 'discrete' };
  }

  return {
    mode: 'coalesce',
    coalesceKey: `${targetPrefix}:cell:${changedCell.r},${changedCell.c}`,
  };
}

function classifyImageEdit(
  prevContent: Record<string, unknown>,
  nextContent: Record<string, unknown>,
  targetPrefix: string,
): ClassifiedBlockEdit {
  if ((prevContent.url ?? '') !== (nextContent.url ?? '')) {
    return { mode: 'discrete' };
  }
  if ((prevContent.caption ?? '') !== (nextContent.caption ?? '')) {
    return { mode: 'coalesce', coalesceKey: `${targetPrefix}:caption` };
  }
  return { mode: 'discrete' };
}

function classifyNestedListEdit(
  prevList: NestedBlock[],
  nextList: NestedBlock[],
  parentPrefix: string,
): ClassifiedBlockEdit {
  if (prevList.length !== nextList.length) {
    return { mode: 'discrete' };
  }

  let changedIdx: number | null = null;
  for (let i = 0; i < prevList.length; i++) {
    const prevItem = prevList[i];
    const nextItem = nextList[i];
    if (!prevItem || !nextItem || prevItem.id !== nextItem.id || prevItem.type !== nextItem.type) {
      return { mode: 'discrete' };
    }
    if (!deepEqual(prevItem.content ?? {}, nextItem.content ?? {})) {
      if (changedIdx !== null) {
        return { mode: 'discrete' };
      }
      changedIdx = i;
    }
  }

  if (changedIdx === null) {
    return { mode: 'discrete' };
  }

  const prevChild = prevList[changedIdx];
  const nextChild = nextList[changedIdx];
  return classifyBlockEditHistory(
    { id: prevChild.id, type: prevChild.type, content: prevChild.content },
    nextChild.content,
    `${parentPrefix}:nested:${nextChild.id}`,
  );
}

function classifyToggleEdit(
  prevContent: Record<string, unknown>,
  nextContent: Record<string, unknown>,
  targetPrefix: string,
): ClassifiedBlockEdit {
  if (Boolean(prevContent.isOpen) !== Boolean(nextContent.isOpen)) {
    return { mode: 'discrete' };
  }
  const titleChanged = (prevContent.title ?? '') !== (nextContent.title ?? '');
  const prevChildren = Array.isArray(prevContent.children)
    ? (prevContent.children as NestedBlock[])
    : [];
  const nextChildren = Array.isArray(nextContent.children)
    ? (nextContent.children as NestedBlock[])
    : [];
  const childrenChanged = !deepEqual(prevChildren, nextChildren);

  if (titleChanged && !childrenChanged) {
    return { mode: 'coalesce', coalesceKey: `${targetPrefix}:toggleTitle` };
  }
  if (childrenChanged && !titleChanged) {
    return classifyNestedListEdit(prevChildren, nextChildren, targetPrefix);
  }
  return { mode: 'discrete' };
}

function classifyColumnsEdit(
  prevContent: Record<string, unknown>,
  nextContent: Record<string, unknown>,
  targetPrefix: string,
): ClassifiedBlockEdit {
  if (prevContent.leftRatio !== nextContent.leftRatio) {
    return { mode: 'discrete' };
  }
  const prevLeft = Array.isArray(prevContent.left) ? (prevContent.left as NestedBlock[]) : [];
  const nextLeft = Array.isArray(nextContent.left) ? (nextContent.left as NestedBlock[]) : [];
  const prevRight = Array.isArray(prevContent.right) ? (prevContent.right as NestedBlock[]) : [];
  const nextRight = Array.isArray(nextContent.right) ? (nextContent.right as NestedBlock[]) : [];

  const leftChanged = !deepEqual(prevLeft, nextLeft);
  const rightChanged = !deepEqual(prevRight, nextRight);

  if (leftChanged && !rightChanged) {
    return classifyNestedListEdit(prevLeft, nextLeft, targetPrefix);
  }
  if (rightChanged && !leftChanged) {
    return classifyNestedListEdit(prevRight, nextRight, targetPrefix);
  }
  return { mode: 'discrete' };
}

/**
 * Classifies an in-place block edit as coalesced continuous typing (keyed per target field)
 * or an immediate discrete undo boundary (formatting, toggles, structural changes).
 */
export function classifyBlockEditHistory(
  prevBlock: BlockLike,
  updatedContent: unknown,
  keyPrefix?: string,
): ClassifiedBlockEdit {
  const prevContent = parseBlockContentObject(prevBlock);
  const nextContent = isPlainObject(updatedContent) ? updatedContent : {};
  const targetPrefix = keyPrefix ?? `block:${prevBlock.id}`;

  switch (prevBlock.type) {
    case 'text':
      return classifyTextEdit(prevContent, nextContent, targetPrefix);
    case 'checklist':
      return classifyChecklistEdit(prevContent, nextContent, targetPrefix);
    case 'table':
      return classifyTableEdit(prevContent, nextContent, targetPrefix);
    case 'image':
      return classifyImageEdit(prevContent, nextContent, targetPrefix);
    case 'toggle':
      return classifyToggleEdit(prevContent, nextContent, targetPrefix);
    case 'columns':
      return classifyColumnsEdit(prevContent, nextContent, targetPrefix);
    default:
      return { mode: 'discrete' };
  }
}
