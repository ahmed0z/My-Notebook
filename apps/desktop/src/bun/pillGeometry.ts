import type { DesktopPillConfig } from "./pillConfig";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const PILL_WINDOW_WIDTH_PX = 264;
export const EXPANDED_ISLAND_WIDTH_PX = 228;
export const EXPANDED_ISLAND_EDGE_INSET_PX = 14;

/**
 * Computes the fixed-width (264px) pill window frame docked to the configured screen edge.
 */
export function computeFixedPillWindowFrame(config: DesktopPillConfig, workArea: Rect): Rect {
  const width = PILL_WINDOW_WIDTH_PX;
  const maxHeight = Math.max(240, workArea.height - 48);
  const desiredHeight = Math.max(
    config.triggerHeightPx + 40,
    config.pinnedNoteIds.length * 48 + 124,
    240,
  );
  const height = Math.min(maxHeight, desiredHeight);
  const x = config.side === "left" ? workArea.x : workArea.x + workArea.width - width;
  const y = Math.round(workArea.y + (workArea.height - height) / 2);
  return { x, y, width, height };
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
  const y = Math.round(windowRect.y + (windowRect.height - height) / 2);
  return { x, y, width, height };
}

/**
 * Computes the expanded island hit-test rect covering the 228px capsule plus 14px edge inset.
 */
export function computeExpandedIslandRect(config: DesktopPillConfig, windowRect: Rect): Rect {
  const scale = getWindowScale(windowRect);
  const scaledIslandWidth = Math.round(
    (EXPANDED_ISLAND_WIDTH_PX + EXPANDED_ISLAND_EDGE_INSET_PX) * scale,
  );
  const width = Math.min(scaledIslandWidth, windowRect.width);
  const x = config.side === "left" ? windowRect.x : windowRect.x + windowRect.width - width;
  return {
    x,
    y: windowRect.y,
    width,
    height: windowRect.height,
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
