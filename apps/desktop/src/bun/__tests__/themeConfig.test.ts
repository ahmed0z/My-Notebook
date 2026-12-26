import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_THEME_CONFIG,
  loadThemeConfig,
  sanitizeThemeConfig,
  saveThemeConfig,
  type DesktopThemeConfig,
} from "../themeConfig";

describe("themeConfig", () => {
  it("provides expected default config values", () => {
    expect(DEFAULT_THEME_CONFIG).toEqual({
      theme: "system",
      accent: "coral",
    });
  });

  it("preserves valid theme and accent values", () => {
    expect(sanitizeThemeConfig({ theme: "dark", accent: "teal" })).toEqual({
      theme: "dark",
      accent: "teal",
    });
    expect(sanitizeThemeConfig({ theme: "light", accent: "rose" })).toEqual({
      theme: "light",
      accent: "rose",
    });
    expect(sanitizeThemeConfig({ theme: "system", accent: "green" })).toEqual({
      theme: "system",
      accent: "green",
    });
    expect(sanitizeThemeConfig({ theme: "dark", accent: "blue" })).toEqual({
      theme: "dark",
      accent: "blue",
    });
    expect(sanitizeThemeConfig({ theme: "light", accent: "indigo" })).toEqual({
      theme: "light",
      accent: "indigo",
    });
    expect(sanitizeThemeConfig({ theme: "dark", accent: "coral" })).toEqual({
      theme: "dark",
      accent: "coral",
    });
  });

  it("maps legacy violet accent to indigo", () => {
    expect(sanitizeThemeConfig({ theme: "dark", accent: "violet" as never })).toEqual({
      theme: "dark",
      accent: "indigo",
    });
    expect(sanitizeThemeConfig({ theme: "light", accent: "  Violet " as never })).toEqual({
      theme: "light",
      accent: "indigo",
    });
  });

  it("falls back to default or provided fallback for corrupt, invalid, or missing fields", () => {
    expect(sanitizeThemeConfig(null as never)).toEqual(DEFAULT_THEME_CONFIG);
    expect(sanitizeThemeConfig(undefined as never)).toEqual(DEFAULT_THEME_CONFIG);
    expect(sanitizeThemeConfig("dark" as never)).toEqual(DEFAULT_THEME_CONFIG);
    expect(sanitizeThemeConfig(["dark", "teal"] as never)).toEqual(DEFAULT_THEME_CONFIG);
    expect(
      sanitizeThemeConfig({ theme: "sepia" as never, accent: "neon" as never }),
    ).toEqual({
      theme: "system",
      accent: "coral",
    });

    const fallback: DesktopThemeConfig = { theme: "dark", accent: "teal" };
    expect(sanitizeThemeConfig({ theme: "light" }, fallback)).toEqual({
      theme: "light",
      accent: "teal",
    });
    expect(sanitizeThemeConfig({ accent: "blue" }, fallback)).toEqual({
      theme: "dark",
      accent: "blue",
    });
    expect(
      sanitizeThemeConfig({ theme: "bogus" as never, accent: "bogus" as never }, fallback),
    ).toEqual(fallback);
  });

  it("round-trips saveThemeConfig and loadThemeConfig on disk", () => {
    const tmpDir = mkdtempSync(path.join(os.tmpdir(), "notebook-theme-test-"));
    try {
      const filePath = path.join(tmpDir, "nested", "desktop-theme-config.json");
      saveThemeConfig(filePath, { theme: "dark", accent: "violet" as never });

      const loaded = loadThemeConfig(filePath);
      expect(loaded).toEqual({ theme: "dark", accent: "indigo" });
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("returns default config when file is missing, unreadable JSON, or non-object JSON", () => {
    const tmpDir = mkdtempSync(path.join(os.tmpdir(), "notebook-theme-test-"));
    try {
      const missingPath = path.join(tmpDir, "missing.json");
      expect(loadThemeConfig(missingPath)).toEqual(DEFAULT_THEME_CONFIG);

      const corruptPath = path.join(tmpDir, "corrupt.json");
      writeFileSync(corruptPath, "{not valid json", "utf8");
      expect(loadThemeConfig(corruptPath)).toEqual(DEFAULT_THEME_CONFIG);

      const nullPath = path.join(tmpDir, "null.json");
      writeFileSync(nullPath, "null", "utf8");
      expect(loadThemeConfig(nullPath)).toEqual(DEFAULT_THEME_CONFIG);

      const arrayPath = path.join(tmpDir, "array.json");
      writeFileSync(arrayPath, '["dark", "teal"]', "utf8");
      expect(loadThemeConfig(arrayPath)).toEqual(DEFAULT_THEME_CONFIG);
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
