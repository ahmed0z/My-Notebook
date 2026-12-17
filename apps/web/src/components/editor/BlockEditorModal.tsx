import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  NoteDto,
  BlockDto,
  BlockType,
  SpaceDto,
  NestedBlock,
  NestedBlockType,
  ColumnsBlockContent,
  StyleRun,
  HistoryCommitMode,
  NoteSnapshot,
  NoteSnapshotBlock,
  toNoteSnapshot,
  getTodayIsoDate,
  parseDailyNoteTitle,
  DueTaskItemDto,
} from '@notebook/shared';
import { ApiClient } from '../../api/client';
import { DesktopApi, DESKTOP_CLIENT_ID } from '../../api/desktop';
import { TextBlock } from './blocks/TextBlock';
import { ChecklistBlock } from './blocks/ChecklistBlock';
import { TableBlock } from './blocks/TableBlock';
import { TaskTableBlock } from './blocks/TaskTableBlock';
import { ImageBlock } from './blocks/ImageBlock';
import { ToggleBlock } from './blocks/ToggleBlock';
import { ColumnsBlock } from './blocks/ColumnsBlock';
import { EditorToolbar } from './EditorToolbar';
import { matchesShortcutKey } from './utils/keyboardShortcuts';
import { FormattingBar } from './FormattingBar';
import {
  FormattingProvider,
  readPlainEditableText,
  useFormatting,
} from './formatting/formattingContext';
import { useWebNoteHistory } from './history/useWebNoteHistory';
import { classifyBlockEditHistory } from './history/classifyBlockEditHistory';
import { ColorPicker } from '../ColorPicker';
import { getSpaceDotColor } from '../SpaceSelector';
import { SlashCommandOption } from './SlashCommandMenu';
import { useTheme } from '../../context/ThemeContext';
import { getNoteCardBackgrounds, isDarkColorHex } from '../../utils/noteColor';
import { useSettings } from '../../context/SettingsContext';
import { NoteActionsMenu } from './NoteActionsMenu';
import { ShareNoteModal } from './ShareNoteModal';
import { BlockActionsMenu } from './BlockActionsMenu';
import { DropIndicatorLine } from './DropIndicatorLine';
import { generateBlockId, convertBlockContent, copyBlockContentToClipboard, extractBlockText, cloneBlockContentWithFreshIds } from './utils/blockActions';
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
  PanelLeft,
  ALargeSmall,
  ChevronLeft,
  Link2,
  ArrowRight,
  Share2,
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
  isStickyMode?: boolean;
  stickyHeaderControls?: React.ReactNode;
  stickyScale?: number;
  isStickyMaximized?: boolean;
  onStickyHeaderPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  alwaysOnTop?: boolean;
  onToggleAlwaysOnTop?: () => void;
  onToggleMaximizeSticky?: () => void;
  onToggleMasterSidebar?: () => void;
  isMasterSidebarOpen?: boolean;
}

export { classifyBlockEditHistory } from './history/classifyBlockEditHistory';

/** Parses a block's raw content (object or JSON string) safely. */
function parseRawBlockContent(raw: unknown): any {
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return raw && typeof raw === 'object' ? raw : {};
}

/** Counts checklist items recursively across top-level and nested blocks. */
function countChecklistItems(type: BlockType | NestedBlockType, rawContent: unknown): { done: number; total: number } {
  const parsed = parseRawBlockContent(rawContent);
  if (type === 'checklist') {
    const items = Array.isArray(parsed?.items) ? parsed.items : [];
    const done = items.filter((i: any) => Boolean(i?.checked)).length;
    return { done, total: items.length };
  }
  if (type === 'task_table') {
    const rows = Array.isArray(parsed?.rows) ? parsed.rows : [];
    const done = rows.filter((r: any) => Boolean(r?.checked)).length;
    return { done, total: rows.length };
  }
  if (type === 'toggle' && Array.isArray(parsed?.children)) {
    return parsed.children.reduce(
      (acc: { done: number; total: number }, child: NestedBlock) => {
        const sub = countChecklistItems(child.type, child.content);
        return { done: acc.done + sub.done, total: acc.total + sub.total };
      },
      { done: 0, total: 0 }
    );
  }
  if (type === 'columns') {
    const nested = [
      ...(Array.isArray(parsed?.left) ? parsed.left : []),
      ...(Array.isArray(parsed?.right) ? parsed.right : []),
    ];
    return nested.reduce(
      (acc: { done: number; total: number }, child: NestedBlock) => {
        const sub = countChecklistItems(child.type, child.content);
        return { done: acc.done + sub.done, total: acc.total + sub.total };
      },
      { done: 0, total: 0 }
    );
  }
  return { done: 0, total: 0 };
}

/** Extracts unique outgoing `[[Note Title]]` mentions from a note's blocks. */
export function extractOutgoingMentions(blocks: BlockDto[]): string[] {
  const seen = new Set<string>();
  const mentions: string[] = [];
  const pattern = /\[\[([^\]]+)\]\]/g;

  for (const block of blocks) {
    const rawContent = (block as any).contentJson ?? block.content;
    const text = extractBlockText(block.type, rawContent);
    if (!text) continue;
    let match: RegExpExecArray | null;
    pattern.lastIndex = 0;
    while ((match = pattern.exec(text)) !== null) {
      const target = match[1].trim();
      if (target && !seen.has(target)) {
        seen.add(target);
        mentions.push(target);
      }
    }
  }
  return mentions;
}

/** Computes live task, link, and word metrics from a note's blocks. */
export function computeNoteMetrics(blocks: BlockDto[]): {
  doneTasks: number;
  totalTasks: number;
  linkCount: number;
  wordCount: number;
  outgoingMentions: string[];
} {
  let doneTasks = 0;
  let totalTasks = 0;
  const textParts: string[] = [];

  for (const block of blocks) {
    const rawContent = (block as any).contentJson ?? block.content;
    const counts = countChecklistItems(block.type, rawContent);
    doneTasks += counts.done;
    totalTasks += counts.total;
    const text = extractBlockText(block.type, rawContent);
    if (text) textParts.push(text);
  }

  const combined = textParts.join(' ').trim();
  const wordCount = combined ? combined.split(/\s+/).filter(Boolean).length : 0;
  const outgoingMentions = extractOutgoingMentions(blocks);
  const linkCount = outgoingMentions.length;

  return { doneTasks, totalTasks, linkCount, wordCount, outgoingMentions };
}

/** Formats an ISO timestamp into a concise relative "Edited ..." label. */
function formatEditedAgo(updatedAt?: string): string {
  if (!updatedAt) return 'Edited';
  const ts = Date.parse(updatedAt);
  if (Number.isNaN(ts)) return 'Edited';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Edited just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Edited ${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Edited ${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `Edited ${diffDays}d ago`;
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

/** Builds a normalized single-block snapshot entry for history confirmation tracking. */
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
        ? { content: content as any }
        : {}),
      ...(contentJson !== undefined ? { contentJson } : {}),
    },
  ]).blocks[0];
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
  isStickyMode = false,
  stickyHeaderControls,
  stickyScale = 1,
  isStickyMaximized = false,
  onStickyHeaderPointerDown,
  alwaysOnTop = false,
  onToggleAlwaysOnTop,
  onToggleMaximizeSticky,
  onToggleMasterSidebar,
  isMasterSidebarOpen = false
}) => {
  const formatting = useFormatting();
  const [isFormattingBarOpen, setIsFormattingBarOpen] = useState(false);
  const [note, setNote] = useState<NoteDto>(initialNote);
  const dailyIsoDate = parseDailyNoteTitle(note.title);
  const dailyIsoDateRef = useRef<string | null>(dailyIsoDate);
  dailyIsoDateRef.current = dailyIsoDate;
  const [dueTasks, setDueTasks] = useState<DueTaskItemDto[]>([]);
  const [isDueTasksLoading, setIsDueTasksLoading] = useState(false);
  const [showBacklinksMenu, setShowBacklinksMenu] = useState(false);
  const [heroBacklinks, setHeroBacklinks] = useState<NoteDto[]>([]);
  const [heroBacklinksLoading, setHeroBacklinksLoading] = useState(false);
  const hasInitialBlocks = Array.isArray(initialNote.blocks) && initialNote.blocks.length > 0;
  const [blocks, setBlocks] = useState<BlockDto[]>(() => (hasInitialBlocks ? initialNote.blocks! : []));
  const [allNotes, setAllNotes] = useState<NoteDto[]>(propNotes || []);
  const [spacesList, setSpacesList] = useState<SpaceDto[]>(spaces || []);
  const [loading, setLoading] = useState(!hasInitialBlocks);
  const [colorPickerAnchor, setColorPickerAnchor] = useState<'header' | 'hero' | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const isOwner = !note.accessLevel || note.accessLevel === 'owner';
  const isViewOnly = note.accessLevel === 'view';
  const [autoFocusChecklistBlockId, setAutoFocusChecklistBlockId] = useState<string | null>(null);
  const [autoFocusBlockId, setAutoFocusBlockId] = useState<string | null>(null);
  const { defaultView } = useSettings();
  const [isFullscreen, setIsFullscreen] = useState(() => {
    try {
      const perNote = localStorage.getItem(`notebook_note_fullscreen_${initialNote.id}`);
      if (perNote === 'true') return true;
      if (perNote === 'false') return false;
      if (defaultView === 'fullscreen') return true;
      return localStorage.getItem('notebook_note_fullscreen') === 'true';
    } catch {
      return defaultView === 'fullscreen';
    }
  });

  const [isFullWidth, setIsFullWidth] = useState(() => {
    if (typeof initialNote.isFullWidth === 'boolean') {
      return initialNote.isFullWidth;
    }
    try {
      return localStorage.getItem(`notebook_note_full_width_${initialNote.id}`) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      const perNoteFs = localStorage.getItem(`notebook_note_fullscreen_${initialNote.id}`);
      if (perNoteFs === 'true') {
        setIsFullscreen(true);
      } else if (perNoteFs === 'false') {
        setIsFullscreen(false);
      } else if (defaultView === 'fullscreen') {
        setIsFullscreen(true);
      } else {
        setIsFullscreen(localStorage.getItem('notebook_note_fullscreen') === 'true');
      }
      if (typeof initialNote.isFullWidth === 'boolean') {
        setIsFullWidth(initialNote.isFullWidth);
      } else {
        setIsFullWidth(localStorage.getItem(`notebook_note_full_width_${initialNote.id}`) === 'true');
      }
    } catch {
      setIsFullscreen(defaultView === 'fullscreen');
      setIsFullWidth(Boolean(initialNote.isFullWidth));
    }
  }, [initialNote.id, initialNote.isFullWidth, defaultView]);

  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [activeMenuBlockId, setActiveMenuBlockId] = useState<string | null>(null);
  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [dragOverRightBlockId, setDragOverRightBlockId] = useState<string | null>(null);

  const [linkedNoteId, setLinkedNoteId] = useState<string | null>(null);
  const prevInitialNoteIdRef = useRef(initialNote.id);
  const propNoteSwitched = prevInitialNoteIdRef.current !== initialNote.id;
  if (propNoteSwitched) {
    prevInitialNoteIdRef.current = initialNote.id;
    if (linkedNoteId !== null) {
      setLinkedNoteId(null);
    }
  }
  const historyNoteId = propNoteSwitched ? initialNote.id : (linkedNoteId ?? initialNote.id);
  const historyNoteIdRef = useRef(historyNoteId);
  historyNoteIdRef.current = historyNoteId;
  const [pendingInitTick, setPendingInitTick] = useState(0);

  const blockSaveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const metaSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentNoteIdRef = useRef<string>(initialNote.id);
  const noteSessionVersionRef = useRef(0);
  const historyEpochRef = useRef(0);
  const isComponentMountedRef = useRef(true);
  const remappedBlockIdsRef = useRef<Map<string, string>>(new Map());
  const hasPendingUndoSyncRef = useRef(false);
  const activeStructuralOpsRef = useRef(0);
  const pendingHistoryInitRef = useRef<{ noteId: string; snapshot: NoteSnapshot } | null>(null);
  const blocksRef = useRef<BlockDto[]>(blocks);
  blocksRef.current = blocks;
  const noteRef = useRef<NoteDto>(note);
  noteRef.current = note;

  useEffect(() => {
    isComponentMountedRef.current = true;
    return () => {
      isComponentMountedRef.current = false;
    };
  }, []);

  const isNoteOpActive = useCallback((opNoteId: string, opSessionVersion: number) => {
    return (
      isComponentMountedRef.current &&
      currentNoteIdRef.current === opNoteId &&
      noteSessionVersionRef.current === opSessionVersion
    );
  }, []);

  const resolveLiveBlockId = useCallback((id: string): string => {
    let current = id;
    const seen = new Set<string>();
    while (remappedBlockIdsRef.current.has(current) && !seen.has(current)) {
      seen.add(current);
      current = remappedBlockIdsRef.current.get(current)!;
    }
    return current;
  }, []);

  const clearBlockSaveTimer = useCallback(
    (blockId: string) => {
      const liveId = resolveLiveBlockId(blockId);
      for (const candidateId of new Set([blockId, liveId])) {
        if (blockSaveTimers.current[candidateId]) {
          clearTimeout(blockSaveTimers.current[candidateId]);
          delete blockSaveTimers.current[candidateId];
        }
      }
    },
    [resolveLiveBlockId],
  );

  const migrateBlockSaveTimer = useCallback((oldId: string, newId: string) => {
    if (oldId === newId || !blockSaveTimers.current[oldId]) {
      return;
    }
    blockSaveTimers.current[newId] = blockSaveTimers.current[oldId];
    delete blockSaveTimers.current[oldId];
  }, []);

  const cancelPendingNoteSaveTimers = useCallback(() => {
    historyEpochRef.current += 1;
    Object.values(blockSaveTimers.current).forEach((t) => clearTimeout(t));
    blockSaveTimers.current = {};
    if (metaSaveTimer.current) {
      clearTimeout(metaSaveTimer.current);
      metaSaveTimer.current = null;
    }
  }, []);

  const handleHistoryBlockIdRemap = useCallback(
    (oldId: string, newId: string) => {
      if (oldId === newId) return;
      remappedBlockIdsRef.current.set(oldId, newId);
      migrateBlockSaveTimer(oldId, newId);

      const currentBlocks = blocksRef.current;
      if (currentBlocks.some((b) => b.id === oldId)) {
        const nextBlocks = currentBlocks.map((b) => (b.id === oldId ? { ...b, id: newId } : b));
        blocksRef.current = nextBlocks;
        setBlocks(nextBlocks);
        const nextNote = { ...noteRef.current, blocks: nextBlocks };
        noteRef.current = nextNote;
        setNote(nextNote);
        onNoteUpdated(nextNote);
      }
      setActiveMenuBlockId((prev) => (prev === oldId ? newId : prev));
    },
    [migrateBlockSaveTimer, onNoteUpdated],
  );

  const history = useWebNoteHistory({
    noteId: historyNoteId,
    onBeforeReconcile: cancelPendingNoteSaveTimers,
    onBlocksRemapped: handleHistoryBlockIdRemap,
    onSyncSettled: () => {
      hasPendingUndoSyncRef.current = false;
      setLastSaved(new Date());
    },
  });

  useEffect(() => {
    if (!history.isSyncing) {
      hasPendingUndoSyncRef.current = false;
    }
  }, [history.isSyncing]);

  const seedOrQueueHistoryInit = useCallback(
    (targetId: string, snapshot: NoteSnapshot) => {
      historyEpochRef.current += 1;
      if (historyNoteIdRef.current === targetId) {
        pendingHistoryInitRef.current = null;
        history.initialize(snapshot);
      } else {
        pendingHistoryInitRef.current = { noteId: targetId, snapshot };
        setPendingInitTick((t) => t + 1);
      }
    },
    [history],
  );

  useEffect(() => {
    const pending = pendingHistoryInitRef.current;
    if (pending && pending.noteId === historyNoteId) {
      pendingHistoryInitRef.current = null;
      history.initialize(pending.snapshot);
    }
  }, [historyNoteId, history, pendingInitTick]);

  const runSerializedStructuralOp = useCallback(
    (task: () => Promise<void>): Promise<void> => {
      activeStructuralOpsRef.current += 1;
      return history.enqueueStructuralOp(task).finally(() => {
        activeStructuralOpsRef.current = Math.max(0, activeStructuralOpsRef.current - 1);
      });
    },
    [history],
  );

  const isHistoryQueueBusy = useCallback(
    () =>
      history.isSyncing ||
      hasPendingUndoSyncRef.current ||
      activeStructuralOpsRef.current > 0,
    [history.isSyncing],
  );

  const applyRestoredSnapshot = useCallback(
    (snapshot: NoteSnapshot) => {
      const targetNoteId = currentNoteIdRef.current;
      const existingById = new Map(blocksRef.current.map((b) => [b.id, b]));
      const restoredBlocks: BlockDto[] = snapshot.blocks.map((b, idx) => {
        const existing = existingById.get(b.id);
        return {
          id: b.id,
          noteId: targetNoteId,
          type: b.type,
          content: b.content,
          contentJson: JSON.stringify(b.content),
          position: idx,
          createdAt: existing?.createdAt ?? '',
          updatedAt: existing?.updatedAt ?? '',
        } as BlockDto & { contentJson: string };
      });

      blocksRef.current = restoredBlocks;
      setBlocks(restoredBlocks);

      const nextNote: NoteDto = {
        ...noteRef.current,
        title: snapshot.title,
        blocks: restoredBlocks,
      };
      noteRef.current = nextNote;
      setNote(nextNote);
      onNoteUpdated(nextNote);

      setActiveMenuBlockId((prev) =>
        prev && !restoredBlocks.some((b) => b.id === prev) ? null : prev,
      );
    },
    [onNoteUpdated],
  );

  const handleUndo = useCallback(() => {
    if (noteRef.current.accessLevel === 'view') return;
    hasPendingUndoSyncRef.current = true;
    const restored = history.undo();
    if (!restored) {
      hasPendingUndoSyncRef.current = false;
      return;
    }
    applyRestoredSnapshot(restored);
  }, [applyRestoredSnapshot, history]);

  const handleRedo = useCallback(() => {
    if (noteRef.current.accessLevel === 'view') return;
    hasPendingUndoSyncRef.current = true;
    const restored = history.redo();
    if (!restored) {
      hasPendingUndoSyncRef.current = false;
      return;
    }
    applyRestoredSnapshot(restored);
  }, [applyRestoredSnapshot, history]);

  const handleRetrySync = useCallback(() => {
    hasPendingUndoSyncRef.current = true;
    void history.retrySync();
  }, [history]);

  const handleUndoRef = useRef(handleUndo);
  handleUndoRef.current = handleUndo;
  const handleRedoRef = useRef(handleRedo);
  handleRedoRef.current = handleRedo;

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

  useEffect(() => {
    if (!autoFocusBlockId) return;
    const focusBlock = () => {
      const wrapper = document.querySelector(`[data-block-id="${autoFocusBlockId}"]`);
      if (!wrapper) return false;
      const focusable = wrapper.querySelector(
        '[contenteditable="true"], input[type="text"], textarea'
      ) as HTMLElement | null;
      if (focusable) {
        focusable.focus();
        return true;
      }
      return false;
    };
    if (focusBlock()) {
      setAutoFocusBlockId(null);
      return;
    }
    const timer = setTimeout(() => {
      focusBlock();
      setAutoFocusBlockId(null);
    }, 0);
    return () => clearTimeout(timer);
  }, [autoFocusBlockId, blocks.length]);

  const handleToggleFullscreen = () => {
    setIsFullscreen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(`notebook_note_fullscreen_${note.id}`, String(next));
      } catch {}
      return next;
    });
  };

  const handleToggleFullWidth = (val: boolean) => {
    setIsFullWidth(val);
    try {
      localStorage.setItem(`notebook_note_full_width_${currentNoteIdRef.current}`, String(val));
    } catch {}
    if (noteRef.current.accessLevel !== 'view') {
      void saveNoteMeta({ isFullWidth: val });
    }
  };

  // Clean up debounce timers on unmount
  useEffect(() => {
    return () => {
      cancelPendingNoteSaveTimers();
    };
  }, [cancelPendingNoteSaveTimers]);

  // Global keyboard shortcuts for whole-note Undo / Redo while editor is mounted
  useEffect(() => {
    const handleHistoryKeyDown = (e: KeyboardEvent) => {
      if (noteRef.current.accessLevel === 'view') return;
      if (e.defaultPrevented) return;
      if (e.isComposing || e.keyCode === 229 || e.altKey) return;
      if (!e.ctrlKey && !e.metaKey) return;

      if (matchesShortcutKey(e, 'KeyZ', 'z') && !e.shiftKey) {
        e.preventDefault();
        handleUndoRef.current();
      } else if (
        (matchesShortcutKey(e, 'KeyY', 'y') && !e.shiftKey) ||
        (matchesShortcutKey(e, 'KeyZ', 'z') && e.shiftKey)
      ) {
        e.preventDefault();
        handleRedoRef.current();
      }
    };
    window.addEventListener('keydown', handleHistoryKeyDown);
    return () => window.removeEventListener('keydown', handleHistoryKeyDown);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
        if (showBacklinksMenu) {
          setShowBacklinksMenu(false);
        } else if (colorPickerAnchor) {
          setColorPickerAnchor(null);
        } else if (activeMenuBlockId) {
          setActiveMenuBlockId(null);
          setMenuAnchorEl(null);
        } else if (isStickyMode) {
          if (isFormattingBarOpen) {
            setIsFormattingBarOpen(false);
          }
        } else if (isFullscreen) {
          setIsFullscreen(false);
          try {
            localStorage.setItem(`notebook_note_fullscreen_${note.id}`, 'false');
          } catch {}
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen, activeMenuBlockId, colorPickerAnchor, showBacklinksMenu, onClose]);

  const handleToggleHeroBacklinks = async () => {
    const next = !showBacklinksMenu;
    setShowBacklinksMenu(next);
    if (!next) return;
    setHeroBacklinksLoading(true);
    try {
      const data = await ApiClient.getBacklinks(note.id);
      setHeroBacklinks(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load backlinks menu', err);
      setHeroBacklinks([]);
    } finally {
      setHeroBacklinksLoading(false);
    }
  };

  // Load full note with blocks
  useEffect(() => {
    let isMounted = true;
    let starterTimer: ReturnType<typeof setTimeout> | null = null;
    const targetNoteId = initialNote.id;
    const isSameNote = currentNoteIdRef.current === targetNoteId;

    if (!isSameNote) {
      // Clear pending debounced saves when switching to a different note
      cancelPendingNoteSaveTimers();
      noteSessionVersionRef.current += 1;
      remappedBlockIdsRef.current.clear();
      hasPendingUndoSyncRef.current = false;
      activeStructuralOpsRef.current = 0;
      currentNoteIdRef.current = targetNoteId;
    }

    // Seed initial baseline immediately so fallback/skip paths keep consistent history
    const initialSeedSnapshot = toNoteSnapshot(initialNote.title, initialNote.blocks || []);
    seedOrQueueHistoryInit(targetNoteId, initialSeedSnapshot);

    const fetchNote = async () => {
      try {
        setLoading(true);
        const data = await ApiClient.getNote(targetNoteId);
        if (isMounted && currentNoteIdRef.current === targetNoteId) {
          noteRef.current = data;
          setNote(data);
          const loadedBlocks = data.blocks || [];
          const shouldSkipBlocksUpdate =
            isSameNote && blocksRef.current.length > (initialNote.blocks?.length || 0);
          if (!shouldSkipBlocksUpdate) {
            blocksRef.current = loadedBlocks;
            setBlocks(loadedBlocks);
            seedOrQueueHistoryInit(targetNoteId, toNoteSnapshot(data.title, loadedBlocks));
          }
          onNoteUpdated(data);
          // If note is brand new or has 0 blocks, add a ready text block so user can type immediately
          if (loadedBlocks.length === 0 && data.accessLevel !== 'view') {
            starterTimer = setTimeout(() => {
              if (
                isMounted &&
                currentNoteIdRef.current === targetNoteId &&
                blocksRef.current.length === 0 &&
                noteRef.current.accessLevel !== 'view'
              ) {
                void handleAddBlock('text', undefined, { recordHistory: false });
              }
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
      if (starterTimer) {
        clearTimeout(starterTimer);
        starterTimer = null;
      }
      cancelPendingNoteSaveTimers();
    };
  }, [initialNote.id]);

  useEffect(() => {
    if (isStickyMode) return;
    let active = true;
    let unsubscribe: (() => void) | null = null;
    void DesktopApi.isDesktopApp().then((isDesktop) => {
      if (!active || !isDesktop) return;
      unsubscribe = DesktopApi.subscribeDesktopEvents((event) => {
        if (
          event.type === 'note-updated' &&
          event.noteId === noteRef.current.id &&
          event.sourceId !== DESKTOP_CLIENT_ID
        ) {
          void ApiClient.getNote(event.noteId)
            .then((fresh) => {
              if (!active || currentNoteIdRef.current !== fresh.id) return;
              if (!metaSaveTimer.current) {
                noteRef.current = {
                  ...fresh,
                  title:
                    document.activeElement?.getAttribute('aria-label') === 'Note title'
                      ? noteRef.current.title
                      : fresh.title,
                };
                setNote(noteRef.current);
              }
              const incomingBlocks = fresh.blocks || [];
              const mergedBlocks = incomingBlocks.map((incoming) => {
                const hasPendingTimer = Boolean(blockSaveTimers.current[incoming.id]);
                const activeEl = document.activeElement as HTMLElement | null;
                const isFocusedBlock = Boolean(
                  activeEl?.closest(`[data-block-id="${incoming.id}"]`),
                );
                if (hasPendingTimer || isFocusedBlock) {
                  const localMatch = blocksRef.current.find((b) => b.id === incoming.id);
                  return localMatch || incoming;
                }
                return incoming;
              });
              blocksRef.current = mergedBlocks;
              setBlocks(mergedBlocks);
              seedOrQueueHistoryInit(fresh.id, toNoteSnapshot(noteRef.current.title, mergedBlocks));
            })
            .catch(() => {});
        }
      });
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [isStickyMode, seedOrQueueHistoryInit]);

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
    const opNoteId = currentNoteIdRef.current;
    try {
      await ApiClient.moveNote(opNoteId, targetSpaceId);
      if (currentNoteIdRef.current !== opNoteId) return;
      const updated = { ...noteRef.current, spaceId: targetSpaceId };
      noteRef.current = updated;
      setNote(updated);
      onNoteUpdated(updated);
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
    cancelPendingNoteSaveTimers();
    pendingHistoryInitRef.current = null;
    noteSessionVersionRef.current += 1;
    remappedBlockIdsRef.current.clear();
    hasPendingUndoSyncRef.current = false;
    activeStructuralOpsRef.current = 0;

    if (onOpenNote) {
      await onOpenNote(targetId);
    } else {
      currentNoteIdRef.current = targetId;
      setLinkedNoteId(targetId);
      try {
        setLoading(true);
        const nextNote = await ApiClient.getNote(targetId);
        if (currentNoteIdRef.current !== targetId) return;
        const nextBlocks = nextNote.blocks || [];
        noteRef.current = nextNote;
        blocksRef.current = nextBlocks;
        setNote(nextNote);
        setBlocks(nextBlocks);
        onNoteUpdated(nextNote);
        seedOrQueueHistoryInit(targetId, toNoteSnapshot(nextNote.title, nextBlocks));
      } catch (err) {
        console.error('Failed to open linked note', err);
      } finally {
        if (currentNoteIdRef.current === targetId) {
          setLoading(false);
        }
      }
    }
  };

  useEffect(() => {
    if (!dailyIsoDate) {
      setDueTasks([]);
      setIsDueTasksLoading(false);
      return;
    }

    let isActive = true;
    setDueTasks([]);
    setIsDueTasksLoading(true);
    ApiClient.getDueTasks(dailyIsoDate)
      .then((items) => {
        if (!isActive) return;
        setDueTasks((items || []).filter((item) => item.noteId !== note.id));
      })
      .catch((err) => {
        console.error('Failed to load due tasks', err);
        if (isActive) {
          setDueTasks([]);
        }
      })
      .finally(() => {
        if (isActive) {
          setIsDueTasksLoading(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, [dailyIsoDate, note.id]);

  const isSameDueTask = (a: DueTaskItemDto, b: DueTaskItemDto) =>
    a.noteId === b.noteId &&
    a.blockId === b.blockId &&
    (a.nestedBlockId ?? null) === (b.nestedBlockId ?? null) &&
    a.rowId === b.rowId;

  const handleToggleSyncedTask = async (item: DueTaskItemDto) => {
    if (noteRef.current.accessLevel === 'view') return;
    const nextChecked = !item.checked;
    const targetNoteId = note.id;
    const targetDailyIso = dailyIsoDate;

    setDueTasks((prev) =>
      prev.map((t) => (isSameDueTask(t, item) ? { ...t, checked: nextChecked } : t))
    );

    try {
      await ApiClient.patchTaskRow(item.noteId, item.blockId, item.rowId, {
        checked: nextChecked,
      });
    } catch (err) {
      console.error('Failed to toggle due task', err);
      if (
        !isComponentMountedRef.current ||
        currentNoteIdRef.current !== targetNoteId ||
        dailyIsoDateRef.current !== targetDailyIso
      ) {
        return;
      }
      setDueTasks((prev) =>
        prev.map((t) => (isSameDueTask(t, item) ? { ...t, checked: item.checked } : t))
      );
    }
  };

  const handleRescheduleSyncedTask = async (item: DueTaskItemDto, nextDueDate: string) => {
    if (noteRef.current.accessLevel === 'view') return;
    const targetNoteId = note.id;
    const targetDailyIso = dailyIsoDate;

    setDueTasks((prev) =>
      nextDueDate !== targetDailyIso
        ? prev.filter((t) => !isSameDueTask(t, item))
        : prev.map((t) => (isSameDueTask(t, item) ? { ...t, dueDate: nextDueDate } : t))
    );

    try {
      await ApiClient.patchTaskRow(item.noteId, item.blockId, item.rowId, {
        dueDate: nextDueDate,
      });
    } catch (err) {
      console.error('Failed to reschedule due task', err);
      if (
        !isComponentMountedRef.current ||
        currentNoteIdRef.current !== targetNoteId ||
        dailyIsoDateRef.current !== targetDailyIso
      ) {
        return;
      }
      setDueTasks((prev) => {
        const exists = prev.some((t) => isSameDueTask(t, item));
        if (exists) {
          return prev.map((t) => (isSameDueTask(t, item) ? { ...t, dueDate: item.dueDate } : t));
        }
        return item.dueDate === targetDailyIso ? [...prev, item] : prev;
      });
    }
  };

  const handleEditSyncedRowCells = async (item: DueTaskItemDto, nextCells: string[]) => {
    if (noteRef.current.accessLevel === 'view') return;
    const targetNoteId = note.id;
    const targetDailyIso = dailyIsoDate;

    setDueTasks((prev) =>
      prev.map((t) => (isSameDueTask(t, item) ? { ...t, cells: nextCells } : t))
    );

    try {
      await ApiClient.patchTaskRow(item.noteId, item.blockId, item.rowId, {
        cells: nextCells,
      });
    } catch (err) {
      console.error('Failed to update synced task cells', err);
      if (
        !isComponentMountedRef.current ||
        currentNoteIdRef.current !== targetNoteId ||
        dailyIsoDateRef.current !== targetDailyIso
      ) {
        return;
      }
      setDueTasks((prev) =>
        prev.map((t) => (isSameDueTask(t, item) ? { ...t, cells: item.cells } : t))
      );
    }
  };

  // Debounce helper for title and color
  const saveNoteMeta = async (updates: Partial<NoteDto>) => {
    const targetNoteId = currentNoteIdRef.current;
    const opSessionVersion = noteSessionVersionRef.current;
    const opHistoryEpoch = historyEpochRef.current;
    setIsSaving(true);
    const updatedNote = { ...noteRef.current, ...updates };
    // Optimistically update parent state immediately
    onNoteUpdated(updatedNote);
    try {
      const serverUpdated = await ApiClient.updateNote(targetNoteId, updates);
      if (!isNoteOpActive(targetNoteId, opSessionVersion)) {
        return;
      }
      const isTitleUpdate = typeof updates.title === 'string';
      if (isTitleUpdate) {
        history.markConfirmedStep({ type: 'title', title: updates.title! });
        if (opHistoryEpoch !== historyEpochRef.current) {
          handleRetrySync();
        }
      }
      const baseNote = noteRef.current;
      const merged = { ...baseNote, ...serverUpdated };
      if (isTitleUpdate && baseNote.title !== updates.title) {
        merged.title = baseNote.title;
      } else if (!isTitleUpdate) {
        merged.title = baseNote.title;
      }
      noteRef.current = merged;
      setNote(merged);
      onNoteUpdated(merged);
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
    if (noteRef.current.accessLevel === 'view') return;
    const updated = { ...noteRef.current, title: newTitle };
    noteRef.current = updated;
    setNote(updated);
    onNoteUpdated(updated);
    history.recordSnapshot(toNoteSnapshot(newTitle, blocksRef.current), 'coalesce', 'title');

    if (metaSaveTimer.current) clearTimeout(metaSaveTimer.current);
    metaSaveTimer.current = setTimeout(() => {
      metaSaveTimer.current = null;
      void saveNoteMeta({ title: newTitle });
    }, 800);
  };

  const handleColorChange = (newColor: string) => {
    if (noteRef.current.accessLevel === 'view') return;
    const updated = { ...noteRef.current, color: newColor };
    noteRef.current = updated;
    setNote(updated);
    onNoteUpdated(updated);
    void saveNoteMeta({ color: newColor });
  };

  const handlePinToggle = () => {
    const updatedPinned = !noteRef.current.isPinned;
    const updated = { ...noteRef.current, isPinned: updatedPinned };
    noteRef.current = updated;
    setNote(updated);
    onNoteUpdated(updated);
    void saveNoteMeta({ isPinned: updatedPinned });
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

  const handleAddBlock = async (
    type: BlockType,
    extraContent?: any,
    options?: { recordHistory?: boolean },
  ) => {
    if (noteRef.current.accessLevel === 'view') return;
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
    } else if (type === 'task_table') {
      const defaultDueDate = dailyIsoDate ?? getTodayIsoDate();
      initialContentJson = JSON.stringify({
        columns: Array.isArray(extraContent?.columns) && extraContent.columns.length ? extraContent.columns : ['Task'],
        rows: Array.isArray(extraContent?.rows)
          ? extraContent.rows
          : [{ id: generateBlockId(), checked: false, cells: [''], dueDate: defaultDueDate }],
        hasHeaderRow: extraContent?.hasHeaderRow ?? true,
        fitToWidth: extraContent?.fitToWidth ?? false,
        ...(extraContent?.columnWidths ? { columnWidths: extraContent.columnWidths } : {}),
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
    const opSessionVersion = noteSessionVersionRef.current;
    const executeAdd = async () => {
      if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
      try {
        setIsSaving(true);
        const newBlock = await ApiClient.addBlock(
          opNoteId,
          type,
          initialContentJson,
          blocksRef.current.length
        );
        if (!isNoteOpActive(opNoteId, opSessionVersion)) return;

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
        if (options?.recordHistory !== false) {
          setAutoFocusBlockId(normalizedBlock.id);
        }
        const nextNote = { ...noteRef.current, blocks: nextBlocks };
        noteRef.current = nextNote;
        onNoteUpdated(nextNote);

        const nextSnapshot = toNoteSnapshot(noteRef.current.title, nextBlocks);
        const addedSnapBlock = nextSnapshot.blocks[nextSnapshot.blocks.length - 1];
        if (options?.recordHistory === false) {
          historyEpochRef.current += 1;
          history.resetBaseline(nextSnapshot);
        } else {
          history.recordSnapshot(nextSnapshot, 'discrete');
        }
        if (addedSnapBlock) {
          history.markConfirmedStep({
            type: 'add',
            block: addedSnapBlock,
            targetIndex: nextBlocks.length - 1,
          });
        }
        setLastSaved(new Date());
      } catch (err) {
        console.error('Failed to add block', err);
      } finally {
        if (currentNoteIdRef.current === opNoteId) {
          setIsSaving(false);
        }
      }
    };

    if (options?.recordHistory === false) {
      await executeAdd();
    } else {
      await runSerializedStructuralOp(executeAdd);
    }
  };

  const saveBlock = async (
    targetNoteId: string,
    blockId: string,
    contentJson: string,
    blockType?: BlockType,
  ) => {
    const opSessionVersion = noteSessionVersionRef.current;
    const opHistoryEpoch = historyEpochRef.current;
    const liveBlockId = resolveLiveBlockId(blockId);
    if (!isNoteOpActive(targetNoteId, opSessionVersion)) return;
    setIsSaving(true);
    try {
      await ApiClient.patchBlock(liveBlockId, { contentJson });
      if (!isNoteOpActive(targetNoteId, opSessionVersion)) return;
      const resolvedIdAfterAwait = resolveLiveBlockId(liveBlockId);
      const matchedBlock = blocksRef.current.find(b => b.id === resolvedIdAfterAwait);
      let parsedContent: unknown = matchedBlock?.content;
      try {
        parsedContent = JSON.parse(contentJson);
      } catch {
        // fallback to matched block content
      }
      if (matchedBlock || (parsedContent && typeof parsedContent === 'object')) {
        history.markConfirmedStep({
          type: 'patch',
          block: toSnapshotBlock(
            resolvedIdAfterAwait,
            blockType ?? matchedBlock?.type ?? 'text',
            parsedContent,
            matchedBlock ? blocksRef.current.indexOf(matchedBlock) : 0,
            contentJson,
          ),
        });
        if (opHistoryEpoch !== historyEpochRef.current) {
          handleRetrySync();
        }
      }
      setLastSaved(new Date());
    } catch (err) {
      console.error('Failed to auto-save block', err);
    } finally {
      if (currentNoteIdRef.current === targetNoteId) {
        setIsSaving(false);
      }
    }
  };

  const handleBlockChange = (
    blockId: string,
    updatedContent: any,
    options?: { historyMode?: HistoryCommitMode },
  ) => {
    if (noteRef.current.accessLevel === 'view') return;
    const targetNoteId = currentNoteIdRef.current;
    const liveBlockId = resolveLiveBlockId(blockId);
    const prevBlock = blocksRef.current.find(b => b.id === blockId || b.id === liveBlockId);
    const targetId = prevBlock?.id ?? liveBlockId;
    const contentJson = JSON.stringify(updatedContent);
    const nextBlocks = blocksRef.current.map(b =>
      b.id === targetId ? ({ ...b, content: updatedContent, contentJson } as any) : b
    );
    blocksRef.current = nextBlocks;
    setBlocks(nextBlocks);
    onNoteUpdated({ ...noteRef.current, blocks: nextBlocks });

    if (prevBlock) {
      const classified = options?.historyMode
        ? { mode: options.historyMode }
        : classifyBlockEditHistory(prevBlock, updatedContent);
      history.recordSnapshot(
        toNoteSnapshot(noteRef.current.title, nextBlocks),
        classified.mode,
        classified.coalesceKey,
      );
    }

    // Debounced autosave
    clearBlockSaveTimer(targetId);

    const capturedBlockType = prevBlock?.type;
    blockSaveTimers.current[targetId] = setTimeout(() => {
      const resolvedId = resolveLiveBlockId(targetId);
      delete blockSaveTimers.current[targetId];
      delete blockSaveTimers.current[resolvedId];
      void saveBlock(targetNoteId, resolvedId, contentJson, capturedBlockType);
    }, 800);
  };

  const finalizeOptimisticCreatedBlock = async ({
    opNoteId,
    opSessionVersion,
    tempId,
    created,
    type,
    fallbackContent,
    fallbackContentJson,
    targetIndex,
  }: {
    opNoteId: string;
    opSessionVersion: number;
    tempId: string;
    created: any;
    type: BlockType;
    fallbackContent: any;
    fallbackContentJson: string;
    targetIndex: number;
  }): Promise<{ createdId: string; stillPresent: boolean }> => {
    if (!isNoteOpActive(opNoteId, opSessionVersion)) {
      return { createdId: created.id, stillPresent: false };
    }

    const liveTempBlock = blocksRef.current.find(b => b.id === tempId);
    const liveTempContent = liveTempBlock ? (liveTempBlock as any).content : undefined;
    const liveTempContentJson = liveTempBlock ? (liveTempBlock as any).contentJson : undefined;
    const hasLiveDivergence = Boolean(
      liveTempBlock && liveTempContentJson && liveTempContentJson !== fallbackContentJson,
    );

    if (hasLiveDivergence) {
      clearBlockSaveTimer(tempId);
    } else {
      migrateBlockSaveTimer(tempId, created.id);
    }

    remappedBlockIdsRef.current.set(tempId, created.id);
    setAutoFocusChecklistBlockId((prev) => (prev === tempId ? created.id : prev));
    history.remapBlockId(tempId, created.id);
    history.markConfirmedStep({
      type: 'add',
      block: toSnapshotBlock(created.id, type, fallbackContent, targetIndex, fallbackContentJson),
      targetIndex,
    });

    const finalBlocks = blocksRef.current.map(b =>
      b.id === tempId
        ? {
            ...created,
            content: liveTempContent ?? fallbackContent,
            contentJson: liveTempContentJson ?? fallbackContentJson,
          }
        : b,
    );
    blocksRef.current = finalBlocks;
    setBlocks(finalBlocks);
    const nextNote = { ...noteRef.current, blocks: finalBlocks };
    noteRef.current = nextNote;
    onNoteUpdated(nextNote);
    setActiveMenuBlockId(prev => (prev === tempId ? created.id : prev));

    if (hasLiveDivergence && liveTempBlock) {
      await ApiClient.patchBlock(created.id, { contentJson: liveTempContentJson });
      if (!isNoteOpActive(opNoteId, opSessionVersion)) {
        return { createdId: created.id, stillPresent: false };
      }
      const liveIdx = Math.max(0, blocksRef.current.findIndex(b => b.id === created.id));
      history.markConfirmedStep({
        type: 'patch',
        block: toSnapshotBlock(created.id, type, liveTempContent, liveIdx, liveTempContentJson),
      });
    }

    return {
      createdId: created.id,
      stillPresent: blocksRef.current.some(b => b.id === created.id),
    };
  };

  const runDirectOrSerializedOp = (task: () => Promise<void>): Promise<void> => {
    if (isHistoryQueueBusy()) {
      return runSerializedStructuralOp(task);
    }
    const directPromise = task();
    return runSerializedStructuralOp(() => directPromise);
  };

  const persistTopLevelReorder = (
    opNoteId: string,
    opSessionVersion: number,
    orderedBlocks: BlockDto[],
  ) =>
    runDirectOrSerializedOp(async () => {
      if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
      const orderIds = orderedBlocks.map(b => resolveLiveBlockId(b.id));
      try {
        await ApiClient.reorderBlocks(opNoteId, orderIds);
        if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
        history.markConfirmedStep({ type: 'reorder', finalOrderIds: orderIds });
        setLastSaved(new Date());
      } catch (err) {
        console.error('Failed to reorder blocks', err);
      }
    });

  const handleDeleteBlock = async (blockId: string) => {
    const opNoteId = currentNoteIdRef.current;
    const opSessionVersion = noteSessionVersionRef.current;
    const liveBlockId = resolveLiveBlockId(blockId);
    clearBlockSaveTimer(blockId);
    const remaining = blocksRef.current.filter(b => b.id !== blockId && b.id !== liveBlockId);
    blocksRef.current = remaining;
    setBlocks(remaining);
    onNoteUpdated({ ...noteRef.current, blocks: remaining });
    history.recordSnapshot(toNoteSnapshot(noteRef.current.title, remaining), 'discrete');

    await runDirectOrSerializedOp(async () => {
      if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
      const resolvedDeleteId = resolveLiveBlockId(liveBlockId);
      try {
        await ApiClient.deleteBlock(resolvedDeleteId);
        if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
        history.markConfirmedStep({ type: 'delete', id: resolvedDeleteId });
        setLastSaved(new Date());
      } catch (err) {
        console.error('Failed to delete block', err);
      }
    });
  };

  const handleMoveBlock = async (index: number, direction: 'up' | 'down') => {
    const opNoteId = currentNoteIdRef.current;
    const opSessionVersion = noteSessionVersionRef.current;
    const currentBlocks = blocksRef.current;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= currentBlocks.length) return;

    const newBlocks = [...currentBlocks];
    const [moved] = newBlocks.splice(index, 1);
    newBlocks.splice(targetIndex, 0, moved);

    blocksRef.current = newBlocks;
    setBlocks(newBlocks);
    onNoteUpdated({ ...noteRef.current, blocks: newBlocks });
    history.recordSnapshot(toNoteSnapshot(noteRef.current.title, newBlocks), 'discrete');

    await persistTopLevelReorder(opNoteId, opSessionVersion, newBlocks);
  };

  const handleConvertBlock = async (
    blockId: string,
    targetType: BlockType,
    targetLevel?: 'paragraph' | 'h1' | 'h2' | 'h3',
    overrideContent?: any,
    autoFocusChecklist?: boolean,
  ) => {
    const opNoteId = currentNoteIdRef.current;
    const opSessionVersion = noteSessionVersionRef.current;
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
      handleBlockChange(blockId, newContent, { historyMode: 'discrete' });
      setActiveMenuBlockId(null);
      setMenuAnchorEl(null);
      return;
    }

    clearBlockSaveTimer(blockId);

    const toggleChildren: NestedBlock[] =
      currentBlock.type === 'toggle' && targetType !== 'toggle' && Array.isArray(parsedContent?.children)
        ? parsedContent.children
        : [];

    const newContentObj: any =
      overrideContent !== undefined
        ? overrideContent
        : currentBlock.type === 'toggle' && targetType !== 'toggle'
          ? convertBlockContent(
              'text',
              { text: parsedContent?.title || '', level: 'paragraph' },
              targetType as NestedBlockType,
              targetLevel
            )
          : convertBlockContent(
              currentBlock.type,
              parsedContent,
              targetType as NestedBlockType,
              targetLevel
            );

    const contentJson = JSON.stringify(newContentObj);
    const now = Date.now();
    const tempId = `temp-${now}`;
    const convertedBlock: any = {
      ...currentBlock,
      id: tempId,
      type: targetType,
      content: newContentObj,
      contentJson
    };

    const promotedChildren = toggleChildren.map((child, childIdx) => {
      const clonedContent = cloneBlockContentWithFreshIds(child.type, child.content);
      return {
        id: `temp-${now}-child-${childIdx}`,
        noteId: opNoteId,
        type: child.type,
        position: blockIndex + 1 + childIdx,
        content: clonedContent,
        contentJson: JSON.stringify(clonedContent),
        createdAt: '',
        updatedAt: '',
      };
    });

    const nextBlocks = [...blocksRef.current];
    nextBlocks.splice(blockIndex, 1, convertedBlock, ...promotedChildren);
    blocksRef.current = nextBlocks;
    if (autoFocusChecklist) {
      setAutoFocusChecklistBlockId(tempId);
    } else {
      setAutoFocusBlockId(tempId);
    }
    setBlocks(nextBlocks);
    onNoteUpdated({ ...noteRef.current, blocks: nextBlocks });
    history.recordSnapshot(toNoteSnapshot(noteRef.current.title, nextBlocks), 'discrete');
    setActiveMenuBlockId(null);
    setMenuAnchorEl(null);

    await runSerializedStructuralOp(async () => {
      if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
      const liveSourceId = resolveLiveBlockId(blockId);
      try {
        setIsSaving(true);
        await ApiClient.deleteBlock(liveSourceId);
        if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
        history.markConfirmedStep({ type: 'delete', id: liveSourceId });

        const created = await ApiClient.addBlock(opNoteId, targetType, contentJson, blockIndex);
        if (!isNoteOpActive(opNoteId, opSessionVersion)) return;

        const { stillPresent } = await finalizeOptimisticCreatedBlock({
          opNoteId,
          opSessionVersion,
          tempId,
          created,
          type: targetType,
          fallbackContent: newContentObj,
          fallbackContentJson: contentJson,
          targetIndex: blockIndex,
        });
        if (!isNoteOpActive(opNoteId, opSessionVersion)) return;

        let anyChildStillPresent = false;
        for (let i = 0; i < promotedChildren.length; i++) {
          const child = promotedChildren[i];
          const childTargetIdx = blockIndex + 1 + i;
          const createdChild = await ApiClient.addBlock(
            opNoteId,
            child.type,
            child.contentJson,
            childTargetIdx
          );
          if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
          const childRes = await finalizeOptimisticCreatedBlock({
            opNoteId,
            opSessionVersion,
            tempId: child.id,
            created: createdChild,
            type: child.type,
            fallbackContent: child.content,
            fallbackContentJson: child.contentJson,
            targetIndex: childTargetIdx,
          });
          if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
          if (childRes.stillPresent) anyChildStillPresent = true;
        }

        if (stillPresent || anyChildStillPresent) {
          const orderIds = blocksRef.current.map(b => b.id);
          await ApiClient.reorderBlocks(opNoteId, orderIds);
          if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
          history.markConfirmedStep({ type: 'reorder', finalOrderIds: orderIds });
        }
        setLastSaved(new Date());
      } catch (err) {
        console.error('Failed to convert block', err);
      } finally {
        if (currentNoteIdRef.current === opNoteId) {
          setIsSaving(false);
        }
      }
    });
  };

  const handleDuplicateBlock = async (blockId: string) => {
    const opNoteId = currentNoteIdRef.current;
    const opSessionVersion = noteSessionVersionRef.current;
    const blockIndex = blocksRef.current.findIndex(b => b.id === blockId);
    if (blockIndex === -1) return;
    const currentBlock = blocksRef.current[blockIndex];
    const rawContent = (currentBlock as any).contentJson ?? currentBlock.content;
    const clonedContent = cloneBlockContentWithFreshIds(currentBlock.type, rawContent);
    const clonedJson = JSON.stringify(clonedContent);

    await runSerializedStructuralOp(async () => {
      if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
      try {
        setIsSaving(true);
        const liveIdx = blocksRef.current.findIndex(b => b.id === resolveLiveBlockId(blockId));
        const insertAt = liveIdx !== -1 ? liveIdx + 1 : Math.min(blockIndex + 1, blocksRef.current.length);
        const created = await ApiClient.addBlock(opNoteId, currentBlock.type, clonedJson, insertAt);
        if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
        const newBlock: any = { ...created, content: clonedContent, contentJson: clonedJson };

        const latestBlocks = blocksRef.current;
        const clampedInsertAt = Math.min(insertAt, latestBlocks.length);
        const newBlocks = [...latestBlocks];
        newBlocks.splice(clampedInsertAt, 0, newBlock);
        blocksRef.current = newBlocks;
        setBlocks(newBlocks);
        onNoteUpdated({ ...noteRef.current, blocks: newBlocks });

        const nextSnapshot = toNoteSnapshot(noteRef.current.title, newBlocks);
        history.recordSnapshot(nextSnapshot, 'discrete');
        const addedSnapBlock = nextSnapshot.blocks[clampedInsertAt];
        if (addedSnapBlock) {
          history.markConfirmedStep({
            type: 'add',
            block: addedSnapBlock,
            targetIndex: clampedInsertAt,
          });
        }

        const orderIds = newBlocks.map(b => b.id);
        await ApiClient.reorderBlocks(opNoteId, orderIds);
        if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
        history.markConfirmedStep({ type: 'reorder', finalOrderIds: orderIds });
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
    });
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
    const opSessionVersion = noteSessionVersionRef.current;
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
    history.recordSnapshot(toNoteSnapshot(noteRef.current.title, nextBlocks), 'discrete');

    await runSerializedStructuralOp(async () => {
      if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
      const liveSourceId = resolveLiveBlockId(sourceBlockId);
      const liveTargetId = resolveLiveBlockId(targetBlockId);
      try {
        setIsSaving(true);
        await ApiClient.deleteBlock(liveSourceId);
        if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
        history.markConfirmedStep({ type: 'delete', id: liveSourceId });

        await ApiClient.deleteBlock(liveTargetId);
        if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
        history.markConfirmedStep({ type: 'delete', id: liveTargetId });

        const insertPos = targetIndex >= 0 ? targetIndex : 0;
        const created = await ApiClient.addBlock(opNoteId, 'columns', contentJson, insertPos);
        if (!isNoteOpActive(opNoteId, opSessionVersion)) return;

        const { stillPresent } = await finalizeOptimisticCreatedBlock({
          opNoteId,
          opSessionVersion,
          tempId,
          created,
          type: 'columns',
          fallbackContent: columnsContent,
          fallbackContentJson: contentJson,
          targetIndex: insertPos,
        });
        if (!isNoteOpActive(opNoteId, opSessionVersion)) return;

        if (stillPresent) {
          const orderIds = blocksRef.current.map(b => b.id);
          await ApiClient.reorderBlocks(opNoteId, orderIds);
          if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
          history.markConfirmedStep({ type: 'reorder', finalOrderIds: orderIds });
        }
        setLastSaved(new Date());
      } catch (err) {
        console.error('Failed to split blocks into columns', err);
      } finally {
        if (currentNoteIdRef.current === opNoteId) {
          setIsSaving(false);
        }
      }
    });
  };

  const handleUnwrapColumns = async (columnsBlockId: string, remaining: NestedBlock[]) => {
    clearBlockSaveTimer(columnsBlockId);
    if (remaining.length === 0) {
      await handleDeleteBlock(columnsBlockId);
      return;
    }

    const opNoteId = currentNoteIdRef.current;
    const opSessionVersion = noteSessionVersionRef.current;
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
    history.recordSnapshot(toNoteSnapshot(noteRef.current.title, nextBlocks), 'discrete');

    await runSerializedStructuralOp(async () => {
      if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
      const liveColumnsId = resolveLiveBlockId(columnsBlockId);
      try {
        setIsSaving(true);
        await ApiClient.deleteBlock(liveColumnsId);
        if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
        history.markConfirmedStep({ type: 'delete', id: liveColumnsId });

        let allStillPresent = true;
        for (let i = 0; i < remaining.length; i++) {
          const item = remaining[i];
          const itemJson = JSON.stringify(item.content);
          const created = await ApiClient.addBlock(opNoteId, item.type, itemJson, colIdx + i);
          if (!isNoteOpActive(opNoteId, opSessionVersion)) return;

          const { stillPresent } = await finalizeOptimisticCreatedBlock({
            opNoteId,
            opSessionVersion,
            tempId: tempIds[i],
            created,
            type: item.type,
            fallbackContent: item.content,
            fallbackContentJson: itemJson,
            targetIndex: colIdx + i,
          });
          if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
          if (!stillPresent) {
            allStillPresent = false;
          }
        }

        if (allStillPresent) {
          const orderIds = blocksRef.current.map(b => b.id);
          await ApiClient.reorderBlocks(opNoteId, orderIds);
          if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
          history.markConfirmedStep({ type: 'reorder', finalOrderIds: orderIds });
        }
        setLastSaved(new Date());
      } catch (err) {
        console.error('Failed to unwrap columns block', err);
      } finally {
        if (currentNoteIdRef.current === opNoteId) {
          setIsSaving(false);
        }
      }
    });
  };

  const handleMoveTopLevelBlockIntoNested = async (
    sourceBlockId: string,
    targetContainerId: string,
    slot: 'children' | 'left' | 'right',
    insertIndex: number
  ) => {
    if (!sourceBlockId || !targetContainerId || sourceBlockId === targetContainerId) return;

    const opNoteId = currentNoteIdRef.current;
    const opSessionVersion = noteSessionVersionRef.current;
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
    let updatedTargetType: BlockType = 'toggle';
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
        updatedTargetType = targetContainer.type;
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
        updatedTargetType = targetContainer.type;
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
            updatedTargetType = b.type;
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
            updatedTargetType = b.type;
            updatedTargetContent = { ...parsed, left: leftRes.next };
            break;
          }
          const rightRes = insertIntoNestedToggleById(right, targetContainerId, nestedBlock, insertIndex);
          if (rightRes.inserted) {
            updatedTopLevelId = b.id;
            updatedTargetType = b.type;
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
    history.recordSnapshot(toNoteSnapshot(noteRef.current.title, nextBlocks), 'discrete');

    setDraggedIndex(null);
    setDragOverIndex(null);
    setDragOverRightBlockId(null);
    clearActiveDrag();

    const capturedTargetId = updatedTopLevelId;
    const capturedTargetPos = Math.max(0, nextBlocks.findIndex(b => b.id === capturedTargetId));

    await runSerializedStructuralOp(async () => {
      if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
      const liveTargetId = resolveLiveBlockId(capturedTargetId);
      const liveSourceId = resolveLiveBlockId(sourceBlockId);
      try {
        setIsSaving(true);
        await ApiClient.patchBlock(liveTargetId, { contentJson });
        if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
        history.markConfirmedStep({
          type: 'patch',
          block: toSnapshotBlock(
            liveTargetId,
            updatedTargetType,
            updatedTargetContent,
            capturedTargetPos,
            contentJson,
          ),
        });

        await ApiClient.deleteBlock(liveSourceId);
        if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
        history.markConfirmedStep({ type: 'delete', id: liveSourceId });
        setLastSaved(new Date());
      } catch (err) {
        console.error('Failed to move block into nested container', err);
      } finally {
        if (currentNoteIdRef.current === opNoteId) {
          setIsSaving(false);
        }
      }
    });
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

  interface PatchedContainerUpdate {
    id: string;
    type: BlockType;
    content: unknown;
    contentJson: string;
  }

  const persistUnwrappedAndDeletedColumns = async (
    opNoteId: string,
    opSessionVersion: number,
    patchedContainers: PatchedContainerUpdate[],
    deletedColumnIds: string[],
    unwrappedGroups: UnwrappedGroup[]
  ): Promise<{ completed: boolean; allUnwrappedStillPresent: boolean }> => {
    for (const container of patchedContainers) {
      const liveContainerId = resolveLiveBlockId(container.id);
      await ApiClient.patchBlock(liveContainerId, { contentJson: container.contentJson });
      if (!isNoteOpActive(opNoteId, opSessionVersion)) {
        return { completed: false, allUnwrappedStillPresent: false };
      }
      history.markConfirmedStep({
        type: 'patch',
        block: toSnapshotBlock(
          liveContainerId,
          container.type,
          container.content,
          0,
          container.contentJson,
        ),
      });
    }
    for (const colId of deletedColumnIds) {
      const liveColId = resolveLiveBlockId(colId);
      await ApiClient.deleteBlock(liveColId);
      if (!isNoteOpActive(opNoteId, opSessionVersion)) {
        return { completed: false, allUnwrappedStillPresent: false };
      }
      history.markConfirmedStep({ type: 'delete', id: liveColId });
    }
    let allUnwrappedStillPresent = true;
    for (const group of unwrappedGroups) {
      for (let i = 0; i < group.items.length; i++) {
        const item = group.items[i];
        const itemJson = JSON.stringify(item.content);
        const created = await ApiClient.addBlock(
          opNoteId,
          item.type,
          itemJson,
          group.insertPosition + i
        );
        if (!isNoteOpActive(opNoteId, opSessionVersion)) {
          return { completed: false, allUnwrappedStillPresent: false };
        }
        const { stillPresent } = await finalizeOptimisticCreatedBlock({
          opNoteId,
          opSessionVersion,
          tempId: group.tempIds[i],
          created,
          type: item.type,
          fallbackContent: item.content,
          fallbackContentJson: itemJson,
          targetIndex: group.insertPosition + i,
        });
        if (!isNoteOpActive(opNoteId, opSessionVersion)) {
          return { completed: false, allUnwrappedStillPresent: false };
        }
        if (!stillPresent) {
          allUnwrappedStillPresent = false;
        }
      }
    }
    return { completed: true, allUnwrappedStillPresent };
  };

  const removeNestedFromTopLevelContainers = (
    currentBlocks: BlockDto[],
    sourceId: string,
    targetIndexForMapping = 0
  ) => {
    const patchedContainers: PatchedContainerUpdate[] = [];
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
          patchedContainers.push({ id: b.id, type: b.type, content: nextContent, contentJson });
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
          patchedContainers.push({ id: b.id, type: b.type, content: nextContent, contentJson });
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

    const patchedContainers: PatchedContainerUpdate[] = [];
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
        patchedContainers.push({ id: b.id, type: b.type, content: parsed, contentJson });
        updatedBlocks.push({ ...b, content: parsed, contentJson } as any);
      } else {
        updatedBlocks.push(b);
      }
    }

    if (!didMutate) return;

    const opNoteId = currentNoteIdRef.current;
    const opSessionVersion = noteSessionVersionRef.current;
    setDragOverIndex(null);
    setDragOverRightBlockId(null);
    clearActiveDrag();
    blocksRef.current = updatedBlocks;
    setBlocks(updatedBlocks);
    onNoteUpdated({ ...noteRef.current, blocks: updatedBlocks });
    history.recordSnapshot(toNoteSnapshot(noteRef.current.title, updatedBlocks), 'discrete');

    await runSerializedStructuralOp(async () => {
      if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
      try {
        setIsSaving(true);
        const { completed, allUnwrappedStillPresent } = await persistUnwrappedAndDeletedColumns(
          opNoteId,
          opSessionVersion,
          patchedContainers,
          deletedColumnIds,
          unwrappedGroups
        );
        if (!completed || !isNoteOpActive(opNoteId, opSessionVersion)) return;
        if ((deletedColumnIds.length > 0 || unwrappedGroups.length > 0) && allUnwrappedStillPresent) {
          onNoteUpdated({ ...noteRef.current, blocks: blocksRef.current });
          const orderIds = blocksRef.current.map(b => b.id);
          await ApiClient.reorderBlocks(opNoteId, orderIds);
          if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
          history.markConfirmedStep({ type: 'reorder', finalOrderIds: orderIds });
        }
        setLastSaved(new Date());
      } catch (err) {
        console.error('Failed to move nested block between containers', err);
      } finally {
        if (currentNoteIdRef.current === opNoteId) {
          setIsSaving(false);
        }
      }
    });
  };

  const handleSplitNestedIntoColumns = async (targetBlockId: string, nestedSource: NestedBlock) => {
    if (!targetBlockId || !nestedSource?.id || !nestedSource?.type) return;
    const opNoteId = currentNoteIdRef.current;
    const opSessionVersion = noteSessionVersionRef.current;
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
    history.recordSnapshot(toNoteSnapshot(noteRef.current.title, nextBlocks), 'discrete');

    await runSerializedStructuralOp(async () => {
      if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
      const liveTargetId = resolveLiveBlockId(targetBlockId);
      try {
        setIsSaving(true);
        const { completed } = await persistUnwrappedAndDeletedColumns(
          opNoteId,
          opSessionVersion,
          patchedContainers,
          deletedColumnIds,
          unwrappedGroups
        );
        if (!completed || !isNoteOpActive(opNoteId, opSessionVersion)) return;

        await ApiClient.deleteBlock(liveTargetId);
        if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
        history.markConfirmedStep({ type: 'delete', id: liveTargetId });

        const created = await ApiClient.addBlock(
          opNoteId,
          'columns',
          contentJson,
          targetIndex
        );
        if (!isNoteOpActive(opNoteId, opSessionVersion)) return;

        const { stillPresent } = await finalizeOptimisticCreatedBlock({
          opNoteId,
          opSessionVersion,
          tempId,
          created,
          type: 'columns',
          fallbackContent: columnsContent,
          fallbackContentJson: contentJson,
          targetIndex,
        });
        if (!isNoteOpActive(opNoteId, opSessionVersion)) return;

        if (stillPresent) {
          const orderIds = blocksRef.current.map(b => b.id);
          await ApiClient.reorderBlocks(opNoteId, orderIds);
          if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
          history.markConfirmedStep({ type: 'reorder', finalOrderIds: orderIds });
        }
        setLastSaved(new Date());
      } catch (err) {
        console.error('Failed to split nested block into columns', err);
      } finally {
        if (currentNoteIdRef.current === opNoteId) {
          setIsSaving(false);
        }
      }
    });
  };

  const handleDrop = async (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    const opNoteId = currentNoteIdRef.current;
    const opSessionVersion = noteSessionVersionRef.current;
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
      history.recordSnapshot(toNoteSnapshot(noteRef.current.title, nextBlocks), 'discrete');

      const capturedType = nestedSource.type;
      await runSerializedStructuralOp(async () => {
        if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
        try {
          setIsSaving(true);
          const { completed } = await persistUnwrappedAndDeletedColumns(
            opNoteId,
            opSessionVersion,
            patchedContainers,
            deletedColumnIds,
            unwrappedGroups
          );
          if (!completed || !isNoteOpActive(opNoteId, opSessionVersion)) return;

          const created = await ApiClient.addBlock(
            opNoteId,
            capturedType,
            contentJson,
            insertIdx
          );
          if (!isNoteOpActive(opNoteId, opSessionVersion)) return;

          const { stillPresent } = await finalizeOptimisticCreatedBlock({
            opNoteId,
            opSessionVersion,
            tempId,
            created,
            type: capturedType,
            fallbackContent: contentObj,
            fallbackContentJson: contentJson,
            targetIndex: insertIdx,
          });
          if (!isNoteOpActive(opNoteId, opSessionVersion)) return;

          if (stillPresent) {
            const orderIds = blocksRef.current.map(b => b.id);
            await ApiClient.reorderBlocks(opNoteId, orderIds);
            if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
            history.markConfirmedStep({ type: 'reorder', finalOrderIds: orderIds });
          }
          setLastSaved(new Date());
        } catch (err) {
          console.error('Failed to move nested block to top-level', err);
        } finally {
          if (currentNoteIdRef.current === opNoteId) {
            setIsSaving(false);
          }
        }
      });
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
    history.recordSnapshot(toNoteSnapshot(noteRef.current.title, newBlocks), 'discrete');

    await persistTopLevelReorder(opNoteId, opSessionVersion, newBlocks);
  };

  // Slash command handler
  const handleSlashCommand = (
    blockId: string,
    option: SlashCommandOption,
    remainingText?: string,
  ) => {
    if (option.type === 'text') {
      handleBlockChange(
        blockId,
        { text: '', level: option.level || 'paragraph' },
        { historyMode: 'discrete' },
      );
      return;
    }
    if (option.type === 'checklist') {
      const emptyChecklistContent = {
        items: [{ id: Math.random().toString(36).substring(2, 9), text: '', checked: false }],
      };
      const cleaned = remainingText?.trim() ?? '';
      if (cleaned.length > 0) {
        const blockIndex = blocksRef.current.findIndex((b) => b.id === blockId);
        const insertIndex = blockIndex === -1 ? blocksRef.current.length : blockIndex + 1;
        const opNoteId = currentNoteIdRef.current;
        const opSessionVersion = noteSessionVersionRef.current;
        const contentJson = JSON.stringify(emptyChecklistContent);
        const tempId = `temp-${Date.now()}`;
        const optimisticChecklist: any = {
          id: tempId,
          noteId: opNoteId,
          type: 'checklist',
          position: insertIndex,
          content: emptyChecklistContent,
          contentJson,
          createdAt: '',
          updatedAt: '',
        };
        const nextBlocks = [...blocksRef.current];
        nextBlocks.splice(insertIndex, 0, optimisticChecklist);
        blocksRef.current = nextBlocks;
        setAutoFocusChecklistBlockId(tempId);
        setBlocks(nextBlocks);
        const nextNote = { ...noteRef.current, blocks: nextBlocks };
        noteRef.current = nextNote;
        onNoteUpdated(nextNote);
        history.recordSnapshot(toNoteSnapshot(noteRef.current.title, nextBlocks), 'discrete');

        void runSerializedStructuralOp(async () => {
          if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
          try {
            setIsSaving(true);
            const created = await ApiClient.addBlock(opNoteId, 'checklist', contentJson, insertIndex);
            if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
            const { stillPresent } = await finalizeOptimisticCreatedBlock({
              opNoteId,
              opSessionVersion,
              tempId,
              created,
              type: 'checklist',
              fallbackContent: emptyChecklistContent,
              fallbackContentJson: contentJson,
              targetIndex: insertIndex,
            });
            if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
            if (stillPresent) {
              const orderIds = blocksRef.current.map((b) => b.id);
              await ApiClient.reorderBlocks(opNoteId, orderIds);
              if (!isNoteOpActive(opNoteId, opSessionVersion)) return;
              history.markConfirmedStep({ type: 'reorder', finalOrderIds: orderIds });
            }
            setLastSaved(new Date());
          } catch (err) {
            console.error('Failed to insert slash checklist block', err);
          } finally {
            if (currentNoteIdRef.current === opNoteId) {
              setIsSaving(false);
            }
          }
        });
        return;
      }

      void handleConvertBlock(blockId, 'checklist', undefined, emptyChecklistContent, true);
      return;
    }
    if (option.type === 'task_table') {
      const dueDate = dailyIsoDate ?? getTodayIsoDate();
      void handleConvertBlock(blockId, 'task_table', undefined, {
        columns: ['Task'],
        rows: [{ id: generateBlockId(), checked: false, cells: [''], dueDate }],
        hasHeaderRow: true,
        fitToWidth: false,
      });
      return;
    }
    if (
      option.type === 'table' ||
      option.type === 'image'
    ) {
      void handleConvertBlock(blockId, option.type);
      return;
    }
    // Keep the existing add-new-block behavior for the remaining slash targets.
    void handleDeleteBlock(blockId);
    void handleAddBlock(option.type);
  };

  // Canvas click to add block anywhere (Notion style)
  const handleCanvasClick = (e: React.MouseEvent) => {
    if (noteRef.current.accessLevel === 'view') return;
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
    if (noteRef.current.accessLevel === 'view') return;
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

  const { isDark } = useTheme();
  const effectiveIsDark = isStickyMode ? true : isDark;
  const noteCardBackgrounds = getNoteCardBackgrounds(note.color);
  const modalBg = effectiveIsDark ? noteCardBackgrounds.dark : noteCardBackgrounds.light;
  const isLightDarkBg = !effectiveIsDark && isDarkColorHex(modalBg);
  const noteSpace = spacesList.find(s => s.id === note.spaceId);
  const noteMetrics = computeNoteMetrics(blocks);
  const outgoingMentions = noteMetrics.outgoingMentions;
  const isColoredNote = Boolean(
    note.color &&
    note.color.toLowerCase() !== '#ffffff' &&
    note.color.toLowerCase() !== '#fff'
  );
  const paperBg = effectiveIsDark
    ? isColoredNote
      ? `color-mix(in srgb, ${modalBg} 18%, var(--solid))`
      : 'var(--solid)'
    : modalBg;

  const dialogContent = (
    <>
      {/* Modal / Page Header */}
      <div
        data-testid="note-editor-header"
        onPointerDown={isStickyMode ? onStickyHeaderPointerDown : undefined}
        onDoubleClick={(e) => {
          if (!isStickyMode || !onToggleMaximizeSticky) return;
          if ((e.target as HTMLElement).closest('button, input, a, select, textarea, [data-no-drag]')) return;
          onToggleMaximizeSticky();
        }}
        className={`relative z-20 flex shrink-0 items-center justify-between border-b border-notebook-line transition-colors ${
          isStickyMode ? 'h-[42px] px-3 select-none cursor-grab active:cursor-grabbing' : 'px-4 py-3 sm:px-8'
        }`}
      >
        <div className="flex items-center flex-1 min-w-0 mr-2 gap-1.5">
          {/* Button to toggle master sidebar */}
          {!isStickyMode && onToggleMasterSidebar && (
            <button
              type="button"
              onClick={onToggleMasterSidebar}
              title={isMasterSidebarOpen ? "Collapse sidebar (Ctrl+\\)" : "Expand sidebar (Ctrl+\\)"}
              aria-label={isMasterSidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
              className={`shrink-0 rounded-xl p-2 transition hover:bg-notebook-soft ${
                isMasterSidebarOpen ? 'text-notebook-accent' : 'text-notebook-muted'
              }`}
            >
              <PanelLeft className="w-4 h-4" />
            </button>
          )}

          {/* Back to All notes button */}
          {!isStickyMode && (
            <button
              type="button"
              onClick={onClose}
              className="back inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[12px] text-sm font-medium text-notebook-accent hover:bg-notebook-soft transition cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>All notes</span>
            </button>
          )}

          {isStickyMode && (
            <div className="flex items-center flex-1 min-w-0 gap-2">
              <span
                data-testid="sticky-header-color-dot"
                className="inline-block w-2.5 h-2.5 rounded-full shrink-0 border border-white/25"
                style={{
                  backgroundColor: isColoredNote ? note.color : '#8cc8ff',
                  boxShadow: `0 0 8px ${isColoredNote ? note.color : '#8cc8ff'}80`,
                }}
                aria-hidden="true"
              />
              <input
                type="text"
                data-no-drag="true"
                aria-label="Sticky note title"
                value={note.title}
                placeholder="Untitled"
                readOnly={isViewOnly}
                size={Math.max(6, Math.min(26, (note.title || 'Untitled').length + 1))}
                onChange={(e) => {
                  if (!isViewOnly) handleTitleChange(e.target.value);
                }}
                className="w-auto max-w-[52%] min-w-[56px] bg-transparent border-none text-[13px] font-semibold text-white placeholder:text-white/40 focus:outline-none truncate cursor-text"
              />
            </div>
          )}

          {/* Notion-style Breadcrumb in embedded mode */}
          {!isStickyMode && isEmbedded && (
            <div className="hidden sm:flex shrink-0 items-center gap-1.5 text-xs text-notebook-muted">
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer font-medium transition hover:text-notebook-ink"
              >
                Notes
              </button>
              <span>/</span>
            </div>
          )}
        </div>

        <div
          data-no-drag={isStickyMode ? 'true' : undefined}
          className="flex items-center gap-1 sm:gap-1.5 ml-2 shrink-0"
        >
          {!isStickyMode && !isViewOnly && (
            <button
              type="button"
              data-testid="formatting-bar-toggle"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setIsFormattingBarOpen((prev) => !prev)}
              title="Text formatting"
              aria-label="Text formatting"
              aria-expanded={isFormattingBarOpen}
              className={`rounded-xl p-2 transition hover:bg-notebook-soft ${
                isFormattingBarOpen
                  ? 'bg-notebook-soft text-notebook-ink'
                  : 'text-notebook-muted'
              }`}
            >
              <ALargeSmall className="w-4 h-4" />
            </button>
          )}

          {!isStickyMode && isOwner && (
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              title="Share note"
              aria-label="Share note"
              className="relative rounded-xl p-2 text-notebook-muted transition hover:bg-notebook-soft hover:text-notebook-ink"
            >
              <Share2 className="w-4 h-4" />
              {(note.shareCount ?? 0) > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-1 rounded-full bg-[var(--accent)] text-white text-[9px] font-bold flex items-center justify-center">
                  {note.shareCount}
                </span>
              )}
            </button>
          )}

          {!isStickyMode && isOwner && (
            <button
              type="button"
              onClick={handlePinToggle}
              title={note.isPinned ? 'Unpin' : 'Pin note'}
              aria-label={note.isPinned ? 'Unpin' : 'Pin note'}
              className={`rounded-xl p-2 transition hover:bg-notebook-soft ${note.isPinned ? 'text-notebook-ink' : 'text-notebook-muted'}`}
            >
              <Pin className={`w-4 h-4 ${note.isPinned ? 'fill-notebook-ink' : ''}`} />
            </button>
          )}

          {/* Color Palette */}
          {!isStickyMode && !isViewOnly && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setColorPickerAnchor((prev) => (prev === 'header' ? null : 'header'))}
                title="Color palette"
                aria-label="Change color"
                className="rounded-xl p-2 text-notebook-muted transition hover:bg-notebook-soft hover:text-notebook-ink"
              >
                <Palette className="w-4 h-4" />
              </button>
              {colorPickerAnchor === 'header' && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setColorPickerAnchor(null)} />
                  <div className="absolute top-12 right-0 z-50">
                    <ColorPicker
                      currentColor={note.color}
                      onSelectColor={(hex) => {
                        handleColorChange(hex);
                        setColorPickerAnchor(null);
                      }}
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {/* Three-Dot Actions Menu */}
          <NoteActionsMenu
            note={note}
            spaces={spacesList}
            onArchiveToggle={handleArchiveCurrentNote}
            onDelete={handleDeleteCurrentNote}
            onMoveToSpace={handleMoveToSpace}
            onShare={isOwner ? () => setShareModalOpen(true) : undefined}
            isFullWidth={isFullWidth}
            onToggleFullWidth={handleToggleFullWidth}
            isStickyMode={isStickyMode}
            alwaysOnTop={alwaysOnTop}
            onToggleAlwaysOnTop={onToggleAlwaysOnTop}
            onToggleFormattingBar={isStickyMode && !isViewOnly ? () => setIsFormattingBarOpen((prev) => !prev) : undefined}
            isFormattingBarOpen={isFormattingBarOpen}
            onSelectColor={isStickyMode && !isViewOnly ? handleColorChange : undefined}
            selectedColor={note.color}
          />

          {!isStickyMode && (
            <>
              {/* Fullscreen Toggle */}
              <button
                type="button"
                onClick={handleToggleFullscreen}
                title={isFullscreen ? 'Exit full screen' : 'Full screen'}
                aria-label={isFullscreen ? 'Exit full screen' : 'Full screen'}
                className="rounded-xl p-2 text-notebook-muted transition hover:bg-notebook-soft hover:text-notebook-ink"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>

              {/* Close */}
              <button
                type="button"
                onClick={onClose}
                title="Close"
                aria-label="Close"
                className="rounded-xl p-2 text-notebook-muted transition hover:bg-notebook-soft hover:text-notebook-ink"
              >
                <X className="w-5 h-5" />
              </button>
            </>
          )}

          {isStickyMode && stickyHeaderControls}
        </div>
      </div>

      {/* Collapsible Header Formatting Bar */}
      {!isViewOnly && (
        <FormattingBar
          isOpen={isFormattingBarOpen}
          activeState={formatting.activeState}
          onApplyStyle={formatting.applyStyle}
          onApplyBgColor={formatting.applyBgColor}
          onClearFormatting={formatting.clearFormatting}
          canUndo={history.canUndo}
          canRedo={history.canRedo}
          onUndo={handleUndo}
          onRedo={handleRedo}
          className="sm:px-8 shrink-0 z-30"
        />
      )}

      {/* Layout Body: Content Area */}
      <div className="relative flex-1 flex flex-col overflow-hidden min-h-0 w-full h-full">
        {/* Scrollable Block List: in sticky mode, zoom applies only to the note canvas so header & controls stay razor-sharp 1:1 */}
        <div
          data-testid={isStickyMode ? 'sticky-scaled-content' : undefined}
          data-sticky-scale={isStickyMode ? stickyScale.toFixed(2) : undefined}
          className={
            isStickyMode
              ? 'sticky-scaled-content flex-1 min-h-0 flex flex-col overflow-hidden'
              : 'flex-1 min-h-0 flex flex-col overflow-hidden w-full h-full'
          }
          style={
            isStickyMode
              ? ({
                  '--sticky-scale': stickyScale.toFixed(2),
                  zoom: stickyScale.toFixed(2),
                  width: `${(100 / stickyScale).toFixed(4)}%`,
                  height: `${(100 / stickyScale).toFixed(4)}%`,
                } as React.CSSProperties)
              : undefined
          }
        >
        <div
          data-testid="modal-editor-content-area"
          onPaste={isViewOnly ? undefined : handleCanvasPaste}
          className="flex-1 min-w-0 w-full h-full overflow-y-auto custom-scrollbar flex flex-col"
        >
          <div
            data-testid="note-content-column"
            className={`flex-1 flex flex-col w-full transition-all duration-300 ease-in-out ${
              isStickyMode
                ? 'pt-2.5 pb-16 px-3.5'
                : isFullWidth
                ? 'pt-6 pb-20 w-full max-w-full px-8 sm:px-12 md:px-16'
                : 'pt-6 pb-20 max-w-4xl mx-auto px-4 sm:px-8'
            }`}
          >
            <div className="edwrap flex-1 flex flex-col">
              <div className="min-w-0 flex-1 flex flex-col">
                <article className="paper relative flex-1 flex flex-col transition-colors duration-300">
                  {isStickyMode && !isOwner && (
                    <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center rounded-full bg-white/10 px-2.5 py-0.5 font-medium text-white/90">
                        {isViewOnly ? 'View only' : 'Can edit'}
                      </span>
                      {(note.ownerName || note.ownerEmail) && (
                        <span className="text-white/60">
                          Shared by {note.ownerName || note.ownerEmail}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Hero header inside .paper (omitted in sticky mode) */}
                  {!isStickyMode && (
                  <div className="hero mb-4 pt-1 pb-1">
                    <input
                      type="text"
                      value={note.title}
                      placeholder="Title"
                      aria-label="Note title"
                      readOnly={isViewOnly}
                      onChange={(e) => {
                        if (!isViewOnly) handleTitleChange(e.target.value);
                      }}
                      className="ttl mb-1.5 w-full border-none bg-transparent text-[clamp(22px,3vw,26px)] font-bold leading-tight tracking-[-0.025em] text-notebook-ink placeholder:text-notebook-muted focus:outline-none"
                    />
                    {!isOwner && (
                      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center rounded-full bg-notebook-soft px-2.5 py-0.5 font-medium text-notebook-ink">
                          {isViewOnly ? 'View only' : 'Can edit'}
                        </span>
                        {(note.ownerName || note.ownerEmail) && (
                          <span className="text-notebook-muted">
                            Shared by {note.ownerName || note.ownerEmail}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="meta mb-3 flex flex-wrap items-center gap-2 text-[13px] text-notebook-muted">
                      <span className="chip inline-flex items-center gap-1.5 rounded-full bg-notebook-soft px-2.5 py-0.5 text-[12.5px] text-notebook-ink">
                        <i
                          className="inline-block h-2 w-2 rounded-[3px]"
                          style={{
                            backgroundColor: noteSpace
                              ? getSpaceDotColor(noteSpace.id)
                              : 'var(--muted)',
                          }}
                          aria-hidden="true"
                        />
                        <span>{noteSpace ? noteSpace.name : 'No space'}</span>
                      </span>

                      {!isViewOnly && (
                        <span className="relative inline-block">
                          <button
                            type="button"
                            onClick={() =>
                              setColorPickerAnchor((prev) => (prev === 'hero' ? null : 'hero'))
                            }
                            aria-label="Note color"
                            className="chip inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-notebook-soft px-2.5 py-0.5 text-[12.5px] text-notebook-ink transition hover:opacity-85"
                          >
                            <i
                              className="inline-block h-2 w-2 rounded-full"
                              style={{
                                background:
                                  'conic-gradient(#ff7a8a,#ffd166,#6ee7b7,#7dd3fc,#c4b5fd,#ff7a8a)',
                              }}
                              aria-hidden="true"
                            />
                            <span>Color</span>
                          </button>
                          {colorPickerAnchor === 'hero' && (
                            <>
                              <div
                                className="fixed inset-0 z-40"
                                onClick={() => setColorPickerAnchor(null)}
                              />
                              <div className="absolute left-0 top-9 z-50">
                                <ColorPicker
                                  currentColor={note.color}
                                  onSelectColor={(hex) => {
                                    handleColorChange(hex);
                                    setColorPickerAnchor(null);
                                  }}
                                />
                              </div>
                            </>
                          )}
                        </span>
                      )}

                      <span
                        data-testid="hero-stat-tasks"
                        className="stat inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium text-[var(--n-ink)]"
                        style={{ backgroundColor: 'var(--n-lemon, #fff8b8)' }}
                      >
                        Tasks <b>{noteMetrics.doneTasks}/{noteMetrics.totalTasks}</b>
                        <span className="pb inline-block h-1 w-[34px] overflow-hidden rounded-full bg-black/15">
                          <i
                            className="block h-full rounded-full bg-[var(--n-ink)] transition-all duration-300"
                            style={{
                              width: `${
                                noteMetrics.totalTasks
                                  ? Math.round((noteMetrics.doneTasks / noteMetrics.totalTasks) * 100)
                                  : 0
                              }%`,
                            }}
                          />
                        </span>
                      </span>

                      <span className="relative inline-block">
                        <button
                          type="button"
                          data-testid="hero-stat-linked"
                          aria-label="Backlinked notes"
                          aria-expanded={showBacklinksMenu}
                          aria-haspopup="menu"
                          onClick={handleToggleHeroBacklinks}
                          className="stat inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium text-[var(--n-ink)] transition hover:opacity-85"
                          style={{ backgroundColor: 'var(--n-lilac, #e9d5ff)' }}
                        >
                          <Link2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <b>{noteMetrics.linkCount}</b> linked
                        </button>
                        {showBacklinksMenu && (
                          <>
                            <div
                              data-testid="hero-backlinks-backdrop"
                              className="fixed inset-0 z-40"
                              onClick={() => setShowBacklinksMenu(false)}
                            />
                            <div
                              role="menu"
                              aria-label="Backlinked notes"
                              className="absolute left-0 top-8 z-50 w-72 rounded-2xl border border-notebook-line bg-notebook-solid/95 backdrop-blur-xl p-2 shadow-xl"
                            >
                              <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-notebook-muted flex items-center gap-1.5">
                                <Link2 className="w-3 h-3 text-[var(--accent)]" />
                                <span>Linked from</span>
                              </div>
                              {heroBacklinksLoading ? (
                                <p className="px-2.5 py-2 text-xs text-notebook-muted">Loading...</p>
                              ) : heroBacklinks.length === 0 ? (
                                <p className="px-2.5 py-2 text-xs text-notebook-muted">
                                  No notes link to this note yet.
                                </p>
                              ) : (
                                <div className="max-h-56 overflow-y-auto space-y-1">
                                  {heroBacklinks.map((b) => (
                                    <button
                                      key={b.id}
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setShowBacklinksMenu(false);
                                        handleOpenNote(b.id);
                                      }}
                                      className="w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-notebook-ink hover:bg-notebook-soft transition-colors"
                                    >
                                      <span className="truncate">{b.title || 'Untitled Note'}</span>
                                      <ArrowRight className="w-3.5 h-3.5 text-notebook-muted shrink-0" />
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          </>
                        )}
                      </span>

                      <span
                        data-testid="hero-stat-words"
                        className="stat inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium text-[var(--n-ink)]"
                        style={{ backgroundColor: 'var(--n-sky, #bae6fd)' }}
                      >
                        <b>{noteMetrics.wordCount}</b> words
                      </span>

                      <span>{formatEditedAgo(note.updatedAt)}</span>
                    </div>
                  </div>
                  )}

                  {dailyIsoDate && !blocks.some((b) => b.type === 'task_table') && dueTasks.length > 0 && (
                    <div
                      ref={(el) => {
                        if (!el) return;
                        if (isViewOnly) el.setAttribute('inert', '');
                        else el.removeAttribute('inert');
                      }}
                      aria-readonly={isViewOnly || undefined}
                      className={`mb-3 ${isViewOnly ? 'pointer-events-none select-text' : ''}`}
                    >
                      <TaskTableBlock
                        content={{ columns: ['Task'], rows: [] }}
                        onChange={() => undefined}
                        highlightDueDate={dailyIsoDate}
                        syncedRows={dueTasks}
                        onToggleSyncedRow={isViewOnly ? undefined : handleToggleSyncedTask}
                        onRescheduleSyncedRow={isViewOnly ? undefined : handleRescheduleSyncedTask}
                        onEditSyncedRowCells={isViewOnly ? undefined : handleEditSyncedRowCells}
                        onOpenSourceNote={handleOpenNote}
                      />
                    </div>
                  )}

                  {loading ? (
                    <div className="py-12 text-center text-xs text-notebook-muted">Loading blocks...</div>
            ) : (
              <div
                ref={(el) => {
                  if (!el) return;
                  if (isViewOnly) el.setAttribute('inert', '');
                  else el.removeAttribute('inert');
                }}
                aria-readonly={isViewOnly || undefined}
                onFocusCapture={
                  isViewOnly
                    ? (e) => {
                        if (e.target instanceof HTMLElement) {
                          e.target.blur();
                        }
                      }
                    : undefined
                }
                onBeforeInputCapture={
                  isViewOnly
                    ? (e) => {
                        e.preventDefault();
                      }
                    : undefined
                }
                onKeyDownCapture={
                  isViewOnly
                    ? (e) => {
                        if (
                          e.key !== 'Escape' &&
                          e.key !== 'Tab' &&
                          !((e.ctrlKey || e.metaKey) && (e.key === 'c' || e.key === 'C' || e.key === 'a' || e.key === 'A'))
                        ) {
                          e.preventDefault();
                        }
                      }
                    : undefined
                }
                className={`${isStickyMode ? 'space-y-1' : 'space-y-1.5'} ${isViewOnly ? 'pointer-events-none select-text' : ''}`}
                onDragOver={isViewOnly ? undefined : handleContainerDragOver}
                onDrop={isViewOnly ? undefined : handleContainerDrop}
                onDragLeave={isViewOnly ? undefined : handleContainerDragLeave}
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
                  } else if (block.type === 'task_table') {
                    parsedContent = {
                      ...parsedContent,
                      columns: Array.isArray(parsedContent.columns) && parsedContent.columns.length ? parsedContent.columns : ['Task'],
                      rows: Array.isArray(parsedContent.rows) ? parsedContent.rows : []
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
                      className={`group relative flex items-start ${
                        isStickyMode ? 'py-0.5 pl-1 pr-0.5 rounded-lg' : 'gap-1 py-0.5 px-1 rounded-xl'
                      } transition-all ${
                        draggedIndex === idx ? 'opacity-40 ring-1 ring-inset ring-stone-300 dark:ring-stone-700' : ''
                      }`}
                    >
                      {dragOverIndex === idx && (
                        <DropIndicatorLine testId="drag-indicator-line" position="top" className="mx-2" />
                      )}
                      {idx === blocks.length - 1 && dragOverIndex === blocks.length && (
                        <DropIndicatorLine testId="drag-indicator-line" position="bottom" className="mx-2" />
                      )}
                        {/* Notion Style Grip Handle & Menu (overlay-flush in sticky mode so content spans full width) */}
                        {block.type !== 'columns' && (
                          <div
                            className={
                              isStickyMode
                                ? 'absolute -left-3.5 top-1 flex items-center z-10'
                                : 'relative pt-1 flex items-center'
                            }
                          >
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
                              className="cursor-grab select-none rounded-md p-1 text-notebook-muted opacity-0 transition hover:bg-notebook-canvas/60 hover:text-notebook-ink focus:opacity-100 active:cursor-grabbing group-hover:opacity-100"
                              title="Drag to move or click for options"
                              aria-label="Drag to move or click for options"
                            >
                              <GripVertical className="w-3.5 h-3.5 pointer-events-none" />
                            </div>

                            {/* Block Options Popover */}
                            {isMenuOpen && (
                              <BlockActionsMenu
                                allowToggle={true}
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
                        )}

                      {/* Block Component */}
                      <div className="flex-1 min-w-0">
                        {block.type === 'text' && (
                          <TextBlock
                            content={parsedContent}
                            onChange={(updated, historyMode) =>
                              handleBlockChange(
                                block.id,
                                updated,
                                historyMode ? { historyMode } : undefined,
                              )
                            }
                            onSlashCommand={(opt, remainingText) =>
                              handleSlashCommand(block.id, opt, remainingText)
                            }
                            notes={allNotes}
                            onOpenNote={handleOpenNote}
                          />
                        )}
                        {block.type === 'checklist' && (
                          <ChecklistBlock
                            content={parsedContent}
                            autoFocusFirstItem={autoFocusChecklistBlockId === block.id}
                            onChange={(updated, historyMode) =>
                              handleBlockChange(
                                block.id,
                                updated,
                                historyMode ? { historyMode } : undefined,
                              )
                            }
                          />
                        )}
                        {block.type === 'table' && (
                          <TableBlock
                            content={parsedContent}
                            onChange={(updated) => handleBlockChange(block.id, updated)}
                          />
                        )}
                        {block.type === 'task_table' && (
                          <TaskTableBlock
                            content={parsedContent}
                            onChange={(updated) => handleBlockChange(block.id, updated)}
                            highlightDueDate={dailyIsoDate}
                            syncedRows={
                              blocks.find((b) => b.type === 'task_table')?.id === block.id
                                ? dueTasks
                                : undefined
                            }
                            onToggleSyncedRow={isViewOnly ? undefined : handleToggleSyncedTask}
                            onRescheduleSyncedRow={isViewOnly ? undefined : handleRescheduleSyncedTask}
                            onEditSyncedRowCells={isViewOnly ? undefined : handleEditSyncedRowCells}
                            onOpenSourceNote={handleOpenNote}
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
                            onChange={(updated, historyMode) =>
                              handleBlockChange(
                                block.id,
                                updated,
                                historyMode ? { historyMode } : undefined,
                              )
                            }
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
                            highlightDueDate={dailyIsoDate}
                          />
                        )}
                        {block.type === 'columns' && (
                          <ColumnsBlock
                            content={parsedContent}
                            onChange={(updated, historyMode) =>
                              handleBlockChange(
                                block.id,
                                updated,
                                historyMode ? { historyMode } : undefined,
                              )
                            }
                            onUnwrap={(remaining) => handleUnwrapColumns(block.id, remaining)}
                            noteId={note.id}
                            onOpenNote={handleOpenNote}
                            notes={allNotes}
                            highlightDueDate={dailyIsoDate}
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
                            <div className="pointer-events-none h-full w-1 rounded-full bg-blue-500 shadow-[0_0_6px_rgba(59,130,246,0.45)]" />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                {!isViewOnly && blocks.length > 0 && (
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
            className={`flex-1 min-h-[56px] pb-4 pt-1 ${isViewOnly ? 'cursor-default' : 'cursor-text'}`}
            onClick={isViewOnly ? undefined : handleCanvasClick}
            onDragOver={isViewOnly ? undefined : (e) => {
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
            onDragLeave={isViewOnly ? undefined : (e) => {
              if (!e.relatedTarget || !e.currentTarget.contains(e.relatedTarget as Node)) {
                if (dragOverIndex === blocks.length) {
                  setDragOverIndex(null);
                }
              }
            }}
            onDrop={isViewOnly ? undefined : (e) => {
              const sourceIdx = resolveTopLevelSourceIndex(e);
              const nested = sourceIdx === null && isNestedDragEvent(e);
              if (sourceIdx !== null || nested) {
                void handleDrop(e, blocks.length);
              }
            }}
          >
              {!isViewOnly && blocks.length === 0 && !loading && (
                <p className="select-none text-sm italic text-notebook-muted">
                  Click here or type '/' for commands...
                </p>
              )}
            </div>
                </article>

                {/* Mentions pinned at bottom of note when present */}
                {outgoingMentions.length > 0 && (
                  <div className="mt-auto pt-6 space-y-3" aria-label="Note links and mentions">
                    <div className="bl glass rounded-[18px] border border-notebook-line bg-notebook-panel p-3.5">
                      <h4 className="mb-2 text-xs font-semibold text-notebook-muted">
                        Mentions
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {outgoingMentions.map((title) => {
                          const targetNote = allNotes.find(
                            (n) => (n.title || '').trim().toLowerCase() === title.toLowerCase()
                          );
                          return (
                            <button
                              key={title}
                              type="button"
                              onClick={() => {
                                if (targetNote) {
                                  handleOpenNote(targetNote.id);
                                }
                              }}
                              className={`inline-flex items-center gap-1.5 rounded-full bg-notebook-soft px-3 py-1 text-xs text-notebook-ink transition ${
                                targetNote
                                  ? 'hover:opacity-85 cursor-pointer'
                                  : 'opacity-80 cursor-default'
                              }`}
                            >
                              <span className="font-medium truncate max-w-[180px]">{title}</span>
                              <span className="text-notebook-muted">{`[[${title}]]`}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
            </div>
          </div>
          </div>

        {/* Floating bottom toolbar pinned at the very bottom of the note area */}
        {!isViewOnly && (
          <div
            data-testid="floating-editor-toolbar-container"
            className={`pointer-events-none absolute inset-x-0 z-20 flex justify-center ${
              isStickyMode ? 'bottom-2.5 px-2' : 'bottom-3 px-3'
            }`}
          >
            <div className="pointer-events-auto max-w-full">
              <EditorToolbar
                onAddBlock={handleAddBlock}
                isSaving={isSaving || history.isSyncing}
                lastSaved={lastSaved}
                syncError={history.syncError}
                onRetrySync={handleRetrySync}
                compact={isStickyMode}
              />
            </div>
          </div>
        )}
        {isOwner && (
          <ShareNoteModal
            isOpen={shareModalOpen}
            onClose={() => setShareModalOpen(false)}
            noteId={note.id}
            noteTitle={note.title}
            onShareCountChange={(count) => {
              const updated = { ...noteRef.current, shareCount: count };
              noteRef.current = updated;
              setNote(updated);
              onNoteUpdated(updated);
            }}
          />
        )}
        </div>
    </>
  );

  if (isStickyMode) {
    const accentHex = isColoredNote ? note.color : '#8cc8ff';
    return (
      <div
        data-testid="block-editor-modal-dialog"
        style={
          {
            '--note-modal-bg': '#0b0d14',
            '--sticky-accent': accentHex,
          } as React.CSSProperties
        }
        className={`dark sticky-obsidian-shell relative w-full h-full flex flex-col overflow-hidden ${
          isStickyMaximized ? 'rounded-none' : 'rounded-[20px]'
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] z-30"
          style={{
            background: `linear-gradient(90deg, transparent, ${accentHex}d0, transparent)`,
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(380px 200px at 14% 0%, color-mix(in srgb, ${accentHex} 20%, transparent), transparent 70%), radial-gradient(340px 200px at 88% 100%, color-mix(in srgb, ${accentHex} 12%, transparent), transparent 72%)`,
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] z-30"
          style={{ boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.13)' }}
        />
        {dialogContent}
      </div>
    );
  }

  const isMaxOrEmbedded = isFullscreen || isEmbedded;

  return (
    <div className="absolute inset-0 z-30 pointer-events-none">
      <div
        data-testid={isMaxOrEmbedded ? undefined : 'modal-editor-backdrop'}
        className={`absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          isMaxOrEmbedded ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'
        }`}
        onClick={isMaxOrEmbedded ? undefined : onClose}
      />
      <div
        data-testid="block-editor-modal-dialog"
        onClick={(e) => e.stopPropagation()}
        style={{ '--note-modal-bg': modalBg, backgroundColor: modalBg } as React.CSSProperties}
        className={`animate-note-enter absolute inset-0 z-30 m-auto pointer-events-auto flex flex-col overflow-hidden transition-[width,height,max-width,border-radius,box-shadow] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          isMaxOrEmbedded
            ? 'note-glass-body w-full h-full max-w-none rounded-none md:w-[calc(100%-0.75rem)] md:h-[calc(100%-0.75rem)] md:rounded-[22px] md:border md:border-notebook-line md:shadow-[var(--shadow)]'
            : 'note-glass-body h-[90vh] w-[calc(100%-1.5rem)] max-w-4xl rounded-2xl border border-notebook-line shadow-2xl'
        } ${isLightDarkBg ? 'dark' : ''}`}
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
