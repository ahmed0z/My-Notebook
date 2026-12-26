import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { MobileFocusableTouchable as TouchableOpacity } from '../MobileFocusable';
import {
  NestedBlock,
  NestedBlockType,
  NestedBlockContent,
  TextBlockContent,
  ChecklistBlockContent,
  TableBlockContent,
  ToggleBlockContent,
  ImageBlockContent,
} from '@notebook/shared';
import { useTheme } from '../../context/ThemeContext';
import { fontFamilies } from '../../theme/fonts';
import { MobileTextBlock } from './MobileTextBlock';
import { MobileChecklistBlock } from './MobileChecklistBlock';
import { MobileTableBlock } from './MobileTableBlock';
import { MobileImageBlock } from './MobileImageBlock';
import { MobileToggleBlock } from './MobileToggleBlock';

export interface MobileNestedBlockListProps {
  blocks: NestedBlock[];
  onChange: (next: NestedBlock[]) => void;
  depth?: number;
  onOpenNote?: (targetTitleOrId: string) => void;
  emptyPlaceholder?: string;
}

function generateNestedId(): string {
  return Math.random().toString(36).substring(2, 11);
}

export function createDefaultNestedBlock(type: NestedBlockType): NestedBlock {
  const id = generateNestedId();
  switch (type) {
    case 'text':
      return { id, type, content: { text: '', level: 'paragraph' } };
    case 'checklist':
      return {
        id,
        type,
        content: { items: [{ id: generateNestedId(), text: '', checked: false }] },
      };
    case 'table':
      return {
        id,
        type,
        content: { columns: ['Col 1', 'Col 2'], rows: [['', '']] },
      };
    case 'image':
      return { id, type, content: { url: '', caption: '' } };
    case 'toggle':
      return { id, type, content: { title: '', isOpen: true, children: [] } };
  }
}

export const MobileNestedBlockList: React.FC<MobileNestedBlockListProps> = ({
  blocks,
  onChange,
  depth = 0,
  onOpenNote,
  emptyPlaceholder,
}) => {
  const { colors } = useTheme();
  const dividerColor = colors.divider ?? colors.border;
  const safeBlocks = Array.isArray(blocks) ? blocks : [];

  const handleUpdateBlock = (id: string, updatedContent: NestedBlockContent) => {
    onChange(
      safeBlocks.map((b) => (b.id === id ? { ...b, content: updatedContent } : b))
    );
  };

  const handleDeleteBlock = (id: string) => {
    onChange(safeBlocks.filter((b) => b.id !== id));
  };

  const handleMoveBlock = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= safeBlocks.length) return;
    const next = [...safeBlocks];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChange(next);
  };

  return (
    <View style={styles.container}>
      {safeBlocks.length === 0 && emptyPlaceholder ? (
        <Text style={[styles.emptyText, { color: colors.textMuted }]}>{emptyPlaceholder}</Text>
      ) : null}

      {safeBlocks.map((block, idx) => (
        <View
          key={block.id}
          style={[
            styles.blockRow,
            { borderBottomColor: dividerColor },
          ]}
        >
          <View style={styles.reorderControls}>
            <TouchableOpacity
              disabled={idx === 0}
              onPress={() => handleMoveBlock(idx, -1)}
              style={styles.arrowBtn}
              hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
              accessibilityLabel="Move nested block up"
            >
              <Text style={[styles.arrowText, { color: idx === 0 ? colors.border : colors.textMuted }]}>▲</Text>
            </TouchableOpacity>
            <TouchableOpacity
              disabled={idx === safeBlocks.length - 1}
              onPress={() => handleMoveBlock(idx, 1)}
              style={styles.arrowBtn}
              hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
              accessibilityLabel="Move nested block down"
            >
              <Text
                style={[
                  styles.arrowText,
                  { color: idx === safeBlocks.length - 1 ? colors.border : colors.textMuted },
                ]}
              >
                ▼
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.blockContent}>
            {block.type === 'text' && (
              <MobileTextBlock
                content={block.content as TextBlockContent}
                onChange={(up) => handleUpdateBlock(block.id, up)}
                onOpenNote={onOpenNote}
              />
            )}
            {block.type === 'checklist' && (
              <MobileChecklistBlock
                content={block.content as ChecklistBlockContent}
                onChange={(up) => handleUpdateBlock(block.id, up)}
              />
            )}
            {block.type === 'table' && (
              <MobileTableBlock
                content={block.content as TableBlockContent}
                onChange={(up) => handleUpdateBlock(block.id, up)}
              />
            )}
            {block.type === 'image' && (
              <MobileImageBlock
                content={block.content as ImageBlockContent}
                onChange={(up) => handleUpdateBlock(block.id, up)}
                onDelete={() => handleDeleteBlock(block.id)}
              />
            )}
            {block.type === 'toggle' && (
              <MobileToggleBlock
                content={block.content as ToggleBlockContent}
                onChange={(up) => handleUpdateBlock(block.id, up)}
                depth={depth}
                onOpenNote={onOpenNote}
              />
            )}
          </View>

          <TouchableOpacity
            onPress={() => handleDeleteBlock(block.id)}
            style={styles.deleteBtn}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            accessibilityLabel="Delete nested block"
          >
            <Text style={[styles.deleteText, { color: colors.textMuted }]}>✕</Text>
          </TouchableOpacity>
        </View>
      ))}

      <TouchableOpacity
        testID="mobile-nested-empty-click-area"
        onPress={() =>
          onChange([
            ...safeBlocks,
            { id: generateNestedId(), type: 'text', content: { text: '', level: 'paragraph' } },
          ])
        }
        style={styles.emptyClickArea}
        accessibilityLabel="Add nested text block"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  emptyText: {
    fontFamily: fontFamilies.sans,
    fontSize: 12,
    fontStyle: 'italic',
    paddingVertical: 4,
  },
  blockRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 4,
    borderBottomWidth: 1,
  },
  reorderControls: {
    paddingRight: 4,
    paddingTop: 4,
  },
  arrowBtn: {
    padding: 1,
  },
  arrowText: {
    fontSize: 9,
  },
  blockContent: {
    flex: 1,
    minWidth: 0,
  },
  deleteBtn: {
    padding: 4,
    paddingTop: 6,
  },
  deleteText: {
    fontSize: 12,
  },
  emptyClickArea: {
    minHeight: 28,
    width: '100%',
  },
});
