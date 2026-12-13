import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  motion,
  MotionConfig,
} from 'framer-motion';
import { Home, Settings, X } from 'lucide-react';
import { NoteDto } from '@notebook/shared';
import { ApiClient } from '../../api/client';
import { DesktopApi, DesktopPillConfig, DEFAULT_PILL_CONFIG } from '../../api/desktop';
import { formatRelativeTime } from '../NoteCard';
import { StickyNoteIcon } from './StickyNoteIcon';

function getDiscreteDockScale(index: number, hoveredIndex: number | null): number {
  if (hoveredIndex === null) return 1;
  if (index === hoveredIndex) return 1.06;
  if (Math.abs(index - hoveredIndex) === 1) return 1.02;
  return 1;
}

function resolveNoteTint(color?: string | null): string {
  return color && color !== 'default' ? color : '#fef08a';
}

interface EdgeFlareProps {
  side: 'left' | 'right';
  position: 'top' | 'bottom';
}

/**
 * Concave SVG fillet connecting the flush DropEdge shelf seamlessly to the screen bezel.
 */
const EdgeFlare: React.FC<EdgeFlareProps> = ({ side, position }) => {
  const isLeft = side === 'left';
  const isTop = position === 'top';
  const d = isTop
    ? isLeft
      ? 'M0 0 L0 18 Q0 0 18 0 Z'
      : 'M18 0 L18 18 Q18 0 0 0 Z'
    : isLeft
      ? 'M0 18 L0 0 Q0 18 18 18 Z'
      : 'M18 18 L18 0 Q18 18 0 18 Z';

  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 18 18"
      className={`pointer-events-none absolute ${
        isTop ? '-bottom-[18px]' : '-top-[18px]'
      } ${isLeft ? 'left-0' : 'right-0'}`}
    >
      <path d={d} fill="rgba(10, 12, 18, 0.94)" />
    </svg>
  );
};

interface DockNoteRowProps {
  note: NoteDto;
  index: number;
  isLeft: boolean;
  hoveredIndex: number | null;
  onHoverChange: (index: number | null) => void;
  onOpen: (noteId: string) => void;
  onUnpin: (e: React.MouseEvent, noteId: string) => void;
}

const DockNoteRow: React.FC<DockNoteRowProps> = ({
  note,
  index,
  isLeft,
  hoveredIndex,
  onHoverChange,
  onOpen,
  onUnpin,
}) => {
  const label = note.title?.trim() || 'Untitled Note';
  const tint = resolveNoteTint(note.color);
  const isRowHovered = hoveredIndex === index;
  const discreteScale = getDiscreteDockScale(index, hoveredIndex);
  const nudgeX = isRowHovered ? (isLeft ? 3 : -3) : 0;
  const relativeUpdated = formatRelativeTime(note.updatedAt) || 'Pinned';

  return (
    <motion.div
      data-testid={`dock-note-row-${note.id}`}
      data-scale={discreteScale}
      onMouseEnter={() => onHoverChange(index)}
      onMouseLeave={() => onHoverChange(null)}
      animate={{
        scale: discreteScale,
        x: nudgeX,
      }}
      style={{
        transformOrigin: isLeft ? 'left center' : 'right center',
      }}
      transition={{
        type: 'spring',
        stiffness: 460,
        damping: 26,
        mass: 0.65,
      }}
      className="group relative flex items-center w-[calc(100%-8px)] mx-auto rounded-2xl will-change-transform"
    >
      {/* Shared-element spring highlight pill gliding between hovered notes */}
      {isRowHovered && (
        <motion.div
          layoutId="dropedge-active-pill"
          data-testid="dropedge-active-pill"
          aria-hidden="true"
          transition={{ type: 'spring', stiffness: 520, damping: 34 }}
          className="pointer-events-none absolute inset-0 rounded-2xl bg-white/[0.11] ring-1 ring-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]"
        />
      )}

      <button
        type="button"
        title={label}
        aria-label={label}
        onClick={() => onOpen(note.id)}
        onContextMenu={(e) => onUnpin(e, note.id)}
        className="relative z-10 flex items-center gap-2.5 w-full min-w-0 px-2.5 py-2 pr-8 rounded-2xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
      >
        {/* Subtle color spine */}
        <span
          aria-hidden="true"
          className="w-[3px] h-6 rounded-full shrink-0 transition-opacity duration-150 opacity-75 group-hover:opacity-100"
          style={{ backgroundColor: tint }}
        />

        {/* Folded-corner sticky note icon in color-tinted squircle */}
        <span
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105"
          style={{
            backgroundColor: `${tint}22`,
            border: `1px solid ${tint}45`,
          }}
        >
          <StickyNoteIcon
            color={note.color}
            title={label}
            className="w-[17px] h-[17px] drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
          />
        </span>

        {/* Compact 2-line DropEdge card text */}
        <span className="flex flex-col min-w-0 flex-1">
          <span className="text-[12.5px] font-medium leading-tight text-zinc-100 truncate">
            {label}
          </span>
          <span className="text-[10px] leading-tight text-zinc-400/90 truncate mt-0.5">
            {relativeUpdated}
          </span>
        </span>
      </button>

      {/* Reveal-on-hover unpin action */}
      <button
        type="button"
        title={`Unpin ${label}`}
        aria-label={`Unpin ${label}`}
        onClick={(e) => onUnpin(e, note.id)}
        className="absolute right-2 top-1/2 -translate-y-1/2 z-20 flex h-5 w-5 items-center justify-center rounded-full text-zinc-400 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-white/[0.18] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 transition-all duration-150"
      >
        <X className="w-3 h-3" />
      </button>
    </motion.div>
  );
};

/**
 * DropEdge-inspired macOS Dynamic Island edge-hover shelf (`?desktopMode=pill`).
 * Powered by Framer Motion spring physics, shared-layout hover pills, and continuous cursor magnification.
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
  const ambientTint = hoveredNote ? resolveNoteTint(hoveredNote.color) : '#38bdf8';

  return (
    <MotionConfig reducedMotion="user">
      <div
        data-testid="floating-pill-container"
        onMouseEnter={handleContainerMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={`relative h-screen w-screen flex items-center ${
          isLeft ? 'justify-start' : 'justify-end'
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

        {/* DropEdge-style Flush Obsidian Notch Shelf */}
        <motion.aside
          data-testid="floating-pill-panel"
          onMouseEnter={handleContainerMouseEnter}
          initial={false}
          animate={
            expanded
              ? {
                  opacity: 1,
                  x: 0,
                  scale: 1,
                  transition: { type: 'spring', stiffness: 460, damping: 32, mass: 0.75 },
                }
              : {
                  opacity: 0,
                  x: isLeft ? -44 : 44,
                  scale: 0.94,
                  transition: { duration: 0.16, ease: [0.4, 0, 1, 1] },
                }
          }
          style={{ transformOrigin: isLeft ? 'left center' : 'right center' }}
          className={`relative z-20 flex flex-col w-[236px] p-3 bg-[#0a0c12]/[0.94] backdrop-blur-2xl border border-white/[0.13] shadow-[0_24px_64px_-12px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.16)] ${
            isLeft ? 'rounded-r-[24px] border-l-0' : 'rounded-l-[24px] border-r-0'
          } ${expanded ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        >
          {/* Concave screen-bezel flares */}
          <EdgeFlare side={config.side} position="top" />
          <EdgeFlare side={config.side} position="bottom" />

          {/* Live ambient glow tinted by hovered note */}
          <div
            aria-hidden="true"
            style={{
              background: `radial-gradient(150px circle at ${
                isLeft ? '20% 18%' : '80% 18%'
              }, ${ambientTint}24, transparent 74%)`,
            }}
            className="pointer-events-none absolute inset-0 rounded-[inherit] transition-all duration-300"
          />

          {/* Compact Header Row: Shelf Title + 1-Row Home & Settings */}
          <div className="relative flex items-center justify-between gap-2 pb-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="h-2 w-2 rounded-full shrink-0 transition-colors duration-200"
                style={{
                  backgroundColor: ambientTint,
                  boxShadow: `0 0 10px ${ambientTint}aa`,
                }}
              />
              <span className="text-[11px] font-semibold uppercase tracking-[0.09em] text-zinc-200 truncate">
                Edge Shelf
              </span>
              {pinnedNotes.length > 0 && (
                <span className="inline-flex items-center justify-center min-w-[18px] h-[16px] px-1.5 rounded-full bg-white/[0.09] text-[10px] font-semibold tabular-nums text-zinc-300">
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

          <div className="relative w-full h-px bg-gradient-to-r from-transparent via-white/[0.14] to-transparent mb-2 shrink-0" />

          {/* Pinned Notes Shelf with Continuous Dock Magnification */}
          {pinnedNotes.length > 0 ? (
            <div
              className="relative flex flex-col gap-1 w-full max-h-[calc(100vh-120px)] overflow-y-auto overflow-x-hidden py-0.5"
              onMouseLeave={() => {
                setHoveredIndex(null);
              }}
            >
              {pinnedNotes.map((note, index) => (
                <DockNoteRow
                  key={note.id}
                  note={note}
                  index={index}
                  isLeft={isLeft}
                  hoveredIndex={hoveredIndex}
                  onHoverChange={(idx) => setHoveredIndex(idx)}
                  onOpen={(id) => void DesktopApi.openStickyNote(id).catch(() => {})}
                  onUnpin={(e, id) => void handleUnpinNote(e, id)}
                />
              ))}
            </div>
          ) : (
            <div className="relative flex flex-col items-center justify-center gap-2 py-5 px-2 text-center">
              <StickyNoteIcon color="#fef08a" title="No pinned notes" className="w-7 h-7 opacity-65" />
              <p className="text-[11px] text-zinc-400 leading-snug">
                Pin notes from the <span className="text-zinc-200 font-medium">⋮</span> menu
              </p>
            </div>
          )}

          {/* Subtle Footer Micro-Hint */}
          {pinnedNotes.length > 0 && (
            <div className="relative mt-2 pt-1.5 border-t border-white/[0.08] text-center">
              <span className="text-[10px] text-zinc-500 tracking-wide">
                Click to open · Right-click to unpin
              </span>
            </div>
          )}
        </motion.aside>
      </div>
    </MotionConfig>
  );
};
