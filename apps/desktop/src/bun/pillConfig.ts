import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export interface DesktopPillConfig {
  enabled: boolean;
  side: "left" | "right";
  triggerWidthPx: number;
  triggerHeightPx: number;
  triggerOffsetYPx: number;
  hoverSensitivityMs: number;
  pinnedNoteIds: string[];
}

export const DEFAULT_PILL_CONFIG: DesktopPillConfig = {
  enabled: true,
  side: "right",
  triggerWidthPx: 10,
  triggerHeightPx: 160,
  triggerOffsetYPx: 0,
  hoverSensitivityMs: 120,
  pinnedNoteIds: [],
};

function clampInt(value: unknown, min: number, max: number, fallbackValue: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallbackValue;
  }
  return Math.min(max, Math.max(min, Math.round(value)));
}

function sanitizePinnedNoteIds(ids: unknown, fallbackIds: string[]): string[] {
  if (!Array.isArray(ids)) {
    return [...fallbackIds];
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of ids) {
    if (typeof raw !== "string") {
      continue;
    }
    const id = raw.trim();
    if (!id || seen.has(id)) {
      continue;
    }
    seen.add(id);
    result.push(id);
  }
  return result;
}

/**
 * Normalizes a partial pill configuration against bounds and fallback defaults.
 */
export function sanitizePillConfig(
  input: Partial<DesktopPillConfig>,
  fallback: DesktopPillConfig = DEFAULT_PILL_CONFIG,
): DesktopPillConfig {
  const safeInput = input && typeof input === "object" ? input : {};
  return {
    enabled: typeof safeInput.enabled === "boolean" ? safeInput.enabled : fallback.enabled,
    side: safeInput.side === "left" || safeInput.side === "right" ? safeInput.side : fallback.side,
    triggerWidthPx: clampInt(safeInput.triggerWidthPx, 4, 40, fallback.triggerWidthPx),
    triggerHeightPx: clampInt(safeInput.triggerHeightPx, 60, 600, fallback.triggerHeightPx),
    triggerOffsetYPx: clampInt(safeInput.triggerOffsetYPx, -400, 400, fallback.triggerOffsetYPx),
    hoverSensitivityMs: clampInt(safeInput.hoverSensitivityMs, 0, 1000, fallback.hoverSensitivityMs),
    pinnedNoteIds: sanitizePinnedNoteIds(safeInput.pinnedNoteIds, fallback.pinnedNoteIds),
  };
}

/**
 * Loads pill configuration from disk, returning defaults if missing or unreadable.
 */
export function loadPillConfig(filePath: string): DesktopPillConfig {
  try {
    if (!existsSync(filePath)) {
      return { ...DEFAULT_PILL_CONFIG, pinnedNoteIds: [] };
    }
    const raw = readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<DesktopPillConfig>;
    return sanitizePillConfig(parsed, DEFAULT_PILL_CONFIG);
  } catch {
    return { ...DEFAULT_PILL_CONFIG, pinnedNoteIds: [] };
  }
}

/**
 * Persists sanitized pill configuration to disk, creating parent directories if needed.
 */
export function savePillConfig(filePath: string, config: DesktopPillConfig): void {
  const sanitized = sanitizePillConfig(config, DEFAULT_PILL_CONFIG);
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(sanitized, null, 2)}\n`, "utf8");
}
