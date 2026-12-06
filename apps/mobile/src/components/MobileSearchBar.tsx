import React, { useState, useEffect, useRef } from 'react';
import { View, TextInput, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';

export interface MobileSearchBarProps {
  value?: string;
  onSearch: (query: string) => void;
  placeholder?: string;
  debounceMs?: number;
}

export const MobileSearchBar: React.FC<MobileSearchBarProps> = ({
  value = '',
  onSearch,
  placeholder = 'Search notes...',
  debounceMs = 300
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

  const { colors } = useTheme();

  return (
    <View style={styles.container}>
      <TextInput
        style={[
          styles.input,
          {
            backgroundColor: colors.inputBg,
            borderColor: colors.border,
            color: colors.text,
          },
          isSearchFocused && [styles.inputFocusedControl, { borderColor: colors.accent }],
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
            { backgroundColor: colors.surface, borderColor: colors.border },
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
  inputFocusedControl: {
    borderWidth: 3,
  },
  focusedControl: {
    borderWidth: 3,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.18,
    shadowRadius: 3,
  },
  container: {
    position: 'relative',
    justifyContent: 'center',
    marginBottom: 14,
  },
  input: {
    minHeight: 50,
    backgroundColor: '#f5f5f4',
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingRight: 54,
    paddingVertical: 12,
    fontSize: 16,
  },
  clearBtn: {
    position: 'absolute',
    right: 4,
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    backgroundColor: '#e7e5e4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearText: {
    fontSize: 13,
    fontWeight: 'bold',
    lineHeight: 16,
  },
});
