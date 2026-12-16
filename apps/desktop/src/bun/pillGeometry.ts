import type { DesktopPillConfig } from "./pillConfig";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const PILL_WINDOW_WIDTH_PX = 336;
export const EXPANDED_ISLAND_WIDTH_PX = 288;
export const EXPANDED_ISLAND_EDGE_INSET_PX = 0;

/**
 * Computes the fixed-width (336px) full-workArea-height pill window frame docked flush to the configured screen edge.
 * Spanning the monitor work-area height guarantees exact 1:1 vertical positioning for both the edge trigger strip and expanded shelf.
 */
export function computeFixedPillWindowFrame(config: DesktopPillConfig, workArea: Rect): Rect {
  const width = PILL_WINDOW_WIDTH_PX;
  const x = config.side === "left" ? workArea.x : workArea.x + workArea.width - width;
  return { x, y: workArea.y, width, height: workArea.height };
}

function getWindowScale(windowRect: Rect): number {
  if (!Number.isFinite(windowRect.width) || windowRect.width <= 0) {
    return 1;
  }
  return windowRect.width / PILL_WINDOW_WIDTH_PX;
}

/**
 * Scales a DIP margin into the physical pixel coordinate space of `windowRect`.
 */
export function scaleMargin(windowRect: Rect, marginPx: number): number {
  return Math.round(marginPx * getWindowScale(windowRect));
}

/**
 * Computes the edge hover trigger strip rect flush against the docked side of the pill window.
 */
export function computeEdgeTriggerRect(config: DesktopPillConfig, windowRect: Rect): Rect {
  const scale = getWindowScale(windowRect);
  const width = Math.min(Math.round(config.triggerWidthPx * scale), windowRect.width);
  const height = Math.min(Math.round(config.triggerHeightPx * scale), windowRect.height);
  const x = config.side === "left" ? windowRect.x : windowRect.x + windowRect.width - width;
  const rawY = Math.round(
    windowRect.y + (windowRect.height - height) / 2 + config.triggerOffsetYPx * scale,
  );
  const y = Math.min(windowRect.y + windowRect.height - height, Math.max(windowRect.y, rawY));
  return { x, y, width, height };
}

/**
 * Computes the expanded shelf hit-test rect covering the flush 288px edge drawer centered near the trigger strip.
 */
export function computeExpandedIslandRect(config: DesktopPillConfig, windowRect: Rect): Rect {
  const scale = getWindowScale(windowRect);
  const scaledIslandWidth = Math.round(
    (EXPANDED_ISLAND_WIDTH_PX + EXPANDED_ISLAND_EDGE_INSET_PX) * scale,
  );
  const width = Math.min(scaledIslandWidth, windowRect.width);
  const x = config.side === "left" ? windowRect.x : windowRect.x + windowRect.width - width;
  const shelfDipHeight = Math.max(420, config.pinnedNoteIds.length * 56 + 180);
  const height = Math.min(windowRect.height, Math.round(shelfDipHeight * scale));
  const triggerCenterY =
    windowRect.y + windowRect.height / 2 + config.triggerOffsetYPx * scale;
  const rawY = Math.round(triggerCenterY - height / 2);
  const y = Math.min(windowRect.y + windowRect.height - height, Math.max(windowRect.y, rawY));
  return {
    x,
    y,
    width,
    height,
  };
}

/**
 * Returns true if (x, y) falls inside rect expanded by optional margin on all sides.
 */
export function isPointInRect(x: number, y: number, rect: Rect, margin = 0): boolean {
  return (
    x >= rect.x - margin &&
    x <= rect.x + rect.width + margin &&
    y >= rect.y - margin &&
    y <= rect.y + rect.height + margin
  );
}
