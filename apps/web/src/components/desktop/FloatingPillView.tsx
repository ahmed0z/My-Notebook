import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Home, Settings } from 'lucide-react';
import { NoteDto } from '@notebook/shared';
import { ApiClient } from '../../api/client';
import { DesktopApi, DesktopPillConfig, DEFAULT_PILL_CONFIG } from '../../api/desktop';
import { StickyNoteIcon } from './StickyNoteIcon';

function getDockScale(index: number, hoveredIndex: number | null): number {
  if (hoveredIndex === null) return 1;
  if (index === hoveredIndex) return 1.07;
  if (Math.abs(index - hoveredIndex) === 1) return 1.02;
  return 1;
}

/**
 * macOS Dynamic Island-inspired edge-hover floating dock (`?desktopMode=pill`).
 * Drives expansion from native `pill-state` SSE events on Windows, with an
 * invisible edge-trigger strip fallback for non-win32 platforms and unit tests.
 */
export const FloatingPillView: React.FC = () => {
  const [config, setConfig] = useState<DesktopPillConfig>(DEFAULT_PILL_CONFIG);
  const [notes, setNotes] = useState<NoteDto[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const hoverTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const expandFrameRef = useRef<number | null>(null);
  const nativeDrivenRef = useRef(false);
  const hoverGenerationRef = useRef(0);

  const clearTimers = useCallback(() => {
    hoverGenerationRef.current += 1;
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
  }, []);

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
        const [status, loadedConfig, loadedNotes] = await Promise.all([
          DesktopApi.getStatus(),
          DesktopApi.getPillConfig(),
          ApiClient.getNotes(),
        ]);
        if (!active) return;
        if (status.nativeHover) {
          nativeDrivenRef.current = true;
        }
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
      } else if (event.type === 'pill-state') {
        nativeDrivenRef.current = true;
        clearTimers();
        setExpanded(event.expanded);
        if (event.expanded) {
          void refreshNotes();
        } else {
          setHoveredIndex(null);
        }
      }
    });

    return () => {
      active = false;
      clearTimers();
      unsubscribe();
    };
  }, [clearTimers, refreshNotes]);

  const cancelPendingClose = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const handleContainerMouseEnter = () => {
    if (nativeDrivenRef.current) {
      return;
    }
    cancelPendingClose();
  };

  const handleTriggerMouseEnter = () => {
    if (nativeDrivenRef.current) {
      return;
    }
    cancelPendingClose();
    if (expanded || hoverTimerRef.current !== null) {
      return;
    }
    const generation = hoverGenerationRef.current;
    const delay = Math.max(0, config.hoverSensitivityMs);
    hoverTimerRef.current = window.setTimeout(() => {
      hoverTimerRef.current = null;
      void DesktopApi.openPill()
        .then(() => {
          if (hoverGenerationRef.current !== generation) {
            return;
          }
          expandFrameRef.current = window.requestAnimationFrame(() => {
            expandFrameRef.current = null;
            if (hoverGenerationRef.current !== generation) {
              return;
            }
            setExpanded(true);
          });
        })
        .catch(() => {});
      void refreshNotes();
    }, delay);
  };

  const handleMouseLeave = () => {
    if (nativeDrivenRef.current) {
      return;
    }
    clearTimers();
    setHoveredIndex(null);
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
      onMouseEnter={handleContainerMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`relative h-screen w-screen flex items-center ${
        isLeft ? 'justify-start pl-2.5' : 'justify-end pr-2.5'
      } select-none overflow-hidden ${expanded ? 'pointer-events-auto' : 'pointer-events-none'}`}
    >
      {/* Invisible edge-trigger strip fallback for non-win32 / unit tests */}
      <div
        data-testid="floating-pill-trigger"
        onMouseEnter={handleTriggerMouseEnter}
        style={{
          width: `${config.triggerWidthPx}px`,
          height: `${config.triggerHeightPx}px`,
          backgroundColor: 'rgba(0, 0, 0, 0.01)',
        }}
        className={`absolute top-1/2 -translate-y-1/2 z-10 pointer-events-auto ${
          isLeft ? 'left-0' : 'right-0'
        }`}
      />

      {/* Dynamic Island Obsidian Capsule */}
      <div
        data-testid="floating-pill-panel"
        onMouseEnter={handleContainerMouseEnter}
        style={{ transformOrigin: isLeft ? 'left center' : 'right center' }}
        className={`relative z-20 flex flex-col items-center gap-1.5 w-[204px] py-2.5 px-2 rounded-[26px] bg-[#0a0b0f]/[0.94] backdrop-blur-2xl border border-white/[0.14] ring-1 ring-black/40 shadow-[0_22px_54px_-10px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.16)] transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          expanded
            ? 'opacity-100 scale-100 pointer-events-auto'
            : 'opacity-0 scale-[0.86] pointer-events-none'
        }`}
      >
        {/* Top Utility Row: Home & Settings in one compact capsule */}
        <div className="flex items-center justify-center gap-0.5 rounded-full bg-white/[0.08] p-0.5 ring-1 ring-white/[0.06]">
          <button
            type="button"
            title="Home"
            aria-label="Home"
            onClick={() => void DesktopApi.focusHome().catch(() => {})}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-zinc-300 hover:bg-white/[0.16] hover:text-white transition-all duration-150 hover:scale-105 active:scale-95"
          >
            <Home className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            title="Settings"
            aria-label="Settings"
            onClick={() => void DesktopApi.openSettings().catch(() => {})}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-zinc-300 hover:bg-white/[0.16] hover:text-white transition-all duration-150 hover:scale-105 active:scale-95"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        </div>

        {pinnedNotes.length > 0 && (
          <>
            <div className="w-full h-px bg-gradient-to-r from-transparent via-white/15 to-transparent my-0.5 shrink-0" />
            <div
              className="flex flex-col gap-0.5 w-full max-h-[calc(100vh-84px)] overflow-y-auto overflow-x-hidden px-1 py-0.5"
              onMouseLeave={() => setHoveredIndex(null)}
            >
              {pinnedNotes.map((note, index) => {
                const label = note.title?.trim() || 'Untitled Note';
                const scale = getDockScale(index, hoveredIndex);
                return (
                  <button
                    key={note.id}
                    type="button"
                    title={label}
                    aria-label={label}
                    onMouseEnter={() => setHoveredIndex(index)}
                    onMouseLeave={() =>
                      setHoveredIndex((prev) => (prev === index ? null : prev))
                    }
                    onClick={() => void DesktopApi.openStickyNote(note.id).catch(() => {})}
                    onContextMenu={(e) => void handleUnpinNote(e, note.id)}
                    style={{
                      transform: `scale(${scale})`,
                      transformOrigin: 'center center',
                    }}
                    className="group flex items-center gap-2 w-[calc(100%-10px)] mx-auto px-2 py-1.5 rounded-xl text-left hover:bg-white/[0.11] active:scale-95 transition-transform duration-150 ease-[cubic-bezier(0.32,0.72,0,1)] will-change-transform"
                  >
                    <StickyNoteIcon
                      color={note.color}
                      title={label}
                      className="w-[18px] h-[18px] shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
                    />
                    <span className="text-[12px] font-medium text-zinc-100 truncate">
                      {label}
                    </span>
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
