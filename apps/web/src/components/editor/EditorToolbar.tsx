import React from 'react';
import { Type, CheckSquare, Table, Image as ImageIcon, ChevronRight, Check, Loader2, RotateCw } from 'lucide-react';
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
      className={`pop inline-flex flex-wrap items-center gap-1 px-2.5 py-2 rounded-full bg-[#1B1740] dark:bg-stone-900/95 backdrop-blur-md shadow-[0_16px_40px_rgba(27,23,64,0.28)] text-xs text-white/90 transition-all max-w-full ${className}`}
    >
      <button
        type="button"
        onClick={() => onAddBlock('text')}
        title="Add text block (or type '/' inside note)"
        className="min-h-[44px] flex items-center gap-1.5 px-3 rounded-full hover:bg-white/10 transition text-white font-medium"
      >
        <Type className="w-4 h-4 text-white/90" />
        <span>Text</span>
      </button>

      <button
        type="button"
        onClick={() => onAddBlock('checklist')}
        title="Add to-do list"
        className="min-h-[44px] flex items-center gap-1.5 px-3 rounded-full hover:bg-white/10 transition text-white font-medium"
      >
        <CheckSquare className="w-4 h-4 text-[#2BC7A0]" />
        <span>To-Do</span>
      </button>

      <button
        type="button"
        onClick={() => onAddBlock('table')}
        title="Add table"
        className="min-h-[44px] flex items-center gap-1.5 px-3 rounded-full hover:bg-white/10 transition text-white font-medium"
      >
        <Table className="w-4 h-4 text-[#9A82FF]" />
        <span>Table</span>
      </button>

      <button
        type="button"
        onClick={() => onAddBlock('image')}
        title="Add image"
        className="min-h-[44px] flex items-center gap-1.5 px-3 rounded-full hover:bg-white/10 transition text-white font-medium"
      >
        <ImageIcon className="w-4 h-4 text-[#CFC4FF]" />
        <span>Image</span>
      </button>

      <button
        type="button"
        onClick={() => onAddBlock('toggle')}
        title="Add toggle list"
        className="min-h-[44px] flex items-center gap-1.5 px-3 rounded-full hover:bg-white/10 transition text-white font-medium"
      >
        <ChevronRight className="w-4 h-4 text-[#FFC857]" />
        <span>Toggle</span>
      </button>

      <div className="h-4 w-px bg-white/15 mx-1" />

      <div
        data-testid="save-status-indicator"
        className="flex items-center justify-center gap-1 w-[72px] shrink-0 whitespace-nowrap text-stone-400 dark:text-stone-500"
        aria-live="polite"
      >
        {isSaving ? (
          <>
            <Loader2 className="w-3 h-3 animate-spin text-stone-500 dark:text-stone-400" aria-hidden="true" />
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
            <span className="text-[11px] text-stone-400 dark:text-stone-500">Saved</span>
          </>
        ) : (
          <span className="text-[11px] text-stone-400 dark:text-stone-500">Ready</span>
        )}
      </div>
    </div>
  );
};
