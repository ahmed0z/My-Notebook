import React, { useState, useEffect, useRef } from 'react';
import { NoteDto, BlockDto, BlockType, SpaceDto, NestedBlock, NestedBlockType, ColumnsBlockContent, StyleRun } from '@notebook/shared';
import { ApiClient } from '../../api/client';
import { TextBlock } from './blocks/TextBlock';
import { ChecklistBlock } from './blocks/ChecklistBlock';
import { TableBlock } from './blocks/TableBlock';
import { ImageBlock } from './blocks/ImageBlock';
import { ToggleBlock } from './blocks/ToggleBlock';
import { ColumnsBlock } from './blocks/ColumnsBlock';
import { BacklinksPanel } from './BacklinksPanel';
import { EditorToolbar } from './EditorToolbar';
import { FormattingBar } from './FormattingBar';
import {
  FormattingProvider,
  readPlainEditableText,
  useFormatting,
} from './formatting/formattingContext';
import { ColorPicker } from '../ColorPicker';
import { SlashCommandOption } from './SlashCommandMenu';
import { useTheme } from '../../context/ThemeContext';
import { useSettings } from '../../context/SettingsContext';
import { NoteActionsMenu } from './NoteActionsMenu';
import { BlockActionsMenu } from './BlockActionsMenu';
import { DropIndicatorLine } from './DropIndicatorLine';
import { convertBlockContent, copyBlockContentToClipboard, extractBlockText, cloneBlockContentWithFreshIds } from './utils/blockActions';
import { parseClipboardTableData } from './utils/clipboardTableParser';
import {
  setActiveDrag,
  getActiveDrag,
  clearActiveDrag,
  computeInsertIndexFromPointer,
  computeInsertIndexFromContainer,
  isNoOpInsert,
  computeDropTargetIndex,
  containsNestedBlockId,
} from './utils/dragState';
import {
  X,
  Palette,
  Pin,
  Maximize2,
  Minimize2,
  GripVertical,
  Folder,
  PanelLeft,
  ALargeSmall
} from 'lucide-react';

interface BlockEditorModalProps {
  note: NoteDto;
  onClose: () => void;
  onNoteUpdated: (updated: NoteDto) => void;
  onOpenNote?: (noteId: string) => void;
  onDeleteNote?: (noteId: string) => void;
  spaces?: SpaceDto[];
  notes?: NoteDto[];
  isEmbedded?: boolean;
  onToggleMasterSidebar?: () => void;
  isMasterSidebarOpen?: boolean;
}

/** Builds normalized text block content while preserving non-empty inline style runs. */
function buildTextBlockContent(
  text: string | undefined,
  level: 'paragraph' | 'h1' | 'h2' | 'h3' | undefined,
  runs: StyleRun[] | undefined,
) {
  return {
    text: text || '',
    level: level || 'paragraph',
    ...(Array.isArray(runs) && runs.length > 0 ? { runs } : {}),
  };
}

const BlockEditorModalInner: React.FC<BlockEditorModalProps> = ({
  note: initialNote,
  onClose,
  onNoteUpdated,
  onOpenNote,
  onDeleteNote,
  spaces,
  notes: propNotes,
  isEmbedded = false,
  onToggleMasterSidebar,
  isMasterSidebarOpen = false
}) => {
  const formatting = useFormatting();
  const [isFormattingBarOpen, setIsFormattingBarOpen] = useState(false);
  const [note, setNote] = useState<NoteDto>(initialNote);
  const [blocks, setBlocks] = useState<BlockDto[]>([]);
  const [allNotes, setAllNotes] = useState<NoteDto[]>(propNotes || []);
  const [spacesList, setSpacesList] = useState<SpaceDto[]>(spaces || []);
  const [showSpacePicker, setShowSpacePicker] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const { defaultView } = useSettings();
  const [isFullscreen, setIsFullscreen] = useState(() => {
    if (defaultView === 'fullscreen') return true;
    try {
      return localStorage.getItem('notebook_note_fullscreen') === 'true';
    } catch {
      return false;
    }
  });

  const [isFullWidth, setIsFullWidth] = useState(() => {
    try {
      return localStorage.getItem(`notebook_note_full_width_${initialNote.id}`) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      setIsFullWidth(localStorage.getItem(`notebook_note_full_width_${initialNote.id}`) === 'true');
    } catch {
      setIsFullWidth(false);
    }
  }, [initialNote.id]);

  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [activeMenuBlockId, setActiveMenuBlockId] = useState<string | null>(null);
  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [dragOverRightBlockId, setDragOverRightBlockId] = useState<string | null>(null);

  useEffect(() => {
    const resetLocalDragState = () => {
      setDraggedIndex(null);
      setDragOverIndex(null);
      setDragOverRightBlockId(null);
    };
    const resetAllDragState = () => {
      resetLocalDragState();
      clearActiveDrag();
    };
    window.addEventListener('drop', resetLocalDragState);
    window.addEventListener('dragend', resetAllDragState, { capture: true });
    return () => {
      window.removeEventListener('drop', resetLocalDragState);
      window.removeEventListener('dragend', resetAllDragState, { capture: true });
    };
  }, []);

  useEffect(() => {
    if (defaultView === 'fullscreen') {
      setIsFullscreen(true);
    }
  }, [defaultView]);

  const handleToggleFullscreen = () => {
    setIsFullscreen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('notebook_note_fullscreen', String(next));
      } catch {}
      return next;
    });
  };

  const handleToggleFullWidth = (val: boolean) => {
    setIsFullWidth(val);
    try {
      localStorage.setItem(`notebook_note_full_width_${currentNoteIdRef.current}`, String(val));
    } catch {}
  };

  const blockSaveTimers = useRef<Record<string, any>>({});
  const metaSaveTimer = useRef<any>(null);
  const currentNoteIdRef = useRef<string>(initialNote.id);
  const blocksRef = useRef<BlockDto[]>(blocks);
  blocksRef.current = blocks;
  const noteRef = useRef<NoteDto>(note);
  noteRef.current = note;

  // Clean up debounce timers on unmount
  useEffect(() => {
    return () => {
      Object.values(blockSaveTimers.current).forEach(t => clearTimeout(t));
      blockSaveTimers.current = {};
      if (metaSaveTimer.current) {
        clearTimeout(metaSaveTimer.current);
        metaSaveTimer.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
        if (activeMenuBlockId) {
          setActiveMenuBlockId(null);
          setMenuAnchorEl(null);
        } else if (isFullscreen) {
          setIsFullscreen(false);
          try {
            localStorage.setItem('notebook_note_fullscreen', 'false');
          } catch {}
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen, activeMenuBlockId, onClose]);

  // Load full note with blocks
  useEffect(() => {
    let isMounted = true;
    const targetNoteId = initialNote.id;
    const isSameNote = currentNoteIdRef.current === targetNoteId;

    if (!isSameNote) {
      // Clear pending debounced saves when switching to a different note
      Object.values(blockSaveTimers.current).forEach(t => clearTimeout(t));
      blockSaveTimers.current = {};
      if (metaSaveTimer.current) {
        clearTimeout(metaSaveTimer.current);
        metaSaveTimer.current = null;
      }
      currentNoteIdRef.current = targetNoteId;
    }

    const fetchNote = async () => {
      try {
        setLoading(true);
        const data = await ApiClient.getNote(targetNoteId);
        if (isMounted && currentNoteIdRef.current === targetNoteId) {
          setNote(data);
          const loadedBlocks = data.blocks || [];
          setBlocks(prev => {
            if (isSameNote && prev.length > (initialNote.blocks?.length || 0)) {
              return prev;
            }
            return loadedBlocks;
          });
          onNoteUpdated(data);
          // If note is brand new or has 0 blocks, add a ready text block so user can type immediately
          if (loadedBlocks.length === 0) {
            setTimeout(() => {
              if (isMounted && currentNoteIdRef.current === targetNoteId) handleAddBlock('text');
            }, 50);
          }
        }
      } catch (err) {
        console.error('Failed to load note blocks', err);
      } finally {
        if (isMounted && currentNoteIdRef.current === targetNoteId) setLoading(false);
      }
    };
    fetchNote();
    return () => {
      isMounted = false;
      Object.values(blockSaveTimers.current).forEach(t => clearTimeout(t));
      blockSaveTimers.current = {};
      if (metaSaveTimer.current) {
        clearTimeout(metaSaveTimer.current);
        metaSaveTimer.current = null;
      }
    };
  }, [initialNote.id]);

  // Load all notes for autocomplete & link resolving
  useEffect(() => {
    let isMounted = true;
    if (typeof ApiClient.getNotes === 'function') {
      Promise.resolve(ApiClient.getNotes())
        .then(data => {
          if (isMounted) setAllNotes(data || []);
        })
        .catch(err => console.error('Failed to load notes for links', err));
    }
    return () => { isMounted = false; };
  }, []);

  useEffect(() => {
    let isMounted = true;
    if (typeof ApiClient.getSpaces === 'function') {
      Promise.resolve(ApiClient.getSpaces())
        .then(data => {
          if (isMounted && data) setSpacesList(data);
        })
        .catch(err => console.error('Failed to load spaces in modal', err));
    }
    return () => { isMounted = false; };
  }, []);

  const handleMoveToSpace = async (targetSpaceId: string | null) => {
    try {
      await ApiClient.moveNote(note.id, targetSpaceId);
      const updated = { ...note, spaceId: targetSpaceId };
      setNote(updated);
      onNoteUpdated(updated);
      setShowSpacePicker(false);
    } catch (err) {
      console.error('Failed to move note in modal', err);
    }
  };

  const handleOpenNote = async (targetIdOrTitle: string) => {
    let targetId = targetIdOrTitle;
    const found = allNotes.find(
      n => n.title.toLowerCase() === targetIdOrTitle.toLowerCase() || n.id === targetIdOrTitle
    );
    if (found) {
      targetId = found.id;
    }

    // Flush any pending debounces before navigating
    Object.values(blockSaveTimers.current).forEach(t => clearTimeout(t));
    blockSaveTimers.current = {};
    if (metaSaveTimer.current) {
      clearTimeout(metaSaveTimer.current);
      metaSaveTimer.current = null;
    }

    currentNoteIdRef.current = targetId;

    if (onOpenNote) {
      onOpenNote(targetId);
    } else {
      try {
        setLoading(true);
        const nextNote = await ApiClient.getNote(targetId);
        setNote(nextNote);
        setBlocks(nextNote.blocks || []);
        onNoteUpdated(nextNote);
      } catch (err) {
        console.error('Failed to open linked note', err);
      } finally {
        setLoading(false);
      }
    }
  };

  // Debounce helper for title and color
  const saveNoteMeta = async (updates: Partial<NoteDto>) => {
    const targetNoteId = currentNoteIdRef.current;
    setIsSaving(true);
    const updatedNote = { ...note, ...updates };
    // Optimistically update parent state immediately
    onNoteUpdated(updatedNote);
    try {
      const serverUpdated = await ApiClient.updateNote(targetNoteId, updates);
      if (currentNoteIdRef.current !== targetNoteId) {
        return;
      }
      setNote(prev => ({ ...prev, ...serverUpdated }));
      onNoteUpdated({ ...updatedNote, ...serverUpdated });
      setLastSaved(new Date());
    } catch (err) {
      console.error('Failed to update note meta', err);
    } finally {
      if (currentNoteIdRef.current === targetNoteId) {
        setIsSaving(false);
      }
    }
  };

  const handleTitleChange = (newTitle: string) => {
    const updated = { ...note, title: newTitle };
    setNote(updated);
    onNoteUpdated(updated);

    if (metaSaveTimer.current) clearTimeout(metaSaveTimer.current);
    metaSaveTimer.current = setTimeout(() => {
      saveNoteMeta({ title: newTitle });
    }, 800);
  };

  const handleColorChange = (newColor: string) => {
    const updated = { ...note, color: newColor };
    setNote(updated);
    onNoteUpdated(updated);
    saveNoteMeta({ color: newColor });
  };

  const handlePinToggle = () => {
    const updatedPinned = !note.isPinned;
    const updated = { ...note, isPinned: updatedPinned };
    setNote(updated);
    onNoteUpdated(updated);
    saveNoteMeta({ isPinned: updatedPinned });
  };

  const handleArchiveCurrentNote = async () => {
    const nextArchived = !note.isArchived;
    const updated = { ...note, isArchived: nextArchived };
    setNote(updated);
    onNoteUpdated(updated);
    try {
      await ApiClient.updateNote(note.id, { isArchived: nextArchived });
      onClose();
    } catch (err) {
      console.error('Failed to toggle archive', err);
    }
  };

  const handleDeleteCurrentNote = async () => {
    if (onDeleteNote) {
      onDeleteNote(note.id);
    } else {
      try {
        await ApiClient.deleteNote(note.id);
      } catch (err) {
        console.error('Failed to delete note', err);
      }
    }
    onClose();
  };

  const handleAddBlock = async (type: BlockType, extraContent?: any) => {
    let initialContentJson = '{}';
    if (type === 'text') {
      initialContentJson = JSON.stringify(
        buildTextBlockContent(extraContent?.text, extraContent?.level, extraContent?.runs)
      );
    } else if (type === 'checklist') {
      initialContentJson = JSON.stringify({
        items: [{ id: Math.random().toString(36).substring(2, 9), text: extraContent?.text || '', checked: false }]
      });
    } else if (type === 'table') {
      initialContentJson = JSON.stringify({
        columns: Array.isArray(extraContent?.columns) && extraContent.columns.length ? extraContent.columns : ['', ''],
        rows: Array.isArray(extraContent?.rows) ? extraContent.rows : [['', '']],
        hasHeaderRow: extraContent?.hasHeaderRow ?? true,
        hasHeaderColumn: extraContent?.hasHeaderColumn ?? false,
        fitToWidth: extraContent?.fitToWidth ?? false,
        ...(extraContent?.columnWidths ? { columnWidths: extraContent.columnWidths } : {}),
        ...(extraContent?.rowHeights ? { rowHeights: extraContent.rowHeights } : {})
      });
    } else if (type === 'image') {
      initialContentJson = JSON.stringify({
        url: extraContent?.url || '',
        caption: extraContent?.caption || ''
      });
    } else if (type === 'toggle') {
      initialContentJson = JSON.stringify({
        title: extraContent?.title || '',
        isOpen: extraContent?.isOpen ?? true,
        children: Array.isArray(extraContent?.children) ? extraContent.children : []
      });
    } else if (type === 'columns') {
      initialContentJson = JSON.stringify({
        leftRatio: typeof extraContent?.leftRatio === 'number' ? extraContent.leftRatio : 0.5,
        left: Array.isArray(extraContent?.left) ? extraContent.left : [],
        right: Array.isArray(extraContent?.right) ? extraContent.right : []
      });
    }

    const opNoteId = currentNoteIdRef.current;
    try {
      setIsSaving(true);
      const newBlock = await ApiClient.addBlock(
        opNoteId,
        type,
        initialContentJson,
        blocksRef.current.length
      );
      if (currentNoteIdRef.current !== opNoteId) return;

      const raw = (newBlock as any).contentJson ?? initialContentJson;
      let parsed: any = raw;
      if (typeof raw === 'string') {
        try {
          parsed = JSON.parse(raw);
        } catch {
          parsed = {};
        }
      }
      const normalizedBlock: any = {
        ...newBlock,
        contentJson: raw,
        content: parsed
      };

      const nextBlocks = [...blocksRef.current, normalizedBlock];
      blocksRef.current = nextBlocks;
      setBlocks(nextBlocks);
      onNoteUpdated({ ...noteRef.current, blocks: nextBlocks });
      setLastSaved(new Date());
    } catch (err) {
      console.error('Failed to add block', err);
    } finally {
      if (currentNoteIdRef.current === opNoteId) {
        setIsSaving(false);
      }
    }
  };

  const saveBlock = async (targetNoteId: string, blockId: string, contentJson: string) => {
    if (currentNoteIdRef.current !== targetNoteId) return;
    setIsSaving(true);
    try {
      await ApiClient.patchBlock(blockId, { contentJson });
      if (currentNoteIdRef.current === targetNoteId) {
        setLastSaved(new Date());
      }
    } catch (err) {
      console.error('Failed to auto-save block', err);
    } finally {
      if (currentNoteIdRef.current === targetNoteId) {
        setIsSaving(false);
      }
    }
  };

  const handleBlockChange = (blockId: string, updatedContent: any) => {
    const targetNoteId = currentNoteIdRef.current;
    const contentJson = JSON.stringify(updatedContent);
    const nextBlocks = blocksRef.current.map(b =>
      b.id === blockId ? ({ ...b, content: updatedContent, contentJson } as any) : b
    );
    blocksRef.current = nextBlocks;
    setBlocks(nextBlocks);
    onNoteUpdated({ ...noteRef.current, blocks: nextBlocks });

    // Debounced autosave
    if (blockSaveTimers.current[blockId]) {
      clearTimeout(blockSaveTimers.current[blockId]);
    }

    blockSaveTimers.current[blockId] = setTimeout(() => {
      saveBlock(targetNoteId, blockId, contentJson);
    }, 800);
  };

  const clearBlockSaveTimer = (blockId: string) => {
    if (blockSaveTimers.current[blockId]) {
      clearTimeout(blockSaveTimers.current[blockId]);
      delete blockSaveTimers.current[blockId];
    }
  };

  const mergeCreatedBlockWithLive = (
    created: any,
    liveBlock: BlockDto | undefined,
    fallbackContent: any,
    fallbackContentJson: string,
    opNoteId: string
  ): any => {
    const liveContent = liveBlock ? (liveBlock as any).content : undefined;
    const liveContentJson = liveBlock ? (liveBlock as any).contentJson : undefined;
    if (liveBlock && liveContentJson && liveContentJson !== fallbackContentJson) {
      clearBlockSaveTimer(liveBlock.id);
      if (currentNoteIdRef.current === opNoteId) {
        void ApiClient.patchBlock(created.id, { contentJson: liveContentJson });
      }
    }
    return {
      ...created,
      content: liveContent ?? fallbackContent,
      contentJson: liveContentJson ?? fallbackContentJson,
    };
  };

  const handleDeleteBlock = async (blockId: string) => {
    const opNoteId = currentNoteIdRef.current;
    clearBlockSaveTimer(blockId);
    const remaining = blocksRef.current.filter(b => b.id !== blockId);
    blocksRef.current = remaining;
    setBlocks(remaining);
    onNoteUpdated({ ...noteRef.current, blocks: remaining });

    try {
      await ApiClient.deleteBlock(blockId);
      if (currentNoteIdRef.current !== opNoteId) return;
      setLastSaved(new Date());
    } catch (err) {
      console.error('Failed to delete block', err);
    }
  };

  const handleMoveBlock = async (index: number, direction: 'up' | 'down') => {
    const opNoteId = currentNoteIdRef.current;
    const currentBlocks = blocksRef.current;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= currentBlocks.length) return;

    const newBlocks = [...currentBlocks];
    const [moved] = newBlocks.splice(index, 1);
    newBlocks.splice(targetIndex, 0, moved);

    blocksRef.current = newBlocks;
    setBlocks(newBlocks);
    onNoteUpdated({ ...noteRef.current, blocks: newBlocks });

    try {
      await ApiClient.reorderBlocks(opNoteId, newBlocks.map(b => b.id));
      if (currentNoteIdRef.current !== opNoteId) return;
      setLastSaved(new Date());
    } catch (err) {
      console.error('Failed to reorder blocks', err);
    }
  };

  const handleConvertBlock = async (
    blockId: string,
    targetType: BlockType,
    targetLevel?: 'paragraph' | 'h1' | 'h2' | 'h3'
  ) => {
    const opNoteId = currentNoteIdRef.current;
    const blockIndex = blocksRef.current.findIndex(b => b.id === blockId);
    if (blockIndex === -1) return;
    const currentBlock = blocksRef.current[blockIndex];

    if (currentBlock.type === targetType && targetType !== 'text') {
      setActiveMenuBlockId(null);
      setMenuAnchorEl(null);
      return;
    }

    let rawContent: any = (currentBlock as any).contentJson ?? currentBlock.content;
    let parsedContent: any = rawContent;
    if (typeof rawContent === 'string') {
      try { parsedContent = JSON.parse(rawContent); } catch { parsedContent = {}; }
    }

    const extractedText = extractBlockText(currentBlock.type, parsedContent);

    // If both source and target are 'text', update in-place without recreating block
    if (currentBlock.type === 'text' && targetType === 'text') {
      const newContent = buildTextBlockContent(extractedText, targetLevel, parsedContent?.runs);
      handleBlockChange(blockId, newContent);
      setActiveMenuBlockId(null);
      setMenuAnchorEl(null);
      return;
    }

    clearBlockSaveTimer(blockId);

    const newContentObj: any = convertBlockContent(
      currentBlock.type,
      parsedContent,
      targetType as NestedBlockType,
      targetLevel
    );

    const contentJson = JSON.stringify(newContentObj);
    const tempId = `temp-${Date.now()}`;
    const convertedBlock: any = {
      ...currentBlock,
      id: tempId,
      type: targetType,
      content: newContentObj,
      contentJson
    };

    const nextBlocks = [...blocksRef.current];
    nextBlocks[blockIndex] = convertedBlock;
    blocksRef.current = nextBlocks;
    setBlocks(nextBlocks);
    onNoteUpdated({ ...noteRef.current, blocks: nextBlocks });
    setActiveMenuBlockId(null);
    setMenuAnchorEl(null);

    try {
      setIsSaving(true);
      await ApiClient.deleteBlock(blockId);
      if (currentNoteIdRef.current !== opNoteId) return;
      const created = await ApiClient.addBlock(opNoteId, targetType, contentJson, blockIndex);
      if (currentNoteIdRef.current !== opNoteId) return;
      const finalBlocks = blocksRef.current.map(b =>
        b.id === tempId
          ? mergeCreatedBlockWithLive(created, b, newContentObj, contentJson, opNoteId)
          : b
      );
      blocksRef.current = finalBlocks;
      setBlocks(finalBlocks);
      onNoteUpdated({ ...noteRef.current, blocks: finalBlocks });
      await ApiClient.reorderBlocks(opNoteId, finalBlocks.map(b => b.id));
      if (currentNoteIdRef.current !== opNoteId) return;
      setLastSaved(new Date());
    } catch (err) {
      console.error('Failed to convert block', err);
    } finally {
      if (currentNoteIdRef.current === opNoteId) {
        setIsSaving(false);
      }
    }
  };

  const handleDuplicateBlock = async (blockId: string) => {
    const opNoteId = currentNoteIdRef.current;
    const blockIndex = blocksRef.current.findIndex(b => b.id === blockId);
    if (blockIndex === -1) return;
    const currentBlock = blocksRef.current[blockIndex];
    const rawContent = (currentBlock as any).contentJson ?? currentBlock.content;
    const clonedContent = cloneBlockContentWithFreshIds(currentBlock.type, rawContent);
    const clonedJson = JSON.stringify(clonedContent);

    try {
      setIsSaving(true);
      const created = await ApiClient.addBlock(opNoteId, currentBlock.type, clonedJson, blockIndex + 1);
      if (currentNoteIdRef.current !== opNoteId) return;
      const newBlock: any = { ...created, content: clonedContent, contentJson: clonedJson };

      const latestBlocks = blocksRef.current;
      const insertAt = Math.min(blockIndex + 1, latestBlocks.length);
      const newBlocks = [...latestBlocks];
      newBlocks.splice(insertAt, 0, newBlock);
      blocksRef.current = newBlocks;
      setBlocks(newBlocks);
      onNoteUpdated({ ...noteRef.current, blocks: newBlocks });
      await ApiClient.reorderBlocks(opNoteId, newBlocks.map(b => b.id));
      if (currentNoteIdRef.current !== opNoteId) return;
      setActiveMenuBlockId(null);
      setMenuAnchorEl(null);
      setLastSaved(new Date());
    } catch (err) {
      console.error('Failed to duplicate block', err);
    } finally {
      if (currentNoteIdRef.current === opNoteId) {
        setIsSaving(false);
      }
    }
  };

  const handleCopyBlockContent = async (block: BlockDto) => {
    const rawContent: any = (block as any).contentJson ?? block.content;
    await copyBlockContentToClipboard(block.type, rawContent);
    setActiveMenuBlockId(null);
    setMenuAnchorEl(null);
  };

  const parseRawBlockContent = (block: BlockDto): any => {
    const raw: any = (block as any).contentJson ?? block.content;
    if (typeof raw === 'string') {
      try {
        return JSON.parse(raw);
      } catch {
        return {};
      }
    }
    return raw && typeof raw === 'object' ? raw : {};
  };

  const handleSplitIntoColumns = async (targetBlockId: string, sourceBlockId: string) => {
    if (!targetBlockId || !sourceBlockId || targetBlockId === sourceBlockId) return;

    const opNoteId = currentNoteIdRef.current;
    const targetBlock = blocksRef.current.find(b => b.id === targetBlockId);
    const sourceBlock = blocksRef.current.find(b => b.id === sourceBlockId);
    if (!targetBlock || !sourceBlock) return;
    if (targetBlock.type === 'columns' || sourceBlock.type === 'columns') return;

    // Clear pending debounce timers for both moved/deleted and target blocks before mutating
    clearBlockSaveTimer(sourceBlockId);
    clearBlockSaveTimer(targetBlockId);

    const leftNested: NestedBlock = {
      id: targetBlock.id,
      type: targetBlock.type as NestedBlockType,
      content: parseRawBlockContent(targetBlock),
    };
    const rightNested: NestedBlock = {
      id: sourceBlock.id,
      type: sourceBlock.type as NestedBlockType,
      content: parseRawBlockContent(sourceBlock),
    };

    const columnsContent: ColumnsBlockContent = {
      leftRatio: 0.5,
      left: [leftNested],
      right: [rightNested],
    };
    const contentJson = JSON.stringify(columnsContent);

    const targetIndex = blocksRef.current.findIndex(b => b.id === targetBlockId);
    const tempId = `temp-col-${Date.now()}`;
    const optimisticColBlock: any = {
      ...targetBlock,
      id: tempId,
      type: 'columns',
      content: columnsContent,
      contentJson,
    };

    const nextBlocks = blocksRef.current
      .filter(b => b.id !== sourceBlockId)
      .map(b => (b.id === targetBlockId ? optimisticColBlock : b));

    blocksRef.current = nextBlocks;
    setBlocks(nextBlocks);
    onNoteUpdated({ ...noteRef.current, blocks: nextBlocks });

    try {
      setIsSaving(true);
      await ApiClient.deleteBlock(sourceBlockId);
      if (currentNoteIdRef.current !== opNoteId) return;
      await ApiClient.deleteBlock(targetBlockId);
      if (currentNoteIdRef.current !== opNoteId) return;
      const created = await ApiClient.addBlock(opNoteId, 'columns', contentJson, targetIndex >= 0 ? targetIndex : 0);
      if (currentNoteIdRef.current !== opNoteId) return;
      const finalBlocks = blocksRef.current.map(b =>
        b.id === tempId
          ? mergeCreatedBlockWithLive(created, b, columnsContent, contentJson, opNoteId)
          : b
      );
      blocksRef.current = finalBlocks;
      setBlocks(finalBlocks);
      onNoteUpdated({ ...noteRef.current, blocks: finalBlocks });
      await ApiClient.reorderBlocks(opNoteId, finalBlocks.map(b => b.id));
      if (currentNoteIdRef.current !== opNoteId) return;
      setLastSaved(new Date());
    } catch (err) {
      console.error('Failed to split blocks into columns', err);
    } finally {
      if (currentNoteIdRef.current === opNoteId) {
        setIsSaving(false);
      }
    }
  };

  const handleUnwrapColumns = async (columnsBlockId: string, remaining: NestedBlock[]) => {
    clearBlockSaveTimer(columnsBlockId);
    if (remaining.length === 0) {
      await handleDeleteBlock(columnsBlockId);
      return;
    }

    const opNoteId = currentNoteIdRef.current;
    const colIdx = blocksRef.current.findIndex(b => b.id === columnsBlockId);
    if (colIdx === -1) return;

    const now = Date.now();
    const optimisticBlocks: any[] = remaining.map((item, offset) => ({
      id: `temp-unwrap-${now}-${offset}`,
      noteId: opNoteId,
      type: item.type,
      content: item.content,
      contentJson: JSON.stringify(item.content),
      position: colIdx + offset,
      createdAt: '',
      updatedAt: '',
    }));
    const tempIds = optimisticBlocks.map(b => b.id);

    const nextBlocks = [...blocksRef.current];
    nextBlocks.splice(colIdx, 1, ...optimisticBlocks);
    blocksRef.current = nextBlocks;
    setBlocks(nextBlocks);
    onNoteUpdated({ ...noteRef.current, blocks: nextBlocks });

    try {
      setIsSaving(true);
      await ApiClient.deleteBlock(columnsBlockId);
      if (currentNoteIdRef.current !== opNoteId) return;
      const createdBlocks: any[] = [];
      for (let i = 0; i < remaining.length; i++) {
        const item = remaining[i];
        const itemJson = JSON.stringify(item.content);
        const created = await ApiClient.addBlock(opNoteId, item.type, itemJson, colIdx + i);
        if (currentNoteIdRef.current !== opNoteId) return;
        createdBlocks.push({ created, fallbackContent: item.content, fallbackContentJson: itemJson });
      }
      const replaceTempIds = (list: BlockDto[]) => {
        const firstTempIdx = list.findIndex(b => tempIds.includes(b.id));
        if (firstTempIdx === -1) return list;
        const merged = createdBlocks.map((entry, offset) => {
          const liveBlock = list.find(b => b.id === tempIds[offset]);
          return mergeCreatedBlockWithLive(
            entry.created,
            liveBlock,
            entry.fallbackContent,
            entry.fallbackContentJson,
            opNoteId
          );
        });
        const withoutTemps = list.filter(b => !tempIds.includes(b.id));
        withoutTemps.splice(firstTempIdx, 0, ...merged);
        return withoutTemps;
      };
      const finalBlocks = replaceTempIds(blocksRef.current);
      blocksRef.current = finalBlocks;
      setBlocks(finalBlocks);
      onNoteUpdated({ ...noteRef.current, blocks: finalBlocks });
      await ApiClient.reorderBlocks(opNoteId, finalBlocks.map(b => b.id));
      if (currentNoteIdRef.current !== opNoteId) return;
      setLastSaved(new Date());
    } catch (err) {
      console.error('Failed to unwrap columns block', err);
    } finally {
      if (currentNoteIdRef.current === opNoteId) {
        setIsSaving(false);
      }
    }
  };

  const handleMoveTopLevelBlockIntoNested = async (
    sourceBlockId: string,
    targetContainerId: string,
    slot: 'children' | 'left' | 'right',
    insertIndex: number
  ) => {
    if (!sourceBlockId || !targetContainerId || sourceBlockId === targetContainerId) return;

    const opNoteId = currentNoteIdRef.current;
    const currentBlocks = blocksRef.current;
    const sourceBlock = currentBlocks.find(b => b.id === sourceBlockId);
    if (!sourceBlock || sourceBlock.type === 'columns') return;

    if (sourceBlock.type === 'toggle') {
      const sourceParsed = parseRawBlockContent(sourceBlock);
      const sourceChildren: NestedBlock[] = Array.isArray(sourceParsed.children)
        ? sourceParsed.children
        : [];
      if (containsNestedBlockId(sourceChildren, targetContainerId)) return;
    }

    const nestedBlock: NestedBlock = {
      id: sourceBlock.id,
      type: sourceBlock.type as NestedBlockType,
      content: parseRawBlockContent(sourceBlock),
    };

    let updatedTopLevelId: string | null = null;
    let updatedTargetContent: any = null;

    const targetContainer = currentBlocks.find(b => b.id === targetContainerId);
    if (targetContainer) {
      const containerContent = parseRawBlockContent(targetContainer);
      if (slot === 'children' && targetContainer.type === 'toggle') {
        const existingChildren: NestedBlock[] = Array.isArray(containerContent.children)
          ? containerContent.children
          : [];
        const clampedIdx = Math.max(0, Math.min(insertIndex, existingChildren.length));
        const nextChildren = [...existingChildren];
        nextChildren.splice(clampedIdx, 0, nestedBlock);
        updatedTopLevelId = targetContainerId;
        updatedTargetContent = {
          ...containerContent,
          isOpen: true,
          children: nextChildren,
        };
      } else if ((slot === 'left' || slot === 'right') && targetContainer.type === 'columns') {
        const existingList: NestedBlock[] = Array.isArray(containerContent[slot])
          ? containerContent[slot]
          : [];
        const clampedIdx = Math.max(0, Math.min(insertIndex, existingList.length));
        const nextList = [...existingList];
        nextList.splice(clampedIdx, 0, nestedBlock);
        updatedTopLevelId = targetContainerId;
        updatedTargetContent = {
          ...containerContent,
          [slot]: nextList,
        };
      } else {
        return;
      }
    } else {
      if (slot !== 'children') return;
      for (const b of currentBlocks) {
        if (b.type === 'toggle') {
          const parsed = parseRawBlockContent(b);
          const children: NestedBlock[] = Array.isArray(parsed.children) ? parsed.children : [];
          const res = insertIntoNestedToggleById(children, targetContainerId, nestedBlock, insertIndex);
          if (res.inserted) {
            updatedTopLevelId = b.id;
            updatedTargetContent = { ...parsed, children: res.next };
            break;
          }
        } else if (b.type === 'columns') {
          const parsed = parseRawBlockContent(b);
          const left: NestedBlock[] = Array.isArray(parsed.left) ? parsed.left : [];
          const right: NestedBlock[] = Array.isArray(parsed.right) ? parsed.right : [];
          const leftRes = insertIntoNestedToggleById(left, targetContainerId, nestedBlock, insertIndex);
          if (leftRes.inserted) {
            updatedTopLevelId = b.id;
            updatedTargetContent = { ...parsed, left: leftRes.next };
            break;
          }
          const rightRes = insertIntoNestedToggleById(right, targetContainerId, nestedBlock, insertIndex);
          if (rightRes.inserted) {
            updatedTopLevelId = b.id;
            updatedTargetContent = { ...parsed, right: rightRes.next };
            break;
          }
        }
      }
    }

    if (!updatedTopLevelId || !updatedTargetContent) return;

    clearBlockSaveTimer(sourceBlockId);
    clearBlockSaveTimer(updatedTopLevelId);
    const contentJson = JSON.stringify(updatedTargetContent);
    const nextBlocks = currentBlocks
      .filter(b => b.id !== sourceBlockId)
      .map(b =>
        b.id === updatedTopLevelId
          ? ({ ...b, content: updatedTargetContent, contentJson } as any)
          : b
      );

    blocksRef.current = nextBlocks;
    setBlocks(nextBlocks);
    onNoteUpdated({ ...noteRef.current, blocks: nextBlocks });

    setDraggedIndex(null);
    setDragOverIndex(null);
    setDragOverRightBlockId(null);
    clearActiveDrag();

    try {
      setIsSaving(true);
      await ApiClient.patchBlock(updatedTopLevelId, { contentJson });
      if (currentNoteIdRef.current !== opNoteId) return;
      await ApiClient.deleteBlock(sourceBlockId);
      if (currentNoteIdRef.current !== opNoteId) return;
      setLastSaved(new Date());
    } catch (err) {
      console.error('Failed to move block into nested container', err);
    } finally {
      if (currentNoteIdRef.current === opNoteId) {
        setIsSaving(false);
      }
    }
  };

  const isNestedDragEvent = (e: React.DragEvent): boolean =>
    Boolean(
      getActiveDrag()?.kind === 'nested' ||
      e.dataTransfer?.types?.includes?.('application/x-notebook-nested-source') ||
      e.dataTransfer?.getData?.('application/x-notebook-nested-source')
    );

  const resolveTopLevelSourceIndex = (e?: React.DragEvent): number | null => {
    if (draggedIndex !== null) return draggedIndex;
    const activeDrag = getActiveDrag();
    if (activeDrag?.kind === 'top-level') {
      const byId = blocksRef.current.findIndex(b => b.id === activeDrag.blockId);
      return byId !== -1 ? byId : activeDrag.index;
    }
    const blockId = e?.dataTransfer?.getData?.('application/x-notebook-block-id');
    if (blockId) {
      const idx = blocksRef.current.findIndex(b => b.id === blockId);
      if (idx !== -1) return idx;
    }
    return null;
  };

  // Drag and drop block reordering - initiated strictly via 6-dots handle
  const handleDragStart = (e: React.DragEvent, index: number) => {
    setActiveMenuBlockId(null);
    setMenuAnchorEl(null);
    setDraggedIndex(index);
    const block = blocksRef.current[index];
    if (block) {
      setActiveDrag({
        kind: 'top-level',
        blockId: block.id,
        blockType: block.type,
        index,
      });
    }
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      if (typeof e.dataTransfer.setData === 'function') {
        e.dataTransfer.setData('text/plain', String(index));
        if (block) {
          e.dataTransfer.setData('application/x-notebook-block-id', block.id);
        }
      }
    }
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    const activeDrag = getActiveDrag();
    const sourceIdx = resolveTopLevelSourceIndex(e);
    if (sourceIdx === null && !activeDrag && !isNestedDragEvent(e)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'move';
    }
    setDragOverRightBlockId(null);
    const rect = e.currentTarget.getBoundingClientRect();
    const insertIndex = computeInsertIndexFromPointer(e.clientY, rect, index, sourceIdx);
    if (isNoOpInsert(sourceIdx, insertIndex)) {
      setDragOverIndex(null);
      return;
    }
    setDragOverIndex(insertIndex);
  };

  const handleContainerDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    const sourceIdx = resolveTopLevelSourceIndex(e);
    const nested = sourceIdx === null && isNestedDragEvent(e);
    if (sourceIdx === null && !nested) return;
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'move';
    }
    setDragOverRightBlockId(null);
    const wrappers = Array.from(e.currentTarget.children).filter(
      (el) => el.getAttribute('data-testid') === 'block-wrapper'
    );
    const insertIndex = computeInsertIndexFromContainer(e.clientY, wrappers);
    if (isNoOpInsert(sourceIdx, insertIndex)) {
      setDragOverIndex(null);
      return;
    }
    setDragOverIndex(insertIndex);
  };

  const handleContainerDrop = (e: React.DragEvent<HTMLDivElement>) => {
    const sourceIdx = resolveTopLevelSourceIndex(e);
    const nested = sourceIdx === null && isNestedDragEvent(e);
    if (sourceIdx === null && !nested) return;
    e.preventDefault();
    e.stopPropagation();
    const wrappers = Array.from(e.currentTarget.children).filter(
      (el) => el.getAttribute('data-testid') === 'block-wrapper'
    );
    const insertIndex = computeInsertIndexFromContainer(e.clientY, wrappers);
    void handleDrop(e, insertIndex);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
    setDragOverRightBlockId(null);
    clearActiveDrag();
  };

  const handleContainerDragLeave = (e: React.DragEvent) => {
    if (!e.relatedTarget || !e.currentTarget.contains(e.relatedTarget as Node)) {
      setDragOverIndex(null);
    }
  };

  const clearOuterDragIndicators = () => {
    setDragOverIndex(null);
    setDragOverRightBlockId(null);
  };

  const canDropIntoRightZone = (e: React.DragEvent, targetBlockId: string): boolean => {
    const activeDrag = getActiveDrag();
    if (activeDrag?.kind === 'nested') {
      return true;
    }
    if (activeDrag?.kind === 'top-level') {
      return activeDrag.blockId !== targetBlockId && activeDrag.blockType !== 'columns';
    }
    if (draggedIndex !== null) {
      const draggedBlock = blocksRef.current[draggedIndex];
      return Boolean(
        draggedBlock && draggedBlock.id !== targetBlockId && draggedBlock.type !== 'columns'
      );
    }
    const types = e.dataTransfer?.types ? Array.from(e.dataTransfer.types) : [];
    if (
      types.includes('application/x-notebook-nested-source') ||
      Boolean(e.dataTransfer?.getData?.('application/x-notebook-nested-source'))
    ) {
      return true;
    }
    const sourceId = e.dataTransfer?.getData?.('application/x-notebook-block-id');
    if (sourceId && sourceId !== targetBlockId) {
      const sourceBlock = blocksRef.current.find(b => b.id === sourceId);
      return Boolean(sourceBlock && sourceBlock.type !== 'columns');
    }
    return false;
  };

  const removeNestedBlockById = (
    items: NestedBlock[],
    targetId: string
  ): { next: NestedBlock[]; removed: boolean } => {
    let removed = false;
    const next: NestedBlock[] = [];
    for (const item of items) {
      if (item.id === targetId) {
        removed = true;
        continue;
      }
      if (item.type === 'toggle') {
        const toggleContent = (item.content || {}) as any;
        const children = Array.isArray(toggleContent.children) ? toggleContent.children : [];
        const sub = removeNestedBlockById(children, targetId);
        if (sub.removed) {
          removed = true;
          next.push({
            ...item,
            content: { ...toggleContent, children: sub.next },
          });
          continue;
        }
      }
      next.push(item);
    }
    return { next, removed };
  };

  const insertIntoNestedToggleById = (
    items: NestedBlock[],
    targetToggleId: string,
    newBlock: NestedBlock,
    insertIndex: number
  ): { next: NestedBlock[]; inserted: boolean } => {
    let inserted = false;
    const next = items.map(item => {
      if (item.type !== 'toggle') return item;
      const toggleContent = (item.content || {}) as any;
      const children: NestedBlock[] = Array.isArray(toggleContent.children)
        ? toggleContent.children
        : [];
      if (item.id === targetToggleId) {
        inserted = true;
        const clampedIdx = Math.max(0, Math.min(insertIndex, children.length));
        const nextChildren = [...children];
        nextChildren.splice(clampedIdx, 0, newBlock);
        return {
          ...item,
          content: { ...toggleContent, isOpen: true, children: nextChildren },
        };
      }
      const sub = insertIntoNestedToggleById(children, targetToggleId, newBlock, insertIndex);
      if (sub.inserted) {
        inserted = true;
        return {
          ...item,
          content: { ...toggleContent, children: sub.next },
        };
      }
      return item;
    });
    return { next, inserted };
  };

  interface UnwrappedGroup {
    tempIds: string[];
    items: NestedBlock[];
    insertPosition: number;
  }

  const createUnwrappedOptimisticBlocks = (
    items: NestedBlock[],
    startPos: number,
    seed: string
  ): BlockDto[] =>
    items.map((item, offset) => ({
      id: `temp-unwrap-${seed}-${offset}`,
      noteId: noteRef.current.id,
      type: item.type,
      content: item.content,
      contentJson: JSON.stringify(item.content),
      position: startPos + offset,
      createdAt: '',
      updatedAt: '',
    } as any));

  const persistUnwrappedAndDeletedColumns = async (
    opNoteId: string,
    patchedContainers: { id: string; contentJson: string }[],
    deletedColumnIds: string[],
    unwrappedGroups: UnwrappedGroup[]
  ): Promise<boolean> => {
    for (const container of patchedContainers) {
      await ApiClient.patchBlock(container.id, { contentJson: container.contentJson });
      if (currentNoteIdRef.current !== opNoteId) return false;
    }
    for (const colId of deletedColumnIds) {
      await ApiClient.deleteBlock(colId);
      if (currentNoteIdRef.current !== opNoteId) return false;
    }
    for (const group of unwrappedGroups) {
      const createdEntries: { created: any; fallbackContent: any; fallbackContentJson: string }[] = [];
      for (let i = 0; i < group.items.length; i++) {
        const item = group.items[i];
        const itemJson = JSON.stringify(item.content);
        const created = await ApiClient.addBlock(
          opNoteId,
          item.type,
          itemJson,
          group.insertPosition + i
        );
        if (currentNoteIdRef.current !== opNoteId) return false;
        createdEntries.push({
          created,
          fallbackContent: item.content,
          fallbackContentJson: itemJson,
        });
      }
      const replaceTemps = (list: BlockDto[]) => {
        const firstTempIdx = list.findIndex(b => group.tempIds.includes(b.id));
        if (firstTempIdx === -1) return list;
        const merged = createdEntries.map((entry, offset) => {
          const liveBlock = list.find(b => b.id === group.tempIds[offset]);
          return mergeCreatedBlockWithLive(
            entry.created,
            liveBlock,
            entry.fallbackContent,
            entry.fallbackContentJson,
            opNoteId
          );
        });
        const withoutTemps = list.filter(b => !group.tempIds.includes(b.id));
        withoutTemps.splice(firstTempIdx, 0, ...merged);
        return withoutTemps;
      };
      const nextList = replaceTemps(blocksRef.current);
      blocksRef.current = nextList;
      setBlocks(nextList);
    }
    return true;
  };

  const removeNestedFromTopLevelContainers = (
    currentBlocks: BlockDto[],
    sourceId: string,
    targetIndexForMapping = 0
  ) => {
    const patchedContainers: { id: string; contentJson: string }[] = [];
    const deletedColumnIds: string[] = [];
    const unwrappedGroups: UnwrappedGroup[] = [];
    const nextBlocks: BlockDto[] = [];
    let indexDelta = 0;
    const now = Date.now();

    for (let idx = 0; idx < currentBlocks.length; idx++) {
      const b = currentBlocks[idx];
      if (b.type === 'toggle') {
        const parsed = parseRawBlockContent(b);
        const children = Array.isArray(parsed.children) ? parsed.children : [];
        const res = removeNestedBlockById(children, sourceId);
        if (res.removed) {
          const nextContent = { ...parsed, children: res.next };
          const contentJson = JSON.stringify(nextContent);
          clearBlockSaveTimer(b.id);
          patchedContainers.push({ id: b.id, contentJson });
          nextBlocks.push({ ...b, content: nextContent, contentJson } as any);
          continue;
        }
      } else if (b.type === 'columns') {
        const parsed = parseRawBlockContent(b);
        const left: NestedBlock[] = Array.isArray(parsed.left) ? parsed.left : [];
        const right: NestedBlock[] = Array.isArray(parsed.right) ? parsed.right : [];
        const leftRes = removeNestedBlockById(left, sourceId);
        const rightRes = removeNestedBlockById(right, sourceId);
        if (leftRes.removed || rightRes.removed) {
          clearBlockSaveTimer(b.id);
          const nextLeft = leftRes.next;
          const nextRight = rightRes.next;
          const leftBecameEmpty = left.length > 0 && nextLeft.length === 0;
          const rightBecameEmpty = right.length > 0 && nextRight.length === 0;

          if (nextLeft.length === 0 && nextRight.length === 0) {
            deletedColumnIds.push(b.id);
            if (idx < targetIndexForMapping) indexDelta -= 1;
            continue;
          }
          if ((leftBecameEmpty && nextRight.length > 0) || (rightBecameEmpty && nextLeft.length > 0)) {
            const remaining = leftBecameEmpty ? nextRight : nextLeft;
            const insertPos = nextBlocks.length;
            const optimistic = createUnwrappedOptimisticBlocks(remaining, insertPos, `${now}-${idx}`);
            unwrappedGroups.push({
              tempIds: optimistic.map(o => o.id),
              items: remaining,
              insertPosition: insertPos,
            });
            deletedColumnIds.push(b.id);
            nextBlocks.push(...optimistic);
            if (idx < targetIndexForMapping) indexDelta += remaining.length - 1;
            continue;
          }

          const nextContent = { ...parsed, left: nextLeft, right: nextRight };
          const contentJson = JSON.stringify(nextContent);
          patchedContainers.push({ id: b.id, contentJson });
          nextBlocks.push({ ...b, content: nextContent, contentJson } as any);
          continue;
        }
      }
      nextBlocks.push(b);
    }

    return { nextBlocks, patchedContainers, deletedColumnIds, unwrappedGroups, indexDelta };
  };

  const handleMoveNestedBlockIntoNested = async (
    source: NestedBlock,
    targetContainerId: string,
    slot: 'children' | 'left' | 'right',
    insertIndex: number
  ) => {
    if (!source || !source.id || !source.type || !targetContainerId) return;
    if (source.id === targetContainerId) return;
    if (source.type === 'toggle') {
      const sourceChildren = Array.isArray((source.content as any)?.children)
        ? (source.content as any).children
        : [];
      if (containsNestedBlockId(sourceChildren, targetContainerId)) return;
    }

    const currentBlocks = blocksRef.current;
    const targetExists = currentBlocks.some(b => {
      if (b.id === targetContainerId) return true;
      const parsed = parseRawBlockContent(b);
      if (b.type === 'toggle') {
        return containsNestedBlockId(Array.isArray(parsed.children) ? parsed.children : [], targetContainerId);
      }
      if (b.type === 'columns') {
        const left = Array.isArray(parsed.left) ? parsed.left : [];
        const right = Array.isArray(parsed.right) ? parsed.right : [];
        return containsNestedBlockId(left, targetContainerId) || containsNestedBlockId(right, targetContainerId);
      }
      return false;
    });
    if (!targetExists) return;

    const patchedContainers: { id: string; contentJson: string }[] = [];
    const deletedColumnIds: string[] = [];
    const unwrappedGroups: UnwrappedGroup[] = [];
    const updatedBlocks: BlockDto[] = [];
    let didMutate = false;
    const now = Date.now();

    for (let idx = 0; idx < currentBlocks.length; idx++) {
      const b = currentBlocks[idx];
      let parsed = parseRawBlockContent(b);
      let changed = false;

      if (b.type === 'toggle') {
        const children: NestedBlock[] = Array.isArray(parsed.children) ? parsed.children : [];
        const res = removeNestedBlockById(children, source.id);
        let nextChildren = res.next;
        if (res.removed) changed = true;

        if (b.id === targetContainerId && slot === 'children') {
          const clampedIdx = Math.max(0, Math.min(insertIndex, nextChildren.length));
          nextChildren = [...nextChildren];
          nextChildren.splice(clampedIdx, 0, source);
          parsed = { ...parsed, isOpen: true, children: nextChildren };
          changed = true;
        } else if (slot === 'children') {
          const ins = insertIntoNestedToggleById(nextChildren, targetContainerId, source, insertIndex);
          if (ins.inserted) {
            parsed = { ...parsed, children: ins.next };
            changed = true;
          } else if (res.removed) {
            parsed = { ...parsed, children: nextChildren };
          }
        } else if (res.removed) {
          parsed = { ...parsed, children: nextChildren };
        }
      } else if (b.type === 'columns') {
        const left: NestedBlock[] = Array.isArray(parsed.left) ? parsed.left : [];
        const right: NestedBlock[] = Array.isArray(parsed.right) ? parsed.right : [];
        const leftRes = removeNestedBlockById(left, source.id);
        const rightRes = removeNestedBlockById(right, source.id);
        let nextLeft = leftRes.next;
        let nextRight = rightRes.next;
        if (leftRes.removed || rightRes.removed) changed = true;

        if (b.id === targetContainerId && (slot === 'left' || slot === 'right')) {
          const targetList = slot === 'left' ? [...nextLeft] : [...nextRight];
          const clampedIdx = Math.max(0, Math.min(insertIndex, targetList.length));
          targetList.splice(clampedIdx, 0, source);
          if (slot === 'left') {
            nextLeft = targetList;
          } else {
            nextRight = targetList;
          }
          parsed = { ...parsed, left: nextLeft, right: nextRight };
          changed = true;
        } else if (slot === 'children') {
          const leftIns = insertIntoNestedToggleById(nextLeft, targetContainerId, source, insertIndex);
          const rightIns = !leftIns.inserted
            ? insertIntoNestedToggleById(nextRight, targetContainerId, source, insertIndex)
            : { next: nextRight, inserted: false };
          if (leftIns.inserted || rightIns.inserted) {
            nextLeft = leftIns.next;
            nextRight = rightIns.next;
            parsed = { ...parsed, left: nextLeft, right: nextRight };
            changed = true;
          } else if (leftRes.removed || rightRes.removed) {
            parsed = { ...parsed, left: nextLeft, right: nextRight };
          }
        } else if (leftRes.removed || rightRes.removed) {
          parsed = { ...parsed, left: nextLeft, right: nextRight };
        }

        if (changed && (leftRes.removed || rightRes.removed)) {
          const leftBecameEmpty = left.length > 0 && nextLeft.length === 0;
          const rightBecameEmpty = right.length > 0 && nextRight.length === 0;

          if (nextLeft.length === 0 && nextRight.length === 0) {
            clearBlockSaveTimer(b.id);
            deletedColumnIds.push(b.id);
            didMutate = true;
            continue;
          }
          if ((leftBecameEmpty && nextRight.length > 0) || (rightBecameEmpty && nextLeft.length > 0)) {
            clearBlockSaveTimer(b.id);
            const remaining = leftBecameEmpty ? nextRight : nextLeft;
            const insertPos = updatedBlocks.length;
            const optimistic = createUnwrappedOptimisticBlocks(remaining, insertPos, `${now}-${idx}`);
            unwrappedGroups.push({
              tempIds: optimistic.map(o => o.id),
              items: remaining,
              insertPosition: insertPos,
            });
            deletedColumnIds.push(b.id);
            updatedBlocks.push(...optimistic);
            didMutate = true;
            continue;
          }
        }
      }

      if (changed) {
        didMutate = true;
        const contentJson = JSON.stringify(parsed);
        clearBlockSaveTimer(b.id);
        patchedContainers.push({ id: b.id, contentJson });
        updatedBlocks.push({ ...b, content: parsed, contentJson } as any);
      } else {
        updatedBlocks.push(b);
      }
    }

    if (!didMutate) return;

    const opNoteId = currentNoteIdRef.current;
    setDragOverIndex(null);
    setDragOverRightBlockId(null);
    clearActiveDrag();
    blocksRef.current = updatedBlocks;
    setBlocks(updatedBlocks);
    onNoteUpdated({ ...noteRef.current, blocks: updatedBlocks });

    try {
      setIsSaving(true);
      const completed = await persistUnwrappedAndDeletedColumns(
        opNoteId,
        patchedContainers,
        deletedColumnIds,
        unwrappedGroups
      );
      if (!completed || currentNoteIdRef.current !== opNoteId) return;
      if (deletedColumnIds.length > 0 || unwrappedGroups.length > 0) {
        onNoteUpdated({ ...noteRef.current, blocks: blocksRef.current });
        await ApiClient.reorderBlocks(opNoteId, blocksRef.current.map(b => b.id));
        if (currentNoteIdRef.current !== opNoteId) return;
      }
      setLastSaved(new Date());
    } catch (err) {
      console.error('Failed to move nested block between containers', err);
    } finally {
      if (currentNoteIdRef.current === opNoteId) {
        setIsSaving(false);
      }
    }
  };

  const handleSplitNestedIntoColumns = async (targetBlockId: string, nestedSource: NestedBlock) => {
    if (!targetBlockId || !nestedSource?.id || !nestedSource?.type) return;
    const opNoteId = currentNoteIdRef.current;
    const initialTarget = blocksRef.current.find(b => b.id === targetBlockId);
    if (!initialTarget || initialTarget.type === 'columns') return;

    const {
      nextBlocks: afterRemoval,
      patchedContainers,
      deletedColumnIds,
      unwrappedGroups,
    } = removeNestedFromTopLevelContainers(blocksRef.current, nestedSource.id);

    const targetIndex = afterRemoval.findIndex(b => b.id === targetBlockId);
    if (targetIndex === -1) return;
    const targetBlock = afterRemoval[targetIndex];
    if (targetBlock.type === 'columns') return;

    clearBlockSaveTimer(targetBlockId);

    const leftNested: NestedBlock = {
      id: targetBlock.id,
      type: targetBlock.type as NestedBlockType,
      content: parseRawBlockContent(targetBlock),
    };
    const columnsContent: ColumnsBlockContent = {
      leftRatio: 0.5,
      left: [leftNested],
      right: [nestedSource],
    };
    const contentJson = JSON.stringify(columnsContent);
    const tempId = `temp-col-nested-${Date.now()}`;
    const optimisticColBlock: any = {
      ...targetBlock,
      id: tempId,
      type: 'columns',
      content: columnsContent,
      contentJson,
    };

    const nextBlocks = afterRemoval.map(b => (b.id === targetBlockId ? optimisticColBlock : b));
    blocksRef.current = nextBlocks;
    setBlocks(nextBlocks);
    onNoteUpdated({ ...noteRef.current, blocks: nextBlocks });

    try {
      setIsSaving(true);
      const completed = await persistUnwrappedAndDeletedColumns(
        opNoteId,
        patchedContainers,
        deletedColumnIds,
        unwrappedGroups
      );
      if (!completed || currentNoteIdRef.current !== opNoteId) return;
      await ApiClient.deleteBlock(targetBlockId);
      if (currentNoteIdRef.current !== opNoteId) return;
      const created = await ApiClient.addBlock(
        opNoteId,
        'columns',
        contentJson,
        targetIndex
      );
      if (currentNoteIdRef.current !== opNoteId) return;
      const finalBlocks = blocksRef.current.map(b =>
        b.id === tempId
          ? mergeCreatedBlockWithLive(created, b, columnsContent, contentJson, opNoteId)
          : b
      );
      blocksRef.current = finalBlocks;
      setBlocks(finalBlocks);
      onNoteUpdated({ ...noteRef.current, blocks: finalBlocks });
      await ApiClient.reorderBlocks(opNoteId, finalBlocks.map(b => b.id));
      if (currentNoteIdRef.current !== opNoteId) return;
      setLastSaved(new Date());
    } catch (err) {
      console.error('Failed to split nested block into columns', err);
    } finally {
      if (currentNoteIdRef.current === opNoteId) {
        setIsSaving(false);
      }
    }
  };

  const handleDrop = async (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    const opNoteId = currentNoteIdRef.current;
    const activeDrag = getActiveDrag();
    const sourceIndex = resolveTopLevelSourceIndex(e);
    setDragOverIndex(null);
    setDraggedIndex(null);
    setDragOverRightBlockId(null);
    clearActiveDrag();

    let nestedSource: NestedBlock | null = null;
    const nestedSourceRaw = e.dataTransfer?.getData?.('application/x-notebook-nested-source');
    if (nestedSourceRaw) {
      try {
        const parsed = JSON.parse(nestedSourceRaw) as NestedBlock;
        if (parsed && parsed.id && parsed.type) {
          nestedSource = parsed;
        }
      } catch {
        nestedSource = null;
      }
    }
    if (!nestedSource && activeDrag?.kind === 'nested') {
      nestedSource = activeDrag.block;
    }

    if (nestedSource) {
      const {
        nextBlocks: updatedBlocks,
        patchedContainers,
        deletedColumnIds,
        unwrappedGroups,
        indexDelta,
      } = removeNestedFromTopLevelContainers(blocksRef.current, nestedSource.id, targetIndex);

      const contentObj = nestedSource.content ?? {};
      const contentJson = JSON.stringify(contentObj);
      const tempId = `temp-nested-${Date.now()}`;
      const insertIdx = Math.max(0, Math.min(targetIndex + indexDelta, updatedBlocks.length));
      const optimisticBlock: any = {
        id: tempId,
        noteId: opNoteId,
        type: nestedSource.type,
        content: contentObj,
        contentJson,
        position: insertIdx,
        createdAt: '',
        updatedAt: '',
      };
      const nextBlocks = [...updatedBlocks];
      nextBlocks.splice(insertIdx, 0, optimisticBlock);
      blocksRef.current = nextBlocks;
      setBlocks(nextBlocks);
      onNoteUpdated({ ...noteRef.current, blocks: nextBlocks });

      try {
        setIsSaving(true);
        const completed = await persistUnwrappedAndDeletedColumns(
          opNoteId,
          patchedContainers,
          deletedColumnIds,
          unwrappedGroups
        );
        if (!completed || currentNoteIdRef.current !== opNoteId) return;
        const created = await ApiClient.addBlock(
          opNoteId,
          nestedSource.type,
          contentJson,
          insertIdx
        );
        if (currentNoteIdRef.current !== opNoteId) return;
        const finalBlocks = blocksRef.current.map(b =>
          b.id === tempId
            ? mergeCreatedBlockWithLive(created, b, contentObj, contentJson, opNoteId)
            : b
        );
        blocksRef.current = finalBlocks;
        setBlocks(finalBlocks);
        onNoteUpdated({ ...noteRef.current, blocks: finalBlocks });
        await ApiClient.reorderBlocks(opNoteId, finalBlocks.map(b => b.id));
        if (currentNoteIdRef.current !== opNoteId) return;
        setLastSaved(new Date());
      } catch (err) {
        console.error('Failed to move nested block to top-level', err);
      } finally {
        if (currentNoteIdRef.current === opNoteId) {
          setIsSaving(false);
        }
      }
      return;
    }

    if (sourceIndex === null || isNoOpInsert(sourceIndex, targetIndex)) {
      return;
    }

    const insertIndex = computeDropTargetIndex(sourceIndex, targetIndex);
    if (insertIndex === sourceIndex) return;

    const newBlocks = [...blocksRef.current];
    const [moved] = newBlocks.splice(sourceIndex, 1);
    newBlocks.splice(insertIndex, 0, moved);

    blocksRef.current = newBlocks;
    setBlocks(newBlocks);
    onNoteUpdated({ ...noteRef.current, blocks: newBlocks });

    try {
      await ApiClient.reorderBlocks(opNoteId, newBlocks.map(b => b.id));
      if (currentNoteIdRef.current !== opNoteId) return;
      setLastSaved(new Date());
    } catch (err) {
      console.error('Failed to reorder blocks', err);
    }
  };

  // Slash command handler
  const handleSlashCommand = (blockId: string, option: SlashCommandOption) => {
    if (option.type === 'text') {
      handleBlockChange(blockId, { text: '', level: option.level || 'paragraph' });
      return;
    }
    // For checklist, table, image: convert block or add new block
    handleDeleteBlock(blockId);
    handleAddBlock(option.type);
  };

  // Canvas click to add block anywhere (Notion style)
  const handleCanvasClick = (e: React.MouseEvent) => {
    if (e.target !== e.currentTarget && (e.target as HTMLElement).closest('button, input, textarea, [contenteditable="true"], a, table, th, td')) {
      return;
    }
    if (blocks.length === 0) {
      handleAddBlock('text');
      return;
    }
    const last = blocks[blocks.length - 1];
    let lastContent = (last as any).content ?? {};
    if (typeof lastContent === 'string') {
      try { lastContent = JSON.parse(lastContent); } catch { lastContent = {}; }
    }
    if (last.type === 'text' && !lastContent.text) {
      return; // Already an empty text block waiting
    }
    handleAddBlock('text');
  };

  const handleCanvasPaste = (e: React.ClipboardEvent) => {
    if (e.defaultPrevented) {
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest && (target.closest('table') || target.closest('[data-nested-block-id]'))) {
      return;
    }

    const editable = target?.closest?.('textarea, [contenteditable="true"]') as HTMLElement | null;
    const editableText = editable
      ? editable instanceof HTMLTextAreaElement
        ? editable.value
        : readPlainEditableText(editable)
      : '';
    if (editable && editableText.trim().length > 0) {
      return;
    }
    if (target?.closest && target.closest('input')) {
      return;
    }

    const textPlain = e.clipboardData?.getData?.('text/plain') || '';
    const textHtml = e.clipboardData?.getData?.('text/html') || '';
    const tableData = parseClipboardTableData(textPlain, textHtml);

    if (tableData && tableData.isTable) {
      e.preventDefault();
      if (editable) {
        const blockWrapper = editable.closest('[data-block-id]');
        const emptyBlockId = blockWrapper?.getAttribute('data-block-id');
        if (emptyBlockId) {
          handleDeleteBlock(emptyBlockId);
        }
      }
      handleAddBlock('table', {
        columns: tableData.columns,
        rows: tableData.rows
      });
    }
  };

  const { isDark, getNoteCardColor } = useTheme();
  const modalBg = getNoteCardColor(note.color, isDark);
  const noteSpace = spacesList.find(s => s.id === note.spaceId);

  const dialogContent = (
    <>
      {/* Modal / Page Header */}
      <div className="flex items-center justify-between p-4 sm:px-8 border-b border-stone-200/40 dark:border-stone-800/60 transition-colors shrink-0">
        <div className="flex items-center flex-1 min-w-0 mr-2">
          {/* Button to toggle master sidebar */}
          {onToggleMasterSidebar && (
            <button
              type="button"
              onClick={onToggleMasterSidebar}
              title={isMasterSidebarOpen ? "Collapse sidebar (Ctrl+\\)" : "Expand sidebar (Ctrl+\\)"}
              aria-label={isMasterSidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
              className={`p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 transition mr-2 shrink-0 ${
                isMasterSidebarOpen ? 'text-amber-600 dark:text-amber-400' : 'text-stone-500 dark:text-stone-400'
              }`}
            >
              <PanelLeft className="w-4 h-4" />
            </button>
          )}

          {/* Notion-style Breadcrumb in embedded mode */}
          {isEmbedded && (
            <div className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400 mr-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="hover:text-stone-900 dark:hover:text-stone-100 font-medium transition cursor-pointer"
              >
                Notes
              </button>
              <span>/</span>
              {noteSpace && (
                <>
                  <span className="truncate max-w-[100px]">{noteSpace.name}</span>
                  <span>/</span>
                </>
              )}
            </div>
          )}

          <input
            type="text"
            value={note.title}
            placeholder="Title"
            aria-label="Note title"
            onChange={(e) => handleTitleChange(e.target.value)}
            className="text-xl sm:text-2xl font-bold bg-transparent border-none focus:outline-none w-full text-stone-900 dark:text-stone-100 placeholder-stone-400 dark:placeholder-stone-500"
          />
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 ml-2">
          <button
            type="button"
            data-testid="formatting-bar-toggle"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setIsFormattingBarOpen((prev) => !prev)}
            title="Text formatting"
            aria-label="Text formatting"
            aria-expanded={isFormattingBarOpen}
            className={`p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 transition ${
              isFormattingBarOpen
                ? 'bg-black/5 dark:bg-white/10 text-stone-900 dark:text-stone-100'
                : 'text-stone-500 dark:text-stone-400'
            }`}
          >
            <ALargeSmall className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handlePinToggle}
            title={note.isPinned ? 'Unpin' : 'Pin note'}
            aria-label={note.isPinned ? 'Unpin' : 'Pin note'}
            className={`p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 transition ${note.isPinned ? 'text-stone-900 dark:text-stone-100' : 'text-stone-400 dark:text-stone-500'}`}
          >
            <Pin className={`w-4 h-4 ${note.isPinned ? 'fill-stone-900 dark:fill-stone-100' : ''}`} />
          </button>

          {/* Color Palette */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowColorPicker(!showColorPicker)}
              title="Color palette"
              aria-label="Change color"
              className="p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 text-stone-500 dark:text-stone-400 transition"
            >
              <Palette className="w-4 h-4" />
            </button>
            {showColorPicker && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowColorPicker(false)} />
                <div className="absolute top-12 right-0 z-50">
                  <ColorPicker
                    currentColor={note.color}
                    onSelectColor={(hex) => {
                      handleColorChange(hex);
                      setShowColorPicker(false);
                    }}
                  />
                </div>
              </>
            )}
          </div>

          {/* Three-Dot Actions Menu */}
          <NoteActionsMenu
            note={note}
            spaces={spacesList}
            onArchiveToggle={handleArchiveCurrentNote}
            onDelete={handleDeleteCurrentNote}
            onMoveToSpace={handleMoveToSpace}
            isFullWidth={isFullWidth}
            onToggleFullWidth={handleToggleFullWidth}
          />

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={handleToggleFullscreen}
            title={isFullscreen ? 'Exit full screen' : 'Full screen'}
            aria-label={isFullscreen ? 'Exit full screen' : 'Full screen'}
            className="p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 transition"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {/* Close */}
          <button
            type="button"
            onClick={onClose}
            title="Close"
            aria-label="Close"
            className="p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Collapsible Header Formatting Bar */}
      <FormattingBar
        isOpen={isFormattingBarOpen}
        activeState={formatting.activeState}
        onApplyStyle={formatting.applyStyle}
        onApplyBgColor={formatting.applyBgColor}
        onClearFormatting={formatting.clearFormatting}
        className="sm:px-8 shrink-0"
      />

      {/* Layout Body: Content Area */}
      <div className="flex-1 flex overflow-hidden min-h-0 w-full h-full">
        {/* Scrollable Block List: spans full available width so scrollbar is at the edge */}
        <div
          data-testid="modal-editor-content-area"
          onPaste={handleCanvasPaste}
          className="flex-1 min-w-0 w-full h-full overflow-y-auto custom-scrollbar flex flex-col"
        >
          <div
            data-testid="note-content-column"
            className={`flex-1 flex flex-col w-full pt-6 pb-4 transition-all duration-300 ease-in-out ${
              isFullWidth
                ? 'w-full max-w-full px-8 sm:px-12 md:px-16'
                : 'max-w-4xl mx-auto px-6 sm:px-8'
            }`}
          >
            {loading ? (
              <div className="py-12 text-center text-xs text-stone-400 dark:text-stone-500">Loading blocks...</div>
            ) : (
              <div
                className="space-y-1.5"
                onDragOver={handleContainerDragOver}
                onDrop={handleContainerDrop}
                onDragLeave={handleContainerDragLeave}
              >
                {blocks.map((block, idx) => {
                  let rawContent: any = (block as any).contentJson ?? block.content;
                  let parsedContent: any = rawContent;
                  if (typeof rawContent === 'string') {
                    try {
                      parsedContent = JSON.parse(rawContent);
                    } catch {
                      parsedContent = {};
                    }
                  }
                  if (!parsedContent || typeof parsedContent !== 'object') {
                    parsedContent = {};
                  }

                  if (block.type === 'text') {
                    parsedContent = buildTextBlockContent(
                      parsedContent.text,
                      parsedContent.level,
                      parsedContent.runs,
                    );
                  } else if (block.type === 'checklist') {
                    parsedContent = { items: Array.isArray(parsedContent.items) ? parsedContent.items : [{ id: '1', text: '', checked: false }] };
                  } else if (block.type === 'table') {
                    parsedContent = {
                      ...parsedContent,
                      columns: Array.isArray(parsedContent.columns) && parsedContent.columns.length ? parsedContent.columns : ['', ''],
                      rows: Array.isArray(parsedContent.rows) ? parsedContent.rows : [['', '']]
                    };
                  } else if (block.type === 'image') {
                    parsedContent = { url: parsedContent.url || '', caption: parsedContent.caption || '' };
                  } else if (block.type === 'toggle') {
                    parsedContent = {
                      title: parsedContent.title || '',
                      isOpen: parsedContent.isOpen ?? false,
                      children: Array.isArray(parsedContent.children) ? parsedContent.children : []
                    };
                  } else if (block.type === 'columns') {
                    parsedContent = {
                      leftRatio: typeof parsedContent.leftRatio === 'number' ? parsedContent.leftRatio : 0.5,
                      left: Array.isArray(parsedContent.left) ? parsedContent.left : [],
                      right: Array.isArray(parsedContent.right) ? parsedContent.right : []
                    };
                  }

                  const isMenuOpen = activeMenuBlockId === block.id;

                  return (
                    <div
                      key={block.id}
                      data-testid="block-wrapper"
                      data-block-id={block.id}
                      onDragOver={(e) => handleDragOver(e, idx)}
                      onDrop={(e) => {
                        const activeDrag = getActiveDrag();
                        const sourceIdx = resolveTopLevelSourceIndex(e);
                        if (sourceIdx === null && !activeDrag && !isNestedDragEvent(e)) return;
                        e.stopPropagation();
                        const rect = e.currentTarget.getBoundingClientRect();
                        const insertIndex = computeInsertIndexFromPointer(e.clientY, rect, idx, sourceIdx);
                        void handleDrop(e, insertIndex);
                      }}
                      className={`group relative flex items-start gap-1 py-0.5 px-1 rounded-xl transition-all ${
                        draggedIndex === idx ? 'opacity-40 ring-1 ring-inset ring-stone-300 dark:ring-stone-700' : ''
                      }`}
                    >
                      {dragOverIndex === idx && (
                        <DropIndicatorLine testId="drag-indicator-line" position="top" className="mx-2" />
                      )}
                      {idx === blocks.length - 1 && dragOverIndex === blocks.length && (
                        <DropIndicatorLine testId="drag-indicator-line" position="bottom" className="mx-2" />
                      )}
                        {/* Notion Style Grip Handle & Menu (delete inside menu) */}
                        <div className="relative pt-1 flex items-center">
                          <div
                            role="button"
                            tabIndex={0}
                            draggable={true}
                            data-drag-handle="true"
                            onDragStart={(e) => handleDragStart(e, idx)}
                            onDragEnd={handleDragEnd}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                if (isMenuOpen) {
                                  setActiveMenuBlockId(null);
                                  setMenuAnchorEl(null);
                                } else {
                                  setMenuAnchorEl(e.currentTarget);
                                  setActiveMenuBlockId(block.id);
                                }
                              }
                            }}
                            onClick={(e) => {
                              if (isMenuOpen) {
                                setActiveMenuBlockId(null);
                                setMenuAnchorEl(null);
                              } else {
                                setMenuAnchorEl(e.currentTarget);
                                setActiveMenuBlockId(block.id);
                              }
                            }}
                            className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-md text-stone-400 hover:text-stone-700 dark:text-stone-500 dark:hover:text-stone-200 cursor-grab active:cursor-grabbing hover:bg-stone-200/50 dark:hover:bg-stone-800 transition select-none"
                            title="Drag to move or click for options"
                            aria-label="Drag to move or click for options"
                          >
                            <GripVertical className="w-3.5 h-3.5 pointer-events-none" />
                          </div>

                          {/* Block Options Popover */}
                          {isMenuOpen && (
                            <BlockActionsMenu
                              allowToggle={block.type !== 'columns'}
                              anchorEl={menuAnchorEl}
                              onTurnInto={(targetType, targetLevel) =>
                                handleConvertBlock(block.id, targetType, targetLevel)
                              }
                              onDuplicate={() => handleDuplicateBlock(block.id)}
                              onCopyContent={() => handleCopyBlockContent(block)}
                              onMoveUp={() => handleMoveBlock(idx, 'up')}
                              onMoveDown={() => handleMoveBlock(idx, 'down')}
                              disableMoveUp={idx === 0}
                              disableMoveDown={idx === blocks.length - 1}
                              onDelete={() => handleDeleteBlock(block.id)}
                              onClose={() => {
                                setActiveMenuBlockId(null);
                                setMenuAnchorEl(null);
                              }}
                            />
                          )}
                        </div>

                      {/* Block Component */}
                      <div className="flex-1 min-w-0">
                        {block.type === 'text' && (
                          <TextBlock
                            content={parsedContent}
                            onChange={(updated) => handleBlockChange(block.id, updated)}
                            onSlashCommand={(opt) => handleSlashCommand(block.id, opt)}
                            notes={allNotes}
                            onOpenNote={handleOpenNote}
                          />
                        )}
                        {block.type === 'checklist' && (
                          <ChecklistBlock
                            content={parsedContent}
                            onChange={(updated) => handleBlockChange(block.id, updated)}
                          />
                        )}
                        {block.type === 'table' && (
                          <TableBlock
                            content={parsedContent}
                            onChange={(updated) => handleBlockChange(block.id, updated)}
                          />
                        )}
                        {block.type === 'image' && (
                          <ImageBlock
                            content={parsedContent}
                            onChange={(updated) => handleBlockChange(block.id, updated)}
                            onDelete={() => handleDeleteBlock(block.id)}
                          />
                        )}
                        {block.type === 'toggle' && (
                          <ToggleBlock
                            content={parsedContent}
                            onChange={(updated) => handleBlockChange(block.id, updated)}
                            noteId={note.id}
                            blockId={block.id}
                            depth={0}
                            onOpenNote={handleOpenNote}
                            notes={allNotes}
                            onDropExternalBlock={(sourceBlockId, insertIndex, targetToggleId) =>
                              handleMoveTopLevelBlockIntoNested(sourceBlockId, targetToggleId ?? block.id, 'children', insertIndex)
                            }
                            onDropNestedExternalBlock={(source, insertIndex, targetToggleId) =>
                              handleMoveNestedBlockIntoNested(source, targetToggleId ?? block.id, 'children', insertIndex)
                            }
                            onClearOuterDragIndicators={clearOuterDragIndicators}
                          />
                        )}
                        {block.type === 'columns' && (
                          <ColumnsBlock
                            content={parsedContent}
                            onChange={(updated) => handleBlockChange(block.id, updated)}
                            onUnwrap={(remaining) => handleUnwrapColumns(block.id, remaining)}
                            noteId={note.id}
                            onOpenNote={handleOpenNote}
                            notes={allNotes}
                            onDropExternalBlock={(column, sourceBlockId, insertIndex, targetToggleId) =>
                              handleMoveTopLevelBlockIntoNested(
                                sourceBlockId,
                                targetToggleId ?? block.id,
                                targetToggleId ? 'children' : column,
                                insertIndex
                              )
                            }
                            onDropNestedExternalBlock={(column, source, insertIndex, targetToggleId) =>
                              handleMoveNestedBlockIntoNested(
                                source,
                                targetToggleId ?? block.id,
                                targetToggleId ? 'children' : column,
                                insertIndex
                              )
                            }
                            onClearOuterDragIndicators={clearOuterDragIndicators}
                          />
                        )}
                      </div>

                      {block.type !== 'columns' && (
                        <div
                          data-testid="block-right-drop-zone"
                          onDragOver={(e) => {
                            if (canDropIntoRightZone(e, block.id)) {
                              e.preventDefault();
                              e.stopPropagation();
                              if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
                              setDragOverIndex(null);
                              setDragOverRightBlockId(block.id);
                            }
                          }}
                          onDragLeave={() => {
                            if (dragOverRightBlockId === block.id) {
                              setDragOverRightBlockId(null);
                            }
                          }}
                          onDrop={(e) => {
                            if (!canDropIntoRightZone(e, block.id)) return;
                            e.preventDefault();
                            e.stopPropagation();
                            setDragOverRightBlockId(null);
                            const activeDrag = getActiveDrag();

                            let nestedSource: NestedBlock | null = null;
                            const nestedSourceRaw = e.dataTransfer?.getData?.('application/x-notebook-nested-source');
                            if (nestedSourceRaw) {
                              try {
                                const parsed = JSON.parse(nestedSourceRaw) as NestedBlock;
                                if (parsed && parsed.id && parsed.type) {
                                  nestedSource = parsed;
                                }
                              } catch {
                                nestedSource = null;
                              }
                            }
                            if (!nestedSource && activeDrag?.kind === 'nested') {
                              nestedSource = activeDrag.block;
                            }

                            const sourceId =
                              e.dataTransfer?.getData?.('application/x-notebook-block-id') ||
                              (activeDrag?.kind === 'top-level' ? activeDrag.blockId : '') ||
                              (draggedIndex !== null ? blocksRef.current[draggedIndex]?.id : '');

                            setDraggedIndex(null);
                            setDragOverIndex(null);
                            clearActiveDrag();

                            if (nestedSource) {
                              void handleSplitNestedIntoColumns(block.id, nestedSource);
                              return;
                            }
                            if (sourceId) {
                              void handleSplitIntoColumns(block.id, sourceId);
                            }
                          }}
                          className={`w-6 self-stretch shrink-0 rounded-r-lg transition-colors flex items-center justify-center ${
                            dragOverRightBlockId === block.id
                              ? 'bg-blue-500/15'
                              : 'bg-transparent'
                          }`}
                        >
                          {dragOverRightBlockId === block.id && (
                            <div className="w-1 h-full bg-blue-500 rounded-full shadow-[0_0_6px_rgba(59,130,246,0.45)] pointer-events-none" />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                {blocks.length > 0 && (
                  <div
                    data-testid="top-level-add-block-hover"
                    onClick={handleCanvasClick}
                    className="relative min-h-[28px] w-full cursor-text rounded transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
                  />
                )}
              </div>
          )}

          {/* Click anywhere below to add block (Notion style) */}
          <div
            data-testid="block-canvas-area"
            className="flex-1 min-h-[56px] cursor-text pb-4 pt-1"
            onClick={handleCanvasClick}
            onDragOver={(e) => {
              const sourceIdx = resolveTopLevelSourceIndex(e);
              const nested = sourceIdx === null && isNestedDragEvent(e);
              if (sourceIdx !== null || nested) {
                e.preventDefault();
                if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
                setDragOverRightBlockId(null);
                if (isNoOpInsert(sourceIdx, blocks.length)) {
                  setDragOverIndex(null);
                } else {
                  setDragOverIndex(blocks.length);
                }
              }
            }}
            onDragLeave={(e) => {
              if (!e.relatedTarget || !e.currentTarget.contains(e.relatedTarget as Node)) {
                if (dragOverIndex === blocks.length) {
                  setDragOverIndex(null);
                }
              }
            }}
            onDrop={(e) => {
              const sourceIdx = resolveTopLevelSourceIndex(e);
              const nested = sourceIdx === null && isNestedDragEvent(e);
              if (sourceIdx !== null || nested) {
                void handleDrop(e, blocks.length);
              }
            }}
          >
              {blocks.length === 0 && !loading && (
                <p className="text-stone-400 dark:text-stone-500 text-sm italic select-none">
                  Click here or type '/' for commands...
                </p>
              )}
            </div>

            {/* Backlinks panel with integrated bottom toolbar */}
            <BacklinksPanel
              noteId={note.id}
              onOpenNote={handleOpenNote}
              rightContent={
                <EditorToolbar
                  onAddBlock={handleAddBlock}
                  isSaving={isSaving}
                  lastSaved={lastSaved}
                />
              }
            />
            </div>
          </div>
        </div>
    </>
  );

  if (isFullscreen || isEmbedded) {
    return (
      <div
        data-testid="block-editor-modal-dialog"
        onClick={(e) => e.stopPropagation()}
        style={{ backgroundColor: modalBg }}
        className="absolute inset-0 z-30 w-full h-full rounded-none border-0 shadow-none flex flex-col overflow-hidden transition-all duration-200"
      >
        {dialogContent}
      </div>
    );
  }

  return (
    <div
      data-testid="modal-editor-backdrop"
      className="absolute inset-0 z-30 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-black/40 backdrop-blur-sm transition-all"
      onClick={onClose}
    >
      <div
        data-testid="block-editor-modal-dialog"
        onClick={(e) => e.stopPropagation()}
        style={{ backgroundColor: modalBg }}
        className="relative w-full max-w-4xl h-[90vh] rounded-2xl shadow-2xl border border-stone-200/80 dark:border-stone-800 flex flex-col overflow-hidden transition-all duration-200"
      >
        {dialogContent}
      </div>
    </div>
  );
};

/** Note editor modal / embedded canvas with collapsible formatting ribbon and block coordination. */
export const BlockEditorModal: React.FC<BlockEditorModalProps> = (props) => (
  <FormattingProvider>
    <BlockEditorModalInner {...props} />
  </FormattingProvider>
);
