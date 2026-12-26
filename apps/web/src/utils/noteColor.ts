import { NoteColorPalette, resolveNotePalette } from '@notebook/shared';

const LEGACY_COLOR_ALIASES: Record<string, string> = {
  coral: 'red',
};

function normalizeNoteColorInput(color?: string | null): string | null | undefined {
  if (!color) return color;
  const trimmed = color.trim().toLowerCase();
  return LEGACY_COLOR_ALIASES[trimmed] ?? color;
}

export function isDarkColorHex(hex?: string | null): boolean {
  if (!hex) return false;
  const clean = hex.trim().replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return false;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.35;
}

/**
 * Returns light and dark Anchor note palettes for a stored note color.
 */
export function getNoteCardPalettes(color?: string | null): {
  light: NoteColorPalette;
  dark: NoteColorPalette;
} {
  const normalized = normalizeNoteColorInput(color);
  return {
    light: resolveNotePalette(normalized, false),
    dark: resolveNotePalette(normalized, true),
  };
}

/**
 * Returns light and dark Anchor note card background hexes for a stored note color.
 */
export function getNoteCardBackgrounds(color?: string | null): { light: string; dark: string } {
  const { light, dark } = getNoteCardPalettes(color);
  return {
    light: light.bg,
    dark: dark.bg,
  };
}
