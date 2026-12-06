import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  lightThemeColors,
  darkThemeColors,
  getNoteCardColor,
  DARK_NOTE_COLORS,
  THEME_STORAGE_KEY,
  getInitialThemeState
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
  View: 'View',
  Text: 'Text',
  TouchableOpacity: 'TouchableOpacity',
}));

describe('ThemeContext (Mobile)', () => {
  beforeEach(() => {
    for (const key of Object.keys(mockSecureStore)) {
      delete mockSecureStore[key];
    }
  });

  describe('Theme Color Tokens', () => {
    it('provides all expected theme tokens for light theme', () => {
      expect(lightThemeColors.background).toBe('#e5f1f5');
      expect(lightThemeColors.surface).toBe('#ffffff');
      expect(lightThemeColors.card).toBe('#ffffff');
      expect(lightThemeColors.text).toBe('#17252d');
      expect(lightThemeColors.textSecondary).toBe('#596d76');
      expect(lightThemeColors.textMuted).toBe('#596d76');
      expect(lightThemeColors.border).toBe('#d3e2e8');
      expect(lightThemeColors.inputBg).toBe('#e5f1f5');
      expect(lightThemeColors.accent).toBe('#176f8a');
      expect(lightThemeColors.accentText).toBe('#ffffff');
      expect(lightThemeColors.buttonBg).toBe('#176f8a');
      expect(lightThemeColors.buttonText).toBe('#ffffff');
    });

    it('provides all expected theme tokens for dark theme', () => {
      expect(darkThemeColors.background).toBe('#151f24');
      expect(darkThemeColors.surface).toBe('#202c32');
      expect(darkThemeColors.card).toBe('#202c32');
      expect(darkThemeColors.text).toBe('#edf4f6');
      expect(darkThemeColors.textSecondary).toBe('#a7b9c0');
      expect(darkThemeColors.textMuted).toBe('#a7b9c0');
      expect(darkThemeColors.border).toBe('#35474f');
      expect(darkThemeColors.inputBg).toBe('#151f24');
      expect(darkThemeColors.accent).toBe('#70c4df');
      expect(darkThemeColors.accentText).toBe('#151f24');
      expect(darkThemeColors.buttonBg).toBe('#70c4df');
      expect(darkThemeColors.buttonText).toBe('#151f24');
    });

    it('keeps light workspace text readable on its card surface', () => {
      expect(getContrastRatio(lightThemeColors.text, lightThemeColors.card)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(lightThemeColors.textSecondary, lightThemeColors.card)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(lightThemeColors.textSecondary, lightThemeColors.background)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(lightThemeColors.textMuted, lightThemeColors.background)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(lightThemeColors.accentText, lightThemeColors.accent)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(lightThemeColors.buttonText, lightThemeColors.buttonBg)).toBeGreaterThanOrEqual(4.5);
    });

    it('keeps dark text readable on the surface and dark note cards', () => {
      expect(getContrastRatio(darkThemeColors.text, darkThemeColors.surface)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(darkThemeColors.textSecondary, darkThemeColors.surface)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(darkThemeColors.accentText, darkThemeColors.accent)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(darkThemeColors.buttonText, darkThemeColors.buttonBg)).toBeGreaterThanOrEqual(4.5);

      const lightNoteColors = ['#ffffff', '#faafa8', '#f39f76', '#fff8b8', '#e2f6d3', '#b4ddd3',
        '#d4e4ed', '#aeccdc', '#d3bfdb', '#f6e2dd', '#e9e3d4', '#efeff1'];
      for (const noteColor of lightNoteColors) {
        expect(getContrastRatio(darkThemeColors.text, getNoteCardColor(noteColor, true))).toBeGreaterThanOrEqual(4.5);
      }
    });
  });

  describe('getNoteCardColor', () => {
    it('returns default white or original color when isDark is false', () => {
      expect(getNoteCardColor(undefined, false)).toBe('#ffffff');
      expect(getNoteCardColor(null, false)).toBe('#ffffff');
      expect(getNoteCardColor('', false)).toBe('#ffffff');
      expect(getNoteCardColor('#faafa8', false)).toBe('#faafa8');
    });

    it('returns dark pastel color mapping when isDark is true', () => {
      expect(getNoteCardColor(undefined, true)).toBe('#202c32');
      expect(getNoteCardColor(null, true)).toBe('#202c32');
      expect(getNoteCardColor('#ffffff', true)).toBe('#202c32');
      expect(getNoteCardColor('#faafa8', true)).toBe('#492321');
      expect(getNoteCardColor('#fff8b8', true)).toBe('#423d0e');
      expect(getNoteCardColor('#d3bfdb', true)).toBe('#341f48');
    });

    it('handles case-insensitive hex lookup', () => {
      expect(getNoteCardColor('#FAAFA8', true)).toBe('#492321');
      expect(getNoteCardColor('#FFFFFF', true)).toBe('#202c32');
    });
  });

  describe('Initial Theme Loading and Persistence helper', () => {
    it('resolves default stored theme or falls back to system', async () => {
      const state1 = await getInitialThemeState();
      expect(state1.theme).toBe('system');
      expect(state1.isDark).toBe(false);

      mockSecureStore[THEME_STORAGE_KEY] = 'dark';
      const state2 = await getInitialThemeState();
      expect(state2.theme).toBe('dark');
      expect(state2.isDark).toBe(true);
    });
  });
});
