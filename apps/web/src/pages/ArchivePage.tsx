import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { NoteDto } from '@notebook/shared';
import { ApiClient } from '../api/client';
import { NoteGrid } from '../components/NoteGrid';
import { Header } from '../components/Header';
import { Archive, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export interface ArchivePageProps {
  onSelectNote: (note: NoteDto) => void;
  notes?: NoteDto[];
  loading?: boolean;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  onNoteUpdated?: (note: NoteDto) => void;
  onNoteDeleted?: (noteId: string) => void;
  onBack?: () => void;
  onToggleSideMenu?: () => void;
  onOpenCommandPalette?: () => void;
}

export const ArchivePage: React.FC<ArchivePageProps> = ({
  onSelectNote,
  notes: externalNotes,
  loading: externalLoading,
  onRefresh,
  isRefreshing,
  onNoteUpdated,
  onNoteDeleted,
  onBack,
  onToggleSideMenu,
  onOpenCommandPalette
}) => {
  const [internalNotes, setInternalNotes] = useState<NoteDto[]>([]);
  const [internalLoading, setInternalLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const { logout, username } = useAuth();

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

  const archivedNotes = useMemo(() => {
    const base = allNotes.filter(n => n.isArchived);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((note) => {
      if ((note.title || '').toLowerCase().includes(q)) return true;
      return (note.blocks || []).some((b) => {
        const raw = (b as any).contentJson ?? b.content;
        const str = typeof raw === 'string' ? raw : JSON.stringify(raw || '');
        return str.toLowerCase().includes(q);
      });
    });
  }, [allNotes, searchQuery]);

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
      <Header
        onSearch={setSearchQuery}
        username={username}
        onLogout={logout}
        onToggleSideMenu={onToggleSideMenu}
        onBackToAllNotes={onBack}
        backLabel="Back to notes"
        sectionLabel="Archive"
        sectionIcon={<Archive className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />}
        onOpenCommandPalette={onOpenCommandPalette}
        onRefresh={loadNotes}
        isRefreshing={isRefreshing ?? loading}
      />

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1160px] px-4 pb-12 pt-3 sm:px-6 lg:px-8">

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-[var(--muted)]">
            <Loader2 className="w-6 h-6 animate-spin" />
            <span className="text-xs">Loading archived notes...</span>
          </div>
        ) : (
          <NoteGrid
            notes={archivedNotes}
            showArchived={true}
            emptyMessage={searchQuery.trim() ? 'No matching archived notes' : 'No archived notes'}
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
