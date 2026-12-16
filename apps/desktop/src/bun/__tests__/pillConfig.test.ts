import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_PILL_CONFIG,
  loadPillConfig,
  sanitizePillConfig,
  savePillConfig,
  type DesktopPillConfig,
} from "../pillConfig";

describe("pillConfig", () => {
  it("provides expected default config values", () => {
    expect(DEFAULT_PILL_CONFIG).toEqual({
      enabled: true,
      side: "right",
      triggerWidthPx: 10,
      triggerHeightPx: 160,
      triggerOffsetYPx: 0,
      hoverSensitivityMs: 120,
      pinnedNoteIds: [],
    });
  });

  it("clamps out-of-range numeric values and falls back for invalid side", () => {
    const sanitized = sanitizePillConfig({
      enabled: false,
      side: "top" as unknown as "left" | "right",
      triggerWidthPx: 1,
      triggerHeightPx: 999,
      triggerOffsetYPx: -999,
      hoverSensitivityMs: -50,
    });

    expect(sanitized).toEqual({
      enabled: false,
      side: "right",
      triggerWidthPx: 4,
      triggerHeightPx: 600,
      triggerOffsetYPx: -400,
      hoverSensitivityMs: 0,
      pinnedNoteIds: [],
    });

    const upper = sanitizePillConfig({
      side: "left",
      triggerWidthPx: 100,
      triggerHeightPx: 10,
      triggerOffsetYPx: 999,
      hoverSensitivityMs: 5000,
    });

    expect(upper).toEqual({
      enabled: true,
      side: "left",
      triggerWidthPx: 40,
      triggerHeightPx: 60,
      triggerOffsetYPx: 400,
      hoverSensitivityMs: 1000,
      pinnedNoteIds: [],
    });
  });

  it("falls back to provided fallback for NaN or missing fields", () => {
    const fallback: DesktopPillConfig = {
      enabled: false,
      side: "left",
      triggerWidthPx: 16,
      triggerHeightPx: 220,
      triggerOffsetYPx: -120,
      hoverSensitivityMs: 250,
      pinnedNoteIds: ["note-1"],
    };

    const sanitized = sanitizePillConfig(
      {
        triggerWidthPx: Number.NaN,
        triggerHeightPx: Number.POSITIVE_INFINITY,
      },
      fallback,
    );

    expect(sanitized).toEqual(fallback);
  });

  it("deduplicates pinnedNoteIds while preserving order", () => {
    const sanitized = sanitizePillConfig({
      pinnedNoteIds: ["a", "b", "a", "c", "b", "", "  ", "d"],
    });

    expect(sanitized.pinnedNoteIds).toEqual(["a", "b", "c", "d"]);
  });

  it("round-trips savePillConfig and loadPillConfig on disk", () => {
    const tmpDir = mkdtempSync(path.join(os.tmpdir(), "notebook-pill-test-"));
    try {
      const filePath = path.join(tmpDir, "nested", "pill-config.json");
      const config: DesktopPillConfig = {
        enabled: true,
        side: "left",
        triggerWidthPx: 14,
        triggerHeightPx: 240,
        triggerOffsetYPx: 80,
        hoverSensitivityMs: 180,
        pinnedNoteIds: ["n1", "n2", "n1"],
      };

      savePillConfig(filePath, config);
      const loaded = loadPillConfig(filePath);

      expect(loaded).toEqual({
        ...config,
        pinnedNoteIds: ["n1", "n2"],
      });
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("returns default config when file is missing or contains invalid JSON", () => {
    const tmpDir = mkdtempSync(path.join(os.tmpdir(), "notebook-pill-test-"));
    try {
      const missingPath = path.join(tmpDir, "missing.json");
      expect(loadPillConfig(missingPath)).toEqual(DEFAULT_PILL_CONFIG);

      const corruptPath = path.join(tmpDir, "corrupt.json");
      writeFileSync(corruptPath, "{not valid json", "utf8");
      expect(loadPillConfig(corruptPath)).toEqual(DEFAULT_PILL_CONFIG);
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
