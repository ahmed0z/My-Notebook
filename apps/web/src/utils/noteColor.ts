import { KEEP_COLORS } from '../components/ColorPicker';
import { getNoteCardColor } from '../context/ThemeContext';

const NOTE_COLOR_ALIASES: Record<string, string> = {
  yellow: 'Sand',
  coral: 'Coral',
  blue: 'Sage',
};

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
