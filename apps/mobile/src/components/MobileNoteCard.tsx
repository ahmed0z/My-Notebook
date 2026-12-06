import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { NoteDto, SpaceDto } from '@notebook/shared';
import { useTheme } from '../context/ThemeContext';

const DEFAULT_NOTE_COLORS = ['#d4e4ed', '#e2f6d3', '#f6e2dd', '#fff8b8', '#d3bfdb'];

interface MobileNoteCardProps {
  note: NoteDto;
  onPress: (note: NoteDto) => void;
  onUnarchive?: (note: NoteDto) => void;
  onDelete?: (note: NoteDto) => void;
  spaces?: SpaceDto[];
  onMovePress?: (note: NoteDto) => void;
}

export const MobileNoteCard: React.FC<MobileNoteCardProps> = ({
  note,
  onPress,
  onUnarchive,
  onDelete,
  spaces = [],
  onMovePress,
}) => {
  const { isDark, colors, getNoteCardColor } = useTheme();
  const [focusedControl, setFocusedControl] = useState<string | null>(null);
  const colorIndex = Array.from(note.id).reduce((total, character) => total + character.charCodeAt(0), 0);
  const cardBg = getNoteCardColor(
    note.color || DEFAULT_NOTE_COLORS[colorIndex % DEFAULT_NOTE_COLORS.length],
    isDark
  );
  const currentSpace = spaces.find((s) => s.id === note.spaceId);
  const title = note.title || 'Untitled Note';
  const focusProps = (controlId: string) => ({
    onFocus: () => setFocusedControl(controlId),
    onBlur: () => setFocusedControl((current) => current === controlId ? null : current),
  });
  const focusStyle = (controlId: string) =>
    focusedControl === controlId && [
      styles.focusedControl,
      { borderColor: colors.accent },
    ];

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={() => onPress(note)}
      accessibilityRole="button"
      accessibilityLabel={`Open note: ${title}`}
      style={[
        styles.card,
        {
          backgroundColor: cardBg,
          borderColor: colors.border,
        },
        focusStyle('card'),
      ]}
      {...focusProps('card')}
    >
      <View style={styles.header}>
        <View style={styles.titleWrapper}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
            {title}
          </Text>
          {currentSpace && (
            <View style={[styles.spaceBadge, { backgroundColor: colors.surface }]}>
              <Text style={[styles.spaceBadgeText, { color: colors.textSecondary }]} numberOfLines={1}>
                📁 {currentSpace.name}
              </Text>
            </View>
          )}
        </View>
        {note.isPinned && <Text style={styles.pinIcon} accessibilityLabel="Pinned">📌</Text>}
      </View>

      {note.blocks && note.blocks.length > 0 && (
        <View style={styles.blocksContainer}>
          {note.blocks.slice(0, 3).map((b) => {
            try {
              const raw = (b as any).contentJson ?? (b as any).content;
              const parsed = typeof raw === 'string' ? JSON.parse(raw) : (raw || {});
              if (b.type === 'checklist') {
                const items = parsed.items || [];
                return (
                  <View key={b.id} style={styles.checklistContainer}>
                    {items.slice(0, 2).map((it: any, idx: number) => (
                      <View key={it.id || idx} style={styles.checklistItem}>
                        <View
                          style={[
                            styles.previewCheckbox,
                            { borderColor: colors.border }
                          ]}
                        >
                          {it.checked ? (
                            <Text style={[styles.previewCheckmark, { color: colors.text }]}>✓</Text>
                          ) : null}
                        </View>
                        <Text
                          style={[
                            styles.itemText,
                            { color: it.checked ? colors.textMuted : colors.text },
                            it.checked && styles.itemTextChecked
                          ]}
                          numberOfLines={1}
                        >
                          {it.text}
                        </Text>
                      </View>
                    ))}
                  </View>
                );
              }
              if (b.type === 'text' && parsed.text) {
                return (
                  <Text key={b.id} style={[styles.textPreview, { color: colors.textMuted }]} numberOfLines={2}>
                    {parsed.text}
                  </Text>
                );
              }
              if (b.type === 'toggle') {
                return (
                  <View key={b.id} style={styles.togglePreviewRow}>
                    <Text style={[styles.togglePreviewArrow, { color: colors.textMuted }]}>▶</Text>
                    <Text style={[styles.togglePreviewTitle, { color: colors.text }]} numberOfLines={1}>
                      {parsed.title || 'Toggle'}
                    </Text>
                  </View>
                );
              }
              if (b.type === 'columns') {
                const leftFirst = Array.isArray(parsed.left) ? parsed.left[0] : null;
                const rightFirst = Array.isArray(parsed.right) ? parsed.right[0] : null;
                const renderColPreview = (nb: any) => {
                  if (!nb) {
                    return (
                      <Text style={[styles.colEmptyText, { color: colors.textMuted }]} numberOfLines={1}>
                        Empty
                      </Text>
                    );
                  }
                  const c = nb.content || {};
                  if (nb.type === 'text') {
                    return (
                      <Text style={[styles.colPreviewText, { color: colors.textMuted }]} numberOfLines={2}>
                        {c.text || '...'}
                      </Text>
                    );
                  }
                  if (nb.type === 'checklist') {
                    return (
                      <Text style={[styles.colPreviewText, { color: colors.textMuted }]} numberOfLines={1}>
                        {c.items?.[0]?.text || 'Checklist'}
                      </Text>
                    );
                  }
                  if (nb.type === 'table') {
                    return <Text style={[styles.colEmptyText, { color: colors.textMuted }]}>Table</Text>;
                  }
                  if (nb.type === 'image') {
                    return <Text style={[styles.colEmptyText, { color: colors.textMuted }]}>Image</Text>;
                  }
                  if (nb.type === 'toggle') {
                    return (
                      <Text style={[styles.colPreviewText, { color: colors.textMuted }]} numberOfLines={1}>
                        {c.title || 'Toggle'}
                      </Text>
                    );
                  }
                  return null;
                };
                return (
                  <View key={b.id} style={styles.columnsPreviewRow}>
                    <View style={[styles.colPreviewPane, { borderRightColor: colors.border }]}>
                      {renderColPreview(leftFirst)}
                    </View>
                    <View style={styles.colPreviewPaneRight}>
                      {renderColPreview(rightFirst)}
                    </View>
                  </View>
                );
              }
            } catch {
              return null;
            }
            return null;
          })}
        </View>
      )}

      <View style={styles.cardFooter}>
        <Text style={[styles.timestamp, { color: colors.textMuted }]}>
          {new Date(note.updatedAt || Date.now()).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric'
          })}
        </Text>
        {(onUnarchive || onDelete || onMovePress) && (
          <View style={styles.cardActions}>
            {onMovePress && (
              <TouchableOpacity
                onPress={() => onMovePress(note)}
                style={[styles.actionBtn, focusStyle('action:move')]}
                accessibilityLabel="Move note to space"
                accessibilityRole="button"
                {...focusProps('action:move')}
              >
                <Text style={[styles.actionBtnText, { color: colors.textSecondary }]}>
                  📂
                </Text>
              </TouchableOpacity>
            )}
            {onUnarchive && (
              <TouchableOpacity
                onPress={() => onUnarchive(note)}
                style={[styles.actionBtn, focusStyle('action:unarchive')]}
                accessibilityLabel="Unarchive note"
                accessibilityRole="button"
                {...focusProps('action:unarchive')}
              >
                <Text style={[styles.actionBtnText, { color: colors.textSecondary }]}>
                  📦 Unarchive
                </Text>
              </TouchableOpacity>
            )}
            {onDelete && (
              <TouchableOpacity
                onPress={() => onDelete(note)}
                style={[styles.actionBtn, focusStyle('action:delete')]}
                accessibilityLabel="Delete note"
                accessibilityRole="button"
                {...focusProps('action:delete')}
              >
                <Text style={[styles.actionBtnText, { color: '#ef4444' }]}>
                  🗑️
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  focusedControl: {
    borderWidth: 3,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.18,
    shadowRadius: 3,
  },
  card: {
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 7,
    elevation: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  title: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
    flex: 1,
    minWidth: 0,
  },
  titleWrapper: {
    flex: 1,
    minWidth: 0,
  },
  spaceBadge: {
    marginTop: 8,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    borderRadius: 12,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  spaceBadgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  pinIcon: {
    fontSize: 16,
    marginLeft: 10,
  },
  blocksContainer: {
    marginVertical: 6,
  },
  checklistContainer: {
    marginVertical: 4,
  },
  checklistItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 3,
  },
  previewCheckbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  previewCheckmark: {
    fontSize: 11,
    fontWeight: 'bold',
    lineHeight: 13,
  },
  itemText: {
    fontSize: 14,
    lineHeight: 20,
    flex: 1,
  },
  itemTextChecked: {
    textDecorationLine: 'line-through',
  },
  textPreview: {
    fontSize: 14,
    lineHeight: 20,
    marginVertical: 4,
  },
  togglePreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginVertical: 4,
  },
  togglePreviewArrow: {
    fontSize: 12,
  },
  togglePreviewTitle: {
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
    minWidth: 0,
  },
  columnsPreviewRow: {
    flexDirection: 'row',
    marginVertical: 2,
  },
  colPreviewPane: {
    flex: 1,
    minWidth: 0,
    paddingRight: 6,
    borderRightWidth: 1,
  },
  colPreviewPaneRight: {
    flex: 1,
    minWidth: 0,
    paddingLeft: 6,
  },
  colPreviewText: {
    fontSize: 12,
    lineHeight: 18,
  },
  colEmptyText: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  timestamp: {
    fontSize: 12,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    minHeight: 44,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionBtn: {
    minWidth: 44,
    minHeight: 44,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnText: {
    fontSize: 14,
    fontWeight: '500',
  },
});
