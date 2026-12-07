import React, { useReducer, useEffect, useState, useRef } from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { MobileFocusableTouchable as TouchableOpacity } from '../MobileFocusable';
import {
  BlockContent,
  BlockDto,
  BlockType,
  NestedBlock,
  NoteSnapshot,
  NoteSnapshotBlock,
  ToggleBlockContent,
  classifyBlockEditHistory,
  toNoteSnapshot,
} from '@notebook/shared';
import { blockReducer } from './blockReducer';
import { MobileTextBlock } from './MobileTextBlock';
import { MobileChecklistBlock } from './MobileChecklistBlock';
import { MobileTableBlock } from './MobileTableBlock';
import { MobileImageBlock } from './MobileImageBlock';
import { MobileToggleBlock } from './MobileToggleBlock';
import { MobileColumnsBlock } from './MobileColumnsBlock';
import { MobileBacklinksModal } from './MobileBacklinksModal';
import { BlockToolbar } from './BlockToolbar';
import { useMobileFormatting } from './formattingUtils';
import { MobileNoteHistoryController } from './history/useMobileNoteHistory';
import { MobileApiClient } from '../../api/mobileClient';
import { useTheme } from '../../context/ThemeContext';

export interface MobileBlockEditorBridge {
  cancelPendingSaves: () => void;
  remapBlockId: (oldId: string, newId: string) => void;
}

export interface MobileBlockEditorProps {
  noteId: string;
  initialBlocks: BlockDto[];
  onOpenNote?: (targetTitleOrId: string) => void;
  noteTitle?: string;
  history?: MobileNoteHistoryController;
  onRestoreNoteSnapshot?: (snapshot: NoteSnapshot) => void;
  onBlocksChange?: (blocks: BlockDto[]) => void;
  historyEpochRef?: React.MutableRefObject<number>;
  editorBridgeRef?: React.MutableRefObject<MobileBlockEditorBridge | null>;
}

function normalizeNestedBlock(nb: any): NestedBlock {
  const type = nb?.type;
  const raw = nb?.content ?? nb?.contentJson;
  return {
    ...nb,
    content: type ? normalizeMobileBlockContent(type, raw) : raw,
  };
}

/** Normalizes parsed mobile block content while preserving optional inline formatting metadata. */
export function normalizeMobileBlockContent(type: BlockType, rawContent: unknown): any {
  let parsed: any = rawContent;
  if (typeof rawContent === 'string') {
    try {
      parsed = JSON.parse(rawContent);
    } catch {
      parsed = {};
    }
  }
  if (!parsed || typeof parsed !== 'object') {
    parsed = {};
  }

  if (type === 'text') {
    return {
      text: parsed.text || '',
      level: parsed.level || 'paragraph',
      ...(Array.isArray(parsed.runs) && parsed.runs.length > 0 ? { runs: parsed.runs } : {}),
    };
  }
  if (type === 'checklist') {
    return {
      items: Array.isArray(parsed.items)
        ? parsed.items.map((it: any) => ({
            id: typeof it?.id === 'string' ? it.id : '',
            text: typeof it?.text === 'string' ? it.text : '',
            checked: Boolean(it?.checked),
            ...(Array.isArray(it?.runs) && it.runs.length > 0 ? { runs: it.runs } : {}),
          }))
        : [],
    };
  }
  if (type === 'table') {
    return {
      columns: Array.isArray(parsed.columns) ? parsed.columns : ['Col 1', 'Col 2'],
      rows: Array.isArray(parsed.rows) ? parsed.rows : [['', '']],
      ...(Array.isArray(parsed.columnWidths) ? { columnWidths: parsed.columnWidths } : {}),
      ...(Array.isArray(parsed.rowHeights) ? { rowHeights: parsed.rowHeights } : {}),
      ...(typeof parsed.hasHeaderRow === 'boolean' ? { hasHeaderRow: parsed.hasHeaderRow } : {}),
      ...(typeof parsed.hasHeaderColumn === 'boolean'
        ? { hasHeaderColumn: parsed.hasHeaderColumn }
        : {}),
      ...(typeof parsed.fitToWidth === 'boolean' ? { fitToWidth: parsed.fitToWidth } : {}),
      ...(Array.isArray(parsed.columnRuns) && parsed.columnRuns.length > 0
        ? { columnRuns: parsed.columnRuns }
        : {}),
      ...(Array.isArray(parsed.cellRuns) && parsed.cellRuns.length > 0
        ? { cellRuns: parsed.cellRuns }
        : {}),
      ...(parsed.cellBackgrounds &&
      typeof parsed.cellBackgrounds === 'object' &&
      !Array.isArray(parsed.cellBackgrounds) &&
      Object.keys(parsed.cellBackgrounds).length > 0
        ? { cellBackgrounds: parsed.cellBackgrounds }
        : {}),
    };
  }
  if (type === 'image') {
    return {
      url: parsed.url || '',
      caption: parsed.caption || '',
      ...(typeof parsed.width === 'number' ? { width: parsed.width } : {}),
      ...(typeof parsed.height === 'number' ? { height: parsed.height } : {}),
    };
  }
  if (type === 'toggle') {
    return {
      title: parsed.title || '',
      isOpen: Boolean(parsed.isOpen),
      children: Array.isArray(parsed.children) ? parsed.children.map(normalizeNestedBlock) : [],
    };
  }
  if (type === 'columns') {
    return {
      leftRatio: typeof parsed.leftRatio === 'number' ? parsed.leftRatio : 0.5,
      left: Array.isArray(parsed.left) ? parsed.left.map(normalizeNestedBlock) : [],
      right: Array.isArray(parsed.right) ? parsed.right.map(normalizeNestedBlock) : [],
    };
  }

  return parsed;
}

function toSnapshotBlock(
  id: string,
  type: BlockType,
  content: unknown,
  position: number,
  contentJson?: string,
): NoteSnapshotBlock {
  return toNoteSnapshot('', [
    {
      id,
      type,
      position,
      ...(content !== undefined && typeof content === 'object' && content !== null
        ? { content: content as BlockContent }
        : {}),
      ...(contentJson !== undefined ? { contentJson } : {}),
    },
  ]).blocks[0];
}

function collectNestedBlockKeys(items: NestedBlock[], keys: Set<string>): void {
  for (const item of items) {
    if (!item || !item.id || !item.type) continue;
    keys.add(`nested:${item.id}:${item.type}`);
    if (item.type === 'toggle') {
      const content = item.content as ToggleBlockContent | undefined;
      if (content?.isOpen && Array.isArray(content.children)) {
        collectNestedBlockKeys(content.children, keys);
      }
    }
  }
}

function collectVisibleBlockKeys(blockList: BlockDto[]): Set<string> {
  const keys = new Set<string>();
  for (const block of blockList) {
    keys.add(`top:${block.id}:${block.type}`);
    const parsed = normalizeMobileBlockContent(
      block.type,
      block.content ?? (block as unknown as { contentJson?: unknown }).contentJson,
    );
    if (block.type === 'toggle' && parsed?.isOpen && Array.isArray(parsed.children)) {
      collectNestedBlockKeys(parsed.children as NestedBlock[], keys);
    } else if (block.type === 'columns') {
      if (Array.isArray(parsed?.left)) {
        collectNestedBlockKeys(parsed.left as NestedBlock[], keys);
      }
      if (Array.isArray(parsed?.right)) {
        collectNestedBlockKeys(parsed.right as NestedBlock[], keys);
      }
    }
  }
  return keys;
}

export const MobileBlockEditor: React.FC<MobileBlockEditorProps> = ({
  noteId,
  initialBlocks,
  onOpenNote,
  noteTitle = '',
  history,
  onRestoreNoteSnapshot,
  onBlocksChange,
  historyEpochRef,
  editorBridgeRef,
}) => {
  const [blocks, dispatch] = useReducer(blockReducer, initialBlocks);
  const [isSaving, setIsSaving] = useState(false);
  const [showBacklinks, setShowBacklinks] = useState(false);
  const debounceTimers = useRef<Record<string, any>>({});

  const formatting = useMobileFormatting();
  const formattingRef = useRef(formatting);
  formattingRef.current = formatting;

  const blocksRef = useRef<BlockDto[]>(blocks);
  const noteIdRef = useRef(noteId);
  noteIdRef.current = noteId;
  const noteTitleRef = useRef(noteTitle);
  noteTitleRef.current = noteTitle;
  const historyRef = useRef(history);
  historyRef.current = history;
  const onBlocksChangeRef = useRef(onBlocksChange);
  onBlocksChangeRef.current = onBlocksChange;
  const onRestoreNoteSnapshotRef = useRef(onRestoreNoteSnapshot);
  onRestoreNoteSnapshotRef.current = onRestoreNoteSnapshot;
  void onRestoreNoteSnapshotRef;

  const localHistoryEpochRef = useRef(0);
  const editorSessionVersionRef = useRef(0);
  const isMountedRef = useRef(true);
  const remappedBlockIdsRef = useRef<Map<string, string>>(new Map());
  const activeStructuralOpsRef = useRef(0);

  const getHistoryEpoch = () =>
    historyEpochRef ? historyEpochRef.current : localHistoryEpochRef.current;

  const isEditorSessionActive = (opNoteId: string, opSessionVersion: number) =>
    isMountedRef.current &&
    noteIdRef.current === opNoteId &&
    editorSessionVersionRef.current === opSessionVersion;

  const resolveLiveBlockId = (id: string): string => {
    let current = id;
    const seen = new Set<string>();
    while (remappedBlockIdsRef.current.has(current) && !seen.has(current)) {
      seen.add(current);
      current = remappedBlockIdsRef.current.get(current)!;
    }
    return current;
  };

  const clearBlockSaveTimer = (blockId: string) => {
    const liveId = resolveLiveBlockId(blockId);
    for (const candidateId of new Set([blockId, liveId])) {
      if (debounceTimers.current[candidateId]) {
        clearTimeout(debounceTimers.current[candidateId]);
        delete debounceTimers.current[candidateId];
      }
    }
  };

  const cancelPendingSaves = () => {
    localHistoryEpochRef.current += 1;
    Object.values(debounceTimers.current).forEach((t) => clearTimeout(t));
    debounceTimers.current = {};
  };

  const remapBlockId = (oldId: string, newId: string) => {
    if (oldId === newId) return;
    remappedBlockIdsRef.current.set(oldId, newId);
    if (debounceTimers.current[oldId]) {
      debounceTimers.current[newId] = debounceTimers.current[oldId];
      delete debounceTimers.current[oldId];
    }
    if (blocksRef.current.some((b) => b.id === oldId)) {
      const action = { type: 'REMAP_BLOCK_ID' as const, payload: { oldId, newId } };
      const nextBlocks = blockReducer(blocksRef.current, action);
      blocksRef.current = nextBlocks;
      dispatch(action);
      onBlocksChangeRef.current?.(nextBlocks);
    }
  };

  if (editorBridgeRef) {
    editorBridgeRef.current = {
      cancelPendingSaves,
      remapBlockId,
    };
  }

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      cancelPendingSaves();
      if (editorBridgeRef) {
        editorBridgeRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    cancelPendingSaves();
    remappedBlockIdsRef.current.clear();
    editorSessionVersionRef.current += 1;
    activeStructuralOpsRef.current = 0;
    setIsSaving(false);
    return () => {
      cancelPendingSaves();
      editorSessionVersionRef.current += 1;
    };
  }, [noteId]);

  useEffect(() => {
    const nextSynced = blockReducer([], { type: 'SET_BLOCKS', payload: initialBlocks });
    const prevKeys = collectVisibleBlockKeys(blocksRef.current);
    const nextKeys = collectVisibleBlockKeys(nextSynced);
    let lostVisibleBlock = false;
    for (const key of prevKeys) {
      if (!nextKeys.has(key)) {
        lostVisibleBlock = true;
        break;
      }
    }
    if (lostVisibleBlock) {
      formattingRef.current.setActiveTarget(null);
    }
    blocksRef.current = nextSynced;
    dispatch({ type: 'SET_BLOCKS', payload: initialBlocks });
  }, [initialBlocks]);

  const runSerializedStructuralOp = (task: () => Promise<void>): Promise<void> => {
    const controller = historyRef.current;
    if (!controller) {
      return task();
    }
    activeStructuralOpsRef.current += 1;
    return controller.enqueueStructuralOp(task).finally(() => {
      activeStructuralOpsRef.current = Math.max(0, activeStructuralOpsRef.current - 1);
    });
  };

  const isHistoryQueueBusy = (): boolean => {
    const controller = historyRef.current;
    if (!controller) return false;
    return controller.isSyncing || activeStructuralOpsRef.current > 0;
  };

  const runDirectOrSerializedOp = (task: () => Promise<void>): Promise<void> => {
    if (!historyRef.current) {
      return task();
    }
    if (isHistoryQueueBusy()) {
      return runSerializedStructuralOp(task);
    }
    const directPromise = task();
    return runSerializedStructuralOp(() => directPromise);
  };

  const handleAddBlock = async (type: BlockType) => {
    let initialContentJson = '{}';
    if (type === 'text') initialContentJson = JSON.stringify({ text: '', level: 'paragraph' });
    if (type === 'checklist') initialContentJson = JSON.stringify({ items: [{ id: '1', text: '', checked: false }] });
    if (type === 'table') initialContentJson = JSON.stringify({ columns: ['Col 1', 'Col 2'], rows: [['', '']] });
    if (type === 'image') initialContentJson = JSON.stringify({ url: '', caption: '' });
    if (type === 'toggle') initialContentJson = JSON.stringify({ title: '', isOpen: true, children: [] });
    if (type === 'columns') initialContentJson = JSON.stringify({ leftRatio: 0.5, left: [], right: [] });

    const opNoteId = noteIdRef.current;
    const opSessionVersion = editorSessionVersionRef.current;

    const executeAdd = async () => {
      if (!isEditorSessionActive(opNoteId, opSessionVersion)) return;
      try {
        setIsSaving(true);
        const newBlock = await MobileApiClient.addBlock(
          opNoteId,
          type,
          initialContentJson,
          blocksRef.current.length,
        );
        if (!isEditorSessionActive(opNoteId, opSessionVersion)) return;

        const rawContent =
          (newBlock as unknown as { contentJson?: string }).contentJson ??
          newBlock.content ??
          initialContentJson;
        let parsed: unknown = rawContent;
        if (typeof rawContent === 'string') {
          try {
            parsed = JSON.parse(rawContent);
          } catch {
            parsed = {};
          }
        }
        const normalizedBlock: BlockDto = {
          ...newBlock,
          noteId: newBlock.noteId ?? opNoteId,
          type: newBlock.type ?? type,
          content: (parsed && typeof parsed === 'object' ? parsed : {}) as BlockContent,
          contentJson: typeof rawContent === 'string' ? rawContent : JSON.stringify(parsed),
          position: blocksRef.current.length,
        } as BlockDto;

        const action = { type: 'ADD_BLOCK' as const, payload: normalizedBlock };
        const nextBlocks = blockReducer(blocksRef.current, action);
        blocksRef.current = nextBlocks;
        dispatch(action);
        onBlocksChangeRef.current?.(nextBlocks);

        const controller = historyRef.current;
        if (controller) {
          const nextSnapshot = toNoteSnapshot(noteTitleRef.current, nextBlocks);
          controller.recordSnapshot(nextSnapshot, 'discrete');
          const addedSnapBlock = nextSnapshot.blocks[nextSnapshot.blocks.length - 1];
          if (addedSnapBlock) {
            controller.markConfirmedStep({
              type: 'add',
              block: addedSnapBlock,
              targetIndex: nextBlocks.length - 1,
            });
          }
        }
      } catch (err) {
        console.error('Failed to add block on mobile', err);
      } finally {
        if (noteIdRef.current === opNoteId && isMountedRef.current) {
          setIsSaving(false);
        }
      }
    };

    await runSerializedStructuralOp(executeAdd);
  };

  const saveBlock = async (
    targetNoteId: string,
    opSessionVersion: number,
    blockId: string,
    contentJson: string,
    blockType?: BlockType,
  ) => {
    const opHistoryEpoch = getHistoryEpoch();
    const liveBlockId = resolveLiveBlockId(blockId);
    if (!isEditorSessionActive(targetNoteId, opSessionVersion)) return;
    try {
      setIsSaving(true);
      await MobileApiClient.patchBlock(liveBlockId, { contentJson });
      if (!isEditorSessionActive(targetNoteId, opSessionVersion)) return;

      const controller = historyRef.current;
      if (controller) {
        const resolvedIdAfterAwait = resolveLiveBlockId(liveBlockId);
        const matchedBlock = blocksRef.current.find((b) => b.id === resolvedIdAfterAwait);
        let parsedContent: unknown = matchedBlock?.content;
        try {
          parsedContent = JSON.parse(contentJson);
        } catch {
          // fallback to matched block content
        }
        if (matchedBlock || (parsedContent && typeof parsedContent === 'object')) {
          controller.markConfirmedStep({
            type: 'patch',
            block: toSnapshotBlock(
              resolvedIdAfterAwait,
              blockType ?? matchedBlock?.type ?? 'text',
              parsedContent,
              matchedBlock ? blocksRef.current.indexOf(matchedBlock) : 0,
              contentJson,
            ),
          });
          if (opHistoryEpoch !== getHistoryEpoch()) {
            void controller.retrySync();
          }
        }
      }
    } catch (err) {
      console.error('Failed to auto-save block on mobile', err);
    } finally {
      if (noteIdRef.current === targetNoteId && isMountedRef.current) {
        setIsSaving(false);
      }
    }
  };

  const handleBlockChange = (blockId: string, updatedContent: any) => {
    const targetNoteId = noteIdRef.current;
    const opSessionVersion = editorSessionVersionRef.current;
    const liveBlockId = resolveLiveBlockId(blockId);
    const prevBlock = blocksRef.current.find((b) => b.id === blockId || b.id === liveBlockId);
    const targetId = prevBlock?.id ?? liveBlockId;

    const action = {
      type: 'UPDATE_BLOCK_CONTENT' as const,
      payload: { id: targetId, content: updatedContent },
    };
    const nextBlocks = blockReducer(blocksRef.current, action);
    blocksRef.current = nextBlocks;
    dispatch(action);
    onBlocksChangeRef.current?.(nextBlocks);

    const controller = historyRef.current;
    if (prevBlock && controller) {
      const classified = classifyBlockEditHistory(prevBlock, updatedContent);
      controller.recordSnapshot(
        toNoteSnapshot(noteTitleRef.current, nextBlocks),
        classified.mode,
        classified.coalesceKey,
      );
    }

    // Debounce save to API
    clearBlockSaveTimer(targetId);

    const capturedBlockType = prevBlock?.type;
    const contentJson = JSON.stringify(updatedContent);
    debounceTimers.current[targetId] = setTimeout(() => {
      const resolvedId = resolveLiveBlockId(targetId);
      delete debounceTimers.current[targetId];
      delete debounceTimers.current[resolvedId];
      void saveBlock(targetNoteId, opSessionVersion, resolvedId, contentJson, capturedBlockType);
    }, 1200);
  };

  const handleDeleteBlock = async (blockId: string) => {
    const opNoteId = noteIdRef.current;
    const opSessionVersion = editorSessionVersionRef.current;
    const liveBlockId = resolveLiveBlockId(blockId);
    clearBlockSaveTimer(blockId);

    const targetId = blocksRef.current.some((b) => b.id === blockId) ? blockId : liveBlockId;
    const action = { type: 'DELETE_BLOCK' as const, payload: targetId };
    const nextBlocks = blockReducer(blocksRef.current, action);
    blocksRef.current = nextBlocks;
    dispatch(action);
    onBlocksChangeRef.current?.(nextBlocks);

    historyRef.current?.recordSnapshot(
      toNoteSnapshot(noteTitleRef.current, nextBlocks),
      'discrete',
    );

    await runDirectOrSerializedOp(async () => {
      if (!isEditorSessionActive(opNoteId, opSessionVersion)) return;
      const resolvedDeleteId = resolveLiveBlockId(liveBlockId);
      try {
        await MobileApiClient.deleteBlock(resolvedDeleteId);
        if (!isEditorSessionActive(opNoteId, opSessionVersion)) return;
        historyRef.current?.markConfirmedStep({ type: 'delete', id: resolvedDeleteId });
      } catch (err) {
        console.error('Failed to delete block on mobile', err);
      }
    });
  };

  const handleMove = async (fromIdx: number, toIdx: number) => {
    const currentBlocks = blocksRef.current;
    if (fromIdx < 0 || fromIdx >= currentBlocks.length || toIdx < 0 || toIdx >= currentBlocks.length || fromIdx === toIdx) {
      return;
    }

    const opNoteId = noteIdRef.current;
    const opSessionVersion = editorSessionVersionRef.current;
    const action = {
      type: 'REORDER_BLOCKS' as const,
      payload: { fromIndex: fromIdx, toIndex: toIdx },
    };
    const nextBlocks = blockReducer(currentBlocks, action);
    blocksRef.current = nextBlocks;
    dispatch(action);
    onBlocksChangeRef.current?.(nextBlocks);

    historyRef.current?.recordSnapshot(
      toNoteSnapshot(noteTitleRef.current, nextBlocks),
      'discrete',
    );

    await runDirectOrSerializedOp(async () => {
      if (!isEditorSessionActive(opNoteId, opSessionVersion)) return;
      const orderIds = nextBlocks.map((b) => resolveLiveBlockId(b.id));
      try {
        await MobileApiClient.reorderBlocks(opNoteId, orderIds);
        if (!isEditorSessionActive(opNoteId, opSessionVersion)) return;
        historyRef.current?.markConfirmedStep({ type: 'reorder', finalOrderIds: orderIds });
      } catch (err) {
        console.error('Failed to reorder blocks on mobile', err);
      }
    });
  };

  const handleRetrySync = () => {
    const controller = historyRef.current;
    if (!controller) return;
    void controller.retrySync();
  };

  const { isDark, colors } = useTheme();

  return (
    <View style={styles.container}>
      {blocks.map((block, idx) => {
        const parsed = normalizeMobileBlockContent(
          block.type,
          block.content ?? (block as any).contentJson,
        );

        return (
          <View key={block.id} style={[styles.blockRow, { borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.03)' }]}>
            {/* Reorder arrows */}
            <View style={styles.reorderControls}>
              <TouchableOpacity
                disabled={idx === 0}
                onPress={() => handleMove(idx, idx - 1)}
                style={styles.arrowBtn}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                accessibilityLabel="Move block up"
              >
                <Text style={[styles.arrowText, { color: colors.textMuted }, idx === 0 && { color: colors.border }]}>▲</Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={idx === blocks.length - 1}
                onPress={() => handleMove(idx, idx + 1)}
                style={styles.arrowBtn}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                accessibilityLabel="Move block down"
              >
                <Text style={[styles.arrowText, { color: colors.textMuted }, idx === blocks.length - 1 && { color: colors.border }]}>▼</Text>
              </TouchableOpacity>
            </View>

            {/* Block Content */}
            <View style={styles.blockContent}>
              {block.type === 'text' && (
                <MobileTextBlock content={parsed} onChange={(up) => handleBlockChange(block.id, up)} onOpenNote={onOpenNote} />
              )}
              {block.type === 'checklist' && (
                <MobileChecklistBlock content={parsed} onChange={(up) => handleBlockChange(block.id, up)} />
              )}
              {block.type === 'table' && (
                <MobileTableBlock content={parsed} onChange={(up) => handleBlockChange(block.id, up)} />
              )}
              {block.type === 'image' && (
                <MobileImageBlock
                  content={parsed}
                  onChange={(up) => handleBlockChange(block.id, up)}
                  onDelete={() => handleDeleteBlock(block.id)}
                />
              )}
              {block.type === 'toggle' && (
                <MobileToggleBlock
                  content={parsed}
                  onChange={(up) => handleBlockChange(block.id, up)}
                  onOpenNote={onOpenNote}
                />
              )}
              {block.type === 'columns' && (
                <MobileColumnsBlock
                  content={parsed}
                  onChange={(up) => handleBlockChange(block.id, up)}
                  onOpenNote={onOpenNote}
                />
              )}
            </View>

            {/* Delete button */}
            <TouchableOpacity
              onPress={() => handleDeleteBlock(block.id)}
              style={styles.deleteBlockBtn}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityLabel="Delete block"
            >
              <Text style={[styles.deleteBlockText, { color: colors.textMuted }]}>✕</Text>
            </TouchableOpacity>
          </View>
        );
      })}

      <View style={styles.toolbarContainer}>
        <BlockToolbar
          onAddBlock={handleAddBlock}
          isSaving={isSaving || Boolean(history?.isSyncing)}
          syncError={Boolean(history?.syncError)}
          onRetrySync={history ? handleRetrySync : undefined}
        />
      </View>

      {/* Backlinks Drawer Trigger */}
      <TouchableOpacity
        onPress={() => setShowBacklinks(true)}
        accessibilityLabel="Open backlinks"
        style={[styles.backlinksBtn, { backgroundColor: colors.inputBg, borderColor: colors.border }]}
      >
        <Text style={[styles.backlinksBtnText, { color: colors.textSecondary }]}>🔗 Backlinks</Text>
      </TouchableOpacity>

      <MobileBacklinksModal
        visible={showBacklinks}
        noteId={noteId}
        onClose={() => setShowBacklinks(false)}
        onSelectNote={(targetId) => {
          setShowBacklinks(false);
          onOpenNote?.(targetId);
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: 10,
  },
  toolbarContainer: {
    marginTop: 12,
  },
  blockRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.03)',
  },
  reorderControls: {
    paddingRight: 6,
    paddingTop: 4,
  },
  arrowBtn: {
    padding: 2,
  },
  arrowText: {
    fontSize: 10,
    color: '#78716c',
  },
  disabledText: {
    color: '#d6d3d1',
  },
  blockContent: {
    flex: 1,
    minWidth: 0,
  },
  deleteBlockBtn: {
    padding: 6,
    paddingTop: 8,
  },
  deleteBlockText: {
    fontSize: 13,
    color: '#a8a29e',
  },
  backlinksBtn: {
    marginTop: 8,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: '#f5f5f4',
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: '#e7e5e4',
  },
  backlinksBtnText: {
    fontSize: 11,
    fontWeight: '500',
    color: '#44403c',
  },
});
