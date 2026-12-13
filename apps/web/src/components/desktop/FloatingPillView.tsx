import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Home, Settings } from 'lucide-react';
import { NoteDto } from '@notebook/shared';
import { ApiClient } from '../../api/client';
import { DesktopApi, DesktopPillConfig } from '../../api/desktop';
import { StickyNoteIcon } from './StickyNoteIcon';

const INITIAL_CONFIG: DesktopPillConfig = {
  enabled: true,
  side: 'right',
  triggerWidthPx: 10,
  triggerHeightPx: 160,
  hoverSensitivityMs: 120,
  pinnedNoteIds: [],
};

/**
 * Edge-docked floating pill rendered inside the Electrobun pill BrowserWindow (`?desktopMode=pill`).
 */
export const FloatingPillView: React.FC = () => {
  const [config, setConfig] = useState<DesktopPillConfig>(INITIAL_CONFIG);
  const [notes, setNotes] = useState<NoteDto[]>([]);
  const [expanded, setExpanded] = useState(false);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshNotes = useCallback(async () => {
    try {
      const fetchedNotes = await ApiClient.getNotes();
      setNotes(fetchedNotes);
    } catch (err) {
      console.error('Failed to refresh floating pill notes', err);
    }
  }, []);

  const loadData = useCallback(async () => {
    try {
      const [pillCfg, fetchedNotes] = await Promise.all([
        DesktopApi.getPillConfig(),
        ApiClient.getNotes(),
      ]);
      setConfig(pillCfg);
      setNotes(fetchedNotes);
    } catch (err) {
      console.error('Failed to load floating pill data', err);
    }
  }, []);

  useEffect(() => {
    void loadData();
    const unsubscribe = DesktopApi.subscribeDesktopEvents((event) => {
      if (event.type === 'pill-config-updated') {
        setConfig(event.config);
        void refreshNotes();
      }
    });
    return () => {
      unsubscribe();
      if (hoverTimerRef.current) {
        clearTimeout(hoverTimerRef.current);
      }
    };
  }, [loadData, refreshNotes]);

  const handleMouseEnter = () => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
    }
    hoverTimerRef.current = setTimeout(() => {
      setExpanded(true);
      void DesktopApi.openPill().catch(() => {});
      void refreshNotes();
    }, config.hoverSensitivityMs);
  };

  const handleMouseLeave = () => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setExpanded(false);
    void DesktopApi.closePill().catch(() => {});
  };

  const handleUnpinNote = async (e: React.MouseEvent, noteId: string) => {
    e.preventDefault();
    e.stopPropagation();
    const previousPinnedIds = config.pinnedNoteIds;
    const nextIds = previousPinnedIds.filter((id) => id !== noteId);
    setConfig((prev) => ({ ...prev, pinnedNoteIds: nextIds }));
    try {
      const updated = await DesktopApi.updatePillConfig({ pinnedNoteIds: nextIds });
      setConfig(updated);
    } catch (err) {
      setConfig((prev) => ({ ...prev, pinnedNoteIds: previousPinnedIds }));
      console.error('Failed to unpin note from pill', err);
    }
  };

  const noteMap = new Map(notes.map((n) => [n.id, n]));
  const pinnedNotes = config.pinnedNoteIds
    .map((id) => noteMap.get(id))
    .filter((n): n is NoteDto => Boolean(n && !n.isArchived));

  const isLeft = config.side === 'left';

  return (
    <div
      data-testid="floating-pill-container"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`h-screen w-screen flex items-center ${
        isLeft ? 'justify-start' : 'justify-end'
      } bg-transparent select-none overflow-hidden`}
    >
      <div
        className={`flex flex-col items-center gap-1.5 py-2.5 px-1.5 backdrop-blur-xl bg-white/85 dark:bg-stone-900/90 border border-stone-200/80 dark:border-stone-700/80 shadow-xl transition-all duration-150 ${
          isLeft ? 'rounded-r-2xl border-l-0' : 'rounded-l-2xl border-r-0'
        } ${expanded ? 'w-14 opacity-100' : 'w-full opacity-90'}`}
      >
        {/* Permanent Home Button */}
        <button
          type="button"
          title="Home"
          aria-label="Home"
          onClick={() => void DesktopApi.focusHome().catch(() => {})}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-stone-700 dark:text-stone-200 hover:bg-stone-200/70 dark:hover:bg-stone-700/70 transition"
        >
          <Home className="w-4 h-4" />
        </button>

        {/* Permanent Settings Button */}
        <button
          type="button"
          title="Settings"
          aria-label="Settings"
          onClick={() => void DesktopApi.openSettings().catch(() => {})}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-stone-700 dark:text-stone-200 hover:bg-stone-200/70 dark:hover:bg-stone-700/70 transition"
        >
          <Settings className="w-4 h-4" />
        </button>

        {pinnedNotes.length > 0 && (
          <>
            <div className="w-6 h-px bg-stone-200 dark:bg-stone-700 my-0.5 shrink-0" />
            <div className="flex flex-col items-center gap-1.5 overflow-y-auto custom-scrollbar max-h-[calc(100vh-110px)] py-0.5">
              {pinnedNotes.map((note) => {
                const label = note.title?.trim() || 'Untitled Note';
                return (
                  <button
                    key={note.id}
                    type="button"
                    title={label}
                    aria-label={label}
                    onClick={() => void DesktopApi.openStickyNote(note.id).catch(() => {})}
                    onContextMenu={(e) => void handleUnpinNote(e, note.id)}
                    className="group relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl hover:bg-stone-200/70 dark:hover:bg-stone-700/70 transition hover:scale-105"
                  >
                    <StickyNoteIcon color={note.color} title={label} className="w-6 h-6" />
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
