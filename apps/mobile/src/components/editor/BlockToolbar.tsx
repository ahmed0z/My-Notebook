import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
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
    <View
      style={[
        styles.container,
        {
          backgroundColor: isDark ? colors.surface : '#FFFFFF',
          borderTopColor: isDark ? 'rgba(255,255,255,0.08)' : '#EEEAFB',
        },
      ]}
    >
      <View style={styles.buttons}>
        <TouchableOpacity
          style={[styles.btn, { backgroundColor: isDark ? colors.inputBg : '#FAF9FF' }]}
          onPress={() => onAddBlock('text')}
          accessibilityRole="button"
          accessibilityLabel="Add text block"
        >
          <Text style={[styles.btnText, { color: colors.accent }]}>T</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.btn, { backgroundColor: isDark ? colors.inputBg : '#ECE8FF' }]}
          onPress={() => onAddBlock('checklist')}
          accessibilityRole="button"
          accessibilityLabel="Add checklist block"
        >
          <Text style={[styles.btnText, { color: colors.accent }]}>☑</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.btn, { backgroundColor: isDark ? colors.inputBg : '#FAF9FF' }]}
          onPress={() => onAddBlock('table')}
          accessibilityRole="button"
          accessibilityLabel="Add table block"
        >
          <Text style={[styles.btnText, { color: colors.accent }]}>⊞</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.btn, { backgroundColor: isDark ? colors.inputBg : '#FAF9FF' }]}
          onPress={() => onAddBlock('image')}
          accessibilityRole="button"
          accessibilityLabel="Add image block"
        >
          <Text style={[styles.btnText, { color: colors.accent }]}>🖼</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.btn, { backgroundColor: isDark ? colors.inputBg : '#FAF9FF' }]}
          onPress={() => onAddBlock('toggle')}
          accessibilityRole="button"
          accessibilityLabel="Add toggle block"
        >
          <Text style={[styles.btnText, { color: colors.accent }]}>▸</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.btn, { backgroundColor: isDark ? colors.inputBg : '#FAF9FF' }]}
          onPress={() => onAddBlock('columns')}
          accessibilityRole="button"
          accessibilityLabel="Add columns block"
        >
          <Text style={[styles.btnText, { color: colors.accent }]}>▥</Text>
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
            Retry
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: 68,
    paddingHorizontal: 12,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    shadowColor: '#3C28A0',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 6,
  },
  buttons: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    justifyContent: 'space-around',
  },
  btn: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: {
    fontSize: 18,
    fontWeight: '700',
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
    marginLeft: 6,
  },
  retryBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    marginLeft: 4,
  },
  retryText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
