import { KEEP_COLORS } from '../components/ColorPicker';
import { getNoteCardColor } from '../context/ThemeContext';

const NOTE_COLOR_ALIASES: Record<string, string> = {
  yellow: 'Sand',
  coral: 'Coral',
  blue: 'Sage',
};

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

export function getNoteCardBackgrounds(color?: string | null): { light: string; dark: string } {
  const paletteName = color ? NOTE_COLOR_ALIASES[color.trim().toLowerCase()] : undefined;
  const displayColor = paletteName
    ? KEEP_COLORS.find((paletteColor) => paletteColor.name === paletteName)?.hex ?? color
    : color;
  const light = getNoteCardColor(displayColor, false);
  const mappedDark = getNoteCardColor(displayColor, true);

  return {
    light,
    dark: mappedDark === light ? getNoteCardColor(undefined, true) : mappedDark,
  };
}
