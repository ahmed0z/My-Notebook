import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import {
  MobileFocusableTextInput as TextInput,
  MobileFocusableTouchable as TouchableOpacity,
} from '../MobileFocusable';
import { ANCHOR_RADII, TextBlockContent, splitTextByRuns } from '@notebook/shared';
import { useTheme } from '../../context/ThemeContext';
import { fontFamilies } from '../../theme/fonts';
import {
  mapInlineStyleToTextStyle,
  useMobileRichTextTarget,
  useSafeId,
  useSafeRef,
  useSafeState,
} from './formattingUtils';

interface MobileTextBlockProps {
  content: TextBlockContent;
  onChange: (updated: TextBlockContent) => void;
  onOpenNote?: (targetTitleOrId: string) => void;
}

const LEVEL_FONT_SIZES: Record<'paragraph' | 'h1' | 'h2' | 'h3', number> = {
  paragraph: 15,
  h1: 22,
  h2: 19,
  h3: 17,
};

export const MobileTextBlock: React.FC<MobileTextBlockProps> = ({ content, onChange, onOpenNote }) => {
  const { isDark, colors } = useTheme();
  const levels: Array<'paragraph' | 'h1' | 'h2' | 'h3'> = ['paragraph', 'h1', 'h2', 'h3'];
  const currentLevel = content?.level || 'paragraph';
  const currentText = content?.text || '';
  const baseFontSize = LEVEL_FONT_SIZES[currentLevel];

  const [isEditing, setIsEditing] = useSafeState(false);
  const contentRef = useSafeRef(content);
  contentRef.current = content;
  const onChangeRef = useSafeRef(onChange);
  onChangeRef.current = onChange;

  const targetId = useSafeId('mobile-text');
  const richText = useMobileRichTextTarget({
    targetId,
    text: currentText,
    runs: content?.runs,
    onTextAndRunsChange: (nextText, nextRuns) => {
      const latest = contentRef.current;
      const level = latest?.level || 'paragraph';
      const updated: TextBlockContent = {
        level,
        text: nextText,
        ...(nextRuns && nextRuns.length > 0 ? { runs: nextRuns } : {}),
      };
      contentRef.current = updated;
      onChangeRef.current(updated);
    },
  });

  const detectedLinks = currentText
    ? Array.from(new Set((currentText.match(/\[\[(.*?)\]\]/g) || []).map(m => m.slice(2, -2).trim()).filter(Boolean)))
    : [];

  const baseTextStyle = [
    styles.input,
    { color: colors.text },
    currentLevel === 'h1' && styles.h1,
    currentLevel === 'h2' && styles.h2,
    currentLevel === 'h3' && styles.h3,
  ];

  const placeholderText = currentLevel === 'paragraph' ? 'Start typing...' : 'Heading...';
  const segments = splitTextByRuns(currentText, content?.runs);

  return (
    <View style={styles.container}>
      <View style={styles.levelRow}>
        {levels.map(lvl => (
          <TouchableOpacity
            key={lvl}
            onPress={() => {
              const latest = contentRef.current;
              const updated: TextBlockContent = {
                level: lvl,
                text: latest?.text || '',
                ...(latest?.runs && latest.runs.length > 0 ? { runs: latest.runs } : {}),
              };
              contentRef.current = updated;
              onChangeRef.current(updated);
            }}
            style={[
              styles.levelBtn,
              {
                backgroundColor:
                  currentLevel === lvl
                    ? (colors.inverse ?? colors.buttonBg)
                    : (colors.subtle ?? colors.inputBg),
              },
            ]}
          >
            <Text
              style={[
                styles.levelBtnText,
                {
                  color:
                    currentLevel === lvl
                      ? (colors.onInverse ?? colors.buttonText)
                      : colors.textMuted,
                },
              ]}
            >
              {lvl === 'paragraph' ? 'P' : lvl.toUpperCase()}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {isEditing ? (
        <TextInput
          autoFocus
          style={baseTextStyle}
          value={currentText}
          placeholder={placeholderText}
          placeholderTextColor={colors.textMuted}
          multiline
          scrollEnabled={false}
          onFocus={richText.handleFocus}
          onBlur={() => {
            setIsEditing(false);
            richText.handleBlur();
          }}
          onSelectionChange={(e: { nativeEvent?: { selection?: { start: number; end: number } } }) => {
            if (e?.nativeEvent?.selection) {
              richText.handleSelectionChange(e.nativeEvent.selection);
            }
          }}
          onChangeText={richText.handleChangeText}
        />
      ) : (
        <TouchableOpacity
          testID="mobile-text-display"
          activeOpacity={0.8}
          onPress={() => {
            richText.activateField(currentText.length);
            setIsEditing(true);
          }}
          style={styles.displayTouch}
        >
          {currentText.length === 0 ? (
            <Text style={[baseTextStyle, { color: colors.textMuted }]}>{placeholderText}</Text>
          ) : (
            <Text style={baseTextStyle}>
              {segments.map((seg) => (
                <Text
                  key={`${seg.start}-${seg.end}`}
                  style={mapInlineStyleToTextStyle(seg.style, baseFontSize, isDark)}
                >
                  {seg.text}
                </Text>
              ))}
            </Text>
          )}
        </TouchableOpacity>
      )}

      {detectedLinks.length > 0 && (
        <View style={styles.linksRow}>
          {detectedLinks.map(linkTitle => (
            <TouchableOpacity
              key={linkTitle}
              onPress={() => onOpenNote?.(linkTitle)}
              style={[
                styles.linkPill,
                {
                  backgroundColor: colors.subtle ?? colors.inputBg,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.linkPillText, { color: colors.accentInk ?? colors.text }]}>
                {`[[${linkTitle}]]`}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: 4,
  },
  levelRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 4,
  },
  levelBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: ANCHOR_RADII.xs,
  },
  levelBtnText: {
    fontFamily: fontFamilies.sansBold,
    fontSize: 10,
  },
  displayTouch: {
    minHeight: 28,
    justifyContent: 'center',
  },
  input: {
    fontFamily: fontFamilies.sans,
    fontSize: 15,
    paddingVertical: 4,
    lineHeight: 22,
  },
  h1: {
    fontFamily: fontFamilies.sansBold,
    fontSize: 22,
    lineHeight: 28,
  },
  h2: {
    fontFamily: fontFamilies.sansBold,
    fontSize: 19,
    lineHeight: 25,
  },
  h3: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 17,
    lineHeight: 23,
  },
  linksRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
    marginBottom: 2,
  },
  linkPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: ANCHOR_RADII.xs,
    borderWidth: 1,
  },
  linkPillText: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 12,
  },
});
