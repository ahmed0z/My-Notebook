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
        isLeft ? 'justify-start pl-1' : 'justify-end pr-1'
      } bg-transparent select-none overflow-hidden`}
    >
      <div
        data-testid="floating-pill-panel"
        className={`flex flex-col items-center gap-1.5 py-2 px-1.5 rounded-[22px] backdrop-blur-2xl bg-gradient-to-b from-white/85 via-white/75 to-white/65 dark:from-zinc-900/85 dark:via-zinc-900/75 dark:to-zinc-950/70 border border-white/60 dark:border-white/15 ring-1 ring-black/5 dark:ring-white/10 shadow-[0_16px_40px_-8px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.6)] dark:shadow-[0_16px_40px_-8px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.12)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          expanded
            ? 'w-[74px] opacity-100 scale-100 translate-x-0 pointer-events-auto'
            : `w-[74px] opacity-0 scale-90 pointer-events-none ${
                isLeft ? '-translate-x-3' : 'translate-x-3'
              }`
        }`}
      >
        {/* Compact single-row Home & Settings */}
        <div className="flex items-center justify-center gap-1 w-full">
          <button
            type="button"
            title="Home"
            aria-label="Home"
            onClick={() => void DesktopApi.focusHome().catch(() => {})}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-stone-700 dark:text-stone-200 hover:bg-black/8 dark:hover:bg-white/12 hover:text-stone-950 dark:hover:text-white transition-all duration-200 hover:scale-110 active:scale-95"
          >
            <Home className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            title="Settings"
            aria-label="Settings"
            onClick={() => void DesktopApi.openSettings().catch(() => {})}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-stone-700 dark:text-stone-200 hover:bg-black/8 dark:hover:bg-white/12 hover:text-stone-950 dark:hover:text-white transition-all duration-200 hover:scale-110 active:scale-95"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        </div>

        {pinnedNotes.length > 0 && (
          <>
            <div className="w-10 h-px bg-gradient-to-r from-transparent via-stone-300/80 dark:via-white/15 to-transparent my-0.5 shrink-0" />
            <div className="flex flex-col items-center gap-1.5 overflow-y-auto custom-scrollbar max-h-[calc(100vh-84px)] py-0.5 w-full">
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
                    className="group relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl hover:bg-black/6 dark:hover:bg-white/10 transition-all duration-200 hover:scale-110 active:scale-95"
                  >
                    <StickyNoteIcon
                      color={note.color}
                      title={label}
                      className="w-6 h-6 drop-shadow-sm transition-transform duration-200 group-hover:-rotate-3"
                    />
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
