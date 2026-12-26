import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BlockContent,
  BlockDto,
  BlockType,
  ColumnsBlockContent,
  DueTaskItemDto,
  NestedBlock,
  NoteDto,
  SpaceDto,
  TableBlockContent,
  TaskTableBlockContent,
  ToggleBlockContent,
  getTodayIsoDate,
  parseDailyNoteTitle,
} from '@notebook/shared';
import { Check, CheckSquare, ChevronRight, Image as ImageIcon, ListTodo, Loader2, Table, Type } from 'lucide-react';
import { ApiClient } from '../../api/client';
import { useConfirmDialog } from '../../context/ConfirmContext';
import { useTheme } from '../../context/ThemeContext';
import { FormattingBar } from '../editor/FormattingBar';
import { NoteActionsMenu } from '../editor/NoteActionsMenu';
import { SlashCommandOption } from '../editor/SlashCommandMenu';
import { ImageBlock } from '../editor/blocks/ImageBlock';
import { TextBlock } from '../editor/blocks/TextBlock';
import { FormattingProvider, useFormatting } from '../editor/formatting/formattingContext';
import { generateBlockId } from '../editor/utils/blockActions';
import { StickyChecklistCard } from './sticky/StickyChecklistCard';
import { StickyTableBlock, StickyTaskTableBlock } from './sticky/StickyTableBlocks';

export interface StickyNoteCanvasProps {
  note: NoteDto;
  notes?: NoteDto[];
  spaces?: SpaceDto[];
  stickyScale?: number;
  isStickyMaximized?: boolean;
  stickyHeaderControls?: React.ReactNode;
  alwaysOnTop?: boolean;
  onToggleAlwaysOnTop?: () => void;
  onToggleMaximize?: () => void;
  onHeaderPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onClose: () => void;
  onNoteUpdated: (updated: NoteDto) => void;
  onDeleteNote?: (noteId: string) => void;
  onOpenNote?: (noteId: string) => void;
}

function parseRawContent(raw: unknown): Record<string, any> {
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return raw && typeof raw === 'object' ? (raw as Record<string, any>) : {};
}

function defaultBlockContent(type: BlockType): BlockContent {
  switch (type) {
    case 'checklist':
      return { items: [{ id: generateBlockId(), text: '', checked: false }] };
    case 'table':
      return { columns: ['Item', 'Notes'], rows: [['', '']], hasHeaderRow: true };
    case 'task_table':
      return {
        columns: ['Task'],
        rows: [{ id: generateBlockId(), checked: false, cells: [''], dueDate: '' }],
        hasHeaderRow: true,
      };
    case 'image':
      return { url: '', caption: '' };
    case 'toggle':
      return { title: '', isOpen: true, children: [] };
    case 'columns':
      return { leftRatio: 0.5, left: [], right: [] };
    default:
      return { text: '', level: 'paragraph' };
  }
}

function normalizeTextContent(raw: Record<string, any>) {
  return {
    text: typeof raw['text'] === 'string' ? raw['text'] : '',
    level: (raw['level'] as 'paragraph' | 'h1' | 'h2' | 'h3') || 'paragraph',
    ...(Array.isArray(raw['runs']) && raw['runs'].length > 0 ? { runs: raw['runs'] } : {}),
  };
}

function normalizeTableContent(raw: Record<string, any>): TableBlockContent {
  const columns =
    Array.isArray(raw['columns']) && raw['columns'].length > 0
      ? (raw['columns'] as string[])
      : ['Item', 'Details'];
  const rows = Array.isArray(raw['rows']) ? (raw['rows'] as string[][]) : [columns.map(() => '')];
  return {
    ...raw,
    columns,
    rows,
  };
}

function normalizeTaskTableContent(raw: Record<string, any>): TaskTableBlockContent {
  const columns =
    Array.isArray(raw['columns']) && raw['columns'].length > 0
      ? (raw['columns'] as string[])
      : ['Task'];
  const rows = Array.isArray(raw['rows']) ? raw['rows'] : [];
  return {
    ...raw,
    columns,
    rows,
  };
}

interface StickyToggleCardProps {
  content: ToggleBlockContent;
  readOnly: boolean;
  notes?: NoteDto[];
  onChange: (updated: ToggleBlockContent) => void;
  renderNested: (
    nested: NestedBlock,
    onNestedChange: (nextContent: BlockContent) => void,
  ) => React.ReactNode;
}

const StickyToggleCard: React.FC<StickyToggleCardProps> = ({
  content,
  readOnly,
  onChange,
  renderNested,
}) => {
  const isOpen = content.isOpen ?? true;
  const children = Array.isArray(content.children) ? content.children : [];

  return (
    <div className="w-full rounded-xl border border-[var(--border)] bg-[var(--sticky-surface,var(--subtle))] px-2.5 py-2 my-1">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onChange({ ...content, isOpen: !isOpen })}
          aria-label={isOpen ? 'Collapse section' : 'Expand section'}
          className="p-0.5 rounded text-[var(--muted)] hover:text-[var(--ink)] transition"
        >
          <ChevronRight
            className={`w-3.5 h-3.5 transition-transform duration-150 ${isOpen ? 'rotate-90' : ''}`}
          />
        </button>
        <input
          type="text"
          value={content.title || ''}
          readOnly={readOnly}
          placeholder="Toggle section..."
          onChange={(e) => onChange({ ...content, title: e.target.value })}
          className="flex-1 min-w-0 bg-transparent border-none text-[13px] font-semibold text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none"
        />
      </div>
      {isOpen && children.length > 0 && (
        <div className="pl-4 mt-1.5 space-y-1.5 border-l border-[var(--border)]">
          {children.map((child) => (
            <div key={child.id}>
              {renderNested(child, (nextChildContent) => {
                onChange({
                  ...content,
                  children: children.map((c) =>
                    c.id === child.id
                      ? { ...c, content: nextChildContent as NestedBlock['content'] }
                      : c,
                  ),
                });
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const StickyNoteCanvasInner: React.FC<StickyNoteCanvasProps> = ({
  note: initialNote,
  notes: propNotes,
  spaces = [],
  stickyScale = 1,
  isStickyMaximized = false,
  stickyHeaderControls,
  alwaysOnTop = true,
  onToggleAlwaysOnTop,
  onToggleMaximize,
  onHeaderPointerDown,
  onClose,
  onNoteUpdated,
  onDeleteNote,
  onOpenNote,
}) => {
  const formatting = useFormatting();
  const { confirm, confirmDialogElement } = useConfirmDialog();
  const { isDark, getNotePalette } = useTheme();

  const [note, setNote] = useState<NoteDto>(initialNote);
  const [blocks, setBlocks] = useState<BlockDto[]>(() =>
    [...(initialNote.blocks || [])].sort((a, b) => a.position - b.position),
  );
  const [allNotes, setAllNotes] = useState<NoteDto[]>(propNotes || []);
  const [dueTasks, setDueTasks] = useState<DueTaskItemDto[]>([]);
  const [isFormattingBarOpen, setIsFormattingBarOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [autoFocusBlockId, setAutoFocusBlockId] = useState<string | null>(null);

  const noteRef = useRef(note);
  noteRef.current = note;
  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const prevInitialIdRef = useRef(initialNote.id);
  const blockTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const metaTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const isOwner = !note.accessLevel || note.accessLevel === 'owner';
  const isViewOnly = note.accessLevel === 'view';
  const dailyIsoDate = parseDailyNoteTitle(note.title);
  const notePalette = getNotePalette(note.color, isDark);
  const isColoredNote = notePalette.key !== 'none';

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      Object.values(blockTimersRef.current).forEach((t) => clearTimeout(t));
      if (metaTimerRef.current) clearTimeout(metaTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const incomingSorted = [...(initialNote.blocks || [])].sort(
      (a, b) => a.position - b.position,
    );
    if (prevInitialIdRef.current !== initialNote.id) {
      prevInitialIdRef.current = initialNote.id;
      setNote(initialNote);
      setBlocks(incomingSorted);
      return;
    }

    const activeEl = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
    const isEditingTitle = activeEl?.getAttribute('aria-label') === 'Sticky note title';
    if (!metaTimerRef.current) {
      setNote((prev) => ({
        ...initialNote,
        title: isEditingTitle ? prev.title : initialNote.title,
      }));
    }

    if (Array.isArray(initialNote.blocks)) {
      setBlocks((prevBlocks) =>
        incomingSorted.map((incoming) => {
          const hasPending = Boolean(blockTimersRef.current[incoming.id]);
          const isFocused = Boolean(activeEl?.closest(`[data-block-id="${incoming.id}"]`));
          if (hasPending || isFocused) {
            return prevBlocks.find((b) => b.id === incoming.id) || incoming;
          }
          return incoming;
        }),
      );
    }
  }, [initialNote]);

  useEffect(() => {
    if (propNotes) {
      setAllNotes(propNotes);
    }
  }, [propNotes]);

  useEffect(() => {
    if (!dailyIsoDate) {
      setDueTasks([]);
      return;
    }
    let active = true;
    void ApiClient.getDueTasks(dailyIsoDate)
      .then((tasks) => {
        if (active) setDueTasks(tasks);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [dailyIsoDate]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape' && isFormattingBarOpen) {
        e.preventDefault();
        setIsFormattingBarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFormattingBarOpen]);

  const scheduleNoteMetaSave = useCallback(
    (patch: { title?: string; color?: string; spaceId?: string | null }) => {
      if (metaTimerRef.current) clearTimeout(metaTimerRef.current);
      setIsSaving(true);
      metaTimerRef.current = setTimeout(() => {
        metaTimerRef.current = null;
        void ApiClient.updateNote(noteRef.current.id, patch)
          .then((saved) => {
            if (!mountedRef.current) return;
            setLastSaved(new Date());
            onNoteUpdated({ ...noteRef.current, ...saved });
          })
          .catch((err) => {
            console.error('Failed to save sticky note metadata', err);
          })
          .finally(() => {
            if (mountedRef.current) setIsSaving(false);
          });
      }, 280);
    },
    [onNoteUpdated],
  );

  const handleTitleChange = (title: string) => {
    const updated = { ...noteRef.current, title };
    noteRef.current = updated;
    setNote(updated);
    onNoteUpdated(updated);
    scheduleNoteMetaSave({ title });
  };

  const handleColorChange = (color: string) => {
    const updated = { ...noteRef.current, color };
    noteRef.current = updated;
    setNote(updated);
    onNoteUpdated(updated);
    scheduleNoteMetaSave({ color });
  };

  const handleBlockChange = useCallback(
    (blockId: string, nextContent: BlockContent, immediate = false) => {
      if (isViewOnly) return;
      setBlocks((prev) =>
        prev.map((b) => (b.id === blockId ? { ...b, content: nextContent } : b)),
      );
      if (blockTimersRef.current[blockId]) {
        clearTimeout(blockTimersRef.current[blockId]);
      }
      setIsSaving(true);
      const delay = immediate ? 0 : 280;
      blockTimersRef.current[blockId] = setTimeout(() => {
        delete blockTimersRef.current[blockId];
        void ApiClient.patchBlock(blockId, { contentJson: JSON.stringify(nextContent) })
          .then(() => {
            if (!mountedRef.current) return;
            setLastSaved(new Date());
          })
          .catch((err: unknown) => {
            console.error('Failed to update sticky block', err);
          })
          .finally(() => {
            if (mountedRef.current) setIsSaving(false);
          });
      }, delay);
    },
    [isViewOnly],
  );

  const handleAddBlock = useCallback(
    async (type: BlockType) => {
      if (isViewOnly) return;
      const content = defaultBlockContent(type);
      const tempId = `temp-${generateBlockId()}`;
      const position = blocksRef.current.length;
      const tempBlock: BlockDto = {
        id: tempId,
        noteId: noteRef.current.id,
        type,
        position,
        content,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setBlocks((prev) => [...prev, tempBlock]);
      setAutoFocusBlockId(tempId);
      setIsSaving(true);
      try {
        const created = await ApiClient.addBlock(
          noteRef.current.id,
          type,
          JSON.stringify(content),
          position,
        );
        if (!mountedRef.current) return;
        setBlocks((prev) => prev.map((b) => (b.id === tempId ? created : b)));
        setAutoFocusBlockId(created.id);
        setLastSaved(new Date());
      } catch (err) {
        console.error('Failed to create sticky block', err);
      } finally {
        if (mountedRef.current) setIsSaving(false);
      }
    },
    [isViewOnly],
  );

  const handleDeleteBlock = useCallback(
    async (blockId: string) => {
      if (isViewOnly) return;
      if (blockTimersRef.current[blockId]) {
        clearTimeout(blockTimersRef.current[blockId]);
        delete blockTimersRef.current[blockId];
      }
      setBlocks((prev) => prev.filter((b) => b.id !== blockId));
      if (blockId.startsWith('temp-')) return;
      setIsSaving(true);
      try {
        await ApiClient.deleteBlock(blockId);
        if (mountedRef.current) setLastSaved(new Date());
      } catch (err) {
        console.error('Failed to delete sticky block', err);
      } finally {
        if (mountedRef.current) setIsSaving(false);
      }
    },
    [isViewOnly],
  );

  const handleSlashCommand = useCallback(
    async (blockId: string, option: SlashCommandOption, remainingText?: string) => {
      if (isViewOnly) return;
      const block = blocksRef.current.find((b) => b.id === blockId);
      if (!block) return;

      if (option.type === 'text') {
        const nextLevel = option.level || 'paragraph';
        handleBlockChange(
          blockId,
          { text: remainingText ?? '', level: nextLevel },
          true,
        );
        return;
      }

      const nextContent = defaultBlockContent(option.type);
      const blockIndex = blocksRef.current.findIndex((b) => b.id === blockId);
      const position = blockIndex >= 0 ? blockIndex : block.position;
      setIsSaving(true);
      try {
        const created = await ApiClient.addBlock(
          noteRef.current.id,
          option.type,
          JSON.stringify(nextContent),
          position,
        );
        if (!blockId.startsWith('temp-')) {
          await ApiClient.deleteBlock(blockId);
        }
        const nextList = blocksRef.current.map((b) => (b.id === blockId ? created : b));
        await ApiClient.reorderBlocks(
          noteRef.current.id,
          nextList.map((b) => b.id),
        ).catch(() => {});
        if (!mountedRef.current) return;
        setBlocks(nextList);
        setAutoFocusBlockId(created.id);
        setLastSaved(new Date());
      } catch (err) {
        console.error('Failed to convert sticky block', err);
      } finally {
        if (mountedRef.current) setIsSaving(false);
      }
    },
    [handleBlockChange, isViewOnly],
  );

  const handleOpenLinkedNote = useCallback(
    (targetIdOrTitle: string) => {
      if (!onOpenNote) return;
      const match =
        allNotes.find((n) => n.id === targetIdOrTitle) ||
        allNotes.find(
          (n) => (n.title || '').trim().toLowerCase() === targetIdOrTitle.trim().toLowerCase(),
        );
      if (match) {
        onOpenNote(match.id);
      } else {
        onOpenNote(targetIdOrTitle);
      }
    },
    [allNotes, onOpenNote],
  );

  const handleArchiveToggle = async () => {
    const nextArchived = !noteRef.current.isArchived;
    if (nextArchived && (noteRef.current.shareCount ?? 0) > 0) {
      const confirmed = await confirm({
        title: 'Archive shared note?',
        message: 'This note is shared with other users. Archiving will remove all shared access.',
        confirmLabel: 'Archive & unshare',
        tone: 'danger',
      });
      if (!confirmed) return;
    }
    const saved = await ApiClient.updateNote(noteRef.current.id, { isArchived: nextArchived });
    onNoteUpdated({ ...noteRef.current, ...saved });
    if (nextArchived) onClose();
  };

  const handleDeleteCurrentNote = async () => {
    if (!isOwner) return;
    if (onDeleteNote) {
      onDeleteNote(noteRef.current.id);
      return;
    }
    await ApiClient.deleteNote(noteRef.current.id);
    onClose();
  };

  const handleMoveToSpace = async (spaceId: string | null) => {
    const saved = await ApiClient.updateNote(noteRef.current.id, { spaceId });
    const updated = { ...noteRef.current, ...saved };
    noteRef.current = updated;
    setNote(updated);
    onNoteUpdated(updated);
  };

  const handleToggleSyncedTask = async (item: DueTaskItemDto) => {
    if (isViewOnly) return;
    const nextChecked = !item.checked;
    setDueTasks((prev) =>
      prev.map((row) =>
        row.blockId === item.blockId && row.rowId === item.rowId
          ? { ...row, checked: nextChecked }
          : row,
      ),
    );
    try {
      const sourceNote = await ApiClient.getNote(item.noteId);
      const sourceBlock = (sourceNote.blocks || []).find((b) => b.id === item.blockId);
      if (!sourceBlock) return;
      const parsed = normalizeTaskTableContent(parseRawContent(sourceBlock.content));
      await ApiClient.patchBlock(sourceBlock.id, {
        contentJson: JSON.stringify({
          ...parsed,
          rows: parsed.rows.map((r) => (r.id === item.rowId ? { ...r, checked: nextChecked } : r)),
        }),
      });
    } catch (err) {
      console.error('Failed to toggle synced sticky task', err);
    }
  };

  const renderBlockBody = (
    blockId: string,
    type: BlockType | NestedBlock['type'],
    rawContent: unknown,
    onContentChange: (next: BlockContent, immediate?: boolean) => void,
    onDeleteSelf?: () => void,
  ): React.ReactNode => {
    const parsed = parseRawContent(rawContent);

    if (type === 'text') {
      return (
        <TextBlock
          content={normalizeTextContent(parsed)}
          autoFocus={autoFocusBlockId === blockId}
          notes={allNotes}
          onOpenNote={handleOpenLinkedNote}
          onSlashCommand={(opt, remaining) => void handleSlashCommand(blockId, opt, remaining)}
          onChange={(updated, historyMode) =>
            onContentChange(updated, historyMode === 'discrete')
          }
        />
      );
    }

    if (type === 'checklist') {
      const items = Array.isArray(parsed['items']) ? parsed['items'] : [];
      return (
        <StickyChecklistCard
          content={{ items }}
          autoFocusFirstItem={autoFocusBlockId === blockId}
          onChange={(updated, historyMode) =>
            onContentChange(updated, historyMode === 'discrete')
          }
        />
      );
    }

    if (type === 'table') {
      return (
        <StickyTableBlock
          content={normalizeTableContent(parsed)}
          readOnly={isViewOnly}
          onChange={(updated) => onContentChange(updated, true)}
        />
      );
    }

    if (type === 'task_table') {
      return (
        <StickyTaskTableBlock
          content={normalizeTaskTableContent(parsed)}
          readOnly={isViewOnly}
          onConfirmDeleteTask={() =>
            confirm({
              title: 'Delete task?',
              message: 'Are you sure you want to delete this task?',
              confirmLabel: 'Delete',
              tone: 'danger',
            })
          }
          onChange={(updated) => onContentChange(updated, true)}
        />
      );
    }

    if (type === 'image') {
      return (
        <div className="my-1 rounded-xl overflow-hidden border border-[var(--border)]">
          <ImageBlock
            content={{
              url: typeof parsed['url'] === 'string' ? parsed['url'] : '',
              caption: typeof parsed['caption'] === 'string' ? parsed['caption'] : '',
            }}
            onChange={(updated) => onContentChange(updated, true)}
            onDelete={onDeleteSelf}
          />
        </div>
      );
    }

    if (type === 'toggle') {
      const toggleContent: ToggleBlockContent = {
        title: typeof parsed['title'] === 'string' ? parsed['title'] : '',
        isOpen: typeof parsed['isOpen'] === 'boolean' ? parsed['isOpen'] : true,
        children: Array.isArray(parsed['children']) ? (parsed['children'] as NestedBlock[]) : [],
      };
      return (
        <StickyToggleCard
          content={toggleContent}
          readOnly={isViewOnly}
          notes={allNotes}
          onChange={(updated) => onContentChange(updated, true)}
          renderNested={(child, onChildChange) =>
            renderBlockBody(child.id, child.type, child.content, (next) => onChildChange(next))
          }
        />
      );
    }

    if (type === 'columns') {
      const colContent: ColumnsBlockContent = {
        leftRatio: typeof parsed['leftRatio'] === 'number' ? parsed['leftRatio'] : 0.5,
        left: Array.isArray(parsed['left']) ? (parsed['left'] as NestedBlock[]) : [],
        right: Array.isArray(parsed['right']) ? (parsed['right'] as NestedBlock[]) : [],
      };
      const flattened = [
        ...colContent.left.map((nested) => ({ sideKey: 'left' as const, nested })),
        ...colContent.right.map((nested) => ({ sideKey: 'right' as const, nested })),
      ];
      return (
        <div data-testid="sticky-split-blocks" className="space-y-1.5">
          {flattened.map(({ sideKey, nested }, itemIdx) => (
            <div key={nested.id || `${sideKey}-${itemIdx}`} data-block-id={nested.id}>
              {renderBlockBody(
                nested.id || `${blockId}-${sideKey}-${itemIdx}`,
                nested.type,
                (nested as any).contentJson ?? nested.content,
                (next, immediate) => {
                  onContentChange(
                    {
                      ...colContent,
                      [sideKey]: colContent[sideKey].map((c) =>
                        c.id === nested.id
                          ? { ...c, content: next as NestedBlock['content'] }
                          : c,
                      ),
                    },
                    immediate,
                  );
                },
              )}
            </div>
          ))}
        </div>
      );
    }

    return null;
  };

  return (
    <div
      data-testid="block-editor-modal-dialog"
      style={
        {
          '--note-modal-bg': notePalette.bg,
          '--sticky-bg': notePalette.bg,
          '--sticky-border': notePalette.border,
          '--sticky-surface': notePalette.surface,
          '--sticky-muted': notePalette.muted,
          '--sticky-accent': 'var(--accent)',
          backgroundColor: notePalette.bg,
          border: `1px solid ${notePalette.border}`,
          boxShadow: 'var(--shadow-dialog)',
        } as React.CSSProperties
      }
      className={`relative w-full h-full flex flex-col overflow-hidden text-[var(--ink)] ${
        isStickyMaximized ? 'rounded-none' : 'rounded-[20px]'
      }`}
    >
      {/* 1:1 Un-scaled Draggable Title Header */}
      <div
        data-testid="note-editor-header"
        onPointerDown={onHeaderPointerDown}
        onDoubleClick={(e) => {
          if (!onToggleMaximize) return;
          if ((e.target as HTMLElement).closest('button, input, a, select, textarea, [data-no-drag]')) {
            return;
          }
          onToggleMaximize();
        }}
        style={{ borderBottomColor: notePalette.border }}
        className="relative z-20 flex h-[42px] shrink-0 items-center justify-between border-b px-3 select-none cursor-grab active:cursor-grabbing"
      >
        <div className="flex items-center flex-1 min-w-0 mr-2 gap-2">
          <span
            data-testid="sticky-header-color-dot"
            className="inline-block w-2.5 h-2.5 rounded-full shrink-0 border"
            style={{
              backgroundColor: isColoredNote ? notePalette.muted : 'var(--accent)',
              borderColor: notePalette.border,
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
            className="w-auto max-w-[52%] min-w-[56px] bg-transparent border-none text-[13px] font-semibold text-[var(--ink)] placeholder:text-[var(--sticky-muted)] focus:outline-none truncate cursor-text"
          />
        </div>

        <div data-no-drag="true" className="flex items-center gap-1 ml-2 shrink-0">
          <NoteActionsMenu
            note={note}
            spaces={spaces}
            onArchiveToggle={() => void handleArchiveToggle()}
            onDelete={() => void handleDeleteCurrentNote()}
            onMoveToSpace={(sid) => void handleMoveToSpace(sid)}
            isFullWidth={false}
            onToggleFullWidth={() => {}}
            isStickyMode
            alwaysOnTop={alwaysOnTop}
            onToggleAlwaysOnTop={onToggleAlwaysOnTop}
            onToggleFormattingBar={
              !isViewOnly ? () => setIsFormattingBarOpen((prev) => !prev) : undefined
            }
            isFormattingBarOpen={isFormattingBarOpen}
            onSelectColor={!isViewOnly ? handleColorChange : undefined}
            selectedColor={note.color}
          />
          {stickyHeaderControls}
        </div>
      </div>

      {/* Collapsible Formatting Bar at 1:1 */}
      {!isViewOnly && (
        <FormattingBar
          isOpen={isFormattingBarOpen}
          activeState={formatting.activeState}
          onApplyStyle={formatting.applyStyle}
          onApplyBgColor={formatting.applyBgColor}
          onClearFormatting={formatting.clearFormatting}
          canUndo={false}
          canRedo={false}
          onUndo={() => {}}
          onRedo={() => {}}
          className="shrink-0 z-20"
        />
      )}

      {/* Auto-scaling Sticky Note Body Canvas */}
      <div className="relative flex-1 flex flex-col overflow-hidden min-h-0 w-full">
        <div
          data-testid="sticky-scaled-content"
          data-sticky-scale={stickyScale.toFixed(2)}
          className="sticky-scaled-content flex-1 min-h-0 flex flex-col overflow-hidden"
          style={
            {
              '--sticky-scale': stickyScale.toFixed(2),
              '--subtle': notePalette.surface,
              '--border': notePalette.border,
              '--divider': notePalette.border,
              '--muted': notePalette.muted,
              zoom: stickyScale.toFixed(2),
              width: `${(100 / stickyScale).toFixed(4)}%`,
              height: `${(100 / stickyScale).toFixed(4)}%`,
            } as React.CSSProperties
          }
        >
          <div
            data-testid="modal-editor-content-area"
            className="flex-1 min-w-0 w-full h-full overflow-y-auto custom-scrollbar flex flex-col"
            onClick={(e) => {
              if (isViewOnly || e.target !== e.currentTarget) return;
              if (blocks.length === 0) {
                void handleAddBlock('text');
              }
            }}
          >
            <div
              data-testid="note-content-column"
              className="flex-1 flex flex-col w-full"
              onClick={(e) => {
                if (isViewOnly || e.target !== e.currentTarget) return;
                if (blocks.length === 0) {
                  void handleAddBlock('text');
                }
              }}
            >
              <article className="paper relative flex-1 flex flex-col">
                {!isOwner && (
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className="inline-flex items-center rounded-full border px-2.5 py-0.5 font-medium text-[var(--ink)]"
                      style={{
                        backgroundColor: notePalette.surface,
                        borderColor: notePalette.border,
                      }}
                    >
                      {isViewOnly ? 'View only' : 'Can edit'}
                    </span>
                    {(note.ownerName || note.ownerEmail) && (
                      <span className="text-[var(--sticky-muted)]">
                        Shared by {note.ownerName || note.ownerEmail}
                      </span>
                    )}
                  </div>
                )}

                {dailyIsoDate && !blocks.some((b) => b.type === 'task_table') && dueTasks.length > 0 && (
                  <div className="mb-2">
                    <StickyTaskTableBlock
                      content={{ columns: ['Task'], rows: [] }}
                      readOnly={isViewOnly}
                      onChange={() => {}}
                      syncedRows={dueTasks}
                      onToggleSyncedRow={(item) => void handleToggleSyncedTask(item)}
                      onOpenSourceNote={handleOpenLinkedNote}
                    />
                  </div>
                )}

                <div
                  ref={(el) => {
                    if (!el) return;
                    if (isViewOnly) el.setAttribute('inert', '');
                    else el.removeAttribute('inert');
                  }}
                  aria-readonly={isViewOnly || undefined}
                  className={`space-y-1.5 ${isViewOnly ? 'pointer-events-none select-text' : ''}`}
                >
                  {blocks.length === 0 && !isViewOnly && (
                    <button
                      type="button"
                      onClick={() => void handleAddBlock('text')}
                      className="w-full text-left py-2 text-[13.5px] text-[var(--sticky-muted)] hover:text-[var(--ink)] transition"
                    >
                      Click to write a quick note, or type / for blocks...
                    </button>
                  )}

                  {blocks.map((block) => (
                    <div
                      key={block.id}
                      data-testid="block-wrapper"
                      data-block-id={block.id}
                      className="group relative"
                    >
                      {renderBlockBody(
                        block.id,
                        block.type,
                        (block as any).contentJson ?? block.content,
                        (nextContent, immediate) =>
                          handleBlockChange(block.id, nextContent, immediate),
                        () => void handleDeleteBlock(block.id),
                      )}
                    </div>
                  ))}
                </div>
              </article>
            </div>
          </div>
        </div>
      </div>

      {/* Slim 1:1 Bottom Sticky Action Bar */}
      {!isViewOnly && (
        <div
          data-testid="editor-toolbar"
          style={{
            borderTopColor: notePalette.border,
            backgroundColor: notePalette.surface,
          }}
          className="relative z-20 flex h-8 shrink-0 items-center justify-between border-t px-2.5 text-[11px] text-[var(--sticky-muted)]"
        >
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              aria-label="Add text block"
              title="Add note text"
              onClick={() => void handleAddBlock('text')}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[var(--sticky-muted)] hover:bg-[var(--sticky-bg)] hover:text-[var(--ink)] transition"
            >
              <Type className="w-3 h-3 text-[var(--accent)]" />
            </button>
            <button
              type="button"
              aria-label="Add to-do list"
              title="Add checklist"
              onClick={() => void handleAddBlock('checklist')}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[var(--sticky-muted)] hover:bg-[var(--sticky-bg)] hover:text-[var(--ink)] transition"
            >
              <CheckSquare className="w-3 h-3 text-[var(--accent)]" />
            </button>
            <button
              type="button"
              aria-label="Add table"
              title="Add table"
              onClick={() => void handleAddBlock('table')}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[var(--sticky-muted)] hover:bg-[var(--sticky-bg)] hover:text-[var(--ink)] transition"
            >
              <Table className="w-3 h-3 text-[var(--accent)]" />
            </button>
            <button
              type="button"
              aria-label="Add task list"
              title="Add task list"
              onClick={() => void handleAddBlock('task_table')}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[var(--sticky-muted)] hover:bg-[var(--sticky-bg)] hover:text-[var(--ink)] transition"
            >
              <ListTodo className="w-3 h-3 text-[var(--accent)]" />
            </button>
            <button
              type="button"
              aria-label="Add image"
              title="Add image"
              onClick={() => void handleAddBlock('image')}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[var(--sticky-muted)] hover:bg-[var(--sticky-bg)] hover:text-[var(--ink)] transition"
            >
              <ImageIcon className="w-3 h-3 text-[var(--accent)]" />
            </button>
          </div>

          <div data-testid="save-status-indicator" className="flex items-center gap-1 text-[10.5px]">
            {isSaving ? (
              <>
                <Loader2 className="w-2.5 h-2.5 animate-spin text-[var(--accent)]" />
                <span>Saving…</span>
              </>
            ) : lastSaved ? (
              <>
                <Check className="w-2.5 h-2.5 text-[var(--accent)]" />
                <span>Saved</span>
              </>
            ) : (
              <span>Ready</span>
            )}
          </div>
        </div>
      )}
      {confirmDialogElement}
    </div>
  );
};

export const StickyNoteCanvas: React.FC<StickyNoteCanvasProps> = (props) => (
  <FormattingProvider>
    <StickyNoteCanvasInner {...props} />
  </FormattingProvider>
);
