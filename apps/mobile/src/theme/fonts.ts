import { useEffect, useState } from 'react';
import * as ReactNative from 'react-native';

function selectPlatform<T>(map: { ios?: T; android?: T; default: T }): T {
  try {
    return (ReactNative as any).Platform?.select?.(map) ?? map.default;
  } catch {
    return map.default;
  }
}

/**
 * Anchor typography font family tokens for React Native.
 * Uses loaded `@expo-google-fonts/*` postscript names when available,
 * and React Native gracefully falls back to system fonts before load or in tests.
 */
export const fontFamilies = {
  sans: 'DMSans_400Regular',
  sansMedium: 'DMSans_500Medium',
  sansSemiBold: 'DMSans_600SemiBold',
  sansBold: 'DMSans_700Bold',
  mono: 'JetBrainsMono_400Regular',
  monoMedium: 'JetBrainsMono_500Medium',
  serif: 'PlayfairDisplay_600SemiBold',
  serifBold: 'PlayfairDisplay_700Bold',
  fallbackSans: selectPlatform({ ios: 'System', android: 'sans-serif', default: 'System' }),
  fallbackMono: selectPlatform({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  fallbackSerif: selectPlatform({ ios: 'Georgia', android: 'serif', default: 'serif' }),
} as const;

/**
 * Lazily loads Anchor Google Fonts via `expo-font` so Metro bundles `.ttf` assets
 * for native builds while Vitest/Node unit tests can import theme modules safely.
 */
export async function loadAnchorFonts(): Promise<boolean> {
  try {
    const expoFont = require('expo-font');
    const loadAsync = expoFont?.loadAsync ?? expoFont?.default?.loadAsync;
    if (typeof loadAsync !== 'function') {
      return false;
    }

    await loadAsync({
      DMSans_400Regular: require('@expo-google-fonts/dm-sans/400Regular/DMSans_400Regular.ttf'),
      DMSans_500Medium: require('@expo-google-fonts/dm-sans/500Medium/DMSans_500Medium.ttf'),
      DMSans_600SemiBold: require('@expo-google-fonts/dm-sans/600SemiBold/DMSans_600SemiBold.ttf'),
      DMSans_700Bold: require('@expo-google-fonts/dm-sans/700Bold/DMSans_700Bold.ttf'),
      JetBrainsMono_400Regular: require('@expo-google-fonts/jetbrains-mono/400Regular/JetBrainsMono_400Regular.ttf'),
      JetBrainsMono_500Medium: require('@expo-google-fonts/jetbrains-mono/500Medium/JetBrainsMono_500Medium.ttf'),
      PlayfairDisplay_600SemiBold: require('@expo-google-fonts/playfair-display/600SemiBold/PlayfairDisplay_600SemiBold.ttf'),
      PlayfairDisplay_700Bold: require('@expo-google-fonts/playfair-display/700Bold/PlayfairDisplay_700Bold.ttf'),
    });
    return true;
  } catch (error) {
    const isVitest = typeof process !== 'undefined' && Boolean(process.env?.VITEST);
    if (typeof __DEV__ !== 'undefined' && __DEV__ && !isVitest) {
      console.warn('Failed to load Anchor fonts:', error);
    }
    return false;
  }
}

/**
 * Non-blocking hook that loads Anchor fonts on mount and returns whether loading succeeded.
 */
export function useAnchorFonts(): boolean {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let mounted = true;
    loadAnchorFonts().then((ok) => {
      if (mounted && ok) {
        setLoaded(true);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  return loaded;
}
