import { describe, expect, it } from "vitest";
import { DEFAULT_PILL_CONFIG, type DesktopPillConfig } from "../pillConfig";
import {
  computeEdgeTriggerRect,
  computeExpandedIslandRect,
  computeFixedPillWindowFrame,
  isPointInRect,
  scaleMargin,
  type Rect,
} from "../pillGeometry";

describe("pillGeometry", () => {
  const workArea: Rect = { x: 0, y: 0, width: 1920, height: 1040 };

  describe("computeFixedPillWindowFrame", () => {
    it("always returns width 336 docked to the right edge regardless of pinned notes", () => {
      const emptyConfig: DesktopPillConfig = {
        ...DEFAULT_PILL_CONFIG,
        side: "right",
        pinnedNoteIds: [],
      };
      const manyNotesConfig: DesktopPillConfig = {
        ...DEFAULT_PILL_CONFIG,
        side: "right",
        pinnedNoteIds: ["n1", "n2", "n3", "n4", "n5"],
      };

      const emptyFrame = computeFixedPillWindowFrame(emptyConfig, workArea);
      const manyFrame = computeFixedPillWindowFrame(manyNotesConfig, workArea);

      expect(emptyFrame.width).toBe(336);
      expect(emptyFrame.x).toBe(1920 - 336);
      expect(emptyFrame.height).toBe(300);
      expect(manyFrame.width).toBe(336);
      expect(manyFrame.x).toBe(1920 - 336);
      expect(manyFrame.height).toBe(444);
      expect(manyFrame.height).toBeGreaterThan(emptyFrame.height);
    });

    it("ensures window height accommodates tall triggerHeightPx values", () => {
      const tallTriggerConfig: DesktopPillConfig = {
        ...DEFAULT_PILL_CONFIG,
        triggerHeightPx: 360,
        pinnedNoteIds: [],
      };

      const frame = computeFixedPillWindowFrame(tallTriggerConfig, workArea);

      expect(frame.height).toBeGreaterThanOrEqual(416);
    });

    it("always returns width 336 docked to the left edge", () => {
      const leftConfig: DesktopPillConfig = {
        ...DEFAULT_PILL_CONFIG,
        side: "left",
        pinnedNoteIds: ["n1", "n2"],
      };
      const offsetWorkArea: Rect = { x: 100, y: 40, width: 1600, height: 900 };

      const frame = computeFixedPillWindowFrame(leftConfig, offsetWorkArea);

      expect(frame.width).toBe(336);
      expect(frame.x).toBe(100);
      expect(frame.y).toBe(Math.round(40 + (900 - frame.height) / 2));
    });

    it("shifts y by triggerOffsetYPx and clamps within workArea vertical bounds", () => {
      const shiftedDown = computeFixedPillWindowFrame(
        { ...DEFAULT_PILL_CONFIG, triggerOffsetYPx: 120 },
        workArea,
      );
      expect(shiftedDown.y).toBe(Math.round((1040 - shiftedDown.height) / 2) + 120);

      const clampedTop = computeFixedPillWindowFrame(
        { ...DEFAULT_PILL_CONFIG, triggerOffsetYPx: -400 },
        { x: 0, y: 40, width: 1920, height: 600 },
      );
      expect(clampedTop.y).toBe(40);

      const clampedBottom = computeFixedPillWindowFrame(
        { ...DEFAULT_PILL_CONFIG, triggerOffsetYPx: 400 },
        { x: 0, y: 40, width: 1920, height: 600 },
      );
      expect(clampedBottom.y).toBe(40 + 600 - clampedBottom.height);
    });
  });

  describe("computeEdgeTriggerRect", () => {
    it("places a triggerWidthPx x triggerHeightPx strip flush against the right edge, vertically centered", () => {
      const config: DesktopPillConfig = {
        ...DEFAULT_PILL_CONFIG,
        side: "right",
        triggerWidthPx: 10,
        triggerHeightPx: 160,
      };
      const windowRect: Rect = { x: 1584, y: 370, width: 336, height: 300 };

      const trigger = computeEdgeTriggerRect(config, windowRect);

      expect(trigger).toEqual({
        x: 1910,
        y: 440,
        width: 10,
        height: 160,
      });
    });

    it("places a triggerWidthPx x triggerHeightPx strip flush against the left edge, vertically centered", () => {
      const config: DesktopPillConfig = {
        ...DEFAULT_PILL_CONFIG,
        side: "left",
        triggerWidthPx: 12,
        triggerHeightPx: 180,
      };
      const windowRect: Rect = { x: 0, y: 370, width: 336, height: 300 };

      const trigger = computeEdgeTriggerRect(config, windowRect);

      expect(trigger).toEqual({
        x: 0,
        y: 430,
        width: 12,
        height: 180,
      });
    });

    it("shifts y by triggerOffsetYPx * scale and clamps within windowRect", () => {
      const windowRect: Rect = { x: 1584, y: 370, width: 336, height: 300 };

      const shifted = computeEdgeTriggerRect(
        { ...DEFAULT_PILL_CONFIG, triggerHeightPx: 160, triggerOffsetYPx: 30 },
        windowRect,
      );
      expect(shifted.y).toBe(470);

      const clampedTop = computeEdgeTriggerRect(
        { ...DEFAULT_PILL_CONFIG, triggerHeightPx: 160, triggerOffsetYPx: -400 },
        windowRect,
      );
      expect(clampedTop.y).toBe(370);

      const clampedBottom = computeEdgeTriggerRect(
        { ...DEFAULT_PILL_CONFIG, triggerHeightPx: 160, triggerOffsetYPx: 400 },
        windowRect,
      );
      expect(clampedBottom.y).toBe(370 + 300 - 160);

      // 150% DPI scaling (windowRect.width = 504 -> scale = 1.5)
      const hiDpiWindow: Rect = { x: 2376, y: 555, width: 504, height: 450 };
      const hiDpiShifted = computeEdgeTriggerRect(
        { ...DEFAULT_PILL_CONFIG, triggerHeightPx: 160, triggerOffsetYPx: 20 },
        hiDpiWindow,
      );
      // base center y = 555 + (450 - 240)/2 = 660; + 20 * 1.5 = 690
      expect(hiDpiShifted.y).toBe(690);
    });
  });

  describe("computeExpandedIslandRect", () => {
    it("covers the flush 288px shelf on the right side", () => {
      const config: DesktopPillConfig = { ...DEFAULT_PILL_CONFIG, side: "right" };
      const windowRect: Rect = { x: 1584, y: 370, width: 336, height: 300 };

      const island = computeExpandedIslandRect(config, windowRect);

      expect(island).toEqual({
        x: 1632,
        y: 370,
        width: 288,
        height: 300,
      });
    });

    it("covers the flush 288px shelf on the left side", () => {
      const config: DesktopPillConfig = { ...DEFAULT_PILL_CONFIG, side: "left" };
      const windowRect: Rect = { x: 0, y: 370, width: 336, height: 300 };

      const island = computeExpandedIslandRect(config, windowRect);

      expect(island).toEqual({
        x: 0,
        y: 370,
        width: 288,
        height: 300,
      });
    });
  });

  describe("isPointInRect", () => {
    const rect: Rect = { x: 100, y: 200, width: 50, height: 80 };

    it("returns true for points inside or on boundary and false outside when margin is 0", () => {
      expect(isPointInRect(125, 240, rect)).toBe(true);
      expect(isPointInRect(100, 200, rect)).toBe(true);
      expect(isPointInRect(150, 280, rect)).toBe(true);
      expect(isPointInRect(99, 240, rect)).toBe(false);
      expect(isPointInRect(151, 240, rect)).toBe(false);
      expect(isPointInRect(125, 199, rect)).toBe(false);
      expect(isPointInRect(125, 281, rect)).toBe(false);
    });

    it("respects optional margin hysteresis", () => {
      expect(isPointInRect(88, 240, rect, 12)).toBe(true);
      expect(isPointInRect(87, 240, rect, 12)).toBe(false);
      expect(isPointInRect(162, 292, rect, 12)).toBe(true);
      expect(isPointInRect(163, 292, rect, 12)).toBe(false);
    });
  });

  describe("HiDPI physical pixel scaling (150% DPI, windowRect.width = 504)", () => {
    const hiDpiRightWindowRect: Rect = { x: 2376, y: 555, width: 504, height: 450 };
    const hiDpiLeftWindowRect: Rect = { x: 0, y: 555, width: 504, height: 450 };

    it("scales computeEdgeTriggerRect into physical pixel coordinates on right and left edges", () => {
      const rightConfig: DesktopPillConfig = {
        ...DEFAULT_PILL_CONFIG,
        side: "right",
        triggerWidthPx: 10,
        triggerHeightPx: 160,
      };
      const leftConfig: DesktopPillConfig = {
        ...DEFAULT_PILL_CONFIG,
        side: "left",
        triggerWidthPx: 12,
        triggerHeightPx: 180,
      };

      expect(computeEdgeTriggerRect(rightConfig, hiDpiRightWindowRect)).toEqual({
        x: 2865,
        y: 660,
        width: 15,
        height: 240,
      });
      expect(computeEdgeTriggerRect(leftConfig, hiDpiLeftWindowRect)).toEqual({
        x: 0,
        y: 645,
        width: 18,
        height: 270,
      });
    });

    it("scales computeExpandedIslandRect into physical pixel coordinates", () => {
      const rightConfig: DesktopPillConfig = { ...DEFAULT_PILL_CONFIG, side: "right" };
      const leftConfig: DesktopPillConfig = { ...DEFAULT_PILL_CONFIG, side: "left" };

      expect(computeExpandedIslandRect(rightConfig, hiDpiRightWindowRect)).toEqual({
        x: 2448,
        y: 555,
        width: 432,
        height: 450,
      });
      expect(computeExpandedIslandRect(leftConfig, hiDpiLeftWindowRect)).toEqual({
        x: 0,
        y: 555,
        width: 432,
        height: 450,
      });
    });

    it("scales hover hit-testing margin via scaleMargin at 150% DPI", () => {
      const rightConfig: DesktopPillConfig = { ...DEFAULT_PILL_CONFIG, side: "right" };
      const island = computeExpandedIslandRect(rightConfig, hiDpiRightWindowRect);
      const scaledMargin = scaleMargin(hiDpiRightWindowRect, 12);

      expect(scaledMargin).toBe(18);
      // 18px outside left edge of island (2448 - 18 = 2430) is inside hysteresis
      expect(isPointInRect(2430, 700, island, scaledMargin)).toBe(true);
      expect(isPointInRect(2429, 700, island, scaledMargin)).toBe(false);
    });
  });
});
