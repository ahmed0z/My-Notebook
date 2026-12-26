/**
 * Theme preference mode supported across web, desktop, and mobile clients.
 */
export type ThemeMode = 'light' | 'dark' | 'system';

/**
 * Curated 6-option matte accent palette identifiers.
 */
export type AccentColorId = 'coral' | 'blue' | 'indigo' | 'teal' | 'green' | 'rose';

/**
 * Default Anchor accent identifier.
 */
export const DEFAULT_ACCENT: AccentColorId = 'coral';

/**
 * Core Anchor application surface, border, ink, and status color tokens.
 */
export interface AnchorAppColors {
  page: string;
  sidebar: string;
  surface: string;
  subtle: string;
  border: string;
  divider: string;
  fieldLine: string;
  text: string;
  muted: string;
  inverse: string;
  onInverse: string;
  overlay: string;
  danger: string;
  onDanger: string;
  warnFill: string;
  warnText: string;
  checkMark: string;
  added: string;
  removed: string;
}

/**
 * Light mode Anchor surface and semantic color tokens.
 */
export const ANCHOR_LIGHT_COLORS: AnchorAppColors = {
  page: '#f0f4f8',
  sidebar: '#e9eef3',
  surface: '#ffffff',
  subtle: '#e8ecf1',
  border: '#d8dee6',
  divider: '#e6ebf1',
  fieldLine: '#788497',
  text: '#2d3142',
  muted: '#4f5d75',
  inverse: '#2d3142',
  onInverse: '#f5f6f8',
  overlay: 'rgba(28,31,42,0.36)',
  danger: '#c0392b',
  onDanger: '#ffffff',
  warnFill: '#fdecc8',
  warnText: '#8a4b08',
  checkMark: '#ffffff',
  added: '#1f9d55',
  removed: '#d03a4f',
};

/**
 * Dark mode Anchor surface and semantic color tokens.
 */
export const ANCHOR_DARK_COLORS: AnchorAppColors = {
  page: '#111214',
  sidebar: '#0a0b0c',
  surface: '#1c1d21',
  subtle: '#26272c',
  border: '#34353a',
  divider: '#26272c',
  fieldLine: '#6b7482',
  text: '#eaeaea',
  muted: '#9ca8b8',
  inverse: '#e4e6eb',
  onInverse: '#111214',
  overlay: 'rgba(6,7,10,0.60)',
  danger: '#ff8a80',
  onDanger: '#111214',
  warnFill: '#4a3413',
  warnText: '#fcd49a',
  checkMark: '#1c1d21',
  added: '#3fcf8e',
  removed: '#ff6b81',
};

/**
 * Accent definition containing light and dark strong/ink pairs.
 */
export interface AnchorAccentDefinition {
  id: AccentColorId;
  label: string;
  light: { strong: string; ink: string };
  dark: { strong: string; ink: string };
}

/**
 * Matte 6-accent palette calibrated for Anchor light and dark surfaces.
 */
export const ANCHOR_ACCENTS: Record<AccentColorId, AnchorAccentDefinition> = {
  coral: {
    id: 'coral',
    label: 'Coral',
    light: { strong: '#cc5f2d', ink: '#a44004' },
    dark: { strong: '#ef8354', ink: '#fe976c' },
  },
  blue: {
    id: 'blue',
    label: 'Slate Blue',
    light: { strong: '#2f6ea4', ink: '#20517d' },
    dark: { strong: '#6caae0', ink: '#93c5ee' },
  },
  indigo: {
    id: 'indigo',
    label: 'Indigo',
    light: { strong: '#4f52b3', ink: '#3b3d8f' },
    dark: { strong: '#8b8ee6', ink: '#adb0f2' },
  },
  teal: {
    id: 'teal',
    label: 'Teal',
    light: { strong: '#1c7c7c', ink: '#125959' },
    dark: { strong: '#52b5b5', ink: '#7fd1d1' },
  },
  green: {
    id: 'green',
    label: 'Sage Green',
    light: { strong: '#2c7d4b', ink: '#1d5c36' },
    dark: { strong: '#63b882', ink: '#8cd0a5' },
  },
  rose: {
    id: 'rose',
    label: 'Rose',
    light: { strong: '#b84467', ink: '#8f2e4c' },
    dark: { strong: '#e07898', ink: '#efa0b8' },
  },
};

/**
 * Anchor corner radius scale in pixels.
 */
export const ANCHOR_RADII = {
  xs: 6,
  sm: 8,
  md: 10,
  lg: 12,
  xl: 14,
  '2xl': 16,
  note: 18,
  dialog: 20,
  sheet: 28,
  pill: 999,
} as const;

/**
 * Anchor spacing scale in pixels.
 */
export const ANCHOR_SPACING = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
  '4xl': 40,
  '5xl': 48,
} as const;

/**
 * Anchor typography font families.
 */
export const ANCHOR_FONTS = {
  sans: ['DM Sans', 'Manrope', 'system-ui', 'sans-serif'],
  mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
  serif: ['Playfair Display', 'Georgia', 'serif'],
} as const;

/**
 * Anchor subtle matte elevation shadows for light and dark surfaces.
 */
export const ANCHOR_SHADOWS = {
  light: {
    raised: '0 1px 2px rgba(45,49,66,0.05), 0 8px 24px rgba(45,49,66,0.06)',
    menu: '0 1px 2px rgba(45,49,66,0.06), 0 4px 10px -2px rgba(45,49,66,0.10), 0 16px 32px -8px rgba(45,49,66,0.14)',
    dialog: '0 2px 6px rgba(45,49,66,0.08), 0 24px 56px -14px rgba(45,49,66,0.18)',
  },
  dark: {
    raised: '0 1px 2px rgba(0,0,0,0.32), 0 8px 24px rgba(0,0,0,0.36)',
    menu: '0 1px 2px rgba(0,0,0,0.36), 0 4px 10px -2px rgba(0,0,0,0.44), 0 16px 32px -8px rgba(0,0,0,0.52)',
    dialog:
      'inset 0 1px 0 rgba(255,255,255,0.07), 0 0 0 1px rgba(255,255,255,0.05), 0 2px 6px rgba(0,0,0,0.40), 0 32px 70px -18px rgba(0,0,0,0.70)',
  },
} as const;

/**
 * Resolves a stored or user-supplied accent identifier to a valid Anchor `AccentColorId`.
 * Maps legacy `'violet'` preferences to `'indigo'` and falls back to `DEFAULT_ACCENT` (`'coral'`).
 */
export function resolveAccentColor(raw?: string | null): AccentColorId {
  if (!raw) return DEFAULT_ACCENT;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'violet') return 'indigo';
  if (Object.prototype.hasOwnProperty.call(ANCHOR_ACCENTS, normalized)) {
    return normalized as AccentColorId;
  }
  return DEFAULT_ACCENT;
}
