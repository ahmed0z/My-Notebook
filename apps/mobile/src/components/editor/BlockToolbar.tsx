import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { MobileFocusableTouchable as TouchableOpacity } from '../MobileFocusable';
import { ANCHOR_RADII, BlockType } from '@notebook/shared';
import { useTheme } from '../../context/ThemeContext';
import { fontFamilies } from '../../theme/fonts';

export interface BlockToolbarProps {
  onAddBlock: (type: BlockType) => void;
  isSaving: boolean;
  syncError?: boolean;
  onRetrySync?: () => void;
}

export const BlockToolbar: React.FC<BlockToolbarProps> = ({
  onAddBlock,
  isSaving,
  syncError = false,
  onRetrySync,
}) => {
  const { isDark, colors } = useTheme();
  const chipBg = colors.subtle ?? colors.inputBg;
  const dividerColor = colors.divider ?? colors.border;
  const warnText = colors.warnText ?? (isDark ? '#fcd49a' : '#8a4b08');

  return (
    <View style={[styles.container, { borderBottomColor: dividerColor }]}>
      <View style={styles.buttons}>
        <TouchableOpacity style={[styles.btn, { backgroundColor: chipBg, borderColor: colors.border }]} onPress={() => onAddBlock('text')}>
          <Text style={[styles.btnText, { color: colors.text }]}>+ Text</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.btn, { backgroundColor: chipBg, borderColor: colors.border }]} onPress={() => onAddBlock('checklist')}>
          <Text style={[styles.btnText, { color: colors.text }]}>+ To-Do</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.btn, { backgroundColor: chipBg, borderColor: colors.border }]} onPress={() => onAddBlock('table')}>
          <Text style={[styles.btnText, { color: colors.text }]}>+ Table</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.btn, { backgroundColor: chipBg, borderColor: colors.border }]} onPress={() => onAddBlock('image')}>
          <Text style={[styles.btnText, { color: colors.text }]}>+ Image</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.btn, { backgroundColor: chipBg, borderColor: colors.border }]} onPress={() => onAddBlock('toggle')}>
          <Text style={[styles.btnText, { color: colors.text }]}>+ Toggle</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.btn, { backgroundColor: chipBg, borderColor: colors.border }]} onPress={() => onAddBlock('columns')}>
          <Text style={[styles.btnText, { color: colors.text }]}>+ 2-Col</Text>
        </TouchableOpacity>
      </View>

      {isSaving ? (
        <Text style={[styles.statusText, { color: colors.textMuted }]}>Saving...</Text>
      ) : syncError ? (
        <TouchableOpacity
          testID="mobile-retry-sync-btn"
          onPress={onRetrySync}
          accessibilityRole="button"
          accessibilityLabel="Sync failed, retry"
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          style={[styles.retryBtn, { backgroundColor: colors.warnFill }]}
        >
          <Text style={[styles.retryText, { color: warnText }]}>
            Sync failed · Retry
          </Text>
        </TouchableOpacity>
      ) : (
        <Text style={[styles.statusText, { color: colors.textMuted }]}>Saved</Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    marginBottom: 10,
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    flex: 1,
    gap: 6,
    marginRight: 8,
  },
  btn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: ANCHOR_RADII.sm,
    borderWidth: 1,
  },
  btnText: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 12,
  },
  statusText: {
    fontFamily: fontFamilies.sans,
    fontSize: 11,
  },
  retryBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: ANCHOR_RADII.xs,
  },
  retryText: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 11,
  },
});
