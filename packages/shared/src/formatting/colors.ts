import type { BgColorToken, TextColorToken } from '../types/block.js';

export interface ColorOption<T extends string> {
  token: T;
  label: string;
  lightHex: string | undefined;
  darkHex: string | undefined;
}

export const TEXT_COLOR_OPTIONS: readonly ColorOption<TextColorToken>[] = [
  { token: 'default', label: 'Default', lightHex: undefined, darkHex: undefined },
  { token: 'gray', label: 'Gray', lightHex: '#4F5D75', darkHex: '#9CA8B8' },
  { token: 'red', label: 'Red', lightHex: '#C0392B', darkHex: '#FF8A80' },
  { token: 'orange', label: 'Orange', lightHex: '#A44004', darkHex: '#EF8354' },
  { token: 'green', label: 'Green', lightHex: '#1D5C36', darkHex: '#63B882' },
  { token: 'blue', label: 'Blue', lightHex: '#20517D', darkHex: '#6CAAE0' },
  { token: 'purple', label: 'Purple', lightHex: '#6B4C9A', darkHex: '#B996E8' },
];

export const BG_COLOR_OPTIONS: readonly ColorOption<BgColorToken>[] = [
  { token: 'none', label: 'None', lightHex: undefined, darkHex: undefined },
  { token: 'gray', label: 'Gray', lightHex: '#E8ECF1', darkHex: '#2E3239' },
  { token: 'red', label: 'Red', lightHex: '#FFD9D5', darkHex: '#532B28' },
  { token: 'yellow', label: 'Yellow', lightHex: '#F8E7B5', darkHex: '#45360D' },
  { token: 'green', label: 'Green', lightHex: '#CFEED4', darkHex: '#224028' },
  { token: 'blue', label: 'Blue', lightHex: '#CEE8FF', darkHex: '#1A3B55' },
  { token: 'purple', label: 'Purple', lightHex: '#F2DCF6', darkHex: '#462D4B' },
];

const TEXT_COLOR_MAP = new Map<TextColorToken, ColorOption<TextColorToken>>(
  TEXT_COLOR_OPTIONS.map((option) => [option.token, option]),
);

const BG_COLOR_MAP = new Map<BgColorToken, ColorOption<BgColorToken>>(
  BG_COLOR_OPTIONS.map((option) => [option.token, option]),
);

/**
 * Resolves a semantic text color token to a theme-aware hex color string,
 * or `undefined` when using the default inherited foreground color.
 */
export function resolveTextColorHex(
  token: TextColorToken | undefined,
  isDark: boolean,
): string | undefined {
  if (!token || token === 'default') return undefined;
  const entry = TEXT_COLOR_MAP.get(token);
  if (!entry) return undefined;
  return isDark ? entry.darkHex : entry.lightHex;
}

/**
 * Resolves a semantic background color token to a theme-aware hex color string,
 * or `undefined` when no background tint should be rendered.
 */
export function resolveBgColorHex(
  token: BgColorToken | undefined,
  isDark: boolean,
): string | undefined {
  if (!token || token === 'none') return undefined;
  const entry = BG_COLOR_MAP.get(token);
  if (!entry) return undefined;
  return isDark ? entry.darkHex : entry.lightHex;
}
