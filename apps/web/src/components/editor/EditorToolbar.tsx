import React from 'react';
import { Type, CheckSquare, Table, ListTodo, Image as ImageIcon, ChevronRight, Check, Loader2, RotateCw } from 'lucide-react';
import { BlockType } from '@notebook/shared';

export interface EditorToolbarProps {
  onAddBlock: (type: BlockType) => void;
  isSaving: boolean;
  lastSaved: Date | null;
  syncError?: boolean;
  onRetrySync?: () => void;
  className?: string;
}

export const EditorToolbar: React.FC<EditorToolbarProps> = ({
  onAddBlock,
  isSaving,
  lastSaved,
  syncError = false,
  onRetrySync,
  className = ''
}) => {
  return (
    <div
      className={`glass inline-flex flex-wrap items-center gap-1 px-2.5 py-1.5 rounded-2xl shadow-[var(--shadow)] text-xs text-notebook-muted transition-all max-w-full ${className}`}
    >
      <button
        type="button"
        onClick={() => onAddBlock('text')}
        title="Add text block (or type '/' inside note)"
        className="flex items-center gap-1 px-2.5 py-1 rounded-[10px] text-notebook-muted hover:bg-notebook-soft hover:text-notebook-ink transition font-medium"
      >
        <Type className="w-3.5 h-3.5 text-[var(--accent)]" />
        <span>Text</span>
      </button>

      <button
        type="button"
        onClick={() => onAddBlock('checklist')}
        title="Add to-do list"
        className="flex items-center gap-1 px-2.5 py-1 rounded-[10px] text-notebook-muted hover:bg-notebook-soft hover:text-notebook-ink transition font-medium"
      >
        <CheckSquare className="w-3.5 h-3.5 text-[var(--accent)]" />
        <span>To-Do</span>
      </button>

      <button
        type="button"
        onClick={() => onAddBlock('table')}
        title="Add table"
        className="flex items-center gap-1 px-2.5 py-1 rounded-[10px] text-notebook-muted hover:bg-notebook-soft hover:text-notebook-ink transition font-medium"
      >
        <Table className="w-3.5 h-3.5 text-[var(--accent)]" />
        <span>Table</span>
      </button>

      <button
        type="button"
        onClick={() => onAddBlock('task_table')}
        title="Add task table"
        className="flex items-center gap-1 px-2.5 py-1 rounded-[10px] text-notebook-muted hover:bg-notebook-soft hover:text-notebook-ink transition font-medium"
      >
        <ListTodo className="w-3.5 h-3.5 text-[var(--accent)]" />
        <span>Task Table</span>
      </button>

      <button
        type="button"
        onClick={() => onAddBlock('image')}
        title="Add image"
        className="flex items-center gap-1 px-2.5 py-1 rounded-[10px] text-notebook-muted hover:bg-notebook-soft hover:text-notebook-ink transition font-medium"
      >
        <ImageIcon className="w-3.5 h-3.5 text-[var(--accent)]" />
        <span>Image</span>
      </button>

      <button
        type="button"
        onClick={() => onAddBlock('toggle')}
        title="Add toggle list"
        className="flex items-center gap-1 px-2.5 py-1 rounded-[10px] text-notebook-muted hover:bg-notebook-soft hover:text-notebook-ink transition font-medium"
      >
        <ChevronRight className="w-3.5 h-3.5 text-[var(--accent)]" />
        <span>Toggle</span>
      </button>

      <div className="h-3.5 w-px bg-notebook-line mx-1" />

      <div
        data-testid="save-status-indicator"
        className="flex items-center justify-center gap-1 w-[72px] shrink-0 whitespace-nowrap text-notebook-muted"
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
            className="inline-flex items-center justify-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 transition cursor-pointer"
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
