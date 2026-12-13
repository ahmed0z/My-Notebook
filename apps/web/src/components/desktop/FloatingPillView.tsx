import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Home, Settings, X } from 'lucide-react';
import { NoteDto } from '@notebook/shared';
import { ApiClient } from '../../api/client';
import { DesktopApi, DesktopPillConfig, DEFAULT_PILL_CONFIG } from '../../api/desktop';
import { StickyNoteIcon } from './StickyNoteIcon';

function getDockScale(index: number, hoveredIndex: number | null): number {
  if (hoveredIndex === null) return 1;
  if (index === hoveredIndex) return 1.06;
  if (Math.abs(index - hoveredIndex) === 1) return 1.02;
  return 1;
}

function resolveNoteTint(color?: string | null): string {
  return color && color !== 'default' ? color : '#fef08a';
}

/**
 * macOS Dynamic Island + Edge-Drop floating drawer (`?desktopMode=pill`).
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
    setHoveredIndex(null);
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
  const hoveredNote = hoveredIndex !== null ? pinnedNotes[hoveredIndex] : undefined;
  const ambientTint = hoveredNote ? resolveNoteTint(hoveredNote.color) : '#60a5fa';

  return (
    <div
      data-testid="floating-pill-container"
      onMouseEnter={handleContainerMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`relative h-screen w-screen flex items-center ${
        isLeft ? 'justify-start pl-3' : 'justify-end pr-3'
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

      {/* Dynamic Island Liquid-Obsidian Drawer */}
      <div
        data-testid="floating-pill-panel"
        onMouseEnter={handleContainerMouseEnter}
        style={{ transformOrigin: isLeft ? 'left center' : 'right center' }}
        className={`relative z-20 flex flex-col w-[228px] p-2.5 rounded-[26px] bg-[#0b0d12]/[0.93] backdrop-blur-2xl border border-white/[0.13] ring-1 ring-black/50 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.18)] overflow-hidden transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none motion-reduce:transform-none ${
          expanded
            ? 'opacity-100 scale-100 translate-x-0 pointer-events-auto'
            : `opacity-0 scale-[0.86] pointer-events-none ${
                isLeft ? '-translate-x-2' : 'translate-x-2'
              }`
        }`}
      >
        {/* Dynamic ambient aura tinted by hovered note */}
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(140px circle at ${
              isLeft ? '25% 15%' : '75% 15%'
            }, ${ambientTint}24, transparent 72%)`,
          }}
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        />

        {/* Compact Dynamic Island Header: Label + 1-Row Home & Settings */}
        <div className="relative flex items-center justify-between gap-2 px-1 pb-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="h-2 w-2 rounded-full shrink-0 transition-colors duration-200"
              style={{
                backgroundColor: ambientTint,
                boxShadow: `0 0 10px ${ambientTint}aa`,
              }}
            />
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-300/90 truncate">
              Quick Notes
            </span>
            {pinnedNotes.length > 0 && (
              <span className="inline-flex items-center justify-center min-w-[18px] h-[16px] px-1 rounded-full bg-white/[0.09] text-[10px] font-semibold tabular-nums text-zinc-300">
                {pinnedNotes.length}
              </span>
            )}
          </div>

          <div className="flex items-center gap-0.5 rounded-full bg-white/[0.08] p-0.5 ring-1 ring-white/[0.08] shrink-0">
            <button
              type="button"
              title="Home"
              aria-label="Home"
              onClick={() => void DesktopApi.focusHome().catch(() => {})}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-zinc-300 hover:bg-white/[0.16] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 transition-all duration-150 hover:scale-105 active:scale-95"
            >
              <Home className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              title="Settings"
              aria-label="Settings"
              onClick={() => void DesktopApi.openSettings().catch(() => {})}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-zinc-300 hover:bg-white/[0.16] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 transition-all duration-150 hover:scale-105 active:scale-95"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="relative w-full h-px bg-gradient-to-r from-transparent via-white/[0.14] to-transparent mb-1.5 shrink-0" />

        {/* Pinned Notes List with Dock Cursor Magnification */}
        {pinnedNotes.length > 0 ? (
          <div
            className="relative flex flex-col gap-1 w-full max-h-[calc(100vh-96px)] overflow-y-auto overflow-x-hidden px-1 py-0.5"
            onMouseLeave={() => setHoveredIndex(null)}
          >
            {pinnedNotes.map((note, index) => {
              const label = note.title?.trim() || 'Untitled Note';
              const tint = resolveNoteTint(note.color);
              const scale = getDockScale(index, hoveredIndex);
              const isRowHovered = hoveredIndex === index;
              const nudgeX = isRowHovered ? (isLeft ? 2 : -2) : 0;

              return (
                <div
                  key={note.id}
                  onMouseEnter={() => setHoveredIndex(index)}
                  onMouseLeave={() =>
                    setHoveredIndex((prev) => (prev === index ? null : prev))
                  }
                  style={{
                    transform: `translateX(${nudgeX}px) scale(${scale})`,
                    transformOrigin: 'center center',
                  }}
                  className="group relative flex items-center w-[calc(100%-10px)] mx-auto rounded-2xl transition-transform duration-200 ease-[cubic-bezier(0.22,1.35,0.36,1)] motion-reduce:transition-none motion-reduce:transform-none will-change-transform"
                >
                  <button
                    type="button"
                    title={label}
                    aria-label={label}
                    onClick={() => void DesktopApi.openStickyNote(note.id).catch(() => {})}
                    onContextMenu={(e) => void handleUnpinNote(e, note.id)}
                    className={`flex items-center gap-2.5 w-full min-w-0 px-2 py-1.5 pr-7 rounded-2xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 transition-colors duration-150 ${
                      isRowHovered
                        ? 'bg-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                        : 'hover:bg-white/[0.08]'
                    }`}
                  >
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105"
                      style={{
                        backgroundColor: `${tint}22`,
                        border: `1px solid ${tint}40`,
                      }}
                    >
                      <StickyNoteIcon
                        color={note.color}
                        title={label}
                        className="w-[17px] h-[17px] drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
                      />
                    </span>
                    <span className="text-[12.5px] font-medium text-zinc-100 truncate">
                      {label}
                    </span>
                  </button>

                  {/* Reveal-on-hover unpin action */}
                  <button
                    type="button"
                    title={`Unpin ${label}`}
                    aria-label={`Unpin ${label}`}
                    onClick={(e) => void handleUnpinNote(e, note.id)}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded-full text-zinc-400 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-white/[0.16] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 transition-all duration-150"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="relative flex flex-col items-center justify-center gap-1.5 py-4 px-2 text-center">
            <StickyNoteIcon color="#fef08a" title="No pinned notes" className="w-6 h-6 opacity-60" />
            <p className="text-[11px] text-zinc-400 leading-snug">
              Pin notes from the <span className="text-zinc-200 font-medium">⋮</span> menu
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
