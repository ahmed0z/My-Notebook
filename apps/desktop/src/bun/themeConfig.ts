import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * Theme preference mode supported by the desktop host.
 * Mirrors `@notebook/shared`'s `ThemeMode` because `@notebook/desktop` has no
 * workspace dependency on `@notebook/shared` when bundled/executed by Bun.
 */
export type ThemeMode = "light" | "dark" | "system";

/**
 * Curated Anchor accent identifiers supported by the desktop host.
 * Mirrors `@notebook/shared`'s `AccentColorId`.
 */
export type AccentColorId = "coral" | "blue" | "indigo" | "teal" | "green" | "rose";

export interface DesktopThemeConfig {
  theme: ThemeMode;
  accent: AccentColorId;
}

export const DEFAULT_THEME_CONFIG: DesktopThemeConfig = {
  theme: "system",
  accent: "coral",
};

const VALID_THEMES = new Set<ThemeMode>(["light", "dark", "system"]);
const VALID_ACCENTS = new Set<AccentColorId>(["coral", "blue", "indigo", "teal", "green", "rose"]);

function sanitizeThemeMode(value: unknown, fallback: ThemeMode): ThemeMode {
  if (typeof value === "string" && VALID_THEMES.has(value as ThemeMode)) {
    return value as ThemeMode;
  }
  return fallback;
}

function sanitizeAccent(value: unknown, fallback: AccentColorId): AccentColorId {
  if (typeof value !== "string") {
    return fallback;
  }
  const normalized = value.trim().toLowerCase();
  if (normalized === "violet") {
    return "indigo";
  }
  if (VALID_ACCENTS.has(normalized as AccentColorId)) {
    return normalized as AccentColorId;
  }
  return fallback;
}

/**
 * Normalizes a partial theme configuration against allowed values and fallback defaults.
 * Maps legacy `'violet'` accents to `'indigo'` and falls back on missing or invalid fields.
 */
export function sanitizeThemeConfig(
  input: Partial<DesktopThemeConfig>,
  fallback: DesktopThemeConfig = DEFAULT_THEME_CONFIG,
): DesktopThemeConfig {
  const safeInput =
    input && typeof input === "object" && !Array.isArray(input) ? input : {};
  return {
    theme: sanitizeThemeMode(safeInput.theme, fallback.theme),
    accent: sanitizeAccent(safeInput.accent, fallback.accent),
  };
}

/**
 * Loads desktop theme configuration from disk, returning defaults if missing or unreadable.
 */
export function loadThemeConfig(filePath: string): DesktopThemeConfig {
  try {
    if (!existsSync(filePath)) {
      return { ...DEFAULT_THEME_CONFIG };
    }
    const raw = readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<DesktopThemeConfig>;
    return sanitizeThemeConfig(parsed, DEFAULT_THEME_CONFIG);
  } catch {
    return { ...DEFAULT_THEME_CONFIG };
  }
}

/**
 * Persists sanitized desktop theme configuration to disk, creating parent directories if needed.
 */
export function saveThemeConfig(filePath: string, config: DesktopThemeConfig): void {
  const sanitized = sanitizeThemeConfig(config, DEFAULT_THEME_CONFIG);
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(sanitized, null, 2)}\n`, "utf8");
}
