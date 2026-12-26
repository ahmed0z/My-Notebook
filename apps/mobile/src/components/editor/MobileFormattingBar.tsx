import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { MobileFocusableTouchable as TouchableOpacity } from '../MobileFocusable';
import {
  ANCHOR_RADII,
  BG_COLOR_OPTIONS,
  BgColorToken,
  InlineStyle,
  TEXT_COLOR_OPTIONS,
  TextSizeToken,
  resolveBgColorHex,
  resolveTextColorHex,
} from '@notebook/shared';
import { useTheme } from '../../context/ThemeContext';
import { fontFamilies } from '../../theme/fonts';
import { MobileFormattingActiveState } from './formattingUtils';

export interface MobileFormattingBarProps {
  isOpen: boolean;
  activeState: MobileFormattingActiveState;
  onApplyStyle: (patch: Partial<InlineStyle>) => void;
  onApplyBgColor: (bg: BgColorToken) => void;
  onClearFormatting: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
}

const SIZE_OPTIONS: ReadonlyArray<{
  token: TextSizeToken;
  shortLabel: string;
  label: string;
}> = [
  { token: 'sm', shortLabel: 'S', label: 'Small text' },
  { token: 'md', shortLabel: 'M', label: 'Normal text' },
  { token: 'lg', shortLabel: 'L', label: 'Large text' },
];

/** Collapsible horizontal formatting bar rendered below the note detail header. */
export const MobileFormattingBar: React.FC<MobileFormattingBarProps> = ({
  isOpen,
  activeState,
  onApplyStyle,
  onApplyBgColor,
  onClearFormatting,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
}) => {
  const { isDark, colors } = useTheme();

  if (!isOpen) {
    return null;
  }

  const { style, mixed } = activeState;

  const isBoldActive = Boolean(style.bold && !mixed.bold);
  const isItalicActive = Boolean(style.italic && !mixed.italic);
  const isUnderlineActive = Boolean(style.underline && !mixed.underline);

  const activeSize: TextSizeToken | undefined = mixed.size ? undefined : (style.size ?? 'md');
  const activeTextColor = mixed.color ? undefined : (style.color ?? 'default');
  const activeBg = activeState.isCellSelected
    ? activeState.cellBgMixed
      ? undefined
      : (activeState.cellBg ?? 'none')
    : mixed.bg
      ? undefined
      : (style.bg ?? 'none');

  const getButtonContainerStyle = (selected: boolean, isMixed?: boolean) => [
    styles.toggleBtn,
    selected
      ? { backgroundColor: colors.inverse ?? colors.buttonBg }
      : isMixed
        ? { backgroundColor: colors.subtle ?? colors.inputBg }
        : null,
  ];

  const getButtonTextColor = (selected: boolean) =>
    selected ? (colors.onInverse ?? colors.buttonText) : colors.text;

  return (
    <View
      testID="mobile-formatting-bar"
      style={[
        styles.barContainer,
        {
          backgroundColor: colors.surface,
          borderBottomColor: colors.border,
        },
      ]}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
        contentContainerStyle={styles.scrollContent}
      >
        {/* Note-level Undo / Redo */}
        <TouchableOpacity
          testID="mobile-formatting-undo"
          onPress={() => {
            if (canUndo) {
              onUndo?.();
            }
          }}
          disabled={!canUndo}
          accessibilityRole="button"
          accessibilityLabel="Undo"
          accessibilityState={{ disabled: !canUndo }}
          style={[styles.toggleBtn, !canUndo && styles.disabledBtn]}
        >
          <Text style={[styles.historyBtnText, { color: colors.text }]}>↶</Text>
        </TouchableOpacity>

        <TouchableOpacity
          testID="mobile-formatting-redo"
          onPress={() => {
            if (canRedo) {
              onRedo?.();
            }
          }}
          disabled={!canRedo}
          accessibilityRole="button"
          accessibilityLabel="Redo"
          accessibilityState={{ disabled: !canRedo }}
          style={[styles.toggleBtn, !canRedo && styles.disabledBtn]}
        >
          <Text style={[styles.historyBtnText, { color: colors.text }]}>↷</Text>
        </TouchableOpacity>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        {/* Inline style toggles */}
        <TouchableOpacity
          onPress={() => onApplyStyle({ bold: !isBoldActive })}
          accessibilityRole="button"
          accessibilityLabel="Bold"
          accessibilityState={{ selected: isBoldActive }}
          style={getButtonContainerStyle(isBoldActive, mixed.bold)}
        >
          <Text style={[styles.toggleBtnText, styles.boldText, { color: getButtonTextColor(isBoldActive) }]}>
            B
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => onApplyStyle({ italic: !isItalicActive })}
          accessibilityRole="button"
          accessibilityLabel="Italic"
          accessibilityState={{ selected: isItalicActive }}
          style={getButtonContainerStyle(isItalicActive, mixed.italic)}
        >
          <Text style={[styles.toggleBtnText, styles.italicText, { color: getButtonTextColor(isItalicActive) }]}>
            I
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => onApplyStyle({ underline: !isUnderlineActive })}
          accessibilityRole="button"
          accessibilityLabel="Underline"
          accessibilityState={{ selected: isUnderlineActive }}
          style={getButtonContainerStyle(isUnderlineActive, mixed.underline)}
        >
          <Text style={[styles.toggleBtnText, styles.underlineText, { color: getButtonTextColor(isUnderlineActive) }]}>
            U
          </Text>
        </TouchableOpacity>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        {/* Text size options */}
        {SIZE_OPTIONS.map((opt) => {
          const isSelected = activeSize === opt.token;
          return (
            <TouchableOpacity
              key={opt.token}
              onPress={() => onApplyStyle({ size: opt.token })}
              accessibilityRole="button"
              accessibilityLabel={opt.label}
              accessibilityState={{ selected: isSelected }}
              style={getButtonContainerStyle(isSelected)}
            >
              <Text
                style={[
                  styles.sizeBtnText,
                  opt.token === 'sm' && styles.sizeSmText,
                  opt.token === 'lg' && styles.sizeLgText,
                  { color: getButtonTextColor(isSelected) },
                ]}
              >
                {opt.shortLabel}
              </Text>
            </TouchableOpacity>
          );
        })}

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        {/* Text color swatches */}
        {TEXT_COLOR_OPTIONS.map((option) => {
          const swatchHex = resolveTextColorHex(option.token, isDark);
          const isSelected = activeTextColor === option.token;
          return (
            <TouchableOpacity
              key={option.token}
              onPress={() => onApplyStyle({ color: option.token })}
              accessibilityRole="button"
              accessibilityLabel={`Text color: ${option.label}`}
              accessibilityState={{ selected: isSelected }}
              style={[
                styles.swatchBtn,
                {
                  borderColor: isSelected ? colors.accent : colors.border,
                  borderWidth: isSelected ? 2 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.colorSwatchLetter,
                  { color: swatchHex ?? colors.text },
                ]}
              >
                A
              </Text>
            </TouchableOpacity>
          );
        })}

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        {/* Background / highlight color swatches */}
        {BG_COLOR_OPTIONS.map((option) => {
          const swatchHex = resolveBgColorHex(option.token, isDark);
          const isSelected = activeBg === option.token;
          return (
            <TouchableOpacity
              key={option.token}
              onPress={() => onApplyBgColor(option.token)}
              accessibilityRole="button"
              accessibilityLabel={`Background color: ${option.label}`}
              accessibilityState={{ selected: isSelected }}
              style={[
                styles.swatchBtn,
                {
                  backgroundColor: swatchHex ?? colors.surface,
                  borderColor: isSelected ? colors.accent : colors.border,
                  borderWidth: isSelected ? 2 : 1,
                },
              ]}
            >
              {isSelected ? (
                <Text style={[styles.swatchCheck, { color: colors.text }]}>✓</Text>
              ) : option.token === 'none' ? (
                <Text style={[styles.swatchNoneSlash, { color: colors.textMuted }]}>/</Text>
              ) : null}
            </TouchableOpacity>
          );
        })}

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        {/* Clear formatting */}
        <TouchableOpacity
          onPress={onClearFormatting}
          accessibilityRole="button"
          accessibilityLabel="Clear formatting"
          style={styles.toggleBtn}
        >
          <Text style={[styles.clearText, { color: colors.textSecondary }]}>Tx</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  barContainer: {
    borderBottomWidth: 1,
    paddingVertical: 6,
  },
  scrollContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 6,
  },
  toggleBtn: {
    minWidth: 30,
    height: 30,
    paddingHorizontal: 7,
    borderRadius: ANCHOR_RADII.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleBtnText: {
    fontFamily: fontFamilies.sans,
    fontSize: 14,
  },
  historyBtnText: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 16,
  },
  disabledBtn: {
    opacity: 0.35,
  },
  boldText: {
    fontFamily: fontFamilies.sansBold,
  },
  italicText: {
    fontFamily: fontFamilies.sansSemiBold,
    fontStyle: 'italic',
  },
  underlineText: {
    fontFamily: fontFamilies.sansSemiBold,
    textDecorationLine: 'underline',
  },
  sizeBtnText: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 13,
  },
  sizeSmText: {
    fontSize: 11,
  },
  sizeLgText: {
    fontFamily: fontFamilies.sansBold,
    fontSize: 15,
  },
  divider: {
    width: 1,
    height: 20,
    marginHorizontal: 2,
  },
  swatchBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorSwatchLetter: {
    fontFamily: fontFamilies.sansBold,
    fontSize: 13,
  },
  swatchCheck: {
    fontFamily: fontFamilies.sansBold,
    fontSize: 12,
  },
  swatchNoneSlash: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 13,
  },
  clearText: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 13,
    textDecorationLine: 'line-through',
  },
});
