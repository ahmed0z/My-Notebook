import React, { useState, useEffect, useCallback } from 'react';
import { Loader2, Pin, X } from 'lucide-react';
import { NoteDto, SpaceDto } from '@notebook/shared';
import { ApiClient } from '../../api/client';
import { DesktopApi } from '../../api/desktop';
import { BlockEditorModal } from '../editor/BlockEditorModal';

export interface StickyNoteViewProps {
  noteId: string;
}

/**
 * Stripped-down live note editor rendered inside a dedicated sticky BrowserWindow (`?desktopMode=sticky&noteId=...`).
 */
export const StickyNoteView: React.FC<StickyNoteViewProps> = ({ noteId }) => {
  const [note, setNote] = useState<NoteDto | null>(null);
  const [spaces, setSpaces] = useState<SpaceDto[]>([]);
  const [notes, setNotes] = useState<NoteDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [alwaysOnTop, setAlwaysOnTop] = useState(true);

  const loadNoteData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [loadedNote, loadedSpaces, loadedNotes] = await Promise.all([
        ApiClient.getNote(noteId),
        ApiClient.getSpaces().catch(() => [] as SpaceDto[]),
        ApiClient.getNotes().catch(() => [] as NoteDto[]),
      ]);
      setNote(loadedNote);
      setSpaces(loadedSpaces);
      setNotes(loadedNotes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sticky note');
    } finally {
      setLoading(false);
    }
  }, [noteId]);

  useEffect(() => {
    void loadNoteData();
  }, [loadNoteData]);

  const handleToggleAlwaysOnTop = async () => {
    const next = !alwaysOnTop;
    try {
      const res = await DesktopApi.setStickyAlwaysOnTop(noteId, next);
      setAlwaysOnTop(res.alwaysOnTop);
    } catch (err) {
      console.error('Failed to toggle sticky always-on-top', err);
    }
  };

  const handleClose = () => {
    void DesktopApi.closeStickyNote(noteId);
  };

  if (loading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[var(--bg)] text-[var(--ink)]">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  if (error || !note) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center gap-3 bg-[var(--bg)] text-[var(--ink)] p-4 text-center">
        <p className="text-sm font-medium">{error || 'Note not found'}</p>
        <button
          type="button"
          onClick={handleClose}
          className="px-3 py-1.5 rounded-xl bg-[var(--accent)] text-[var(--on)] text-xs font-medium"
        >
          Close
        </button>
      </div>
    );
  }

  const stickyHeaderControls = (
    <>
      <button
        type="button"
        onClick={() => void handleToggleAlwaysOnTop()}
        title={alwaysOnTop ? 'Always on top (on)' : 'Always on top (off)'}
        aria-label="Always on top"
        aria-pressed={alwaysOnTop}
        className={`rounded-xl p-2 transition hover:bg-notebook-soft ${
          alwaysOnTop ? 'text-amber-600 dark:text-amber-400 bg-notebook-soft/70' : 'text-notebook-muted'
        }`}
      >
        <Pin className={`w-4 h-4 ${alwaysOnTop ? 'fill-current' : ''}`} />
      </button>
      <button
        type="button"
        onClick={handleClose}
        title="Close sticky note"
        aria-label="Close sticky note"
        className="rounded-xl p-2 text-notebook-muted transition hover:bg-notebook-soft hover:text-notebook-ink"
      >
        <X className="w-4 h-4" />
      </button>
    </>
  );

  return (
    <div className="h-screen w-screen relative overflow-hidden bg-[var(--bg)] text-[var(--ink)]">
      <BlockEditorModal
        note={note}
        notes={notes}
        spaces={spaces}
        isStickyMode
        stickyHeaderControls={stickyHeaderControls}
        onClose={handleClose}
        onNoteUpdated={(updated) => setNote((prev) => (prev ? { ...prev, ...updated } : updated))}
        onDeleteNote={async (deletedId) => {
          if (note.accessLevel && note.accessLevel !== 'owner') {
            return;
          }
          try {
            await ApiClient.deleteNote(deletedId);
          } finally {
            void DesktopApi.closeStickyNote(noteId);
          }
        }}
        onOpenNote={async (targetId) => {
          await DesktopApi.openStickyNote(targetId);
        }}
      />
    </div>
  );
};
