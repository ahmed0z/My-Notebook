import React from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { ChecklistBlockContent, ChecklistItem, splitTextByRuns } from '@notebook/shared';
import { useTheme } from '../../context/ThemeContext';
import {
  mapInlineStyleToTextStyle,
  useMobileRichTextTarget,
  useSafeEffect,
  useSafeId,
  useSafeRef,
  useSafeState,
} from './formattingUtils';

interface MobileChecklistBlockProps {
  content: ChecklistBlockContent;
  onChange: (updated: ChecklistBlockContent) => void;
}

const CHECKLIST_BASE_FONT_SIZE = 14;

export const MobileChecklistBlock: React.FC<MobileChecklistBlockProps> = ({ content, onChange }) => {
  const { isDark, colors } = useTheme();
  const items = content.items || [];

  const [editingItemId, setEditingItemId] = useSafeState<string | null>(null);
  const editingItemIdRef = useSafeRef<string | null>(null);
  const itemsRef = useSafeRef<ChecklistItem[]>(items);
  itemsRef.current = items;
  const onChangeRef = useSafeRef(onChange);
  onChangeRef.current = onChange;

  const activeItem = editingItemId ? items.find((it) => it.id === editingItemId) ?? null : null;
  const hasActiveItem = activeItem !== null;
  if (editingItemId !== null && !hasActiveItem) {
    editingItemIdRef.current = null;
  }

  const targetId = useSafeId('mobile-checklist');
  const richText = useMobileRichTextTarget({
    targetId,
    fieldKey: activeItem ? `item:${activeItem.id}` : 'none',
    text: activeItem?.text ?? '',
    runs: activeItem?.runs,
    onTextAndRunsChange: (nextText, nextRuns) => {
      const targetItemId = editingItemIdRef.current;
      if (!targetItemId) return;
      const updated = itemsRef.current.map((it) => {
        if (it.id !== targetItemId) return it;
        const { runs: _prevRuns, ...rest } = it;
        return nextRuns && nextRuns.length > 0
          ? { ...rest, text: nextText, runs: nextRuns }
          : { ...rest, text: nextText };
      });
      itemsRef.current = updated;
      onChangeRef.current({ items: updated });
    },
  });

  useSafeEffect(() => {
    if (editingItemId !== null && !hasActiveItem) {
      editingItemIdRef.current = null;
      setEditingItemId(null);
      richText.handleBlur();
    }
  }, [editingItemId, hasActiveItem, richText.handleBlur]);

  const startEditingItem = (item: ChecklistItem) => {
    editingItemIdRef.current = item.id;
    setEditingItemId(item.id);
    richText.activateField(item.text.length);
  };

  const toggleItem = (id: string) => {
    const updated = itemsRef.current.map((it) =>
      it.id === id ? { ...it, checked: !it.checked } : it,
    );
    itemsRef.current = updated;
    onChangeRef.current({ items: updated });
  };

  const addItem = () => {
    const newItem: ChecklistItem = {
      id: Math.random().toString(36).substring(2, 9),
      text: '',
      checked: false,
    };
    const updated = [...itemsRef.current, newItem];
    itemsRef.current = updated;
    onChangeRef.current({ items: updated });
    editingItemIdRef.current = newItem.id;
    setEditingItemId(newItem.id);
    richText.activateField(0);
  };

  const deleteItem = (id: string) => {
    if (editingItemIdRef.current === id) {
      editingItemIdRef.current = null;
      setEditingItemId(null);
      richText.handleBlur();
    }
    const updated = itemsRef.current.filter((it) => it.id !== id);
    itemsRef.current = updated;
    onChangeRef.current({ items: updated });
  };

  const checkedCount = items.filter((it) => it.checked).length;
  const totalCount = items.length;
  const progressPct = totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;

  return (
    <View style={styles.container}>
      {totalCount > 0 && (
        <View style={styles.progressSection}>
          <View style={styles.progressHeader}>
            <Text style={[styles.progressLabel, { color: colors.text }]}>
              {`${checkedCount} of ${totalCount}`}
            </Text>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: isDark ? 'rgba(255,255,255,0.12)' : '#ECE8FF' }]}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${progressPct}%`,
                  backgroundColor: '#5B3FF0',
                },
              ]}
            />
          </View>
        </View>
      )}
      {items.map((it) => {
        const isEditing = editingItemId === it.id;
        const segments = splitTextByRuns(it.text, it.runs);

        const checkedCount = items.filter((it) => it.checked).length;
  const totalCount = items.length;
  const progressPct = totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;

  return (
          <View
            key={it.id}
            style={[
              styles.itemRow,
              { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#FAF9FF' },
            ]}
          >
            <TouchableOpacity
              onPress={() => toggleItem(it.id)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: !!it.checked }}
              style={[
                styles.checkbox,
                { borderColor: colors.border, backgroundColor: 'transparent' },
              ]}
            >
              {it.checked && <Text style={[styles.checkmark, { color: colors.text }]}>✓</Text>}
            </TouchableOpacity>

            {isEditing ? (
              <TextInput
                autoFocus
                style={[
                  styles.input,
                  { color: colors.text },
                  it.checked && [styles.inputChecked, { color: colors.textMuted }],
                ]}
                value={it.text}
                placeholder="To-do item..."
                placeholderTextColor={colors.textMuted}
                onFocus={richText.handleFocus}
                onBlur={() => {
                  if (editingItemIdRef.current === it.id) {
                    editingItemIdRef.current = null;
                    setEditingItemId(null);
                    richText.handleBlur();
                  }
                }}
                onSelectionChange={(e: { nativeEvent?: { selection?: { start: number; end: number } } }) => {
                  if (e?.nativeEvent?.selection) {
                    richText.handleSelectionChange(e.nativeEvent.selection);
                  }
                }}
                onChangeText={richText.handleChangeText}
                onSubmitEditing={addItem}
              />
            ) : (
              <TouchableOpacity
                testID={`checklist-item-text-${it.id}`}
                activeOpacity={0.8}
                onPress={() => startEditingItem(it)}
                style={styles.displayTouch}
              >
                {it.text.length === 0 ? (
                  <Text style={[styles.displayText, { color: colors.textMuted }]}>
                    To-do item...
                  </Text>
                ) : (
                  <Text
                    style={[
                      styles.displayText,
                      { color: colors.text },
                      it.checked && [styles.inputChecked, { color: colors.textMuted }],
                    ]}
                  >
                    {segments.map((seg) => {
                      const segStyle = mapInlineStyleToTextStyle(
                        seg.style,
                        CHECKLIST_BASE_FONT_SIZE,
                        isDark,
                      );
                      const mergedDecoration = it.checked
                        ? seg.style.underline
                          ? 'underline line-through'
                          : 'line-through'
                        : segStyle.textDecorationLine;
                      const checkedCount = items.filter((it) => it.checked).length;
  const totalCount = items.length;
  const progressPct = totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;

  return (
                        <Text
                          key={`${seg.start}-${seg.end}`}
                          style={[
                            segStyle,
                            mergedDecoration ? { textDecorationLine: mergedDecoration } : null,
                          ]}
                        >
                          {seg.text}
                        </Text>
                      );
                    })}
                  </Text>
                )}
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={() => deleteItem(it.id)}
              style={styles.deleteBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel="Delete to-do item"
            >
              <Text style={[styles.deleteText, { color: colors.textMuted }]}>✕</Text>
            </TouchableOpacity>
          </View>
        );
      })}

      <TouchableOpacity
        onPress={addItem}
        style={styles.addBtn}
        accessibilityLabel="Add to-do item"
      >
        <Text style={[styles.addBtnText, { color: colors.textMuted }]}>+ Add to-do item</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: 4,
  },
  progressSection: {
    marginBottom: 10,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  progressLabel: {
    fontSize: 14,
    fontWeight: '800',
  },
  progressTrack: {
    height: 10,
    borderRadius: 99,
    backgroundColor: '#ECE8FF',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 99,
    backgroundColor: '#5B3FF0',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: '#FAF9FF',
    marginBottom: 8,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#78716c',
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  checkmark: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  displayTouch: {
    flex: 1,
    paddingVertical: 2,
    justifyContent: 'center',
  },
  displayText: {
    fontSize: 14,
    color: '#1c1917',
    lineHeight: 20,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: '#1c1917',
    paddingVertical: 2,
  },
  inputChecked: {
    textDecorationLine: 'line-through',
    color: '#a8a29e',
  },
  deleteBtn: {
    padding: 4,
    marginLeft: 6,
  },
  deleteText: {
    color: '#a8a29e',
    fontSize: 14,
  },
  addBtn: {
    paddingVertical: 6,
  },
  addBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#78716c',
  },
});
