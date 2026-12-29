import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  NoteDto,
  SpaceDto,
  CalendarSummaryResponse,
  DueTaskItemDto,
  formatDailyNoteTitle,
  getTodayIsoDate,
  parseDailyNoteTitle,
} from '@notebook/shared';
import { ApiClient } from '../api/client';
import { NoteGrid } from '../components/NoteGrid';
import { CalendarFilterBar, CalendarPreferences } from '../components/notes/CalendarFilterBar';
import { Header } from '../components/Header';
import { CalendarDays, Loader2 } from 'lucide-react';
import { collectOverdueTasksFromNotes, makeOverdueTaskKey } from '../utils/overdueTasks';

const DISMISSED_OVERDUE_STORAGE_KEY = 'notebook-dismissed-overdue-tasks';

function readDismissedOverdueKeys(): Set<string> {
  try {
    const raw = localStorage.getItem(DISMISSED_OVERDUE_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((k) => typeof k === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function toLocalIsoDate(timestamp: string): string | null {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export interface HomePageProps {
  onSelectNote: (note: NoteDto) => void;
  notes?: NoteDto[];
  loading?: boolean;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  onNoteCreated?: (note: NoteDto) => void;
  onNoteUpdated?: (note: NoteDto) => void;
  onNoteDeleted?: (noteId: string) => void;
  onToggleSideMenu?: () => void;
  activeSpaceId?: string | null;
  spaces?: SpaceDto[];
  onSelectSpace?: (spaceId: string | null) => void;
  onMoveNote?: (note: NoteDto, spaceId: string | null) => void;
  onReorderNotes?: (reorderedSectionNotes: NoteDto[]) => void;
  onOpenCommandPalette?: () => void;
  isNoteOpen?: boolean;
  showSharedOnly?: boolean;
}

export const HomePage: React.FC<HomePageProps> = ({
  onSelectNote,
  notes: externalNotes,
  loading: externalLoading,
  onRefresh,
  isRefreshing,
  onNoteCreated,
  onNoteUpdated,
  onNoteDeleted,
  onToggleSideMenu,
  activeSpaceId = null,
  spaces = [],
  onSelectSpace,
  onMoveNote,
  onReorderNotes,
  onOpenCommandPalette,
  isNoteOpen = false,
  showSharedOnly = false,
}) => {
  const [internalNotes, setInternalNotes] = useState<NoteDto[]>([]);
  const [internalLoading, setInternalLoading] = useState(true);
  const [searchResults, setSearchResults] = useState<NoteDto[] | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [selectedDateIso, setSelectedDateIso] = useState<string>(() => getTodayIsoDate());
  const [isFilteringByDate, setIsFilteringByDate] = useState(false);
  const [calendarMonthIso, setCalendarMonthIso] = useState<string>(() => getTodayIsoDate().slice(0, 7));
  const [calendarSummary, setCalendarSummary] = useState<CalendarSummaryResponse | null>(null);
  const [sidebarTasks, setSidebarTasks] = useState<DueTaskItemDto[]>([]);
  const [sidebarTasksLoading, setSidebarTasksLoading] = useState(false);
  const [dueTaskNoteIds, setDueTaskNoteIds] = useState<Set<string>>(() => new Set());
  const [isCreatingDailyNote, setIsCreatingDailyNote] = useState(false);
  const [isCalendarCollapsed, setIsCalendarCollapsed] = useState(false);
  const [calendarDrawerOpen, setCalendarDrawerOpen] = useState(false);
  const [calendarPrefs, setCalendarPrefs] = useState<CalendarPreferences | null>(null);
  const [dismissedOverdueKeys, setDismissedOverdueKeys] = useState<Set<string>>(readDismissedOverdueKeys);
  const [optimisticCompletedOverdueKeys, setOptimisticCompletedOverdueKeys] = useState<Set<string>>(() => new Set());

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

  useEffect(() => {
    let cancelled = false;
    ApiClient.getCalendarPreferences?.()
      .then((prefs) => {
        if (!cancelled && prefs && typeof prefs === 'object') {
          setCalendarPrefs(prefs);
        }
      })
      .catch(() => {
        // Ignore offline/initial preference fetch failures; localStorage remains active
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCalendarPreferencesChange = useCallback(
    (next: { collapsed: boolean; viewMode: 'week' | 'month'; tasksRatio: number }) => {
      ApiClient.updateCalendarPreferences?.(next).catch(() => {
        // Ignore transient sync errors; localStorage remains persisted
      });
    },
    [],
  );

  const loadCalendarSummary = useCallback(async (monthIso: string) => {
    try {
      const summary = await ApiClient.getCalendarSummary(monthIso);
      setCalendarSummary(summary);
    } catch (err) {
      console.error('Failed to load calendar summary', err);
    }
  }, []);

  useEffect(() => {
    loadCalendarSummary(calendarMonthIso);
  }, [calendarMonthIso, notes, loadCalendarSummary]);

  useEffect(() => {
    if (!selectedDateIso) {
      setSidebarTasks([]);
      setDueTaskNoteIds(new Set());
      return;
    }
    let cancelled = false;
    setSidebarTasksLoading(true);
    ApiClient.getDueTasks(selectedDateIso)
      .then((items) => {
        if (!cancelled) {
          setSidebarTasks(items);
          setDueTaskNoteIds(new Set(items.map((item) => item.noteId)));
        }
      })
      .catch((err) => {
        console.error('Failed to load due tasks', err);
        if (!cancelled) {
          setSidebarTasks([]);
          setDueTaskNoteIds(new Set());
        }
      })
      .finally(() => {
        if (!cancelled) {
          setSidebarTasksLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedDateIso, notes]);

  const handleSelectCalendarDate = useCallback((isoDate: string | null) => {
    if (!isoDate) {
      setSelectedDateIso(getTodayIsoDate());
      setIsFilteringByDate(false);
      return;
    }
    setSelectedDateIso(isoDate);
    setIsFilteringByDate(true);
  }, []);

  const handleClearDateFilter = useCallback(() => {
    setIsFilteringByDate(false);
  }, []);

  const handleToggleSidebarTask = useCallback(async (item: DueTaskItemDto) => {
    const nextChecked = !item.checked;
    setSidebarTasks((prev) =>
      prev.map((t) =>
        t.noteId === item.noteId && t.blockId === item.blockId && t.rowId === item.rowId
          ? { ...t, checked: nextChecked }
          : t
      )
    );
    const key = makeOverdueTaskKey(item);
    if (nextChecked) {
      setOptimisticCompletedOverdueKeys((prev) => new Set(prev).add(key));
    } else {
      setOptimisticCompletedOverdueKeys((prev) => {
        if (!prev.has(key)) return prev;
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
    try {
      await ApiClient.patchTaskRow(item.noteId, item.blockId, item.rowId, {
        checked: nextChecked,
      });
      if (isControlled) {
        onRefresh?.();
      } else {
        void loadNotes();
      }
    } catch (err) {
      console.error('Failed to toggle sidebar task', err);
      setOptimisticCompletedOverdueKeys((prev) => {
        if (!prev.has(key)) return prev;
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
      setSidebarTasks((prev) =>
        prev.map((t) =>
          t.noteId === item.noteId && t.blockId === item.blockId && t.rowId === item.rowId
            ? { ...t, checked: item.checked }
            : t
        )
      );
    }
  }, [isControlled, loadNotes, onRefresh]);

  const handleDismissOverdueTask = useCallback((item: DueTaskItemDto) => {
    const key = makeOverdueTaskKey(item);
    setDismissedOverdueKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      try {
        localStorage.setItem(DISMISSED_OVERDUE_STORAGE_KEY, JSON.stringify(Array.from(next)));
      } catch {
        // Ignore storage write failures
      }
      return next;
    });
  }, []);

  const visibleOverdueTasks = useMemo(() => {
    const todayIso = getTodayIsoDate();
    return collectOverdueTasksFromNotes(notes, todayIso).filter((item) => {
      const key = makeOverdueTaskKey(item);
      return !dismissedOverdueKeys.has(key) && !optimisticCompletedOverdueKeys.has(key);
    });
  }, [notes, dismissedOverdueKeys, optimisticCompletedOverdueKeys]);

  const handleOpenSidebarSourceNote = useCallback(
    async (noteId: string) => {
      const existing = notes.find((n) => n.id === noteId);
      if (existing) {
        onSelectNote(existing);
        return;
      }
      try {
        const fetched = await ApiClient.getNote(noteId);
        onSelectNote(fetched);
      } catch (err) {
        console.error('Failed to open source note', err);
      }
    },
    [notes, onSelectNote]
  );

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

  const handleReorderNotes = async (reorderedSectionNotes: NoteDto[]) => {
    const posMap = new Map(reorderedSectionNotes.map((n, idx) => [n.id, idx]));
    if (!isControlled) {
      setInternalNotes(prev =>
        prev
          .map(n => (posMap.has(n.id) ? { ...n, position: posMap.get(n.id)! } : n))
          .sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || a.position - b.position),
      );
    }
    onReorderNotes?.(reorderedSectionNotes);
    try {
      await ApiClient.reorderNotes(reorderedSectionNotes.map(n => n.id));
    } catch (err) {
      console.error('Failed to reorder notes', err);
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

  const handleCreateDailyNote = async (isoDate: string) => {
    if (isCreatingDailyNote) {
      return;
    }
    try {
      setIsCreatingDailyNote(true);
      const title = formatDailyNoteTitle(isoDate);
      const newNote = await ApiClient.createNote(title, undefined, activeSpaceId);
      const taskTableContent = {
        columns: ['Task'],
        rows: [
          {
            id: crypto.randomUUID(),
            checked: false,
            cells: [''],
            dueDate: isoDate,
          },
        ],
      };
      const createdBlock = await ApiClient.addBlock(
        newNote.id,
        'task_table',
        JSON.stringify(taskTableContent),
        0
      );
      const noteWithBlock: NoteDto = {
        ...newNote,
        blocks: [createdBlock],
      };
      if (!isControlled) {
        setInternalNotes((prev) => [noteWithBlock, ...prev]);
      }
      if (onNoteCreated) {
        onNoteCreated(noteWithBlock);
      }
      await loadCalendarSummary(calendarMonthIso);
      onSelectNote(noteWithBlock);
    } catch (err) {
      console.error('Failed to create daily note', err);
    } finally {
      setIsCreatingDailyNote(false);
    }
  };

  const activeSpace = activeSpaceId ? spaces.find(s => s.id === activeSpaceId) : null;
  const baseNotes = showSharedOnly
    ? notes.filter(n => n.accessLevel && n.accessLevel !== 'owner')
    : activeSpaceId
      ? notes.filter(n => (!n.accessLevel || n.accessLevel === 'owner') && n.spaceId === activeSpaceId)
      : notes.filter(n => !n.accessLevel || n.accessLevel === 'owner');
  const spaceFilteredNotes = baseNotes;

  const existingDailyNote = useMemo(() => {
    if (!selectedDateIso) {
      return null;
    }
    return notes.find(
      (n) =>
        (!n.accessLevel || n.accessLevel === 'owner') &&
        !n.isArchived &&
        parseDailyNoteTitle(n.title) === selectedDateIso
    ) ?? null;
  }, [notes, selectedDateIso]);

  const filteredNotes = useMemo(() => {
    if (!isFilteringByDate || !selectedDateIso) {
      return spaceFilteredNotes;
    }
    return spaceFilteredNotes.filter((n) => {
      if (n.isArchived) {
        return false;
      }
      if (parseDailyNoteTitle(n.title) === selectedDateIso) {
        return true;
      }
      if (dueTaskNoteIds.has(n.id)) {
        return true;
      }
      return (
        toLocalIsoDate(n.createdAt) === selectedDateIso ||
        toLocalIsoDate(n.updatedAt) === selectedDateIso
      );
    });
  }, [spaceFilteredNotes, isFilteringByDate, selectedDateIso, dueTaskNoteIds]);

  const headerNoteCount = useMemo(() => {
    const list = searchResults !== null ? searchResults : filteredNotes;
    return list.filter((n) => !n.isArchived).length;
  }, [searchResults, filteredNotes]);

  return (
    <div className="min-h-screen bg-[var(--bg)] pb-20 text-[var(--ink)] transition-colors">
      <Header
        onSearch={handleSearch}
        onToggleSideMenu={onToggleSideMenu}
        activeSpace={activeSpace}
        sectionLabel={showSharedOnly ? 'Shared with me' : undefined}
        noteCount={headerNoteCount}
        onBackToAllNotes={showSharedOnly ? undefined : () => onSelectSpace?.(null)}
        onOpenCommandPalette={onOpenCommandPalette}
        onRefresh={loadNotes}
        isRefreshing={isRefreshing ?? loading}
      />

      {/* Main Anchor workspace canvas with docked collapsible Calendar shown by default on desktop */}
      <main className="w-full pb-12 pt-1.5 px-4 sm:px-7">
        <div className="flex flex-col lg:flex-row lg:items-start gap-5 min-w-0">
          <div className="flex-1 min-w-0">
            {loading || searchLoading ? (
              <div className="flex flex-col items-center justify-center gap-2 py-20 text-[var(--muted)]">
                <Loader2 className="w-6 h-6 animate-spin" />
                <span className="text-xs">{searchLoading ? 'Searching notes...' : 'Loading notes...'}</span>
              </div>
            ) : searchResults !== null ? (
              searchResults.length === 0 ? (
                <div className="py-24 text-center" role="status">
                  <p className="text-sm text-[var(--muted)]">No matching notes found</p>
                </div>
              ) : (
                <section aria-labelledby="notes-heading" className="space-y-4">
                  <h2 id="notes-heading" className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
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
              <section aria-label={showSharedOnly ? 'Shared with me' : activeSpace ? activeSpace.name : 'Notes'} className="space-y-4">
                <NoteGrid
                  notes={filteredNotes}
                  onSelectNote={onSelectNote}
                  onPinToggle={handlePinToggle}
                  onArchiveToggle={handleArchiveToggle}
                  onColorChange={handleColorChange}
                  onDeleteNote={handleDelete}
                  spaces={spaces}
                  onMoveNote={onMoveNote}
                  onReorderNotes={showSharedOnly ? undefined : handleReorderNotes}
                  emptyMessage={
                    showSharedOnly
                      ? 'No notes have been shared with you yet'
                      : isFilteringByDate && selectedDateIso
                        ? `No notes for ${formatDailyNoteTitle(selectedDateIso)}`
                        : activeSpace
                          ? `No notes in "${activeSpace.name}" yet`
                          : undefined
                  }
                />
              </section>
            )}
          </div>

          <aside
            data-testid="calendar-sidebar"
            aria-label="Calendar sidebar"
            className={`hidden lg:block lg:sticky lg:top-[72px] shrink-0 transition-[width,height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isCalendarCollapsed
                ? 'lg:w-[228px]'
                : 'lg:w-[320px] xl:w-[356px] lg:h-[calc(100vh-5.75rem)]'
            }`}
          >
            <CalendarFilterBar
              selectedDateIso={selectedDateIso}
              isFilteringByDate={isFilteringByDate}
              onSelectDate={handleSelectCalendarDate}
              onClearFilter={handleClearDateFilter}
              monthIso={calendarMonthIso}
              onChangeMonth={setCalendarMonthIso}
              summary={calendarSummary}
              tasks={sidebarTasks}
              tasksLoading={sidebarTasksLoading}
              onToggleTask={handleToggleSidebarTask}
              overdueTasks={visibleOverdueTasks}
              onDismissOverdueTask={handleDismissOverdueTask}
              onOpenSourceNote={handleOpenSidebarSourceNote}
              existingDailyNote={existingDailyNote}
              onOpenDailyNote={onSelectNote}
              onCreateDailyNote={handleCreateDailyNote}
              isCreatingDailyNote={isCreatingDailyNote}
              onCollapsedChange={setIsCalendarCollapsed}
              isNoteOpen={isNoteOpen}
              initialPreferences={calendarPrefs}
              onPreferencesChange={handleCalendarPreferencesChange}
            />
          </aside>
        </div>

        {/* Floating Calendar icon — shown on narrow screens and above open note modals */}
        <button
          type="button"
          data-testid="floating-calendar-btn"
          onClick={() => setCalendarDrawerOpen(prev => !prev)}
          title={calendarDrawerOpen ? 'Close calendar' : 'Calendar & tasks'}
          aria-label="Calendar"
          aria-pressed={calendarDrawerOpen}
          className={`${isNoteOpen ? 'flex' : 'flex lg:hidden'} fixed bottom-20 right-4 md:bottom-5 md:right-5 z-[60] h-12 w-12 items-center justify-center rounded-[16px] shadow-[var(--shadow-menu)] transition-all duration-150 hover:scale-105 active:scale-95 ${
            calendarDrawerOpen
              ? 'bg-[var(--accent)] text-[var(--check-mark)]'
              : 'bg-[var(--inverse)] text-[var(--on-inverse)]'
          }`}
        >
          <CalendarDays className="w-5 h-5" />
          {visibleOverdueTasks.length > 0 && !calendarDrawerOpen && (
            <span
              aria-hidden="true"
              className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-[var(--danger)] ring-2 ring-[var(--bg)]"
            />
          )}
        </button>

        {/* Slide-over Calendar & Due Tasks Drawer (layered above open note modals) */}
        {calendarDrawerOpen && (
          <>
            <div
              className="fixed inset-0 z-[65] bg-[var(--overlay)]"
              onClick={() => setCalendarDrawerOpen(false)}
              aria-hidden="true"
            />
            <aside
              data-testid="calendar-drawer"
              className="fixed top-4 right-4 bottom-4 z-[70] w-[min(360px,calc(100vw-32px))] rounded-[20px] overflow-hidden shadow-[var(--shadow-menu)]"
              aria-label="Calendar sidebar"
            >
              <CalendarFilterBar
                selectedDateIso={selectedDateIso}
                isFilteringByDate={isFilteringByDate}
                onSelectDate={handleSelectCalendarDate}
                onClearFilter={handleClearDateFilter}
                monthIso={calendarMonthIso}
                onChangeMonth={setCalendarMonthIso}
                summary={calendarSummary}
                tasks={sidebarTasks}
                tasksLoading={sidebarTasksLoading}
                onToggleTask={handleToggleSidebarTask}
                overdueTasks={visibleOverdueTasks}
                onDismissOverdueTask={handleDismissOverdueTask}
                onOpenSourceNote={(id) => {
                  setCalendarDrawerOpen(false);
                  handleOpenSidebarSourceNote(id);
                }}
                existingDailyNote={existingDailyNote}
                onOpenDailyNote={(n) => {
                  setCalendarDrawerOpen(false);
                  onSelectNote(n);
                }}
                onCreateDailyNote={handleCreateDailyNote}
                isCreatingDailyNote={isCreatingDailyNote}
                onCollapsedChange={() => {}}
                isNoteOpen={isNoteOpen}
                initialPreferences={calendarPrefs}
                onPreferencesChange={handleCalendarPreferencesChange}
              />
            </aside>
          </>
        )}
      </main>
    </div>
  );
};
