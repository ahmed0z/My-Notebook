import React, { createContext, useContext, useEffect, useRef, useState, useMemo } from 'react';
import {
  ThemeMode,
  AccentColorId,
  DEFAULT_ACCENT,
  ANCHOR_ACCENTS,
  resolveAccentColor,
  KEEP_HEX_LIST,
  resolveNotePalette,
  NoteColorPalette,
} from '@notebook/shared';
import { DesktopApi, DESKTOP_CLIENT_ID } from '../api/desktop';

export type Theme = ThemeMode;
export type AccentColor = AccentColorId;

export const THEME_STORAGE_KEY = 'notebook_theme';
export const ACCENT_STORAGE_KEY = 'notebook_accent';

export const ACCENT_PALETTES = ANCHOR_ACCENTS;

export const DARK_NOTE_COLORS: Record<string, string> = Object.fromEntries(
  KEEP_HEX_LIST.map((hex) => [hex, resolveNotePalette(hex, true).bg]),
);

/**
 * Resolves the full Anchor note palette (`key`, `bg`, `border`, `muted`, `surface`)
 * for a stored note color in the given theme polarity.
 */
export function getNotePalette(color?: string | null, isDark = false): NoteColorPalette {
  return resolveNotePalette(color, isDark);
}

/**
 * Resolves the Anchor note card background hex for a stored note color.
 */
export function getNoteCardColor(color?: string | null, isDark = false): string {
  return resolveNotePalette(color, isDark).bg;
}

export interface ThemeContextValue {
  theme: Theme;
  isDark: boolean;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  getNoteCardColor: (color?: string | null, isDark?: boolean) => string;
  getNotePalette: (color?: string | null, isDark?: boolean) => NoteColorPalette;
  accent: AccentColor;
  setAccent: (accent: AccentColor) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function isValidThemeMode(value: unknown): value is Theme {
  return value === 'dark' || value === 'light' || value === 'system';
}

function writeStoredTheme(nextTheme: Theme): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
  } catch {
    // ignore
  }
}

function writeStoredAccent(nextAccent: AccentColor): void {
  try {
    localStorage.setItem(ACCENT_STORAGE_KEY, nextAccent);
  } catch {
    // ignore
  }
}

function readStoredTheme(): Theme {
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (isValidThemeMode(saved)) {
        return saved;
      }
    } catch {
      // ignore
    }
  }
  return 'system';
}

function readStoredAccent(): AccentColor {
  if (typeof window !== 'undefined') {
    try {
      return resolveAccentColor(localStorage.getItem(ACCENT_STORAGE_KEY));
    } catch {
      // ignore
    }
  }
  return DEFAULT_ACCENT;
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<Theme>(readStoredTheme);
  const [systemDark, setSystemDark] = useState<boolean>(getSystemPrefersDark);
  const [accent, setAccentState] = useState<AccentColor>(readStoredAccent);
  const isDesktopRef = useRef(false);
  const hasThemeUpdateRef = useRef(false);

  // Listen to system color-scheme changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => {
      setSystemDark(e.matches);
    };

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handler);
    } else if ((mediaQuery as any).addListener) {
      (mediaQuery as any).addListener(handler);
    }

    return () => {
      if (mediaQuery.removeEventListener) {
        mediaQuery.removeEventListener('change', handler);
      } else if ((mediaQuery as any).removeListener) {
        (mediaQuery as any).removeListener(handler);
      }
    };
  }, []);

  // Listen to cross-tab / cross-window storage changes for theme and accent
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === THEME_STORAGE_KEY) {
        const next = e.newValue;
        if (next === 'dark' || next === 'light' || next === 'system') {
          setThemeState(next);
        } else if (next === null) {
          setThemeState('system');
        }
      }
      if (e.key === null || e.key === ACCENT_STORAGE_KEY) {
        setAccentState(resolveAccentColor(e.newValue));
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Hydrate and live-sync theme/accent with the desktop host when running inside Electrobun
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    void DesktopApi.isDesktopApp()
      .then((desktop) => {
        if (!active || !desktop) return;
        isDesktopRef.current = true;

        void DesktopApi.getThemeConfig()
          .then((cfg) => {
            if (!active || !cfg || hasThemeUpdateRef.current) return;
            const nextTheme: Theme = isValidThemeMode(cfg.theme) ? cfg.theme : 'system';
            const nextAccent = resolveAccentColor(cfg.accent);
            setThemeState(nextTheme);
            setAccentState(nextAccent);
            writeStoredTheme(nextTheme);
            writeStoredAccent(nextAccent);
          })
          .catch(() => {
            // Keep localStorage/default values if desktop host fetch fails
          });

        unsubscribe = DesktopApi.subscribeDesktopEvents((event) => {
          if (!active || event.type !== 'theme-updated') return;
          if (event.sourceId === DESKTOP_CLIENT_ID) return;
          hasThemeUpdateRef.current = true;
          const nextTheme: Theme = isValidThemeMode(event.theme) ? event.theme : 'system';
          const nextAccent = resolveAccentColor(event.accent);
          setThemeState(nextTheme);
          setAccentState(nextAccent);
          writeStoredTheme(nextTheme);
          writeStoredAccent(nextAccent);
        });
      })
      .catch(() => {
        // Ignore desktop detection failures on standard web browsers
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  const isDark = useMemo(() => {
    if (theme === 'dark') return true;
    if (theme === 'light') return false;
    return systemDark;
  }, [theme, systemDark]);

  // Sync class, data-theme, --accent, and --accent-ink on documentElement
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', isDark);
      document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
      const palette = ACCENT_PALETTES[accent];
      const tokens = isDark ? palette.dark : palette.light;
      document.documentElement.style.setProperty('--accent', tokens.strong);
      document.documentElement.style.setProperty('--accent-ink', tokens.ink);
    }
  }, [isDark, accent]);

  const setTheme = (nextTheme: Theme) => {
    hasThemeUpdateRef.current = true;
    setThemeState(nextTheme);
    writeStoredTheme(nextTheme);
    if (isDesktopRef.current) {
      void DesktopApi.setThemeConfig({ theme: nextTheme }).catch(() => {
        // Keep optimistic local update if host persistence fails
      });
    }
  };

  const setAccent = (nextAccent: AccentColor) => {
    hasThemeUpdateRef.current = true;
    const resolved = resolveAccentColor(nextAccent);
    setAccentState(resolved);
    writeStoredAccent(resolved);
    if (isDesktopRef.current) {
      void DesktopApi.setThemeConfig({ accent: resolved }).catch(() => {
        // Keep optimistic local update if host persistence fails
      });
    }
  };

  const toggleTheme = () => {
    const nextTheme: Theme = isDark ? 'light' : 'dark';
    setTheme(nextTheme);
  };

  const contextValue: ThemeContextValue = useMemo(
    () => ({
      theme,
      isDark,
      setTheme,
      toggleTheme,
      getNoteCardColor: (c?: string | null, dark?: boolean) =>
        getNoteCardColor(c, dark !== undefined ? dark : isDark),
      getNotePalette: (c?: string | null, dark?: boolean) =>
        getNotePalette(c, dark !== undefined ? dark : isDark),
      accent,
      setAccent,
    }),
    [theme, isDark, accent],
  );

  return <ThemeContext.Provider value={contextValue}>{children}</ThemeContext.Provider>;
};

/**
 * Overrides theme polarity for dark-only surfaces (such as desktop Sticky Note windows)
 * so nested rich editors and contrast calculations stay dark regardless of main-app theme.
 */
export const ForcedThemeProvider: React.FC<{
  mode: 'dark' | 'light';
  children: React.ReactNode;
}> = ({ mode, children }) => {
  const parent = useTheme();
  const forcedIsDark = mode === 'dark';
  const contextValue: ThemeContextValue = useMemo(
    () => ({
      ...parent,
      theme: mode,
      isDark: forcedIsDark,
      getNoteCardColor: (c?: string | null, dark?: boolean) =>
        getNoteCardColor(c, dark !== undefined ? dark : forcedIsDark),
      getNotePalette: (c?: string | null, dark?: boolean) =>
        getNotePalette(c, dark !== undefined ? dark : forcedIsDark),
    }),
    [parent, mode, forcedIsDark],
  );

  return <ThemeContext.Provider value={contextValue}>{children}</ThemeContext.Provider>;
};

export const useTheme = (): ThemeContextValue => {
  try {
    const ctx = useContext(ThemeContext);
    if (!ctx) {
      const systemDark = getSystemPrefersDark();
      return {
        theme: 'system',
        isDark: systemDark,
        setTheme: () => {},
        toggleTheme: () => {},
        getNoteCardColor: (c?: string | null, dark?: boolean) =>
          getNoteCardColor(c, dark !== undefined ? dark : systemDark),
        getNotePalette: (c?: string | null, dark?: boolean) =>
          getNotePalette(c, dark !== undefined ? dark : systemDark),
        accent: DEFAULT_ACCENT,
        setAccent: () => {},
      };
    }
    return ctx;
  } catch {
    const systemDark = getSystemPrefersDark();
    return {
      theme: 'system',
      isDark: systemDark,
      setTheme: () => {},
      toggleTheme: () => {},
      getNoteCardColor: (c?: string | null, dark?: boolean) =>
        getNoteCardColor(c, dark !== undefined ? dark : systemDark),
      getNotePalette: (c?: string | null, dark?: boolean) =>
        getNotePalette(c, dark !== undefined ? dark : systemDark),
      accent: DEFAULT_ACCENT,
      setAccent: () => {},
    };
  }
};
