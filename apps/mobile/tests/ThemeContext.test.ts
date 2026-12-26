import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ANCHOR_ACCENTS, AccentColorId, KEEP_HEX_LIST } from '@notebook/shared';
import {
  lightThemeColors,
  darkThemeColors,
  buildThemeColors,
  getNoteCardColor,
  getNotePalette,
  DARK_NOTE_COLORS,
  THEME_STORAGE_KEY,
  ACCENT_STORAGE_KEY,
  getInitialThemeState,
  getSavedAccent,
  fontFamilies,
} from '../src/context/ThemeContext';

function getContrastRatio(foreground: string, background: string): number {
  const luminance = (color: string) => {
    const channels = color.match(/[a-f\d]{2}/gi)!.map((channel) => parseInt(channel, 16) / 255);
    const [red, green, blue] = channels.map((channel) => (
      channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    ));
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

const mockSecureStore: Record<string, string> = {};

vi.mock('expo-secure-store', () => ({
  setItemAsync: vi.fn(async (key: string, value: string) => {
    mockSecureStore[key] = value;
  }),
  getItemAsync: vi.fn(async (key: string) => {
    return mockSecureStore[key] ?? null;
  }),
  deleteItemAsync: vi.fn(async (key: string) => {
    delete mockSecureStore[key];
  }),
}));

vi.mock('react-native', () => ({
  Appearance: {
    getColorScheme: vi.fn(() => 'light'),
    addChangeListener: vi.fn(() => ({ remove: vi.fn() })),
  },
  StyleSheet: {
    create: (styles: any) => styles,
  },
  Platform: {
    select: (map: any) => map.default ?? map.ios ?? map.android,
  },
  View: 'View',
  Text: 'Text',
  TouchableOpacity: 'TouchableOpacity',
}));

describe('ThemeContext (Mobile Anchor)', () => {
  beforeEach(() => {
    for (const key of Object.keys(mockSecureStore)) {
      delete mockSecureStore[key];
    }
  });

  describe('Theme Color Tokens', () => {
    it('provides full Anchor tokens and legacy aliases for light theme', () => {
      expect(lightThemeColors.background).toBe('#f0f4f8');
      expect(lightThemeColors.sidebar).toBe('#e9eef3');
      expect(lightThemeColors.surface).toBe('#ffffff');
      expect(lightThemeColors.card).toBe('#ffffff');
      expect(lightThemeColors.subtle).toBe('#e8ecf1');
      expect(lightThemeColors.border).toBe('#d8dee6');
      expect(lightThemeColors.divider).toBe('#e6ebf1');
      expect(lightThemeColors.fieldLine).toBe('#788497');
      expect(lightThemeColors.text).toBe('#2d3142');
      expect(lightThemeColors.textSecondary).toBe('#4f5d75');
      expect(lightThemeColors.textMuted).toBe('#4f5d75');
      expect(lightThemeColors.inputBg).toBe('#ffffff');
      expect(lightThemeColors.inverse).toBe('#2d3142');
      expect(lightThemeColors.onInverse).toBe('#f5f6f8');
      expect(lightThemeColors.overlay).toBe('rgba(28,31,42,0.36)');
      expect(lightThemeColors.accent).toBe('#cc5f2d');
      expect(lightThemeColors.accentInk).toBe('#a44004');
      expect(lightThemeColors.accentText).toBe('#ffffff');
      expect(lightThemeColors.buttonBg).toBe('#2d3142');
      expect(lightThemeColors.buttonText).toBe('#f5f6f8');
      expect(lightThemeColors.danger).toBe('#c0392b');
      expect(lightThemeColors.onDanger).toBe('#ffffff');
      expect(lightThemeColors.warnFill).toBe('#fdecc8');
      expect(lightThemeColors.warnText).toBe('#8a4b08');
      expect(lightThemeColors.checkMark).toBe('#ffffff');
      expect(lightThemeColors.added).toBe('#1f9d55');
      expect(lightThemeColors.removed).toBe('#d03a4f');
    });

    it('provides full Anchor tokens and legacy aliases for dark theme', () => {
      expect(darkThemeColors.background).toBe('#111214');
      expect(darkThemeColors.sidebar).toBe('#0a0b0c');
      expect(darkThemeColors.surface).toBe('#1c1d21');
      expect(darkThemeColors.card).toBe('#1c1d21');
      expect(darkThemeColors.subtle).toBe('#26272c');
      expect(darkThemeColors.border).toBe('#34353a');
      expect(darkThemeColors.divider).toBe('#26272c');
      expect(darkThemeColors.fieldLine).toBe('#6b7482');
      expect(darkThemeColors.text).toBe('#eaeaea');
      expect(darkThemeColors.textSecondary).toBe('#9ca8b8');
      expect(darkThemeColors.textMuted).toBe('#9ca8b8');
      expect(darkThemeColors.inputBg).toBe('#1c1d21');
      expect(darkThemeColors.inverse).toBe('#e4e6eb');
      expect(darkThemeColors.onInverse).toBe('#111214');
      expect(darkThemeColors.overlay).toBe('rgba(6,7,10,0.60)');
      expect(darkThemeColors.accent).toBe('#ef8354');
      expect(darkThemeColors.accentInk).toBe('#fe976c');
      expect(darkThemeColors.accentText).toBe('#1c1d21');
      expect(darkThemeColors.buttonBg).toBe('#e4e6eb');
      expect(darkThemeColors.buttonText).toBe('#111214');
      expect(darkThemeColors.danger).toBe('#ff8a80');
      expect(darkThemeColors.onDanger).toBe('#111214');
      expect(darkThemeColors.warnFill).toBe('#4a3413');
      expect(darkThemeColors.warnText).toBe('#fcd49a');
      expect(darkThemeColors.checkMark).toBe('#1c1d21');
      expect(darkThemeColors.added).toBe('#3fcf8e');
      expect(darkThemeColors.removed).toBe('#ff6b81');
    });

    it('builds accent-aware theme colors for all 6 accents', () => {
      const accentIds: AccentColorId[] = ['coral', 'blue', 'indigo', 'teal', 'green', 'rose'];
      for (const id of accentIds) {
        const light = buildThemeColors(false, id);
        expect(light.accent).toBe(ANCHOR_ACCENTS[id].light.strong);
        expect(light.accentInk).toBe(ANCHOR_ACCENTS[id].light.ink);

        const dark = buildThemeColors(true, id);
        expect(dark.accent).toBe(ANCHOR_ACCENTS[id].dark.strong);
        expect(dark.accentInk).toBe(ANCHOR_ACCENTS[id].dark.ink);
      }
    });

    it('keeps primary ink, secondary ink, and CTA buttons at >= 4.5 contrast in light mode', () => {
      expect(getContrastRatio(lightThemeColors.text, lightThemeColors.background)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(lightThemeColors.text, lightThemeColors.card)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(lightThemeColors.text, lightThemeColors.sidebar)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(lightThemeColors.textSecondary, lightThemeColors.card)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(lightThemeColors.textSecondary, lightThemeColors.background)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(lightThemeColors.textMuted, lightThemeColors.background)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(lightThemeColors.buttonText, lightThemeColors.buttonBg)).toBeGreaterThanOrEqual(4.5);
      // Light Coral strong (#cc5f2d) is reserved for checkboxes/borders/icons/large text (4.01:1);
      // ordinary text uses accentInk (#a44004, 6.34:1 against #ffffff).
      expect(getContrastRatio(lightThemeColors.accentText, lightThemeColors.accentInk)).toBeGreaterThanOrEqual(4.5);
    });

    it('keeps primary ink, secondary ink, and CTA buttons at >= 4.5 contrast in dark mode and all note cards', () => {
      expect(getContrastRatio(darkThemeColors.text, darkThemeColors.background)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(darkThemeColors.text, darkThemeColors.surface)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(darkThemeColors.text, darkThemeColors.card)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(darkThemeColors.text, darkThemeColors.sidebar)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(darkThemeColors.textMuted, darkThemeColors.background)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(darkThemeColors.textSecondary, darkThemeColors.surface)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(darkThemeColors.buttonText, darkThemeColors.buttonBg)).toBeGreaterThanOrEqual(4.5);

      for (const noteColor of KEEP_HEX_LIST) {
        expect(getContrastRatio(lightThemeColors.text, getNoteCardColor(noteColor, false))).toBeGreaterThanOrEqual(4.5);
        expect(getContrastRatio(darkThemeColors.text, getNoteCardColor(noteColor, true))).toBeGreaterThanOrEqual(4.5);
      }
    });
  });

  describe('getNoteCardColor & getNotePalette', () => {
    it('maps light mode note colors to Anchor palettes including Charcoal -> paper', () => {
      expect(getNoteCardColor(undefined, false)).toBe('#ffffff');
      expect(getNoteCardColor(null, false)).toBe('#ffffff');
      expect(getNoteCardColor('', false)).toBe('#ffffff');
      expect(getNoteCardColor('#faafa8', false)).toBe('#ffe8e4');
      expect(getNoteCardColor('#2c2c2e', false)).toBe('#eef0f3');
    });

    it('maps dark mode note colors to Anchor palettes including Charcoal -> paper', () => {
      expect(getNoteCardColor(undefined, true)).toBe('#1c1d21');
      expect(getNoteCardColor(null, true)).toBe('#1c1d21');
      expect(getNoteCardColor('#ffffff', true)).toBe('#1c1d21');
      expect(getNoteCardColor('#faafa8', true)).toBe('#431f1d');
      expect(getNoteCardColor('#fff8b8', true)).toBe('#372904');
      expect(getNoteCardColor('#d3bfdb', true)).toBe('#37223c');
      expect(getNoteCardColor('#2c2c2e', true)).toBe('#282c30');
    });

    it('exposes DARK_NOTE_COLORS and full getNotePalette metadata', () => {
      expect(DARK_NOTE_COLORS['#2c2c2e']).toBe('#282c30');
      expect(DARK_NOTE_COLORS['#ffffff']).toBe('#1c1d21');
      expect(getNotePalette('#2c2c2e', true)).toEqual({
        key: 'paper',
        bg: '#282c30',
        border: '#44484c',
        muted: '#b9bec3',
        surface: '#33393f',
      });
      expect(getNotePalette('#FAAFA8', false)).toEqual({
        key: 'red',
        bg: '#ffe8e4',
        border: '#f2c7c2',
        muted: '#7c504c',
        surface: '#ffd9d5',
      });
    });
  });

  describe('Initial Theme & Accent Persistence helpers', () => {
    it('resolves default stored theme and accent or migrates legacy/unknown values', async () => {
      const state1 = await getInitialThemeState();
      expect(state1.theme).toBe('system');
      expect(state1.isDark).toBe(false);
      expect(state1.accent).toBe('coral');

      mockSecureStore[THEME_STORAGE_KEY] = 'dark';
      mockSecureStore[ACCENT_STORAGE_KEY] = 'violet';
      const state2 = await getInitialThemeState();
      expect(state2.theme).toBe('dark');
      expect(state2.isDark).toBe(true);
      expect(state2.accent).toBe('indigo');

      mockSecureStore[ACCENT_STORAGE_KEY] = 'neon-magenta';
      expect(await getSavedAccent()).toBe('coral');
    });
  });

  describe('fontFamilies', () => {
    it('exposes Anchor sans, mono, and serif PostScript font family constants', () => {
      expect(fontFamilies.sans).toBe('DMSans_400Regular');
      expect(fontFamilies.sansMedium).toBe('DMSans_500Medium');
      expect(fontFamilies.sansSemiBold).toBe('DMSans_600SemiBold');
      expect(fontFamilies.sansBold).toBe('DMSans_700Bold');
      expect(fontFamilies.mono).toBe('JetBrainsMono_400Regular');
      expect(fontFamilies.monoMedium).toBe('JetBrainsMono_500Medium');
      expect(fontFamilies.serif).toBe('PlayfairDisplay_600SemiBold');
      expect(fontFamilies.serifBold).toBe('PlayfairDisplay_700Bold');
    });
  });
});
