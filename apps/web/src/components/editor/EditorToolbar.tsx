import React from 'react';
import { Type, CheckSquare, Table, ListTodo, Image as ImageIcon, ChevronRight, Check, Loader2, RotateCw } from 'lucide-react';
import { BlockType } from '@notebook/shared';

export interface EditorToolbarProps {
  onAddBlock: (type: BlockType) => void;
  isSaving: boolean;
  lastSaved: Date | null;
  syncError?: boolean;
  onRetrySync?: () => void;
  compact?: boolean;
  className?: string;
}

export const EditorToolbar: React.FC<EditorToolbarProps> = ({
  onAddBlock,
  isSaving,
  lastSaved,
  syncError = false,
  onRetrySync,
  compact = false,
  className = ''
}) => {
  const btnClass = compact
    ? 'flex items-center justify-center p-1.5 rounded-[8px] text-[var(--muted)] hover:bg-[var(--subtle)] hover:text-[var(--ink)] transition'
    : 'flex items-center gap-1 px-2.5 py-1 rounded-[10px] text-[var(--muted)] hover:bg-[var(--subtle)] hover:text-[var(--ink)] transition font-medium';

  return (
    <div
      data-testid="editor-toolbar"
      className={`inline-flex items-center border border-[var(--border)] bg-[var(--surface)] ${
        compact
          ? 'gap-0.5 px-2 py-1 rounded-[12px] shadow-[var(--shadow-menu)]'
          : 'flex-wrap gap-1 px-2.5 py-1.5 rounded-[14px] shadow-[var(--shadow-raised)]'
      } text-xs text-[var(--muted)] transition-all max-w-full ${className}`}
    >
      <button
        type="button"
        onClick={() => onAddBlock('text')}
        title="Add text block (or type '/' inside note)"
        aria-label={compact ? 'Add text block' : undefined}
        className={btnClass}
      >
        <Type className="w-3.5 h-3.5 text-[var(--accent)]" />
        {!compact && <span>Text</span>}
      </button>

      <button
        type="button"
        onClick={() => onAddBlock('checklist')}
        title="Add to-do list"
        aria-label={compact ? 'Add to-do list' : undefined}
        className={btnClass}
      >
        <CheckSquare className="w-3.5 h-3.5 text-[var(--accent)]" />
        {!compact && <span>To-Do</span>}
      </button>

      <button
        type="button"
        onClick={() => onAddBlock('table')}
        title="Add table"
        aria-label={compact ? 'Add table' : undefined}
        className={btnClass}
      >
        <Table className="w-3.5 h-3.5 text-[var(--accent)]" />
        {!compact && <span>Table</span>}
      </button>

      <button
        type="button"
        onClick={() => onAddBlock('task_table')}
        title="Add task table"
        aria-label={compact ? 'Add task table' : undefined}
        className={btnClass}
      >
        <ListTodo className="w-3.5 h-3.5 text-[var(--accent)]" />
        {!compact && <span>Task Table</span>}
      </button>

      <button
        type="button"
        onClick={() => onAddBlock('image')}
        title="Add image"
        aria-label={compact ? 'Add image' : undefined}
        className={btnClass}
      >
        <ImageIcon className="w-3.5 h-3.5 text-[var(--accent)]" />
        {!compact && <span>Image</span>}
      </button>

      <button
        type="button"
        onClick={() => onAddBlock('toggle')}
        title="Add toggle list"
        aria-label={compact ? 'Add toggle list' : undefined}
        className={btnClass}
      >
        <ChevronRight className="w-3.5 h-3.5 text-[var(--accent)]" />
        {!compact && <span>Toggle</span>}
      </button>

      <div className="h-3.5 w-px bg-[var(--divider)] mx-0.5 sm:mx-1" />

      <div
        data-testid="save-status-indicator"
        className={`flex items-center justify-center gap-1 ${
          compact ? 'w-[58px]' : 'w-[72px]'
        } shrink-0 whitespace-nowrap text-notebook-muted`}
        aria-live="polite"
      >
        {isSaving ? (
          <>
            <Loader2 className="w-3 h-3 animate-spin text-notebook-muted" aria-hidden="true" />
            <span className="text-[11px]">Saving...</span>
          </>
        ) : syncError ? (
          <button
            type="button"
            data-testid="retry-sync-btn"
            aria-label="Sync failed, retry"
            title="Sync failed — click to retry"
            onClick={onRetrySync}
            className="inline-flex items-center justify-center gap-1 text-[11px] font-medium text-[var(--warn-ink)] hover:opacity-80 transition cursor-pointer"
          >
            <RotateCw className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>Retry</span>
          </button>
        ) : lastSaved ? (
          <>
            <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span className="text-[11px] text-notebook-muted">Saved</span>
          </>
        ) : (
          <span className="text-[11px] text-notebook-muted">Ready</span>
        )}
      </div>
    </div>
  );
};
