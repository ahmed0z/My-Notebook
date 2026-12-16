import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';

export type Theme = 'light' | 'dark' | 'system';
export type AccentColor = 'blue' | 'indigo' | 'violet' | 'teal' | 'green' | 'rose';

export const THEME_STORAGE_KEY = 'notebook_theme';
export const ACCENT_STORAGE_KEY = 'notebook_accent';

export const ACCENT_PALETTES: Record<AccentColor, { light: string; dark: string; label: string }> = {
  blue: { light: '#007aff', dark: '#0a84ff', label: 'Blue' },
  indigo: { light: '#5b3df0', dark: '#8b7bff', label: 'Indigo' },
  violet: { light: '#a24bd8', dark: '#bf5af2', label: 'Violet' },
  teal: { light: '#0a8f94', dark: '#3cc8d8', label: 'Teal' },
  green: { light: '#1f9d55', dark: '#30d158', label: 'Green' },
  rose: { light: '#e0305f', dark: '#ff6482', label: 'Rose' },
};

export const DARK_NOTE_COLORS: Record<string, string> = {
  '#ffffff': '#1c1c1e',
  '#faafa8': '#432a3d',
  '#f39f76': '#493123',
  '#fff8b8': '#453b20',
  '#e2f6d3': '#243a32',
  '#b4ddd3': '#1f3b3d',
  '#d4e4ed': '#20384b',
  '#aeccdc': '#24344b',
  '#d3bfdb': '#332a4a',
  '#f6e2dd': '#432d3a',
  '#e9e3d4': '#383427',
  '#efeff1': '#282d3d',
  '#2c2c2e': '#1c1e22',
};

export function getNoteCardColor(color?: string | null, isDark?: boolean): string {
  if (!isDark) {
    return color || '#ffffff';
  }

  if (!color) {
    return '#1c1c1e';
  }

  const normalized = color.toLowerCase().trim();
  if (normalized === '#ffffff' || normalized === '#fff' || normalized === 'white') {
    return '#1c1c1e';
  }

  return DARK_NOTE_COLORS[normalized] || color;
}

export interface ThemeContextValue {
  theme: Theme;
  isDark: boolean;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  getNoteCardColor: (color?: string | null, isDark?: boolean) => string;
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

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<Theme>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(THEME_STORAGE_KEY) as Theme;
        if (saved === 'dark' || saved === 'light' || saved === 'system') {
          return saved;
        }
      } catch {
        // ignore
      }
    }
    return 'system';
  });

  const [systemDark, setSystemDark] = useState<boolean>(getSystemPrefersDark);

  const [accent, setAccentState] = useState<AccentColor>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(ACCENT_STORAGE_KEY) as AccentColor;
        if (saved && Object.prototype.hasOwnProperty.call(ACCENT_PALETTES, saved)) {
          return saved;
        }
      } catch {
        // ignore
      }
    }
    return 'blue';
  });

  // Listen to system changes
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

  const isDark = useMemo(() => {
    if (theme === 'dark') return true;
    if (theme === 'light') return false;
    return systemDark;
  }, [theme, systemDark]);

  // Sync class, data-theme, and --accent on documentElement
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', isDark);
      document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
      const palette = ACCENT_PALETTES[accent];
      document.documentElement.style.setProperty('--accent', isDark ? palette.dark : palette.light);
    }
  }, [isDark, accent]);

  const setTheme = (nextTheme: Theme) => {
    setThemeState(nextTheme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // ignore
    }
  };

  const setAccent = (nextAccent: AccentColor) => {
    setAccentState(nextAccent);
    try {
      localStorage.setItem(ACCENT_STORAGE_KEY, nextAccent);
    } catch {
      // ignore
    }
  };

  const toggleTheme = () => {
    // If currently dark, switch to light; if light, switch to dark
    const nextTheme: Theme = isDark ? 'light' : 'dark';
    setTheme(nextTheme);
  };

  const contextValue: ThemeContextValue = useMemo(() => ({
    theme,
    isDark,
    setTheme,
    toggleTheme,
    getNoteCardColor: (c?: string | null, dark?: boolean) => getNoteCardColor(c, dark !== undefined ? dark : isDark),
    accent,
    setAccent,
  }), [theme, isDark, accent]);

  return (
    <ThemeContext.Provider value={contextValue}>
      {children}
    </ThemeContext.Provider>
  );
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
        getNoteCardColor: (c?: string | null, dark?: boolean) => getNoteCardColor(c, dark !== undefined ? dark : systemDark),
        accent: 'blue',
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
      getNoteCardColor: (c?: string | null, dark?: boolean) => getNoteCardColor(c, dark !== undefined ? dark : systemDark),
      accent: 'blue',
      setAccent: () => {},
    };
  }
};
