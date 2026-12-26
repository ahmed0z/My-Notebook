import React, { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
import * as ReactNative from 'react-native';
import {
  ANCHOR_ACCENTS,
  ANCHOR_DARK_COLORS,
  ANCHOR_LIGHT_COLORS,
  AccentColorId,
  DEFAULT_ACCENT,
  KEEP_HEX_LIST,
  NoteColorPalette,
  ThemeMode,
  resolveAccentColor,
  resolveNotePalette,
} from '@notebook/shared';
import {
  saveTheme as persistTheme,
  getTheme as fetchSavedTheme,
  saveAccent as persistAccent,
  getAccent as fetchSavedAccent,
} from '../storage/authStorage';
import { fontFamilies } from '../theme/fonts';

export { fontFamilies };
export type { AccentColorId, NoteColorPalette, ThemeMode };

const getSystemDark = (): boolean => {
  try {
    return (ReactNative as any).Appearance?.getColorScheme?.() === 'dark';
  } catch {
    return false;
  }
};

export type Theme = ThemeMode;

export const THEME_STORAGE_KEY = 'notebook_theme';
export const ACCENT_STORAGE_KEY = 'notebook_accent';

export interface ThemeColors {
  background: string;
  sidebar: string;
  surface: string;
  card: string;
  subtle: string;
  border: string;
  divider: string;
  fieldLine: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  inputBg: string;
  inverse: string;
  onInverse: string;
  overlay: string;
  accent: string;
  accentInk: string;
  accentText: string;
  buttonBg: string;
  buttonText: string;
  danger: string;
  onDanger: string;
  warnFill: string;
  warnText: string;
  checkMark: string;
  added: string;
  removed: string;
}

/**
 * Builds the Anchor `ThemeColors` token set for the active mode and accent.
 */
export function buildThemeColors(
  isDark: boolean,
  accent: AccentColorId | string = DEFAULT_ACCENT,
): ThemeColors {
  const base = isDark ? ANCHOR_DARK_COLORS : ANCHOR_LIGHT_COLORS;
  const accentId = resolveAccentColor(accent);
  const accentPair = isDark ? ANCHOR_ACCENTS[accentId].dark : ANCHOR_ACCENTS[accentId].light;

  return {
    background: base.page,
    sidebar: base.sidebar,
    surface: base.surface,
    card: base.surface,
    subtle: base.subtle,
    border: base.border,
    divider: base.divider,
    fieldLine: base.fieldLine,
    text: base.text,
    textSecondary: base.muted,
    textMuted: base.muted,
    inputBg: base.surface,
    inverse: base.inverse,
    onInverse: base.onInverse,
    overlay: base.overlay,
    accent: accentPair.strong,
    accentInk: accentPair.ink,
    accentText: base.checkMark,
    buttonBg: base.inverse,
    buttonText: base.onInverse,
    danger: base.danger,
    onDanger: base.onDanger,
    warnFill: base.warnFill,
    warnText: base.warnText,
    checkMark: base.checkMark,
    added: base.added,
    removed: base.removed,
  };
}

export const lightThemeColors: ThemeColors = buildThemeColors(false, DEFAULT_ACCENT);

export const darkThemeColors: ThemeColors = buildThemeColors(true, DEFAULT_ACCENT);

export const DARK_NOTE_COLORS: Record<string, string> = Object.fromEntries(
  KEEP_HEX_LIST.map((hex) => [hex.toLowerCase(), resolveNotePalette(hex, true).bg]),
);

/**
 * Resolves the full Anchor `{ key, bg, border, muted, surface }` note palette
 * for a stored Keep hex or Anchor note color key.
 */
export function getNotePalette(color?: string | null, isDark?: boolean): NoteColorPalette {
  return resolveNotePalette(color, Boolean(isDark));
}

/**
 * Resolves the Anchor note card background color for light or dark mode.
 */
export function getNoteCardColor(color?: string | null, isDark?: boolean): string {
  return getNotePalette(color, isDark).bg;
}

export async function getSavedTheme(): Promise<Theme> {
  try {
    const val = typeof fetchSavedTheme === 'function' ? await fetchSavedTheme() : null;
    if (val === 'dark' || val === 'light' || val === 'system') {
      return val as Theme;
    }
  } catch {
    // fallback
  }
  return 'system';
}

export async function saveThemePreference(theme: Theme): Promise<void> {
  try {
    if (typeof persistTheme === 'function') {
      await persistTheme(theme);
    }
  } catch {
    // fallback
  }
}

export async function getSavedAccent(): Promise<AccentColorId> {
  try {
    const val = typeof fetchSavedAccent === 'function' ? await fetchSavedAccent() : null;
    return resolveAccentColor(val);
  } catch {
    return DEFAULT_ACCENT;
  }
}

export async function saveAccentPreference(accent: AccentColorId | string): Promise<void> {
  try {
    if (typeof persistAccent === 'function') {
      await persistAccent(resolveAccentColor(accent));
    }
  } catch {
    // fallback
  }
}

export async function getInitialThemeState(): Promise<{
  theme: Theme;
  isDark: boolean;
  accent: AccentColorId;
}> {
  const [theme, accent] = await Promise.all([getSavedTheme(), getSavedAccent()]);
  let isDark = false;
  if (theme === 'dark') {
    isDark = true;
  } else if (theme === 'light') {
    isDark = false;
  } else {
    isDark = getSystemDark();
  }
  return { theme, isDark, accent };
}

export interface ThemeContextValue {
  theme: Theme;
  isDark: boolean;
  colors: ThemeColors;
  accent: AccentColorId;
  setAccent: (accent: AccentColorId | string) => void;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
  getNoteCardColor: (color?: string | null, isDarkOverride?: boolean) => string;
  getNotePalette: (color?: string | null, isDarkOverride?: boolean) => NoteColorPalette;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<Theme>('system');
  const [accent, setAccentState] = useState<AccentColorId>(DEFAULT_ACCENT);
  const [systemDark, setSystemDark] = useState<boolean>(getSystemDark);
  const hasUserThemeOverrideRef = useRef(false);
  const hasUserAccentOverrideRef = useRef(false);

  useEffect(() => {
    let isMounted = true;
    Promise.all([getSavedTheme(), getSavedAccent()]).then(([savedTheme, savedAccent]) => {
      if (!isMounted) return;
      if (!hasUserThemeOverrideRef.current) {
        setThemeState(savedTheme);
      }
      if (!hasUserAccentOverrideRef.current) {
        setAccentState(savedAccent);
      }
    });

    const subscription = (ReactNative as any).Appearance?.addChangeListener
      ? (ReactNative as any).Appearance.addChangeListener(({ colorScheme }: any) => {
          if (isMounted) setSystemDark(colorScheme === 'dark');
        })
      : null;

    return () => {
      isMounted = false;
      subscription?.remove?.();
    };
  }, []);

  const isDark = useMemo(() => {
    if (theme === 'dark') return true;
    if (theme === 'light') return false;
    return systemDark;
  }, [theme, systemDark]);

  const colors = useMemo(() => {
    return buildThemeColors(isDark, accent);
  }, [isDark, accent]);

  const setTheme = (nextTheme: Theme) => {
    hasUserThemeOverrideRef.current = true;
    setThemeState(nextTheme);
    saveThemePreference(nextTheme);
  };

  const setAccent = (nextAccent: AccentColorId | string) => {
    hasUserAccentOverrideRef.current = true;
    const resolved = resolveAccentColor(nextAccent);
    setAccentState(resolved);
    saveAccentPreference(resolved);
  };

  const toggleTheme = () => {
    const nextTheme: Theme = isDark ? 'light' : 'dark';
    setTheme(nextTheme);
  };

  const value: ThemeContextValue = useMemo(
    () => ({
      theme,
      isDark,
      colors,
      accent,
      setAccent,
      toggleTheme,
      setTheme,
      getNoteCardColor: (c?: string | null, dark?: boolean) =>
        getNoteCardColor(c, dark !== undefined ? dark : isDark),
      getNotePalette: (c?: string | null, dark?: boolean) =>
        getNotePalette(c, dark !== undefined ? dark : isDark),
    }),
    [theme, isDark, colors, accent],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = (): ThemeContextValue => {
  const buildFallback = (): ThemeContextValue => {
    const isDark = getSystemDark();
    const colors = buildThemeColors(isDark, DEFAULT_ACCENT);
    return {
      theme: 'system',
      isDark,
      colors,
      accent: DEFAULT_ACCENT,
      setAccent: () => {},
      toggleTheme: () => {},
      setTheme: () => {},
      getNoteCardColor: (c?: string | null, dark?: boolean) =>
        getNoteCardColor(c, dark !== undefined ? dark : isDark),
      getNotePalette: (c?: string | null, dark?: boolean) =>
        getNotePalette(c, dark !== undefined ? dark : isDark),
    };
  };

  try {
    const ctx = useContext(ThemeContext);
    if (!ctx) {
      return buildFallback();
    }
    return ctx;
  } catch {
    return buildFallback();
  }
};
