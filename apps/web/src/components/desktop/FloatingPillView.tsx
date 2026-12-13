import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Home, Settings } from 'lucide-react';
import { NoteDto } from '@notebook/shared';
import { ApiClient } from '../../api/client';
import { DesktopApi, DesktopPillConfig, DEFAULT_PILL_CONFIG } from '../../api/desktop';
import { StickyNoteIcon } from './StickyNoteIcon';

/**
 * macOS Dynamic Island-inspired edge-hover floating dock (`?desktopMode=pill`).
 * Collapsed trigger is visually invisible (1/255 alpha for Windows hit-testing).
 * On hover, morphs smoothly into an obsidian Dynamic Island capsule with inline floating labels.
 */
export const FloatingPillView: React.FC = () => {
  const [config, setConfig] = useState<DesktopPillConfig>(DEFAULT_PILL_CONFIG);
  const [notes, setNotes] = useState<NoteDto[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [hoveredNoteId, setHoveredNoteId] = useState<string | null>(null);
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
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlBg = html.style.background;
    const prevBodyBgColor = body.style.backgroundColor;
    const prevBodyBgImage = body.style.backgroundImage;

    html.classList.add('pill-mode');
    html.style.background = 'transparent';
    body.style.backgroundColor = 'transparent';
    body.style.backgroundImage = 'none';

    return () => {
      html.classList.remove('pill-mode');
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
    setHoveredNoteId(null);
    setExpanded(false);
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
        isLeft ? 'justify-start pl-2.5' : 'justify-end pr-2.5'
      } select-none overflow-hidden`}
    >
      {/* Dynamic Island Obsidian Capsule */}
      <div
        data-testid="floating-pill-panel"
        style={{
          transformOrigin: isLeft ? 'left center' : 'right center',
          transitionTimingFunction: 'cubic-bezier(0.32, 0.72, 0, 1)',
        }}
        className={`relative flex flex-col items-center gap-1.5 py-2 px-1.5 rounded-[28px] bg-[#0a0b0f]/[0.94] backdrop-blur-2xl border border-white/[0.14] ring-1 ring-black/40 shadow-[0_22px_54px_-10px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.16)] transition-[opacity,transform] duration-200 ${
          expanded
            ? 'w-[70px] opacity-100 scale-100 pointer-events-auto'
            : 'w-[70px] opacity-0 scale-[0.78] pointer-events-none'
        }`}
      >
        {/* Top Utility Row: Home & Settings in one compact Dynamic Island pill */}
        <div className="flex items-center justify-center gap-0.5 rounded-full bg-white/[0.08] p-0.5 ring-1 ring-white/[0.06]">
          <button
            type="button"
            title="Home"
            aria-label="Home"
            onClick={() => void DesktopApi.focusHome().catch(() => {})}
            className="flex h-[25px] w-[25px] shrink-0 items-center justify-center rounded-full text-zinc-300 hover:bg-white/[0.16] hover:text-white transition-all duration-150 hover:scale-105 active:scale-95"
          >
            <Home className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            title="Settings"
            aria-label="Settings"
            onClick={() => void DesktopApi.openSettings().catch(() => {})}
            className="flex h-[25px] w-[25px] shrink-0 items-center justify-center rounded-full text-zinc-300 hover:bg-white/[0.16] hover:text-white transition-all duration-150 hover:scale-105 active:scale-95"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        </div>

        {pinnedNotes.length > 0 && (
          <>
            <div className="w-8 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent my-0.5 shrink-0" />
            <div className="flex flex-col items-center gap-1 overflow-visible max-h-[calc(100vh-84px)] py-0.5 w-full">
              {pinnedNotes.map((note) => {
                const label = note.title?.trim() || 'Untitled Note';
                const isHovered = hoveredNoteId === note.id;
                return (
                  <div
                    key={note.id}
                    className="relative flex items-center justify-center w-full"
                    onMouseEnter={() => setHoveredNoteId(note.id)}
                    onMouseLeave={() => setHoveredNoteId((prev) => (prev === note.id ? null : prev))}
                  >
                    <button
                      type="button"
                      title={label}
                      aria-label={label}
                      onClick={() => void DesktopApi.openStickyNote(note.id).catch(() => {})}
                      onContextMenu={(e) => void handleUnpinNote(e, note.id)}
                      className="group relative flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl hover:bg-white/[0.12] transition-all duration-150 hover:scale-110 active:scale-95"
                    >
                      <StickyNoteIcon
                        color={note.color}
                        title={label}
                        className="w-[22px] h-[22px] drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)] transition-transform duration-150 group-hover:-rotate-3"
                      />
                    </button>

                    {/* Dynamic Island Floating Label Pill */}
                    <div
                      aria-hidden="true"
                      style={{ transitionTimingFunction: 'cubic-bezier(0.32, 0.72, 0, 1)' }}
                      className={`pointer-events-none absolute top-1/2 -translate-y-1/2 z-20 max-w-[132px] truncate whitespace-nowrap rounded-full bg-[#0a0b0f]/[0.95] border border-white/[0.14] px-2.5 py-1 text-[11px] font-medium text-white shadow-[0_8px_24px_rgba(0,0,0,0.55)] transition-all duration-150 ${
                        isLeft ? 'left-[calc(100%+8px)]' : 'right-[calc(100%+8px)]'
                      } ${
                        isHovered && expanded
                          ? 'opacity-100 translate-x-0 scale-100'
                          : `opacity-0 scale-95 ${isLeft ? '-translate-x-1.5' : 'translate-x-1.5'}`
                      }`}
                    >
                      {label}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
