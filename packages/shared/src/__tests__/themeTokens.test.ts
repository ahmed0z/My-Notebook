import { describe, it, expect } from 'vitest';
import {
  ANCHOR_LIGHT_COLORS,
  ANCHOR_DARK_COLORS,
  ANCHOR_ACCENTS,
  ANCHOR_RADII,
  ANCHOR_SPACING,
  ANCHOR_FONTS,
  ANCHOR_SHADOWS,
  DEFAULT_ACCENT,
  resolveAccentColor,
  KEEP_HEX_LIST,
  KEEP_HEX_TO_ANCHOR_KEY,
  ANCHOR_NOTE_PALETTES,
  resolveNotePalette,
} from '../index.js';
import type { AnchorNoteColorKey, AccentColorId, ThemeMode } from '../index.js';

describe('Anchor theme tokens', () => {
  it('exposes exact Anchor light and dark surface tokens', () => {
    expect(ANCHOR_LIGHT_COLORS.page).toBe('#f0f4f8');
    expect(ANCHOR_LIGHT_COLORS.sidebar).toBe('#e9eef3');
    expect(ANCHOR_LIGHT_COLORS.surface).toBe('#ffffff');
    expect(ANCHOR_LIGHT_COLORS.border).toBe('#d8dee6');
    expect(ANCHOR_LIGHT_COLORS.text).toBe('#2d3142');
    expect(ANCHOR_LIGHT_COLORS.inverse).toBe('#2d3142');

    expect(ANCHOR_DARK_COLORS.page).toBe('#111214');
    expect(ANCHOR_DARK_COLORS.sidebar).toBe('#0a0b0c');
    expect(ANCHOR_DARK_COLORS.surface).toBe('#1c1d21');
    expect(ANCHOR_DARK_COLORS.border).toBe('#34353a');
    expect(ANCHOR_DARK_COLORS.text).toBe('#eaeaea');
    expect(ANCHOR_DARK_COLORS.inverse).toBe('#e4e6eb');
  });

  it('defaults accent to coral and maps legacy violet to indigo', () => {
    expect(DEFAULT_ACCENT).toBe('coral');
    expect(ANCHOR_ACCENTS.coral.light).toEqual({ strong: '#cc5f2d', ink: '#a44004' });
    expect(ANCHOR_ACCENTS.coral.dark).toEqual({ strong: '#ef8354', ink: '#fe976c' });
    expect(Object.keys(ANCHOR_ACCENTS)).toEqual(['coral', 'blue', 'indigo', 'teal', 'green', 'rose']);
    expect(resolveAccentColor('violet')).toBe('indigo');
    expect(resolveAccentColor('VIOLET')).toBe('indigo');
    expect(resolveAccentColor('unknown')).toBe('coral');
    expect(resolveAccentColor(null)).toBe('coral');
    expect(resolveAccentColor(undefined)).toBe('coral');
    expect(resolveAccentColor('teal')).toBe('teal');
  });

  it('maps Charcoal (#2c2c2e) to Anchor paper light gray in light mode and dark gray in dark mode', () => {
    expect(resolveNotePalette('#2c2c2e', false)).toEqual({
      key: 'paper', bg: '#eef0f3', border: '#cad4df', muted: '#515f6e', surface: '#dde6ef',
    });
    expect(resolveNotePalette('#2C2C2E', true)).toEqual({
      key: 'paper', bg: '#282c30', border: '#44484c', muted: '#b9bec3', surface: '#33393f',
    });
  });

  it('maps all 13 legacy KEEP_HEX_LIST colors and handles unknown/null/shorthand safely', () => {
    expect(KEEP_HEX_LIST).toHaveLength(13);
    for (const hex of KEEP_HEX_LIST) {
      expect(resolveNotePalette(hex, false).bg).toMatch(/^#[0-9a-f]{6}$/i);
      expect(resolveNotePalette(hex, true).bg).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(resolveNotePalette('#fff', false).key).toBe('none');
    expect(resolveNotePalette('#FFF', true)).toEqual({
      key: 'none', bg: '#1c1d21', border: '#34353a', muted: '#9ca8b8', surface: '#26272c',
    });
    expect(resolveNotePalette(null, false).key).toBe('none');
    expect(resolveNotePalette('', false).key).toBe('none');
    expect(resolveNotePalette('#fef08a', false).key).toBe('none');
    expect(resolveNotePalette('not-a-color', true).key).toBe('none');
  });

  it('exposes complete app color keys, typography, radii, spacing, and shadows', () => {
    const expectedKeys = [
      'page', 'sidebar', 'surface', 'subtle', 'border', 'divider', 'fieldLine',
      'text', 'muted', 'inverse', 'onInverse', 'overlay', 'danger', 'onDanger',
      'warnFill', 'warnText', 'checkMark', 'added', 'removed',
    ];
    expect(Object.keys(ANCHOR_LIGHT_COLORS).sort()).toEqual([...expectedKeys].sort());
    expect(Object.keys(ANCHOR_DARK_COLORS).sort()).toEqual([...expectedKeys].sort());

    expect(ANCHOR_RADII).toEqual({
      xs: 6, sm: 8, md: 10, lg: 12, xl: 14, '2xl': 16,
      note: 18, dialog: 20, sheet: 28, pill: 999,
    });
    expect(ANCHOR_SPACING.lg).toBe(16);
    expect(ANCHOR_FONTS.sans[0]).toBe('DM Sans');
    expect(ANCHOR_FONTS.mono[0]).toBe('JetBrains Mono');
    expect(ANCHOR_FONTS.serif[0]).toBe('Playfair Display');
    expect(ANCHOR_SHADOWS.light.raised).toContain('rgba(45,49,66');
    expect(ANCHOR_SHADOWS.dark.dialog).toContain('inset 0 1px 0');

    const modes: ThemeMode[] = ['light', 'dark', 'system'];
    expect(modes).toHaveLength(3);
  });

  it('resolves direct AnchorNoteColorKey names, whitespace, and prototype keys safely', () => {
    const keys: AnchorNoteColorKey[] = [
      'none', 'red', 'orange', 'yellow', 'green', 'teal',
      'blue', 'dark_blue', 'purple', 'pink', 'brown', 'slate', 'paper',
    ];
    expect(Object.keys(ANCHOR_NOTE_PALETTES)).toEqual(keys);
    expect(Object.values(KEEP_HEX_TO_ANCHOR_KEY)).toEqual(keys);

    expect(resolveNotePalette('  #FAAFA8  ', false).key).toBe('red');
    expect(resolveNotePalette('dark_blue', true)).toEqual({
      key: 'dark_blue', ...ANCHOR_NOTE_PALETTES.dark_blue.dark,
    });
    expect(resolveNotePalette('toString', false).key).toBe('none');
    expect(resolveNotePalette('constructor', true).key).toBe('none');

    const accents: AccentColorId[] = ['coral', 'blue', 'indigo', 'teal', 'green', 'rose'];
    for (const id of accents) {
      expect(resolveAccentColor(`  ${id.toUpperCase()}  `)).toBe(id);
      expect(ANCHOR_ACCENTS[id].id).toBe(id);
      expect(ANCHOR_ACCENTS[id].light.strong).toMatch(/^#[0-9a-f]{6}$/i);
      expect(ANCHOR_ACCENTS[id].dark.ink).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(resolveAccentColor('toString')).toBe('coral');
  });
});
