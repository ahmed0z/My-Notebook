import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Share2, Trash2, UserPlus, X } from 'lucide-react';
import { NoteShareDto, SharePermission } from '@notebook/shared';
import { ApiClient } from '../../api/client';

export interface ShareNoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  noteId: string;
  noteTitle: string;
  onShareCountChange?: (count: number) => void;
}

export const ShareNoteModal: React.FC<ShareNoteModalProps> = ({
  isOpen,
  onClose,
  noteId,
  noteTitle,
  onShareCountChange,
}) => {
  const [shares, setShares] = useState<NoteShareDto[]>([]);
  const sharesRef = useRef<NoteShareDto[]>(shares);
  sharesRef.current = shares;
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [email, setEmail] = useState('');
  const [permission, setPermission] = useState<SharePermission>('view');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoading(true);
    setError(null);
    ApiClient.getNoteShares(noteId)
      .then((list) => {
        if (!active) return;
        sharesRef.current = list;
        setShares(list);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load shares');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, noteId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setError('Please enter an email address.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const created = await ApiClient.shareNote(noteId, trimmed, permission);
      const prev = sharesRef.current;
      const exists = prev.some((s) => s.id === created.id);
      const next = exists ? prev.map((s) => (s.id === created.id ? created : s)) : [...prev, created];
      sharesRef.current = next;
      setShares(next);
      onShareCountChange?.(next.length);
      setEmail('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to share note');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePermissionChange = async (share: NoteShareDto, nextPerm: SharePermission) => {
    setError(null);
    try {
      const updated = await ApiClient.updateNoteShare(noteId, share.id, nextPerm);
      const next = sharesRef.current.map((s) => (s.id === share.id ? updated : s));
      sharesRef.current = next;
      setShares(next);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update permission');
    }
  };

  const handleRevoke = async (share: NoteShareDto) => {
    setError(null);
    try {
      await ApiClient.revokeNoteShare(noteId, share.id);
      const next = sharesRef.current.filter((s) => s.id !== share.id);
      sharesRef.current = next;
      setShares(next);
      onShareCountChange?.(next.length);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to revoke access');
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-[var(--overlay)]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-note-modal-title"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-[20px] border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] shadow-[var(--shadow-dialog)] overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--divider)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Share2 className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <div className="min-w-0">
              <h2 id="share-note-modal-title" className="text-sm font-semibold truncate text-[var(--ink)]">
                Share &ldquo;{noteTitle || 'Untitled'}&rdquo;
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="p-1.5 rounded-[8px] text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--subtle)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3 border-b border-[var(--divider)]">
          <div className="flex items-center gap-2">
            <input
              type="email"
              aria-label="Collaborator email"
              placeholder="Collaborator email..."
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              disabled={submitting}
              className="flex-1 min-w-0 px-3 py-2 text-sm rounded-[10px] border border-[var(--border)] bg-[var(--subtle)] text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--field-line)] focus:ring-2 focus:ring-[var(--accent)]/25"
            />
            <select
              aria-label="Permission"
              value={permission}
              onChange={(e) => setPermission(e.target.value as SharePermission)}
              disabled={submitting}
              className="px-2.5 py-2 text-sm rounded-[10px] border border-[var(--border)] bg-[var(--subtle)] text-[var(--ink)] focus:outline-none focus:border-[var(--field-line)] focus:ring-2 focus:ring-[var(--accent)]/25"
            >
              <option value="view">View only</option>
              <option value="edit">Can edit</option>
            </select>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-[10px] bg-[var(--inverse)] text-[var(--on-inverse)] hover:opacity-90 disabled:opacity-50 transition-opacity shrink-0"
            >
              <UserPlus className="w-4 h-4" />
              Share
            </button>
          </div>

          {error && (
            <p role="alert" className="text-xs text-[var(--danger)] font-medium">
              {error}
            </p>
          )}
        </form>

        <div className="p-5 max-h-64 overflow-y-auto space-y-2.5 bg-[var(--surface)]">
          {loading ? (
            <p className="text-xs text-[var(--muted)]">Loading collaborators...</p>
          ) : shares.length === 0 ? (
            <p className="text-xs text-[var(--muted)]">
              Not shared with anyone yet. Enter an existing user&apos;s email above to share.
            </p>
          ) : (
            shares.map((share) => (
              <div
                key={share.id}
                className="flex items-center justify-between gap-2 py-2 px-3 rounded-[12px] border border-[var(--border)] bg-[var(--subtle)]"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate text-[var(--ink)]">{share.name || share.email}</div>
                  <div className="text-xs text-[var(--muted)] truncate">{share.email}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <select
                    aria-label={`Permission for ${share.email}`}
                    value={share.permission}
                    onChange={(e) => handlePermissionChange(share, e.target.value as SharePermission)}
                    className="px-2 py-1 text-xs rounded-[8px] border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] focus:outline-none focus:border-[var(--field-line)] focus:ring-2 focus:ring-[var(--accent)]/25"
                  >
                    <option value="view">View only</option>
                    <option value="edit">Can edit</option>
                  </select>
                  <button
                    type="button"
                    aria-label={`Remove ${share.email}`}
                    onClick={() => handleRevoke(share)}
                    className="p-1.5 rounded-[8px] text-[var(--muted)] hover:text-[var(--danger)] hover:bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
