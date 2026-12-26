import React, { useState, useEffect, useRef } from 'react';
import { View, TextInput, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { ANCHOR_RADII } from '@notebook/shared';
import { useTheme } from '../context/ThemeContext';
import { fontFamilies } from '../theme/fonts';

export interface MobileSearchBarProps {
  value?: string;
  onSearch: (query: string) => void;
  placeholder?: string;
  debounceMs?: number;
}

export const MobileSearchBar: React.FC<MobileSearchBarProps> = ({
  value = '',
  onSearch,
  placeholder = 'Search notes',
  debounceMs = 300,
}) => {
  const [query, setQuery] = useState(value);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [isClearFocused, setIsClearFocused] = useState(false);
  const isFirstRender = useRef(true);
  const prevValueRef = useRef(value);
  const onSearchRef = useRef(onSearch);
  onSearchRef.current = onSearch;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (prevValueRef.current !== value) {
      prevValueRef.current = value;
      setQuery(value);
    }
  }, [value]);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    timerRef.current = setTimeout(() => {
      onSearchRef.current(query);
    }, debounceMs);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [query, debounceMs]);

  const handleClear = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setQuery('');
    onSearchRef.current('');
  };

  const { colors, isDark } = useTheme();
  const surfaceBg = colors.surface ?? colors.inputBg;
  const subtleBg = colors.subtle ?? colors.surface;

  return (
    <View
      testID="mobile-search-bar-pill"
      style={[
        styles.container,
        {
          backgroundColor: surfaceBg,
          borderColor: colors.border,
          shadowOpacity: isDark ? 0.28 : 0.08,
        },
        isSearchFocused && [styles.pillFocusedControl, { borderColor: colors.accent }],
      ]}
    >
      <View
        style={styles.searchIconWrap}
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
      >
        <Text style={[styles.searchIcon, { color: colors.textMuted }]}>⌕</Text>
      </View>
      <TextInput
        style={[
          styles.input,
          { color: colors.text },
        ]}
        placeholder={placeholder}
        value={query}
        onChangeText={setQuery}
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel={placeholder}
        accessibilityRole="search"
        onFocus={() => setIsSearchFocused(true)}
        onBlur={() => setIsSearchFocused(false)}
      />
      {query.length > 0 && (
        <TouchableOpacity
          onPress={handleClear}
          style={[
            styles.clearBtn,
            { backgroundColor: subtleBg, borderColor: colors.border },
            isClearFocused && [styles.focusedControl, { borderColor: colors.accent }],
          ]}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityLabel="Clear search"
          accessibilityRole="button"
          onFocus={() => setIsClearFocused(true)}
          onBlur={() => setIsClearFocused(false)}
        >
          <Text style={[styles.clearText, { color: colors.textMuted }]}>✕</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  pillFocusedControl: {
    borderWidth: 3,
  },
  focusedControl: {
    borderWidth: 3,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.16,
    shadowRadius: 3,
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    borderRadius: ANCHOR_RADII.pill,
    borderWidth: 1,
    paddingLeft: 16,
    paddingRight: 4,
    shadowColor: '#2d3142',
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 10,
    elevation: 3,
  },
  searchIconWrap: {
    marginRight: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchIcon: {
    fontSize: 18,
    fontWeight: '500',
    lineHeight: 20,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    backgroundColor: 'transparent',
    borderWidth: 0,
    elevation: 0,
    paddingHorizontal: 0,
    paddingRight: 8,
    paddingVertical: 12,
    fontFamily: fontFamilies.sans,
    fontSize: 15.5,
  },
  clearBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  clearText: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 16,
  },
});
