import React, { useState, useEffect, useCallback } from 'react';
import { NoteDto } from '@notebook/shared';
import { ApiClient } from '../api/client';
import { NoteGrid } from '../components/NoteGrid';
import { Avatar } from '../components/Avatar';
import { Archive, ArrowLeft, Menu, Loader2, Sun, Moon, LogOut } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

export interface ArchivePageProps {
  onSelectNote: (note: NoteDto) => void;
  notes?: NoteDto[];
  loading?: boolean;
  onRefresh?: () => void;
  onNoteUpdated?: (note: NoteDto) => void;
  onNoteDeleted?: (noteId: string) => void;
  onBack?: () => void;
  onToggleSideMenu?: () => void;
}

export const ArchivePage: React.FC<ArchivePageProps> = ({
  onSelectNote,
  notes: externalNotes,
  loading: externalLoading,
  onRefresh,
  onNoteUpdated,
  onNoteDeleted,
  onBack,
  onToggleSideMenu
}) => {
  const [internalNotes, setInternalNotes] = useState<NoteDto[]>([]);
  const [internalLoading, setInternalLoading] = useState(true);
  const { isDark, toggleTheme } = useTheme();
  const { logout, username, avatarUrl } = useAuth();

  const isControlled = externalNotes !== undefined;
  const allNotes = isControlled ? externalNotes : internalNotes;
  const loading = isControlled ? (externalLoading ?? false) : internalLoading;

  const loadNotes = useCallback(async () => {
    if (isControlled && onRefresh) {
      onRefresh();
      return;
    }
    try {
      setInternalLoading(true);
      const data = await ApiClient.getNotes();
      setInternalNotes(data);
    } catch (err) {
      console.error('Failed to load notes in ArchivePage', err);
    } finally {
      setInternalLoading(false);
    }
  }, [isControlled, onRefresh]);

  useEffect(() => {
    if (!isControlled) {
      loadNotes();
    }
  }, [isControlled, loadNotes]);

  const archivedNotes = allNotes.filter(n => n.isArchived);

  const handleUnarchive = async (note: NoteDto) => {
    const updated = { ...note, isArchived: false };
    if (!isControlled) {
      setInternalNotes(prev => prev.map(n => n.id === note.id ? updated : n));
    }
    if (onNoteUpdated) {
      onNoteUpdated(updated);
    }
    try {
      await ApiClient.updateNote(note.id, { isArchived: false });
    } catch (err) {
      console.error('Failed to unarchive note', err);
    }
  };

  const handlePinToggle = async (note: NoteDto) => {
    const updatedPinned = !note.isPinned;
    const updated = { ...note, isPinned: updatedPinned };
    if (!isControlled) {
      setInternalNotes(prev => prev.map(n => n.id === note.id ? updated : n));
    }
    if (onNoteUpdated) {
      onNoteUpdated(updated);
    }
    try {
      await ApiClient.updateNote(note.id, { isPinned: updatedPinned });
    } catch (err) {
      console.error('Failed to toggle pin in ArchivePage', err);
    }
  };

  const handleColorChange = async (note: NoteDto, color: string) => {
    const updated = { ...note, color };
    if (!isControlled) {
      setInternalNotes(prev => prev.map(n => n.id === note.id ? updated : n));
    }
    if (onNoteUpdated) {
      onNoteUpdated(updated);
    }
    try {
      await ApiClient.updateNote(note.id, { color });
    } catch (err) {
      console.error('Failed to change color in ArchivePage', err);
    }
  };

  const handleDelete = async (note: NoteDto) => {
    if (onNoteDeleted) {
      onNoteDeleted(note.id);
    } else {
      setInternalNotes(prev => prev.filter(n => n.id !== note.id));
      try {
        await ApiClient.deleteNote(note.id);
      } catch (err) {
        console.error('Failed to delete note in ArchivePage', err);
      }
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] [background-image:var(--glow)] bg-fixed pb-20 text-[var(--ink)] transition-colors">
      {/* Header */}
      <header className="sticky top-0 z-10 glass border-x-0 border-t-0 px-4 py-3 transition-colors sm:px-6 lg:px-8">
        <div className="mx-auto w-full max-w-[1160px] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            {onToggleSideMenu && (
              <button
                type="button"
                onClick={onToggleSideMenu}
                title="Open menu"
                aria-label="Open menu"
                className="w-[42px] h-[42px] rounded-[14px] glass flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] transition shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                title="Back to notes"
                aria-label="Back to notes"
                className="w-[42px] h-[42px] rounded-[14px] glass flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] transition shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div className="flex items-center gap-2 pl-1">
              <Archive className="w-4 h-4 text-[var(--accent)]" />
              <span className="text-sm font-semibold tracking-tight text-[var(--ink)]">
                Archive
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="w-[42px] h-[42px] rounded-[14px] glass flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] transition shrink-0"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-[var(--muted)]" />
              )}
            </button>

            {username && (
              <div className="flex items-center gap-1.5 rounded-[14px] glass px-2.5 py-1.5">
                <Avatar avatarUrl={avatarUrl} username={username} size="sm" />
                <span className="hidden text-xs font-medium text-[var(--ink)] sm:inline">
                  {username}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={logout}
              title="Sign out"
              aria-label="Sign out"
              className="w-[42px] h-[42px] rounded-[14px] glass flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] transition shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1160px] px-4 pb-12 pt-6 sm:px-6 sm:pt-8 lg:px-8">
        <div className="mb-6">
          <h1 className="text-[clamp(30px,4.2vw,40px)] font-bold leading-tight tracking-tight text-[var(--ink)]">
            Archive
          </h1>
          <p className="mt-1.5 text-base text-[var(--muted)]">
            {archivedNotes.length === 0
              ? 'Notes you archive will appear here.'
              : `${archivedNotes.length} archived ${archivedNotes.length === 1 ? 'note' : 'notes'}.`}
          </p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-[var(--muted)]">
            <Loader2 className="w-6 h-6 animate-spin" />
            <span className="text-xs">Loading archived notes...</span>
          </div>
        ) : (
          <NoteGrid
            notes={archivedNotes}
            showArchived={true}
            emptyMessage="No archived notes"
            onSelectNote={onSelectNote}
            onPinToggle={handlePinToggle}
            onArchiveToggle={handleUnarchive}
            onColorChange={handleColorChange}
            onDeleteNote={handleDelete}
          />
        )}
      </main>
    </div>
  );
};
