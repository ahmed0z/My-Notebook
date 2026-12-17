import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

export interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

/** In-app glass confirmation modal rendered via portal (replaces browser window.confirm). */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  tone = 'danger',
  onConfirm,
  onCancel,
}) => {
  const { isDark } = useTheme();
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onCancel]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className={`fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-[fadeIn_140ms_ease-out] ${
        isDark ? 'dark' : ''
      }`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onCancel();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-message"
        data-testid="in-app-confirm-dialog"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-white/60 dark:border-white/10 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-xl shadow-[0_24px_64px_rgba(0,0,0,0.22)] p-5 text-notebook-ink"
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              tone === 'danger'
                ? 'bg-red-500/12 text-red-600 dark:text-red-400'
                : 'bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-notebook-accent'
            }`}
          >
            <AlertTriangle className="w-4 h-4" aria-hidden="true" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h2
                id="confirm-dialog-title"
                className="text-sm font-semibold tracking-tight text-notebook-ink"
              >
                {title}
              </h2>
              <button
                type="button"
                onClick={onCancel}
                aria-label="Close dialog"
                className="p-1 -mr-1 -mt-1 rounded-full text-notebook-muted hover:text-notebook-ink hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p
              id="confirm-dialog-message"
              className="mt-1.5 text-xs leading-relaxed text-notebook-muted break-words"
            >
              {message}
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            data-testid="confirm-dialog-cancel"
            className="px-3.5 py-1.5 rounded-xl text-xs font-medium text-notebook-ink bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            autoFocus
            onClick={onConfirm}
            data-testid="confirm-dialog-confirm"
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white shadow-sm transition-opacity hover:opacity-90 ${
              tone === 'danger' ? 'bg-red-600 dark:bg-red-500' : 'bg-[var(--accent)]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
