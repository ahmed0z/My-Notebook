import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { MobileFocusableTouchable as TouchableOpacity } from '../MobileFocusable';
import { BlockType } from '@notebook/shared';
import { useTheme } from '../../context/ThemeContext';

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

  return (
    <View style={[styles.container, { borderBottomColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' }]}>
      <View style={styles.buttons}>
        <TouchableOpacity style={[styles.btn, { backgroundColor: colors.inputBg }]} onPress={() => onAddBlock('text')}>
          <Text style={[styles.btnText, { color: colors.text }]}>+ Text</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.btn, { backgroundColor: colors.inputBg }]} onPress={() => onAddBlock('checklist')}>
          <Text style={[styles.btnText, { color: colors.text }]}>+ To-Do</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.btn, { backgroundColor: colors.inputBg }]} onPress={() => onAddBlock('table')}>
          <Text style={[styles.btnText, { color: colors.text }]}>+ Table</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.btn, { backgroundColor: colors.inputBg }]} onPress={() => onAddBlock('image')}>
          <Text style={[styles.btnText, { color: colors.text }]}>+ Image</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.btn, { backgroundColor: colors.inputBg }]} onPress={() => onAddBlock('toggle')}>
          <Text style={[styles.btnText, { color: colors.text }]}>+ Toggle</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.btn, { backgroundColor: colors.inputBg }]} onPress={() => onAddBlock('columns')}>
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
          style={styles.retryBtn}
        >
          <Text style={[styles.retryText, { color: isDark ? '#fbbf24' : '#d97706' }]}>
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
    borderBottomColor: 'rgba(0,0,0,0.06)',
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
    backgroundColor: '#f5f5f4',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  btnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1c1917',
  },
  statusText: {
    fontSize: 11,
    color: '#a8a29e',
  },
  retryBtn: {
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  retryText: {
    fontSize: 11,
    fontWeight: '600',
  },
});
