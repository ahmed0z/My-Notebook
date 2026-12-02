import type { BgColorToken, TextColorToken } from '../types/block.js';

export interface ColorOption<T extends string> {
  token: T;
  label: string;
  lightHex: string | undefined;
  darkHex: string | undefined;
}

export const TEXT_COLOR_OPTIONS: readonly ColorOption<TextColorToken>[] = [
  { token: 'default', label: 'Default', lightHex: undefined, darkHex: undefined },
  { token: 'gray', label: 'Gray', lightHex: '#6B7280', darkHex: '#9CA3AF' },
  { token: 'red', label: 'Red', lightHex: '#DC2626', darkHex: '#F87171' },
  { token: 'orange', label: 'Orange', lightHex: '#EA580C', darkHex: '#FB923C' },
  { token: 'green', label: 'Green', lightHex: '#16A34A', darkHex: '#4ADE80' },
  { token: 'blue', label: 'Blue', lightHex: '#2563EB', darkHex: '#60A5FA' },
  { token: 'purple', label: 'Purple', lightHex: '#9333EA', darkHex: '#C084FC' },
];

export const BG_COLOR_OPTIONS: readonly ColorOption<BgColorToken>[] = [
  { token: 'none', label: 'None', lightHex: undefined, darkHex: undefined },
  { token: 'gray', label: 'Gray', lightHex: '#F3F4F6', darkHex: '#374151' },
  { token: 'red', label: 'Red', lightHex: '#FEE2E2', darkHex: '#7F1D1D' },
  { token: 'yellow', label: 'Yellow', lightHex: '#FEF3C7', darkHex: '#713F12' },
  { token: 'green', label: 'Green', lightHex: '#DCFCE7', darkHex: '#14532D' },
  { token: 'blue', label: 'Blue', lightHex: '#DBEAFE', darkHex: '#1E3A8A' },
  { token: 'purple', label: 'Purple', lightHex: '#F3E8FF', darkHex: '#581C87' },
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
