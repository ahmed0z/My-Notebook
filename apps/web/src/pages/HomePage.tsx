import React, { useState, useEffect, useCallback } from 'react';
import { NoteDto, SpaceDto } from '@notebook/shared';
import { ApiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { NoteGrid } from '../components/NoteGrid';
import { QuickCaptureBar } from '../components/QuickCaptureBar';
import { Header } from '../components/Header';
import { KEEP_COLORS } from '../components/ColorPicker';
import { useTheme } from '../context/ThemeContext';
import { Folder, Loader2 } from 'lucide-react';
import { getSpaceDotColor } from '../components/SpaceSelector';

export function countOpenTasks(notes: NoteDto[]): number {
  let count = 0;
  for (const note of notes) {
    if (note.isArchived || !note.blocks) continue;
    for (const block of note.blocks) {
      if (block.type !== 'checklist') continue;
      try {
        const raw = (block as any).contentJson ?? block.content;
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : (raw || {});
        if (Array.isArray(parsed.items)) {
          count += parsed.items.filter((item: any) => !item.checked).length;
        }
      } catch {
        // Ignore malformed block content
      }
    }
  }
  return count;
}

function getTimeOfDay(): 'morning' | 'afternoon' | 'evening' {
  const hour = new Date().getHours();
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}

const FOLDER_CARD_COLORS = ['Storm', 'Coral', 'Sand'].map(
  (name) => KEEP_COLORS.find((color) => color.name === name)?.hex ?? KEEP_COLORS[0].hex
);

export interface HomePageProps {
  onSelectNote: (note: NoteDto) => void;
  notes?: NoteDto[];
  loading?: boolean;
  onRefresh?: () => void;
  onNoteCreated?: (note: NoteDto) => void;
  onNoteUpdated?: (note: NoteDto) => void;
  onNoteDeleted?: (noteId: string) => void;
  onToggleSideMenu?: () => void;
  activeSpaceId?: string | null;
  spaces?: SpaceDto[];
  onSelectSpace?: (spaceId: string | null) => void;
  onMoveNote?: (note: NoteDto, spaceId: string | null) => void;
  onOpenCommandPalette?: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  onSelectNote,
  notes: externalNotes,
  loading: externalLoading,
  onRefresh,
  onNoteCreated,
  onNoteUpdated,
  onNoteDeleted,
  onToggleSideMenu,
  activeSpaceId = null,
  spaces = [],
  onSelectSpace,
  onMoveNote,
  onOpenCommandPalette
}) => {
  const { logout, username } = useAuth();
  const { getNoteCardColor } = useTheme();
  const [internalNotes, setInternalNotes] = useState<NoteDto[]>([]);
  const [internalLoading, setInternalLoading] = useState(true);
  const [searchResults, setSearchResults] = useState<NoteDto[] | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);

  const isControlled = externalNotes !== undefined;
  const notes = isControlled ? externalNotes : internalNotes;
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
      console.error('Failed to load notes', err);
    } finally {
      setInternalLoading(false);
    }
  }, [isControlled, onRefresh]);

  useEffect(() => {
    if (!isControlled) {
      loadNotes();
    }
  }, [isControlled, loadNotes]);

  const handleSearch = useCallback(async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) {
      setSearchResults(null);
      return;
    }

    try {
      setSearchLoading(true);
      const results = await ApiClient.searchNotes(trimmed);
      setSearchResults(results);
    } catch (err) {
      console.error('Failed to search notes', err);
    } finally {
      setSearchLoading(false);
    }
  }, []);

  const handleCreate = async (title: string) => {
    try {
      const newNote = await ApiClient.createNote(title, undefined, activeSpaceId);
      if (!isControlled) {
        setInternalNotes(prev => [newNote, ...prev]);
      }
      if (onNoteCreated) {
        onNoteCreated(newNote);
      }
      if (searchResults !== null) {
        setSearchResults(prev => prev ? [newNote, ...prev] : [newNote]);
      }
      onSelectNote(newNote);
    } catch (err) {
      console.error('Failed to create note', err);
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
    if (searchResults !== null) {
      setSearchResults(prev => prev ? prev.map(n => n.id === note.id ? updated : n) : null);
    }
    try {
      await ApiClient.updateNote(note.id, { isPinned: updatedPinned });
    } catch (err) {
      console.error('Failed to toggle pin', err);
    }
  };

  const handleArchiveToggle = async (note: NoteDto) => {
    const updatedArchived = !note.isArchived;
    const updated = { ...note, isArchived: updatedArchived };
    if (!isControlled) {
      setInternalNotes(prev => prev.map(n => n.id === note.id ? updated : n));
    }
    if (onNoteUpdated) {
      onNoteUpdated(updated);
    }
    if (searchResults !== null) {
      setSearchResults(prev => prev ? prev.filter(n => n.id !== note.id) : null);
    }
    try {
      await ApiClient.updateNote(note.id, { isArchived: updatedArchived });
    } catch (err) {
      console.error('Failed to toggle archive', err);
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
    if (searchResults !== null) {
      setSearchResults(prev => prev ? prev.map(n => n.id === note.id ? updated : n) : null);
    }
    try {
      await ApiClient.updateNote(note.id, { color });
    } catch (err) {
      console.error('Failed to change note color', err);
    }
  };

  const handleDelete = async (note: NoteDto) => {
    // Optimistic UI removal: remove from state immediately
    if (searchResults !== null) {
      setSearchResults(prev => prev ? prev.filter(n => n.id !== note.id) : null);
    }
    if (onNoteDeleted) {
      onNoteDeleted(note.id);
    } else {
      setInternalNotes(prev => prev.filter(n => n.id !== note.id));
      try {
        await ApiClient.deleteNote(note.id);
      } catch (err) {
        console.error('Failed to delete note on server', err);
      }
    }
  };

  const activeSpace = activeSpaceId ? spaces.find(s => s.id === activeSpaceId) : null;
  const filteredNotes = activeSpaceId ? notes.filter(n => n.spaceId === activeSpaceId) : notes;
  const activeNotes = notes.filter(n => !n.isArchived);
  const pinnedCount = activeNotes.filter(n => n.isPinned).length;
  const openTasksCount = countOpenTasks(activeNotes);
  const timeOfDay = getTimeOfDay();

  return (
    <div className="min-h-screen bg-notebook-canvas [background-image:var(--glow)] bg-fixed pb-20 text-notebook-ink transition-colors">
      <Header
        onSearch={handleSearch}
        username={username}
        onLogout={logout}
        onToggleSideMenu={onToggleSideMenu}
        activeSpace={activeSpace}
        onBackToAllNotes={() => onSelectSpace?.(null)}
        onOpenCommandPalette={onOpenCommandPalette}
      />

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1160px] px-4 pb-12 pt-6 sm:px-6 sm:pt-8 lg:px-8">
        <QuickCaptureBar onCreate={handleCreate} />

        {loading || searchLoading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-notebook-muted">
            <Loader2 className="w-6 h-6 animate-spin" />
            <span className="text-xs">{searchLoading ? 'Searching notes...' : 'Loading notes...'}</span>
          </div>
        ) : searchResults !== null ? (
          searchResults.length === 0 ? (
            <div className="py-24 text-center" role="status">
              <p className="text-sm text-notebook-muted">No matching notes found</p>
            </div>
          ) : (
            <section aria-labelledby="notes-heading" className="space-y-5">
              <h2 id="notes-heading" className="text-xl font-semibold tracking-tight text-notebook-ink sm:text-2xl">
                Search results
              </h2>
              <NoteGrid
                notes={searchResults}
                onSelectNote={onSelectNote}
                onPinToggle={handlePinToggle}
                onArchiveToggle={handleArchiveToggle}
                onColorChange={handleColorChange}
                onDeleteNote={handleDelete}
                spaces={spaces}
                onMoveNote={onMoveNote}
              />
            </section>
          )
        ) : (
          <>
            {!activeSpaceId && spaces.length > 0 && (
              <section aria-labelledby="recent-folders-heading" className="mb-6">
                <div className="mb-2.5 flex items-center gap-1.5">
                  <Folder className="h-3.5 w-3.5 text-notebook-focus" aria-hidden="true" />
                  <h2 id="recent-folders-heading" className="text-xs font-semibold uppercase tracking-wider text-notebook-muted">
                    Folders
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {spaces.map((space, index) => {
                    const noteCount = notes.filter((note) => note.spaceId === space.id).length;
                    const folderColor = FOLDER_CARD_COLORS[index % FOLDER_CARD_COLORS.length];
                    return (
                      <button
                        key={space.id}
                        type="button"
                        aria-label={`Open folder ${space.name}`}
                        onClick={() => onSelectSpace?.(space.id)}
                        style={{
                          '--notebook-card-light-bg': getNoteCardColor(folderColor, false),
                          '--notebook-card-dark-bg': getNoteCardColor(folderColor, true),
                        } as React.CSSProperties}
                        className="glass group inline-flex max-w-[220px] min-w-0 items-center gap-2 rounded-full border border-notebook-line bg-[var(--notebook-card-light-bg)] px-3 py-1.5 text-xs text-left shadow-sm transition hover:-translate-y-0.5 hover:border-notebook-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-notebook-focus motion-reduce:transform-none motion-reduce:transition-none dark:bg-[var(--notebook-card-dark-bg)]"
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-[3px]"
                          style={{ backgroundColor: getSpaceDotColor(space.id) }}
                          aria-hidden="true"
                        />
                        <span className="truncate font-semibold text-notebook-ink">{space.name}</span>
                        <span className="shrink-0 text-[11px] text-stone-700 dark:text-stone-200">
                          {noteCount} {noteCount === 1 ? 'note' : 'notes'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            <section aria-labelledby="notes-heading" className="space-y-5">
              <h2 id="notes-heading" className="text-xl font-semibold tracking-tight text-notebook-ink sm:text-2xl">
                My notes
              </h2>
              <NoteGrid
                notes={filteredNotes}
                onSelectNote={onSelectNote}
                onPinToggle={handlePinToggle}
                onArchiveToggle={handleArchiveToggle}
                onColorChange={handleColorChange}
                onDeleteNote={handleDelete}
                spaces={spaces}
                onMoveNote={onMoveNote}
                emptyMessage={activeSpace ? `No notes in "${activeSpace.name}" yet` : undefined}
              />
            </section>
          </>
        )}
      </main>
    </div>
  );
};
