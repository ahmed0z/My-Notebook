import { describe, it, expect } from 'vitest';
import { resolveNotePalette } from '@notebook/shared';
import { DARK_NOTE_COLORS } from '../src/context/ThemeContext';
import { KEEP_COLORS } from '../src/components/ColorPicker';
import { getSpaceDotColor } from '../src/components/SpaceSelector';

const EXPECTED_12_HEXES = [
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

const SPACE_DOT_PALETTE = ['#FF7A59', '#2BC7A0', '#FFC857', '#6366F1', '#EC4899'];

describe('Note colour data contract (R01)', () => {
  it('preserves all 12 KEEP_COLORS hexes unchanged', () => {
    expect(KEEP_COLORS.map((c) => c.hex)).toEqual(EXPECTED_12_HEXES);
  });

  it('preserves all 12 DARK_NOTE_COLORS keys unchanged and maps values to Anchor dark bg', () => {
    expect(Object.keys(DARK_NOTE_COLORS).sort()).toEqual([...EXPECTED_12_HEXES].sort());
    for (const hex of EXPECTED_12_HEXES) {
      expect(DARK_NOTE_COLORS[hex]).toBe(resolveNotePalette(hex, true).bg);
    }
  });
});

describe('getSpaceDotColor', () => {
  it('returns a deterministic hex from the Space dot palette', () => {
    const first = getSpaceDotColor('space-1');
    const second = getSpaceDotColor('space-1');
    expect(first).toBe(second);
    expect(SPACE_DOT_PALETTE).toContain(first);
  });

  it('handles empty or nullish spaceId safely without throwing', () => {
    expect(SPACE_DOT_PALETTE).toContain(getSpaceDotColor(''));
    expect(SPACE_DOT_PALETTE).toContain(getSpaceDotColor(null as unknown as string));
    expect(SPACE_DOT_PALETTE).toContain(getSpaceDotColor(undefined as unknown as string));
  });
});
