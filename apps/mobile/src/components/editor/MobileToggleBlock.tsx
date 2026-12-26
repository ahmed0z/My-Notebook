import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import {
  MobileFocusableTextInput as TextInput,
  MobileFocusableTouchable as TouchableOpacity,
} from '../MobileFocusable';
import { ToggleBlockContent, NestedBlock } from '@notebook/shared';
import { useTheme } from '../../context/ThemeContext';
import { fontFamilies } from '../../theme/fonts';
import { MobileNestedBlockList } from './MobileNestedBlockList';

export interface MobileToggleBlockProps {
  content: ToggleBlockContent;
  onChange: (updated: ToggleBlockContent) => void;
  depth?: number;
  onOpenNote?: (targetTitleOrId: string) => void;
}

export const MobileToggleBlock: React.FC<MobileToggleBlockProps> = ({
  content,
  onChange,
  depth = 0,
  onOpenNote,
}) => {
  const { colors } = useTheme();

  const safeContent: ToggleBlockContent = {
    title: content?.title ?? '',
    isOpen: content?.isOpen ?? false,
    children: Array.isArray(content?.children) ? content.children : [],
  };

  const handleToggleOpen = () => {
    onChange({
      ...safeContent,
      isOpen: !safeContent.isOpen,
    });
  };

  const handleTitleChange = (title: string) => {
    onChange({
      ...safeContent,
      title,
    });
  };

  const handleChildrenChange = (children: NestedBlock[]) => {
    onChange({
      ...safeContent,
      children,
    });
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <TouchableOpacity
          onPress={handleToggleOpen}
          accessibilityRole="button"
          accessibilityLabel={safeContent.isOpen ? 'Collapse toggle' : 'Expand toggle'}
          accessibilityState={{ expanded: safeContent.isOpen }}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          style={styles.arrowBtn}
        >
          <Text style={[styles.arrowIcon, { color: colors.textSecondary }]}>
            {safeContent.isOpen ? '▼' : '▶'}
          </Text>
        </TouchableOpacity>

        <TextInput
          style={[styles.titleInput, { color: colors.text }]}
          value={safeContent.title}
          onChangeText={handleTitleChange}
          placeholder="Toggle"
          placeholderTextColor={colors.textMuted}
        />
      </View>

      {safeContent.isOpen && (
        <View style={[styles.childrenContainer, { borderLeftColor: colors.border }]}>
          <MobileNestedBlockList
            blocks={safeContent.children}
            onChange={handleChildrenChange}
            depth={depth + 1}
            onOpenNote={onOpenNote}
            emptyPlaceholder="Empty toggle"
          />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  arrowBtn: {
    padding: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  arrowIcon: {
    fontSize: 12,
  },
  titleInput: {
    fontFamily: fontFamilies.sansSemiBold,
    flex: 1,
    fontSize: 15,
    paddingVertical: 4,
  },
  childrenContainer: {
    marginLeft: 8,
    paddingLeft: 10,
    marginTop: 4,
    borderLeftWidth: 2,
  },
});
