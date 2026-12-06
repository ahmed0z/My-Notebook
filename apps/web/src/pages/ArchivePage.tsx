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
    <div className="min-h-screen bg-notebook-canvas pb-20 text-notebook-ink transition-colors">
      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-notebook-border bg-notebook-surface px-4 py-3 transition-colors sm:px-6 lg:px-8">
        <div className="w-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            {onToggleSideMenu && (
              <button
                type="button"
                onClick={onToggleSideMenu}
                title="Open menu"
                aria-label="Open menu"
                className="p-1.5 rounded-lg text-notebook-muted transition hover:bg-notebook-canvas hover:text-notebook-ink"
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
                className="mr-1 rounded-lg p-1.5 text-notebook-muted transition hover:bg-notebook-canvas hover:text-notebook-ink"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div className="flex items-center gap-2">
              <Archive className="w-5 h-5 text-notebook-focus" />
              <h1 className="text-xl font-bold tracking-tight text-notebook-ink">
                Archive
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="rounded-lg p-1.5 text-notebook-muted transition hover:bg-notebook-canvas hover:text-notebook-ink"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-notebook-muted" />
              )}
            </button>

            {username && (
              <div className="flex items-center gap-1.5 rounded-xl border border-notebook-border bg-notebook-canvas px-2 py-1">
                <Avatar avatarUrl={avatarUrl} username={username} size="sm" />
                <span className="hidden text-xs font-medium text-notebook-ink sm:inline">
                  {username}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={logout}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-lg p-1.5 text-notebook-muted transition hover:bg-notebook-canvas hover:text-notebook-ink"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="w-full px-4 pb-12 pt-6 sm:px-6 sm:pt-8 lg:px-8">
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-notebook-muted">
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
