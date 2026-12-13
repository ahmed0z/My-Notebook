import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Home, Settings } from 'lucide-react';
import { NoteDto } from '@notebook/shared';
import { ApiClient } from '../../api/client';
import { DesktopApi, DesktopPillConfig, DEFAULT_PILL_CONFIG } from '../../api/desktop';
import { StickyNoteIcon } from './StickyNoteIcon';

/**
 * Screen-edge hover-activated floating pill window (`?desktopMode=pill`).
 * Keeps html/body transparent so the collapsed trigger zone is visually invisible
 * (using 1/255 alpha hit-testing on Windows WebView2) and animates smoothly on expand/collapse.
 */
export const FloatingPillView: React.FC = () => {
  const [config, setConfig] = useState<DesktopPillConfig>(DEFAULT_PILL_CONFIG);
  const [notes, setNotes] = useState<NoteDto[]>([]);
  const [expanded, setExpanded] = useState(false);
  const hoverTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const expandFrameRef = useRef<number | null>(null);

  const clearTimers = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (expandFrameRef.current !== null) {
      window.cancelAnimationFrame(expandFrameRef.current);
      expandFrameRef.current = null;
    }
  };

  useEffect(() => {
    // Ensure html/body are completely transparent in the pill BrowserWindow
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlBg = html.style.background;
    const prevBodyBgColor = body.style.backgroundColor;
    const prevBodyBgImage = body.style.backgroundImage;

    html.style.background = 'transparent';
    body.style.backgroundColor = 'transparent';
    body.style.backgroundImage = 'none';

    return () => {
      html.style.background = prevHtmlBg;
      body.style.backgroundColor = prevBodyBgColor;
      body.style.backgroundImage = prevBodyBgImage;
    };
  }, []);

  const refreshNotes = useCallback(async () => {
    try {
      const loadedNotes = await ApiClient.getNotes();
      setNotes(loadedNotes);
    } catch (err) {
      console.error('Failed to refresh pill notes', err);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const loadData = async () => {
      try {
        const [loadedConfig, loadedNotes] = await Promise.all([
          DesktopApi.getPillConfig(),
          ApiClient.getNotes(),
        ]);
        if (!active) return;
        setConfig(loadedConfig);
        setNotes(loadedNotes);
      } catch (err) {
        console.error('Failed to load floating pill data', err);
      }
    };
    void loadData();

    const unsubscribe = DesktopApi.subscribeDesktopEvents((event) => {
      if (event.type === 'pill-config-updated') {
        setConfig(event.config);
        void refreshNotes();
      }
    });

    return () => {
      active = false;
      clearTimers();
      unsubscribe();
    };
  }, [refreshNotes]);

  const handleMouseEnter = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (expanded || hoverTimerRef.current !== null) {
      return;
    }
    const delay = Math.max(0, config.hoverSensitivityMs);
    hoverTimerRef.current = window.setTimeout(() => {
      hoverTimerRef.current = null;
      void DesktopApi.openPill()
        .then(() => {
          expandFrameRef.current = window.requestAnimationFrame(() => {
            expandFrameRef.current = null;
            setExpanded(true);
          });
        })
        .catch(() => {});
      void refreshNotes();
    }, delay);
  };

  const handleMouseLeave = () => {
    clearTimers();
    setExpanded(false);
    // Wait for the CSS fade/scale-out transition before shrinking the OS window
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      void DesktopApi.closePill().catch(() => {});
    }, 200);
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
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.01)' }}
      className={`h-screen w-screen flex items-center ${
        isLeft ? 'justify-start pl-2' : 'justify-end pr-2'
      } select-none overflow-hidden`}
    >
      <div
        data-testid="floating-pill-panel"
        style={{
          transformOrigin: isLeft ? 'left center' : 'right center',
          backdropFilter: 'blur(28px) saturate(1.9)',
          WebkitBackdropFilter: 'blur(28px) saturate(1.9)',
        }}
        className={`flex flex-col items-center gap-1.5 py-2 px-1.5 rounded-[26px] bg-white/80 dark:bg-[#181a20]/84 border border-white/65 dark:border-white/15 ring-1 ring-black/[0.06] dark:ring-white/[0.08] shadow-[0_18px_44px_-10px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-[0_18px_44px_-10px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.14)] transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          expanded
            ? 'w-[74px] opacity-100 scale-100 pointer-events-auto'
            : 'w-[74px] opacity-0 scale-90 pointer-events-none'
        }`}
      >
        {/* Compact single-row Home & Settings capsule */}
        <div className="flex items-center justify-center gap-0.5 rounded-full bg-black/[0.045] dark:bg-white/[0.07] p-0.5">
          <button
            type="button"
            title="Home"
            aria-label="Home"
            onClick={() => void DesktopApi.focusHome().catch(() => {})}
            className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full text-stone-700 dark:text-stone-200 hover:bg-white/90 dark:hover:bg-white/15 hover:text-stone-950 dark:hover:text-white hover:shadow-sm transition-all duration-150 hover:scale-105 active:scale-95"
          >
            <Home className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            title="Settings"
            aria-label="Settings"
            onClick={() => void DesktopApi.openSettings().catch(() => {})}
            className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full text-stone-700 dark:text-stone-200 hover:bg-white/90 dark:hover:bg-white/15 hover:text-stone-950 dark:hover:text-white hover:shadow-sm transition-all duration-150 hover:scale-105 active:scale-95"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        </div>

        {pinnedNotes.length > 0 && (
          <>
            <div className="w-9 h-px bg-gradient-to-r from-transparent via-stone-400/40 dark:via-white/15 to-transparent my-0.5 shrink-0" />
            <div className="flex flex-col items-center gap-1 overflow-y-auto custom-scrollbar max-h-[calc(100vh-84px)] py-0.5 w-full">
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
                    className="group relative flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl hover:bg-black/[0.06] dark:hover:bg-white/[0.1] transition-all duration-150 hover:scale-110 active:scale-95"
                  >
                    <StickyNoteIcon
                      color={note.color}
                      title={label}
                      className="w-6 h-6 drop-shadow-sm transition-transform duration-150 group-hover:-rotate-3"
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
