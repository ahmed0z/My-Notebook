import React, { useState, useEffect } from 'react';
import {
  ToggleBlockContent,
  NestedBlock,
  NoteDto,
  HistoryCommitMode,
} from '@notebook/shared';
import { ChevronRight } from 'lucide-react';
import { NestedBlockList } from './NestedBlockList';
import { generateBlockId } from '../utils/blockActions';
import { parseClipboardTableData } from '../utils/clipboardTableParser';
import {
  getActiveDrag,
  clearActiveDrag,
  containsNestedBlockId,
  hasAncestorBlockId,
} from '../utils/dragState';

export interface ToggleBlockProps {
  content: ToggleBlockContent;
  onChange: (next: ToggleBlockContent, historyMode?: HistoryCommitMode) => void;
  noteId: string;
  blockId?: string;
  depth?: number;
  onOpenNote?: (noteId: string) => void;
  notes?: NoteDto[];
  onDropExternalBlock?: (sourceBlockId: string, insertIndex: number, targetToggleId?: string) => void;
  onDropNestedExternalBlock?: (source: NestedBlock, insertIndex: number, targetToggleId?: string) => void;
  onClearOuterDragIndicators?: () => void;
  highlightDueDate?: string | null;
}

export const ToggleBlock: React.FC<ToggleBlockProps> = ({
  content,
  onChange,
  noteId,
  blockId,
  depth = 0,
  onOpenNote,
  notes,
  onDropExternalBlock,
  onDropNestedExternalBlock,
  onClearOuterDragIndicators,
  highlightDueDate,
}) => {
  const safeContent: ToggleBlockContent = {
    title: content?.title ?? '',
    isOpen: content?.isOpen ?? false,
    children: Array.isArray(content?.children) ? content.children : [],
  };

  const [isDragOver, setIsDragOver] = useState(false);

  useEffect(() => {
    const resetDragOnly = () => setIsDragOver(false);
    const resetDragState = () => {
      setIsDragOver(false);
      clearActiveDrag();
    };
    window.addEventListener('drop', resetDragOnly, { capture: true });
    window.addEventListener('dragend', resetDragState);
    return () => {
      window.removeEventListener('drop', resetDragOnly, { capture: true });
      window.removeEventListener('dragend', resetDragState);
    };
  }, []);

  const hasSupportedDropData = (e: React.DragEvent): boolean => {
    const activeDrag = getActiveDrag();
    if (activeDrag?.kind === 'top-level' && activeDrag.blockType === 'columns') {
      return false;
    }

    let sourceId: string | null = null;
    let nestedSource: NestedBlock | null = null;

    if (activeDrag?.kind === 'top-level') {
      sourceId = activeDrag.blockId;
    } else if (activeDrag?.kind === 'nested') {
      sourceId = activeDrag.block.id;
      nestedSource = activeDrag.block;
    }

    const externalBlockId = e.dataTransfer?.getData?.('application/x-notebook-block-id');
    if (!sourceId && externalBlockId) {
      sourceId = externalBlockId;
    }

    const nestedSourceRaw = e.dataTransfer?.getData?.('application/x-notebook-nested-source');
    if (!nestedSource && nestedSourceRaw) {
      try {
        const parsed = JSON.parse(nestedSourceRaw) as NestedBlock;
        if (parsed && parsed.id && parsed.type) {
          nestedSource = parsed;
          if (!sourceId) sourceId = parsed.id;
        }
      } catch {
        // ignore invalid JSON
      }
    }

    // Block self-drops, already-nested children, and ancestor-into-descendant drops
    if (sourceId) {
      if (blockId && sourceId === blockId) return false;
      if (containsNestedBlockId(safeContent.children, sourceId)) return false;
      if (
        nestedSource?.type === 'toggle' &&
        blockId &&
        containsNestedBlockId(
          Array.isArray((nestedSource.content as { children?: NestedBlock[] })?.children)
            ? ((nestedSource.content as { children?: NestedBlock[] }).children ?? [])
            : [],
          blockId
        )
      ) {
        return false;
      }
      if (hasAncestorBlockId(e.currentTarget as HTMLElement | null, sourceId)) {
        return false;
      }
    }

    if (activeDrag?.kind === 'top-level') {
      return Boolean(onDropExternalBlock);
    }
    if (activeDrag?.kind === 'nested') {
      return Boolean(onDropNestedExternalBlock);
    }

    const types = e.dataTransfer?.types;
    if (types) {
      const typeList = Array.from(types);
      if (typeList.includes('application/x-notebook-block-id')) {
        return Boolean(onDropExternalBlock);
      }
      if (typeList.includes('application/x-notebook-nested-source')) {
        return Boolean(onDropNestedExternalBlock);
      }
    }
    return Boolean((externalBlockId && onDropExternalBlock) || (nestedSourceRaw && onDropNestedExternalBlock));
  };

  const isOnHeaderEdge = (e: React.DragEvent): boolean => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.height <= 0 || !Number.isFinite(e.clientY)) return false;
    return e.clientY < rect.top + 5 || (!safeContent.isOpen && e.clientY > rect.bottom - 5);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (isOnHeaderEdge(e)) {
      if (isDragOver) setIsDragOver(false);
      return;
    }
    if (!onDropExternalBlock && !onDropNestedExternalBlock) return;
    if (!hasSupportedDropData(e)) return;
    e.preventDefault();
    e.stopPropagation();
    onClearOuterDragIndicators?.();
    if (!isDragOver) {
      setIsDragOver(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsDragOver(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    setIsDragOver(false);
    if (isOnHeaderEdge(e)) {
      return;
    }
    if ((!onDropExternalBlock && !onDropNestedExternalBlock) || !hasSupportedDropData(e)) {
      return;
    }

    e.preventDefault();
    e.stopPropagation();

    const activeDrag = getActiveDrag();
    const insertIndex = safeContent.children.length;
    const externalBlockId =
      e.dataTransfer?.getData?.('application/x-notebook-block-id') ||
      (activeDrag?.kind === 'top-level' ? activeDrag.blockId : '');
    if (externalBlockId && onDropExternalBlock) {
      clearActiveDrag();
      onDropExternalBlock(externalBlockId, insertIndex);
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

    clearActiveDrag();
    if (nestedSource && onDropNestedExternalBlock) {
      onDropNestedExternalBlock(nestedSource, insertIndex);
    }
  };

  const handleToggleOpen = () => {
    onChange({
      ...safeContent,
      isOpen: !safeContent.isOpen,
    });
  };

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange({
      ...safeContent,
      title: e.target.value,
    });
  };

  const handleChildrenChange = (
    nextChildren: NestedBlock[],
    historyMode?: HistoryCommitMode,
  ) => {
    const updatedContent = {
      ...safeContent,
      children: nextChildren,
    };
    if (historyMode) {
      onChange(updatedContent, historyMode);
    } else {
      onChange(updatedContent);
    }
  };

  const handleHeaderPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const textPlain = e.clipboardData?.getData?.('text/plain') || '';
    const textHtml = e.clipboardData?.getData?.('text/html') || '';
    const tableData = parseClipboardTableData(textPlain, textHtml);
    if (!tableData || !tableData.isTable) return;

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
    onChange({
      ...safeContent,
      isOpen: true,
      children: [...safeContent.children, newTableBlock],
    });
  };

  return (
    <div
      data-testid="toggle-block-wrapper"
      onDragEnd={() => {
        setIsDragOver(false);
        clearActiveDrag();
      }}
      className={`w-full rounded-xl border border-notebook-line px-3.5 py-1 transition-colors ${
        isDragOver
          ? 'ring-2 ring-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)]'
          : ''
      }`}
    >
      <div
        data-testid="toggle-block-header"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className="flex items-center gap-1.5 py-0.5"
      >
        <button
          type="button"
          onClick={handleToggleOpen}
          aria-expanded={safeContent.isOpen}
          aria-label={safeContent.isOpen ? 'Collapse toggle' : 'Expand toggle'}
          className="p-1 rounded-md text-notebook-muted hover:text-notebook-ink hover:bg-notebook-soft transition shrink-0"
        >
          <ChevronRight
            className={`w-4 h-4 transition-transform duration-150 ${
              safeContent.isOpen ? 'rotate-90' : ''
            }`}
          />
        </button>

        <input
          type="text"
          value={safeContent.title}
          onChange={handleTitleChange}
          onPaste={handleHeaderPaste}
          placeholder="Toggle"
          className="flex-1 min-w-0 bg-transparent border-0 focus:outline-none focus:ring-0 text-base font-medium text-notebook-ink placeholder:text-notebook-muted"
        />

        {isDragOver && (
          <span
            data-testid="toggle-drop-indicator"
            className="px-2 py-0.5 text-xs font-medium rounded-full bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-notebook-accent shrink-0"
          >
            Drop inside
          </span>
        )}
      </div>

      {safeContent.isOpen && (
        <div className="pl-5 ml-3 mt-1 border-l border-notebook-line">
          <NestedBlockList
            blocks={safeContent.children}
            onChange={handleChildrenChange}
            noteId={noteId}
            depth={depth + 1}
            onOpenNote={onOpenNote}
            notes={notes}
            onDropExternalBlock={onDropExternalBlock}
            onDropNestedExternalBlock={onDropNestedExternalBlock}
            onClearOuterDragIndicators={onClearOuterDragIndicators}
            emptyPlaceholder="Empty toggle. Add a block below."
            highlightDueDate={highlightDueDate}
          />
        </div>
      )}
    </div>
  );
};
