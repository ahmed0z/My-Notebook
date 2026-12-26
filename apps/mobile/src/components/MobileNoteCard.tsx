import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { ANCHOR_RADII, NoteDto, SpaceDto } from '@notebook/shared';
import { useTheme } from '../context/ThemeContext';
import { fontFamilies } from '../theme/fonts';

export const DEFAULT_NOTE_COLORS = ['#d4e4ed', '#e2f6d3', '#f6e2dd', '#fff8b8', '#d3bfdb'];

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
  const { isDark, colors, getNotePalette, getNoteCardColor } = useTheme();
  const [focusedControl, setFocusedControl] = useState<string | null>(null);
  const colorIndex = Array.from(note.id).reduce((total, character) => total + character.charCodeAt(0), 0);
  const rawColor = note.color || DEFAULT_NOTE_COLORS[colorIndex % DEFAULT_NOTE_COLORS.length];
  const palette =
    typeof getNotePalette === 'function'
      ? getNotePalette(rawColor, isDark)
      : {
          key: 'none' as const,
          bg: getNoteCardColor(rawColor, isDark),
          border: colors.border,
          muted: colors.textMuted,
          surface: colors.surface,
        };
  const checkMarkColor = colors.checkMark ?? colors.accentText ?? '#ffffff';
  const dangerColor = colors.danger ?? '#c0392b';
  const currentSpace = spaces.find((s) => s.id === note.spaceId);
  const title = note.title || 'Untitled Note';
  const focusProps = (controlId: string) => ({
    onFocus: () => setFocusedControl(controlId),
    onBlur: () => setFocusedControl((current) => (current === controlId ? null : current)),
  });
  const focusStyle = (controlId: string) =>
    focusedControl === controlId && [
      styles.focusedControl,
      { borderColor: colors.accent },
    ];

  return (
    <TouchableOpacity
      activeOpacity={0.78}
      onPress={() => onPress(note)}
      accessibilityRole="button"
      accessibilityLabel={`Open note: ${title}`}
      style={[
        styles.card,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
        },
        !isDark && styles.cardLightShadow,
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
            <View style={[styles.spaceBadge, { backgroundColor: palette.surface }]}>
              <Text style={[styles.spaceBadgeText, { color: palette.muted }]} numberOfLines={1}>
                {currentSpace.name}
              </Text>
            </View>
          )}
        </View>
        {note.isPinned && (
          <Text style={[styles.pinIcon, { color: colors.accent }]} accessibilityLabel="Pinned">
            📌
          </Text>
        )}
      </View>

      {note.blocks && note.blocks.length > 0 && (
        <View style={styles.blocksContainer}>
          {note.blocks.slice(0, 3).map((b) => {
            try {
              const raw = (b as any).contentJson ?? (b as any).content;
              const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw || {};
              if (b.type === 'checklist') {
                const items = parsed.items || [];
                return (
                  <View key={b.id} style={styles.checklistContainer}>
                    {items.slice(0, 2).map((it: any, idx: number) => (
                      <View key={it.id || idx} style={styles.checklistItem}>
                        <View
                          style={[
                            styles.previewCheckbox,
                            it.checked
                              ? {
                                  backgroundColor: colors.accent,
                                  borderColor: colors.accent,
                                }
                              : {
                                  backgroundColor: 'transparent',
                                  borderColor: palette.muted,
                                },
                          ]}
                        >
                          {it.checked ? (
                            <Text style={[styles.previewCheckmark, { color: checkMarkColor }]}>
                              ✓
                            </Text>
                          ) : null}
                        </View>
                        <Text
                          style={[
                            styles.itemText,
                            { color: it.checked ? palette.muted : colors.text },
                            it.checked && styles.itemTextChecked,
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
                  <Text
                    key={b.id}
                    style={[styles.textPreview, { color: colors.text }]}
                    numberOfLines={2}
                  >
                    {parsed.text}
                  </Text>
                );
              }
              if (b.type === 'toggle') {
                return (
                  <View key={b.id} style={styles.togglePreviewRow}>
                    <Text style={[styles.togglePreviewArrow, { color: palette.muted }]}>▶</Text>
                    <Text
                      style={[styles.togglePreviewTitle, { color: colors.text }]}
                      numberOfLines={1}
                    >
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
                      <Text
                        style={[styles.colEmptyText, { color: palette.muted }]}
                        numberOfLines={1}
                      >
                        Empty
                      </Text>
                    );
                  }
                  const c = nb.content || {};
                  if (nb.type === 'text') {
                    return (
                      <Text
                        style={[styles.colPreviewText, { color: colors.text }]}
                        numberOfLines={2}
                      >
                        {c.text || '...'}
                      </Text>
                    );
                  }
                  if (nb.type === 'checklist') {
                    return (
                      <Text
                        style={[styles.colPreviewText, { color: colors.text }]}
                        numberOfLines={1}
                      >
                        {c.items?.[0]?.text || 'Checklist'}
                      </Text>
                    );
                  }
                  if (nb.type === 'table') {
                    return (
                      <Text style={[styles.colEmptyText, { color: palette.muted }]}>Table</Text>
                    );
                  }
                  if (nb.type === 'image') {
                    return (
                      <Text style={[styles.colEmptyText, { color: palette.muted }]}>Image</Text>
                    );
                  }
                  if (nb.type === 'toggle') {
                    return (
                      <Text
                        style={[styles.colPreviewText, { color: colors.text }]}
                        numberOfLines={1}
                      >
                        {c.title || 'Toggle'}
                      </Text>
                    );
                  }
                  return null;
                };
                return (
                  <View key={b.id} style={styles.columnsPreviewRow}>
                    <View style={[styles.colPreviewPane, { borderRightColor: palette.border }]}>
                      {renderColPreview(leftFirst)}
                    </View>
                    <View style={styles.colPreviewPaneRight}>{renderColPreview(rightFirst)}</View>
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
        <Text style={[styles.timestamp, { color: palette.muted }]} numberOfLines={1}>
          {new Date(note.updatedAt || Date.now()).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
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
                <Text style={[styles.actionBtnText, { color: palette.muted }]}>📂</Text>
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
                <Text style={[styles.actionBtnText, { color: palette.muted }]}>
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
                <Text style={[styles.actionBtnText, { color: dangerColor }]}>🗑️</Text>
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
    shadowOpacity: 0.16,
    shadowRadius: 3,
  },
  card: {
    borderRadius: ANCHOR_RADII.note,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
  },
  cardLightShadow: {
    shadowColor: '#2d3142',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  title: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 15.5,
    lineHeight: 20,
    flexShrink: 1,
    minWidth: 0,
  },
  titleWrapper: {
    flex: 1,
    minWidth: 0,
  },
  spaceBadge: {
    marginTop: 6,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    borderRadius: ANCHOR_RADII.pill,
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  spaceBadgeText: {
    fontFamily: fontFamilies.sansMedium,
    fontSize: 11.5,
  },
  pinIcon: {
    fontSize: 13,
    marginLeft: 6,
  },
  blocksContainer: {
    marginVertical: 4,
  },
  checklistContainer: {
    marginVertical: 2,
  },
  checklistItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 3,
  },
  previewCheckbox: {
    width: 14,
    height: 14,
    borderRadius: ANCHOR_RADII.xs,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 7,
    flexShrink: 0,
  },
  previewCheckmark: {
    fontSize: 9,
    fontWeight: '700',
    lineHeight: 11,
  },
  itemText: {
    fontFamily: fontFamilies.sans,
    fontSize: 13,
    lineHeight: 18,
    flex: 1,
    minWidth: 0,
  },
  itemTextChecked: {
    textDecorationLine: 'line-through',
  },
  textPreview: {
    fontFamily: fontFamilies.sans,
    fontSize: 13.5,
    lineHeight: 19,
    marginVertical: 3,
  },
  togglePreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginVertical: 3,
  },
  togglePreviewArrow: {
    fontSize: 11,
  },
  togglePreviewTitle: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 13.5,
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
    fontFamily: fontFamilies.sans,
    fontSize: 12,
    lineHeight: 17,
  },
  colEmptyText: {
    fontFamily: fontFamilies.sans,
    fontSize: 12,
    fontStyle: 'italic',
  },
  timestamp: {
    fontFamily: fontFamilies.sans,
    fontSize: 11.5,
    flexShrink: 1,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    minHeight: 28,
    gap: 4,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    flexShrink: 0,
  },
  actionBtn: {
    minWidth: 44,
    minHeight: 44,
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRadius: ANCHOR_RADII.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnText: {
    fontFamily: fontFamilies.sansMedium,
    fontSize: 13,
  },
});
