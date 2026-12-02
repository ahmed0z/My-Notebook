import { BlockType, NestedBlock } from '@notebook/shared';

export type ActiveDragPayload =
  | { kind: 'top-level'; blockId: string; blockType: BlockType; index: number }
  | { kind: 'nested'; block: NestedBlock };

let activeDrag: ActiveDragPayload | null = null;

/**
 * Sets the module-level active drag payload so dragover handlers in real browsers
 * (where DataTransfer.getData() is restricted) can inspect the dragged block.
 */
export function setActiveDrag(payload: ActiveDragPayload | null): void {
  activeDrag = payload;
}

/**
 * Returns the currently active drag payload, or null when no drag is in progress.
 */
export function getActiveDrag(): ActiveDragPayload | null {
  return activeDrag;
}

/**
 * Clears the active drag payload.
 */
export function clearActiveDrag(): void {
  activeDrag = null;
}

/**
 * Computes the insertion index (0..length) when dragging over a block row at `index`.
 * Uses vertical midpoint when layout height > 0; falls back to directional heuristic in jsdom.
 */
export function computeInsertIndexFromPointer(
  clientY: number,
  rect: { top: number; height: number },
  index: number,
  draggedIndex: number | null
): number {
  if (rect.height > 0 && Number.isFinite(clientY)) {
    return clientY < rect.top + rect.height / 2 ? index : index + 1;
  }
  return draggedIndex !== null && draggedIndex < index ? index + 1 : index;
}

/**
 * Computes the insertion index when dragging over a container gap between direct child rows.
 * Falls back to `rowElements.length` when layout rects have zero height (jsdom).
 */
export function computeInsertIndexFromContainer(
  clientY: number,
  rowElements: ArrayLike<{ getBoundingClientRect: () => { top: number; height: number } }>
): number {
  const len = rowElements.length;
  if (len === 0) return 0;

  let hasLayout = false;
  const rects: { top: number; height: number }[] = [];
  for (let i = 0; i < len; i++) {
    const rect = rowElements[i].getBoundingClientRect();
    rects.push(rect);
    if (rect.height > 0) {
      hasLayout = true;
    }
  }

  if (!hasLayout || !Number.isFinite(clientY)) {
    return len;
  }

  for (let i = 0; i < len; i++) {
    const rect = rects[i];
    if (clientY < rect.top + rect.height / 2) {
      return i;
    }
  }
  return len;
}

/**
 * Returns true if dropping at `insertIndex` would leave the item at `draggedIndex` unchanged.
 */
export function isNoOpInsert(draggedIndex: number | null, insertIndex: number): boolean {
  return draggedIndex !== null && (insertIndex === draggedIndex || insertIndex === draggedIndex + 1);
}

/**
 * Computes the post-removal splice target index for a same-list reorder.
 */
export function computeDropTargetIndex(draggedIndex: number, insertIndex: number): number {
  return draggedIndex < insertIndex ? insertIndex - 1 : insertIndex;
}

/**
 * Returns true if `targetId` exists anywhere within a tree of nested blocks.
 */
export function containsNestedBlockId(items: NestedBlock[], targetId: string): boolean {
  for (const item of items) {
    if (item.id === targetId) return true;
    if (item.type === 'toggle') {
      const toggleContent = (item.content || {}) as { children?: NestedBlock[] };
      const children = Array.isArray(toggleContent.children) ? toggleContent.children : [];
      if (containsNestedBlockId(children, targetId)) return true;
    }
  }
  return false;
}

/**
 * Returns true if any ancestor element (or the element itself) carries `blockId`
 * via `data-block-id` or `data-nested-block-id`.
 */
export function hasAncestorBlockId(el: HTMLElement | null, blockId: string): boolean {
  let curr: HTMLElement | null = el;
  while (curr) {
    if (
      curr.getAttribute('data-block-id') === blockId ||
      curr.getAttribute('data-nested-block-id') === blockId
    ) {
      return true;
    }
    curr = curr.parentElement;
  }
  return false;
}

/**
 * Returns true if `clientY` lies within `edgePx` of the enclosing top-level
 * `[data-testid="block-wrapper"]` top or bottom boundary (and layout height > 0).
 */
export function isOnTopLevelWrapperEdge(
  el: HTMLElement | null,
  clientY: number,
  edgePx = 6
): boolean {
  const wrapper = el?.closest?.('[data-testid="block-wrapper"]') as HTMLElement | null;
  if (!wrapper || !Number.isFinite(clientY)) return false;
  const rect = wrapper.getBoundingClientRect();
  if (rect.height <= 0) return false;
  return clientY < rect.top + edgePx || clientY > rect.bottom - edgePx;
}
