import React, { useState, useRef, useEffect } from 'react';
import {
  ColumnsBlockContent,
  NestedBlock,
  NoteDto,
  HistoryCommitMode,
  MIN_COLUMNS_LEFT_RATIO,
  MAX_COLUMNS_LEFT_RATIO,
} from '@notebook/shared';
import { NestedBlockList } from './NestedBlockList';
import { getActiveDrag, isOnTopLevelWrapperEdge } from '../utils/dragState';

export interface ColumnsBlockProps {
  content: ColumnsBlockContent;
  onChange: (next: ColumnsBlockContent, historyMode?: HistoryCommitMode) => void;
  onUnwrap?: (remaining: NestedBlock[]) => void;
  noteId: string;
  onOpenNote?: (noteId: string) => void;
  notes?: NoteDto[];
  onDropExternalBlock?: (column: 'left' | 'right', sourceBlockId: string, insertIndex: number, targetToggleId?: string) => void;
  onDropNestedExternalBlock?: (column: 'left' | 'right', source: NestedBlock, insertIndex: number, targetToggleId?: string) => void;
  onClearOuterDragIndicators?: () => void;
  highlightDueDate?: string | null;
}

function clampColumnRatio(ratio: unknown): number {
  if (typeof ratio !== 'number' || Number.isNaN(ratio) || !Number.isFinite(ratio)) {
    return 0.5;
  }
  return Math.min(MAX_COLUMNS_LEFT_RATIO, Math.max(MIN_COLUMNS_LEFT_RATIO, ratio));
}

export const ColumnsBlock: React.FC<ColumnsBlockProps> = ({
  content,
  onChange,
  onUnwrap,
  noteId,
  onOpenNote,
  notes,
  onDropExternalBlock,
  onDropNestedExternalBlock,
  onClearOuterDragIndicators,
  highlightDueDate,
}) => {
  const safeContent: ColumnsBlockContent = {
    leftRatio: clampColumnRatio(content?.leftRatio),
    left: Array.isArray(content?.left) ? content.left : [],
    right: Array.isArray(content?.right) ? content.right : [],
  };

  const containerRef = useRef<HTMLDivElement>(null);
  const [dragRatio, setDragRatio] = useState<number | null>(null);
  const dragRatioRef = useRef<number | null>(null);
  const safeContentRef = useRef(safeContent);
  safeContentRef.current = safeContent;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const dragCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
      dragRatioRef.current = null;
    };
  }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    dragCleanupRef.current?.();
    dragRatioRef.current = safeContent.leftRatio;
    setDragRatio(safeContent.leftRatio);

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const raw = (moveEvent.clientX - rect.left) / rect.width;
      const clamped = Math.round(clampColumnRatio(raw) * 1000) / 1000;
      dragRatioRef.current = clamped;
      setDragRatio(clamped);
    };

    const cleanup = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      if (dragCleanupRef.current === cleanup) {
        dragCleanupRef.current = null;
      }
    };

    const handleMouseUp = () => {
      cleanup();
      const finalRatio = dragRatioRef.current;
      dragRatioRef.current = null;
      setDragRatio(null);
      if (finalRatio !== null) {
        onChangeRef.current({
          ...safeContentRef.current,
          leftRatio: finalRatio,
        });
      }
    };

    dragCleanupRef.current = cleanup;
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = Math.round(clampColumnRatio(safeContent.leftRatio - 0.05) * 1000) / 1000;
      onChange({ ...safeContent, leftRatio: next });
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = Math.round(clampColumnRatio(safeContent.leftRatio + 0.05) * 1000) / 1000;
      onChange({ ...safeContent, leftRatio: next });
    }
  };

  const handleLeftChange = (
    nextLeft: NestedBlock[],
    historyMode?: HistoryCommitMode,
  ) => {
    if (safeContent.left.length > 0 && nextLeft.length === 0 && onUnwrap) {
      onUnwrap(safeContent.right);
      return;
    }
    const updatedContent = { ...safeContent, left: nextLeft };
    if (historyMode) {
      onChange(updatedContent, historyMode);
    } else {
      onChange(updatedContent);
    }
  };

  const handleRightChange = (
    nextRight: NestedBlock[],
    historyMode?: HistoryCommitMode,
  ) => {
    if (safeContent.right.length > 0 && nextRight.length === 0 && onUnwrap) {
      onUnwrap(safeContent.left);
      return;
    }
    const updatedContent = { ...safeContent, right: nextRight };
    if (historyMode) {
      onChange(updatedContent, historyMode);
    } else {
      onChange(updatedContent);
    }
  };

  const activeRatio = dragRatio ?? safeContent.leftRatio;
  const leftPercent = `${Math.round(activeRatio * 1000) / 10}%`;
  const rightPercent = `${Math.round((1 - activeRatio) * 1000) / 10}%`;

  const isValidColumnInsertableDrag = (e: React.DragEvent): boolean => {
    const activeDrag = getActiveDrag();
    if (activeDrag?.kind === 'top-level') {
      return activeDrag.blockType !== 'columns';
    }
    if (activeDrag?.kind === 'nested') {
      return true;
    }
    const types = e.dataTransfer?.types ? Array.from(e.dataTransfer.types) : [];
    return (
      types.includes('application/x-notebook-block-id') ||
      types.includes('application/x-notebook-nested-source') ||
      Boolean(e.dataTransfer?.getData?.('application/x-notebook-block-id')) ||
      Boolean(e.dataTransfer?.getData?.('application/x-notebook-nested-source'))
    );
  };

  const isOnOuterVerticalEdge = (e: React.DragEvent): boolean => {
    if (isOnTopLevelWrapperEdge(e.currentTarget as HTMLElement, e.clientY, 6)) {
      return true;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.height <= 0 || !Number.isFinite(e.clientY)) return false;
    return e.clientY < rect.top + 6 || e.clientY > rect.bottom - 6;
  };

  return (
    <div
      ref={containerRef}
      data-testid="columns-block-container"
      onDragOver={(e) => {
        if (isOnOuterVerticalEdge(e)) return;
        if (!isValidColumnInsertableDrag(e)) return;
        e.preventDefault();
        e.stopPropagation();
        onClearOuterDragIndicators?.();
      }}
      onDrop={(e) => {
        if (isOnOuterVerticalEdge(e)) return;
        if (!isValidColumnInsertableDrag(e)) return;
        e.preventDefault();
        e.stopPropagation();
        onClearOuterDragIndicators?.();
      }}
      className="flex items-stretch w-full min-w-0 my-1"
    >
      <div
        data-testid="columns-left-pane"
        style={{ width: leftPercent }}
        className="min-w-0 pr-2"
      >
        <NestedBlockList
          blocks={safeContent.left}
          onChange={handleLeftChange}
          noteId={noteId}
          depth={1}
          onOpenNote={onOpenNote}
          notes={notes}
          onDropExternalBlock={
            onDropExternalBlock
              ? (sourceBlockId, insertIndex, targetToggleId) =>
                  onDropExternalBlock('left', sourceBlockId, insertIndex, targetToggleId)
              : undefined
          }
          onDropNestedExternalBlock={
            onDropNestedExternalBlock
              ? (source, insertIndex, targetToggleId) =>
                  onDropNestedExternalBlock('left', source, insertIndex, targetToggleId)
              : undefined
          }
          onClearOuterDragIndicators={onClearOuterDragIndicators}
          emptyPlaceholder="Empty left column"
          highlightDueDate={highlightDueDate}
        />
      </div>

      <div
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label="Resize columns"
        aria-valuenow={Math.round(activeRatio * 100)}
        aria-valuemin={Math.round(MIN_COLUMNS_LEFT_RATIO * 100)}
        aria-valuemax={Math.round(MAX_COLUMNS_LEFT_RATIO * 100)}
        onMouseDown={handleMouseDown}
        onKeyDown={handleKeyDown}
        className="w-2 shrink-0 cursor-col-resize flex items-center justify-center group/sep select-none focus:outline-none"
      >
        <div
          className={`w-0.5 h-full min-h-[24px] rounded-full transition-colors ${
            dragRatio !== null
              ? 'bg-[var(--accent)]'
              : 'bg-notebook-line group-hover/sep:bg-[var(--accent)]'
          }`}
        />
      </div>

      <div
        data-testid="columns-right-pane"
        style={{ width: rightPercent }}
        className="min-w-0 pl-2"
      >
        <NestedBlockList
          blocks={safeContent.right}
          onChange={handleRightChange}
          noteId={noteId}
          depth={1}
          onOpenNote={onOpenNote}
          notes={notes}
          onDropExternalBlock={
            onDropExternalBlock
              ? (sourceBlockId, insertIndex, targetToggleId) =>
                  onDropExternalBlock('right', sourceBlockId, insertIndex, targetToggleId)
              : undefined
          }
          onDropNestedExternalBlock={
            onDropNestedExternalBlock
              ? (source, insertIndex, targetToggleId) =>
                  onDropNestedExternalBlock('right', source, insertIndex, targetToggleId)
              : undefined
          }
          onClearOuterDragIndicators={onClearOuterDragIndicators}
          emptyPlaceholder="Empty right column"
          highlightDueDate={highlightDueDate}
        />
      </div>
    </div>
  );
};
