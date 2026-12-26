/**
 * Canonical Anchor note color palette keys.
 */
export type AnchorNoteColorKey =
  | 'none'
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'teal'
  | 'blue'
  | 'dark_blue'
  | 'purple'
  | 'pink'
  | 'brown'
  | 'slate'
  | 'paper';

/**
 * Resolved note card palette containing key and surface tokens for the active theme.
 */
export interface NoteColorPalette {
  key: AnchorNoteColorKey;
  bg: string;
  border: string;
  muted: string;
  surface: string;
}

/**
 * Ordered list of the 13 legacy Keep hex colors persisted by notes.
 */
export const KEEP_HEX_LIST: readonly string[] = [
  '#ffffff',
  '#faafa8',
  '#f39f76',
  '#fff8b8',
  '#e2f6d3',
  '#b4ddd3',
  '#d4e4ed',
  '#aeccdc',
  '#d3bfdb',
  '#f6e2dd',
  '#e9e3d4',
  '#efeff1',
  '#2c2c2e',
];

/**
 * Mapping from legacy Keep note color hex strings (lowercase) to Anchor note palette keys.
 */
export const KEEP_HEX_TO_ANCHOR_KEY: Record<string, AnchorNoteColorKey> = {
  '#ffffff': 'none',
  '#faafa8': 'red',
  '#f39f76': 'orange',
  '#fff8b8': 'yellow',
  '#e2f6d3': 'green',
  '#b4ddd3': 'teal',
  '#d4e4ed': 'blue',
  '#aeccdc': 'dark_blue',
  '#d3bfdb': 'purple',
  '#f6e2dd': 'pink',
  '#e9e3d4': 'brown',
  '#efeff1': 'slate',
  '#2c2c2e': 'paper',
};

/**
 * Complete Anchor light and dark note palettes keyed by `AnchorNoteColorKey`.
 */
export const ANCHOR_NOTE_PALETTES: Record<
  AnchorNoteColorKey,
  { light: Omit<NoteColorPalette, 'key'>; dark: Omit<NoteColorPalette, 'key'> }
> = {
  none: {
    light: { bg: '#ffffff', border: '#d8dfe6', muted: '#4f5d75', surface: '#f0f4f7' },
    dark: { bg: '#1c1d21', border: '#34353a', muted: '#9ca8b8', surface: '#26272c' },
  },
  red: {
    light: { bg: '#ffe8e4', border: '#f2c7c2', muted: '#7c504c', surface: '#ffd9d5' },
    dark: { bg: '#431f1d', border: '#623c39', muted: '#dcb2ae', surface: '#532b28' },
  },
  orange: {
    light: { bg: '#ffead6', border: '#efcab0', muted: '#77553b', surface: '#ffddc3' },
    dark: { bg: '#3f240c', border: '#5e4029', muted: '#d7b69f', surface: '#4f2f16' },
  },
  yellow: {
    light: { bg: '#fff3ca', border: '#e6d5a1', muted: '#6a5d35', surface: '#f8e7b5' },
    dark: { bg: '#372904', border: '#544623', muted: '#cbbc9a', surface: '#45360d' },
  },
  green: {
    light: { bg: '#e0f7e4', border: '#bcdcc2', muted: '#45674c', surface: '#cfeed4' },
    dark: { bg: '#17321e', border: '#344f39', muted: '#a8c7ad', surface: '#224028' },
  },
  teal: {
    light: { bg: '#daf7f6', border: '#b1dcdc', muted: '#346767', surface: '#c5eeed' },
    dark: { bg: '#083232', border: '#294f4f', muted: '#9ec7c6', surface: '#114040' },
  },
  blue: {
    light: { bg: '#e0f3ff', border: '#bbd6ef', muted: '#43617b', surface: '#cee8ff' },
    dark: { bg: '#102e45', border: '#2d4b64', muted: '#a4c2dc', surface: '#1a3b55' },
  },
  dark_blue: {
    light: { bg: '#eceeff', border: '#ccd0f0', muted: '#575a7c', surface: '#dee2ff' },
    dark: { bg: '#262748', border: '#414468', muted: '#b7bbde', surface: '#323459' },
  },
  purple: {
    light: { bg: '#faeafd', border: '#e0cae5', muted: '#6c5471', surface: '#f2dcf6' },
    dark: { bg: '#37223c', border: '#553e5a', muted: '#cdb4d2', surface: '#462d4b' },
  },
  pink: {
    light: { bg: '#ffe8f3', border: '#ebc7d7', muted: '#765162', surface: '#fcdae8' },
    dark: { bg: '#3f1f2f', border: '#5e3b4c', muted: '#d8b1c2', surface: '#4f2a3c' },
  },
  brown: {
    light: { bg: '#faede5', border: '#e5cdbf', muted: '#715746', surface: '#f5e0d2' },
    dark: { bg: '#352820', border: '#52453c', muted: '#cbbaaf', surface: '#44342a' },
  },
  slate: {
    light: { bg: '#e9f2f7', border: '#c2d6e2', muted: '#496170', surface: '#d6e8f3' },
    dark: { bg: '#212d35', border: '#3c4a52', muted: '#b1c0ca', surface: '#2a3a44' },
  },
  paper: {
    light: { bg: '#eef0f3', border: '#cad4df', muted: '#515f6e', surface: '#dde6ef' },
    dark: { bg: '#282c30', border: '#44484c', muted: '#b9bec3', surface: '#33393f' },
  },
};

/**
 * Resolves a stored note color (legacy Keep hex, `#fff`, or Anchor key) to the
 * corresponding theme-aware Anchor note palette, falling back to `'none'`.
 */
export function resolveNotePalette(
  rawColor?: string | null,
  isDark = false,
): NoteColorPalette {
  let key: AnchorNoteColorKey = 'none';

  if (rawColor) {
    const normalized = rawColor.trim().toLowerCase();
    const expanded = normalized === '#fff' ? '#ffffff' : normalized;

    if (Object.prototype.hasOwnProperty.call(KEEP_HEX_TO_ANCHOR_KEY, expanded)) {
      key = KEEP_HEX_TO_ANCHOR_KEY[expanded];
    } else if (Object.prototype.hasOwnProperty.call(ANCHOR_NOTE_PALETTES, expanded)) {
      key = expanded as AnchorNoteColorKey;
    }
  }

  const palette = isDark
    ? ANCHOR_NOTE_PALETTES[key].dark
    : ANCHOR_NOTE_PALETTES[key].light;

  return { key, ...palette };
}
