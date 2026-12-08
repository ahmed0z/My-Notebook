import React, { useState, useEffect } from 'react';
import {
  NestedBlock,
  NestedBlockType,
  NestedBlockContent,
  TextBlockContent,
  ChecklistBlockContent,
  TableBlockContent,
  TaskTableBlockContent,
  ImageBlockContent,
  ToggleBlockContent,
  NoteDto,
  BlockType,
  HistoryCommitMode,
  MAX_BLOCK_DEPTH,
  getTodayIsoDate,
} from '@notebook/shared';
import { GripVertical } from 'lucide-react';
import { TextBlock } from './TextBlock';
import { ChecklistBlock } from './ChecklistBlock';
import { TableBlock } from './TableBlock';
import { TaskTableBlock } from './TaskTableBlock';
import { ImageBlock } from './ImageBlock';
import { ToggleBlock } from './ToggleBlock';
import { SlashCommandOption } from '../SlashCommandMenu';
import { BlockActionsMenu } from '../BlockActionsMenu';
import { DropIndicatorLine } from '../DropIndicatorLine';
import { readPlainEditableText } from '../formatting/formattingContext';
import {
  generateBlockId,
  convertBlockContent,
  copyBlockContentToClipboard,
  cloneNestedBlockWithFreshIds,
} from '../utils/blockActions';
import { parseClipboardTableData } from '../utils/clipboardTableParser';
import {
  setActiveDrag,
  getActiveDrag,
  clearActiveDrag,
  computeInsertIndexFromPointer,
  computeInsertIndexFromContainer,
  isNoOpInsert,
  computeDropTargetIndex,
  hasAncestorBlockId,
  isOnTopLevelWrapperEdge,
} from '../utils/dragState';

export interface NestedBlockListProps {
  blocks: NestedBlock[];
  onChange: (next: NestedBlock[], historyMode?: HistoryCommitMode) => void;
  noteId: string;
  depth?: number;
  onOpenNote?: (noteId: string) => void;
  notes?: NoteDto[];
  onDropExternalBlock?: (sourceBlockId: string, insertIndex: number, targetToggleId?: string) => void;
  onDropNestedExternalBlock?: (source: NestedBlock, insertIndex: number, targetToggleId?: string) => void;
  onClearOuterDragIndicators?: () => void;
  emptyPlaceholder?: string;
  highlightDueDate?: string | null;
}

export function createDefaultNestedBlock(
  type: NestedBlockType,
  highlightDueDate?: string | null,
): NestedBlock {
  const id = generateBlockId();
  switch (type) {
    case 'text':
      return { id, type, content: { text: '', level: 'paragraph' } };
    case 'checklist':
      return {
        id,
        type,
        content: { items: [{ id: generateBlockId(), text: '', checked: false }] },
      };
    case 'table':
      return {
        id,
        type,
        content: {
          columns: ['', ''],
          rows: [['', '']],
          hasHeaderRow: true,
          hasHeaderColumn: false,
          fitToWidth: false,
        },
      };
    case 'task_table':
      return {
        id,
        type,
        content: {
          columns: ['Task'],
          rows: [
            {
              id: generateBlockId(),
              checked: false,
              cells: [''],
              dueDate: highlightDueDate ?? getTodayIsoDate(),
            },
          ],
          hasHeaderRow: true,
          fitToWidth: false,
        },
      };
    case 'image':
      return { id, type, content: { url: '', caption: '' } };
    case 'toggle':
      return { id, type, content: { title: '', isOpen: true, children: [] } };
  }
}

export const NestedBlockList: React.FC<NestedBlockListProps> = ({
  blocks,
  onChange,
  noteId,
  depth = 0,
  onOpenNote,
  notes,
  onDropExternalBlock,
  onDropNestedExternalBlock,
  onClearOuterDragIndicators,
  highlightDueDate,
}) => {
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [autoFocusId, setAutoFocusId] = useState<string | null>(null);
  const [openMenuBlockId, setOpenMenuBlockId] = useState<string | null>(null);
  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (autoFocusId && blocks.some((b) => b.id === autoFocusId)) {
      setAutoFocusId(null);
    }
  }, [autoFocusId, blocks]);

  useEffect(() => {
    const resetLocalDragState = () => {
      setDraggedIdx(null);
      setDragOverIndex(null);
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

  const canAddToggle = depth < MAX_BLOCK_DEPTH;
  const excludedSlashTypes: BlockType[] = canAddToggle
    ? ['columns']
    : ['columns', 'toggle'];

  const handleUpdateBlock = (
    id: string,
    updatedContent: NestedBlockContent,
    historyMode?: HistoryCommitMode,
  ) => {
    const updatedBlocks = blocks.map((block) =>
      block.id === id ? { ...block, content: updatedContent } : block
    );
    if (historyMode) {
      onChange(updatedBlocks, historyMode);
    } else {
      onChange(updatedBlocks);
    }
  };

  const handleSlashCommand = (blockId: string, option: SlashCommandOption) => {
    if (option.type === 'text') {
      handleUpdateBlock(blockId, { text: '', level: option.level || 'paragraph' });
      return;
    }
    if (option.type === 'columns') return;
    if (option.type === 'toggle' && !canAddToggle) return;
    const replacement = createDefaultNestedBlock(option.type as NestedBlockType, highlightDueDate);
    onChange(blocks.map((block) => (block.id === blockId ? replacement : block)));
  };

  const handleDeleteBlock = (id: string) => {
    onChange(blocks.filter((block) => block.id !== id));
  };

  const handleTurnIntoBlock = (
    blockId: string,
    targetType: NestedBlockType,
    targetLevel?: 'paragraph' | 'h1' | 'h2' | 'h3'
  ) => {
    const current = blocks.find((b) => b.id === blockId);
    if (!current) return;
    if (current.type === targetType && targetType !== 'text') {
      setOpenMenuBlockId(null);
      setMenuAnchorEl(null);
      return;
    }
    if (targetType === 'toggle' && !canAddToggle) return;

    if (current.type === 'text' && targetType === 'text') {
      const textContent = current.content as TextBlockContent;
      const currentText = textContent?.text ?? '';
      handleUpdateBlock(blockId, {
        text: currentText,
        level: targetLevel || 'paragraph',
        ...(Array.isArray(textContent?.runs) && textContent.runs.length > 0
          ? { runs: textContent.runs }
          : {}),
      });
      return;
    }

    const idx = blocks.findIndex((b) => b.id === blockId);
    if (idx === -1) return;

    const toggleChildren: NestedBlock[] =
      current.type === 'toggle' && targetType !== 'toggle' && Array.isArray((current.content as any)?.children)
        ? ((current.content as any).children as NestedBlock[]).map(cloneNestedBlockWithFreshIds)
        : [];

    const nextContent =
      current.type === 'toggle' && targetType !== 'toggle'
        ? convertBlockContent(
            'text',
            { text: (current.content as any)?.title || '', level: 'paragraph' },
            targetType,
            targetLevel
          )
        : convertBlockContent(current.type, current.content, targetType, targetLevel);

    const replacement: NestedBlock = {
      id: generateBlockId(),
      type: targetType,
      content: nextContent,
    } as NestedBlock;

    const next = [...blocks];
    next.splice(idx, 1, replacement, ...toggleChildren);
    onChange(next);
  };

  const handleDuplicateBlock = (blockId: string) => {
    const idx = blocks.findIndex((b) => b.id === blockId);
    if (idx === -1) return;
    const cloned = cloneNestedBlockWithFreshIds(blocks[idx]);
    const next = [...blocks];
    next.splice(idx + 1, 0, cloned);
    onChange(next);
  };

  const handleCopyBlock = (block: NestedBlock) => {
    void copyBlockContentToClipboard(block.type, block.content);
  };

  const handleDragStart = (e: React.DragEvent, index: number) => {
    e.stopPropagation();
    setOpenMenuBlockId(null);
    setMenuAnchorEl(null);
    setDraggedIdx(index);
    const block = blocks[index];
    if (block) {
      setActiveDrag({ kind: 'nested', block });
    }
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      if (typeof e.dataTransfer.setData === 'function') {
        e.dataTransfer.setData('application/x-nested-block-index', String(index));
        if (block) {
          e.dataTransfer.setData(
            'application/x-notebook-nested-source',
            JSON.stringify({ id: block.id, type: block.type, content: block.content })
          );
        }
      }
    }
  };

  const handleDragEnd = () => {
    setDraggedIdx(null);
    setDragOverIndex(null);
    clearActiveDrag();
  };

  const getIsLocalSameListDrag = (): boolean => {
    const activeDrag = getActiveDrag();
    return (
      draggedIdx !== null &&
      activeDrag?.kind === 'nested' &&
      blocks[draggedIdx]?.id === activeDrag.block.id
    );
  };

  const canAcceptDrag = (e: React.DragEvent): boolean => {
    if (getIsLocalSameListDrag()) return true;
    const activeDrag = getActiveDrag();
    if (activeDrag?.kind === 'top-level') {
      if (activeDrag.blockType === 'columns') return false;
      if (hasAncestorBlockId(e.currentTarget as HTMLElement | null, activeDrag.blockId)) {
        return false;
      }
      return Boolean(onDropExternalBlock);
    }
    if (activeDrag?.kind === 'nested') {
      if (hasAncestorBlockId(e.currentTarget as HTMLElement | null, activeDrag.block.id)) {
        return false;
      }
      return Boolean(onDropNestedExternalBlock);
    }
    const types = e.dataTransfer?.types ? Array.from(e.dataTransfer.types) : [];
    const hasTopLevel =
      types.includes('application/x-notebook-block-id') ||
      Boolean(e.dataTransfer?.getData?.('application/x-notebook-block-id'));
    const hasNested =
      types.includes('application/x-notebook-nested-source') ||
      Boolean(e.dataTransfer?.getData?.('application/x-notebook-nested-source'));
    return (
      (Boolean(onDropExternalBlock) && hasTopLevel) ||
      (Boolean(onDropNestedExternalBlock) && hasNested)
    );
  };

  const handleDropAt = (e: React.DragEvent, targetInsertIndex: number) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverIndex(null);

    const activeDrag = getActiveDrag();
    const isLocalSameListDrag = getIsLocalSameListDrag();

    if (isLocalSameListDrag && draggedIdx !== null) {
      if (!isNoOpInsert(draggedIdx, targetInsertIndex)) {
        const adjustedIndex = computeDropTargetIndex(draggedIdx, targetInsertIndex);
        if (adjustedIndex !== draggedIdx) {
          const next = [...blocks];
          const [moved] = next.splice(draggedIdx, 1);
          next.splice(adjustedIndex, 0, moved);
          onChange(next);
        }
      }
      setDraggedIdx(null);
      clearActiveDrag();
      return;
    }

    const externalBlockId =
      e.dataTransfer?.getData?.('application/x-notebook-block-id') ||
      (activeDrag?.kind === 'top-level' ? activeDrag.blockId : '');
    if (externalBlockId && onDropExternalBlock) {
      setDraggedIdx(null);
      clearActiveDrag();
      onDropExternalBlock(externalBlockId, targetInsertIndex);
      return;
    }

    let nestedSource: NestedBlock | null = null;
    const nestedSourceRaw = e.dataTransfer?.getData?.('application/x-notebook-nested-source');
    if (nestedSourceRaw) {
      try {
        const parsed = JSON.parse(nestedSourceRaw) as NestedBlock;
        if (parsed && parsed.id && parsed.type) {
          nestedSource = parsed;
        }
      } catch {
        // ignore invalid JSON
      }
    }
    if (!nestedSource && activeDrag?.kind === 'nested') {
      nestedSource = activeDrag.block;
    }

    setDraggedIdx(null);
    clearActiveDrag();
    if (nestedSource && onDropNestedExternalBlock) {
      onDropNestedExternalBlock(nestedSource, targetInsertIndex);
    }
  };

  const handleContainerPaste = (e: React.ClipboardEvent) => {
    if (e.defaultPrevented) {
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest?.('table') || target?.closest?.('input')) {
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

    const textPlain = e.clipboardData?.getData?.('text/plain') || '';
    const textHtml = e.clipboardData?.getData?.('text/html') || '';
    const tableData = parseClipboardTableData(textPlain, textHtml);
    if (!tableData || !tableData.isTable) {
      return;
    }

    e.preventDefault();
    e.stopPropagation();

    const newTableBlock: NestedBlock = {
      id: generateBlockId(),
      type: 'table',
      content: {
        columns: tableData.columns,
        rows: tableData.rows,
        hasHeaderRow: true,
        hasHeaderColumn: false,
        fitToWidth: false,
      },
    };

    const nestedRowId = editable?.closest?.('[data-nested-block-id]')?.getAttribute('data-nested-block-id');
    if (nestedRowId && blocks.some((b) => b.id === nestedRowId)) {
      onChange(blocks.map((b) => (b.id === nestedRowId ? newTableBlock : b)));
      return;
    }

    onChange([...blocks, newTableBlock]);
  };

  const shouldDeferToTopLevelEdge = (e: React.DragEvent): boolean => {
    if (getIsLocalSameListDrag()) return false;
    const activeDrag = getActiveDrag();
    const isTopLevelExternal =
      activeDrag?.kind === 'top-level' ||
      Boolean(e.dataTransfer?.types && Array.from(e.dataTransfer.types).includes('application/x-notebook-block-id')) ||
      Boolean(e.dataTransfer?.getData?.('application/x-notebook-block-id'));
    if (!isTopLevelExternal) return false;
    return isOnTopLevelWrapperEdge(e.currentTarget as HTMLElement, e.clientY, 6);
  };

  return (
    <div
      data-testid="nested-block-list"
      className="space-y-1.5 w-full"
      onPaste={handleContainerPaste}
      onDragOver={(e) => {
        if (shouldDeferToTopLevelEdge(e)) {
          if (dragOverIndex !== null) setDragOverIndex(null);
          return;
        }
        if (!canAcceptDrag(e)) return;
        e.preventDefault();
        e.stopPropagation();
        onClearOuterDragIndicators?.();
        const localDraggedIdx = getIsLocalSameListDrag() ? draggedIdx : null;
        const rows = Array.from(e.currentTarget.children).filter((el) =>
          el.hasAttribute('data-nested-row')
        );
        const targetIndex = computeInsertIndexFromContainer(e.clientY, rows);
        if (isNoOpInsert(localDraggedIdx, targetIndex)) {
          if (dragOverIndex !== null) {
            setDragOverIndex(null);
          }
          return;
        }
        if (dragOverIndex !== targetIndex) {
          setDragOverIndex(targetIndex);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setDragOverIndex(null);
        }
      }}
      onDrop={(e) => {
        if (shouldDeferToTopLevelEdge(e)) {
          setDragOverIndex(null);
          return;
        }
        if (!canAcceptDrag(e)) return;
        const rows = Array.from(e.currentTarget.children).filter((el) =>
          el.hasAttribute('data-nested-row')
        );
        const targetInsertIndex = computeInsertIndexFromContainer(e.clientY, rows);
        handleDropAt(e, targetInsertIndex);
      }}
    >

      {blocks.map((block, index) => (
        <div
          key={block.id}
          data-nested-row="true"
          data-nested-block-id={block.id}
          onDragOver={(e) => {
            if (shouldDeferToTopLevelEdge(e)) {
              if (dragOverIndex !== null) setDragOverIndex(null);
              return;
            }
            if (!canAcceptDrag(e)) return;
            e.preventDefault();
            e.stopPropagation();
            onClearOuterDragIndicators?.();
            const localDraggedIdx = getIsLocalSameListDrag() ? draggedIdx : null;
            const rect = e.currentTarget.getBoundingClientRect();
            const targetIndex = computeInsertIndexFromPointer(e.clientY, rect, index, localDraggedIdx);
            if (isNoOpInsert(localDraggedIdx, targetIndex)) {
              if (dragOverIndex !== null) {
                setDragOverIndex(null);
              }
              return;
            }
            if (dragOverIndex !== targetIndex) {
              setDragOverIndex(targetIndex);
            }
          }}
          onDrop={(e) => {
            if (shouldDeferToTopLevelEdge(e)) {
              setDragOverIndex(null);
              return;
            }
            if (!canAcceptDrag(e)) return;
            const localDraggedIdx = getIsLocalSameListDrag() ? draggedIdx : null;
            const rect = e.currentTarget.getBoundingClientRect();
            const targetInsertIndex = computeInsertIndexFromPointer(e.clientY, rect, index, localDraggedIdx);
            handleDropAt(e, targetInsertIndex);
          }}
          className="group/nested relative flex items-start gap-1.5 rounded-lg"
        >
          {dragOverIndex === index && (
            <DropIndicatorLine testId="nested-drag-indicator-line" position="top" className="-top-1" />
          )}
          {index === blocks.length - 1 && dragOverIndex === blocks.length && (
            <DropIndicatorLine testId="nested-drag-indicator-line" position="bottom" className="-bottom-1" />
          )}
            <div
              role="button"
              tabIndex={0}
              draggable
              data-drag-handle="true"
              onDragStart={(e) => handleDragStart(e, index)}
              onDragEnd={handleDragEnd}
              onMouseDown={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  if (openMenuBlockId === block.id) {
                    setOpenMenuBlockId(null);
                    setMenuAnchorEl(null);
                  } else {
                    setMenuAnchorEl(e.currentTarget);
                    setOpenMenuBlockId(block.id);
                  }
                }
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (openMenuBlockId === block.id) {
                  setOpenMenuBlockId(null);
                  setMenuAnchorEl(null);
                } else {
                  setMenuAnchorEl(e.currentTarget);
                  setOpenMenuBlockId(block.id);
                }
              }}
              aria-label="Drag to reorder child block"
              title="Drag to reorder or click for options"
              className="mt-1 p-0.5 rounded text-stone-300 hover:text-stone-600 dark:text-stone-600 dark:hover:text-stone-300 opacity-0 group-hover/nested:opacity-100 focus:opacity-100 hover:bg-stone-200/50 dark:hover:bg-stone-800 transition-opacity cursor-grab active:cursor-grabbing shrink-0 select-none"
            >
              <GripVertical className="w-3.5 h-3.5 pointer-events-none" />
            </div>

            {openMenuBlockId === block.id && (
              <BlockActionsMenu
                allowToggle={canAddToggle}
                anchorEl={menuAnchorEl}
                onTurnInto={(targetType, targetLevel) =>
                  handleTurnIntoBlock(block.id, targetType, targetLevel)
                }
                onDuplicate={() => handleDuplicateBlock(block.id)}
                onCopyContent={() => handleCopyBlock(block)}
                onDelete={() => handleDeleteBlock(block.id)}
                onClose={() => {
                  setOpenMenuBlockId(null);
                  setMenuAnchorEl(null);
                }}
              />
            )}

            <div className="flex-1 min-w-0">
              {block.type === 'text' && (
                <TextBlock
                  content={block.content as TextBlockContent}
                  onChange={(updated, historyMode) =>
                    handleUpdateBlock(block.id, updated, historyMode)
                  }
                  onSlashCommand={(opt) => handleSlashCommand(block.id, opt)}
                  excludeTypes={excludedSlashTypes}
                  onOpenNote={onOpenNote}
                  notes={notes}
                  autoFocus={block.id === autoFocusId}
                />
              )}
              {block.type === 'checklist' && (
                <ChecklistBlock
                  content={block.content as ChecklistBlockContent}
                  onChange={(updated, historyMode) =>
                    handleUpdateBlock(block.id, updated, historyMode)
                  }
                />
              )}
              {block.type === 'table' && (
                <TableBlock
                  content={block.content as TableBlockContent}
                  onChange={(updated) => handleUpdateBlock(block.id, updated)}
                />
              )}
              {block.type === 'task_table' && (
                <TaskTableBlock
                  content={block.content as TaskTableBlockContent}
                  onChange={(updated) => handleUpdateBlock(block.id, updated)}
                  highlightDueDate={highlightDueDate}
                />
              )}
              {block.type === 'image' && (
                <ImageBlock
                  content={block.content as ImageBlockContent}
                  onChange={(updated) => handleUpdateBlock(block.id, updated)}
                  onDelete={() => handleDeleteBlock(block.id)}
                />
              )}
              {block.type === 'toggle' && (
                <ToggleBlock
                  content={block.content as ToggleBlockContent}
                  onChange={(updated, historyMode) =>
                    handleUpdateBlock(block.id, updated, historyMode)
                  }
                  noteId={noteId}
                  blockId={block.id}
                  depth={depth}
                  onOpenNote={onOpenNote}
                  notes={notes}
                  onDropExternalBlock={
                    onDropExternalBlock
                      ? (sourceBlockId, insertIndex, targetToggleId) =>
                          onDropExternalBlock(sourceBlockId, insertIndex, targetToggleId ?? block.id)
                      : undefined
                  }
                  onDropNestedExternalBlock={
                    onDropNestedExternalBlock
                      ? (source, insertIndex, targetToggleId) =>
                          onDropNestedExternalBlock(source, insertIndex, targetToggleId ?? block.id)
                      : undefined
                  }
                  onClearOuterDragIndicators={() => {
                    setDragOverIndex(null);
                    onClearOuterDragIndicators?.();
                  }}
                  highlightDueDate={highlightDueDate}
                />
              )}
            </div>
        </div>
      ))}

      <div
        data-testid="nested-empty-click-area"
        onClick={() => {
          const newId = generateBlockId();
          setAutoFocusId(newId);
          onChange([
            ...blocks,
            { id: newId, type: 'text', content: { text: '', level: 'paragraph' } },
          ]);
        }}
        className={`relative min-h-[28px] w-full cursor-text rounded transition-colors ${
          blocks.length === 0 && dragOverIndex !== null
            ? 'border border-dashed border-blue-400 bg-blue-50/40 dark:bg-blue-950/20'
            : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.02]'
        }`}
      >
        {blocks.length === 0 && dragOverIndex === 0 && (
          <DropIndicatorLine testId="nested-drag-indicator-line" position="top" className="top-0" />
        )}
      </div>
    </div>
  );
};
