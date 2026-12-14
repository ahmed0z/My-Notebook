import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, MotionConfig } from 'framer-motion';
import { CalendarCheck, CheckCircle2, Circle, Pin, Settings, X } from 'lucide-react';
import { DueTaskItemDto, NoteDto, getTodayIsoDate } from '@notebook/shared';
import { ApiClient } from '../../api/client';
import { DesktopApi, DesktopPillConfig, DEFAULT_PILL_CONFIG } from '../../api/desktop';
import { formatRelativeTime } from '../NoteCard';
import { StickyNoteIcon } from './StickyNoteIcon';

type IslandTab = 'pinned' | 'due';

function getDiscreteDockScale(index: number, hoveredIndex: number | null): number {
  if (hoveredIndex === null) return 1;
  if (index === hoveredIndex) return 1.06;
  if (Math.abs(index - hoveredIndex) === 1) return 1.02;
  return 1;
}

function resolveNoteTint(color?: string | null): string {
  return color && color !== 'default' ? color : '#fef08a';
}

function formatClockTime(date: Date): string {
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function formatClockDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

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
      className="group relative flex items-center w-[calc(100%-8px)] mx-auto rounded-2xl bg-white/[0.06] border border-white/[0.08] will-change-transform"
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
        className="relative z-10 flex items-center gap-2.5 w-full min-w-0 px-3 py-2 pr-8 rounded-2xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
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

        {/* Compact 2-line card text */}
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

interface DueTaskRowProps {
  task: DueTaskItemDto;
  onOpen: (noteId: string) => void;
}

const DueTaskRow: React.FC<DueTaskRowProps> = ({ task, onOpen }) => {
  const taskText = task.cells.find(Boolean) || 'Untitled task';
  const noteTitle = task.noteTitle?.trim() || 'Untitled Note';

  return (
    <button
      type="button"
      title={`${taskText} — ${noteTitle}`}
      aria-label={`${taskText} (${noteTitle})`}
      onClick={() => onOpen(task.noteId)}
      className="group relative flex items-center gap-2.5 w-[calc(100%-8px)] mx-auto px-3 py-2 rounded-2xl bg-white/[0.06] border border-white/[0.08] text-left hover:bg-white/[0.1] hover:border-white/[0.14] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 transition-colors duration-150"
    >
      <span className="shrink-0 flex items-center justify-center">
        {task.checked ? (
          <CheckCircle2
            aria-label="Completed"
            className="w-4 h-4 text-emerald-400"
          />
        ) : (
          <Circle
            aria-label="Open"
            className="w-4 h-4 text-sky-400/90 group-hover:text-sky-300"
          />
        )}
      </span>

      <span className="flex flex-col min-w-0 flex-1">
        <span
          className={`text-[12.5px] font-medium leading-tight truncate ${
            task.checked ? 'line-through text-zinc-400' : 'text-zinc-100'
          }`}
        >
          {taskText}
        </span>
        <span className="text-[10px] leading-tight text-zinc-400/90 truncate mt-0.5">
          {noteTitle}
        </span>
      </span>
    </button>
  );
};

/**
 * Nova Island side-edge shelf (`?desktopMode=pill`).
 * Uses a 4-layer glass stack (.clip/.tint/.glow/.sheen), blur-to-sharp spring morph,
 * 3-zone top bar, dock-zoom pinned notes, and Due Today task cards.
 */
export const FloatingPillView: React.FC = () => {
  const [config, setConfig] = useState<DesktopPillConfig>(DEFAULT_PILL_CONFIG);
  const [notes, setNotes] = useState<NoteDto[]>([]);
  const [dueTasks, setDueTasks] = useState<DueTaskItemDto[]>([]);
  const [activeTab, setActiveTab] = useState<IslandTab>('pinned');
  const [expanded, setExpanded] = useState(false);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [now, setNow] = useState<Date>(() => new Date());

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

  useEffect(() => {
    setNow(new Date());
    const interval = window.setInterval(() => {
      setNow(new Date());
    }, 30_000);
    return () => window.clearInterval(interval);
  }, []);

  const refreshNotesAndTasks = useCallback(async () => {
    try {
      const [loadedNotes, loadedTasks] = await Promise.all([
        ApiClient.getNotes(),
        ApiClient.getDueTasks(getTodayIsoDate()).catch(() => [] as DueTaskItemDto[]),
      ]);
      setNotes(loadedNotes);
      setDueTasks(loadedTasks);
    } catch (err) {
      console.error('Failed to refresh pill notes', err);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const loadData = async () => {
      try {
        const [status, loadedConfig, loadedNotes, loadedTasks] = await Promise.all([
          DesktopApi.getStatus(),
          DesktopApi.getPillConfig(),
          ApiClient.getNotes(),
          ApiClient.getDueTasks(getTodayIsoDate()).catch(() => [] as DueTaskItemDto[]),
        ]);
        if (!active) return;
        if (status.nativeHover) {
          nativeDrivenRef.current = true;
        }
        setConfig(loadedConfig);
        setNotes(loadedNotes);
        setDueTasks(loadedTasks);
      } catch (err) {
        console.error('Failed to load floating pill data', err);
      }
    };
    void loadData();

    const unsubscribe = DesktopApi.subscribeDesktopEvents((event) => {
      if (event.type === 'pill-config-updated') {
        setConfig(event.config);
        void refreshNotesAndTasks();
      } else if (event.type === 'pill-state') {
        nativeDrivenRef.current = true;
        clearTimers();
        setExpanded(event.expanded);
        if (event.expanded) {
          void refreshNotesAndTasks();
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
  }, [clearTimers, refreshNotesAndTasks]);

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
      void refreshNotesAndTasks();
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

  const pinnedNotes = useMemo(() => {
    const noteMap = new Map(notes.map((n) => [n.id, n]));
    return config.pinnedNoteIds
      .map((id) => noteMap.get(id))
      .filter((n): n is NoteDto => Boolean(n && !n.isArchived));
  }, [notes, config.pinnedNoteIds]);

  useEffect(() => {
    if (!expanded) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setExpanded(false);
        setHoveredIndex(null);
        void DesktopApi.closePill().catch(() => {});
        return;
      }
      if (e.key === '1') {
        setActiveTab('pinned');
        setHoveredIndex(null);
        return;
      }
      if (e.key === '2') {
        setActiveTab('due');
        setHoveredIndex(null);
        return;
      }
      if (activeTab === 'pinned' && pinnedNotes.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setHoveredIndex((prev) =>
            prev === null ? 0 : (prev + 1) % pinnedNotes.length,
          );
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setHoveredIndex((prev) =>
            prev === null ? pinnedNotes.length - 1 : (prev - 1 + pinnedNotes.length) % pinnedNotes.length,
          );
        } else if (
          e.key === 'Enter' &&
          hoveredIndex !== null &&
          pinnedNotes[hoveredIndex] &&
          !(e.target instanceof HTMLButtonElement)
        ) {
          e.preventDefault();
          void DesktopApi.openStickyNote(pinnedNotes[hoveredIndex].id).catch(() => {});
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [expanded, activeTab, hoveredIndex, pinnedNotes]);

  const openDueCount = dueTasks.filter((t) => !t.checked).length;
  const isLeft = config.side === 'left';
  const hoveredNote =
    activeTab === 'pinned' && hoveredIndex !== null ? pinnedNotes[hoveredIndex] : undefined;
  const ambientTint =
    activeTab === 'due'
      ? '#8cc8ff'
      : hoveredNote
        ? resolveNoteTint(hoveredNote.color)
        : '#38bdf8';

  const clockTime = formatClockTime(now);
  const clockDate = formatClockDate(now);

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

        {/* Nova Island Flush Side-Edge Shelf */}
        <motion.aside
          data-testid="floating-pill-panel"
          onMouseEnter={handleContainerMouseEnter}
          initial={false}
          animate={
            expanded
              ? {
                  opacity: 1,
                  filter: 'blur(0px)',
                  scale: 1,
                  x: 0,
                  transition: { type: 'spring', stiffness: 420, damping: 28 },
                }
              : {
                  opacity: 0,
                  filter: 'blur(6px)',
                  scale: 0.92,
                  x: isLeft ? -28 : 28,
                  transition: { duration: 0.16, ease: [0.4, 0, 1, 1] },
                }
          }
          style={{ transformOrigin: isLeft ? 'left center' : 'right center' }}
          className={`relative z-20 w-[288px] ${
            isLeft ? 'rounded-r-[28px] border-l-0' : 'rounded-l-[28px] border-r-0'
          } ${expanded ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        >
          {/* Layer 1: .clip */}
          <div
            data-testid="nova-glass-clip"
            className="relative flex flex-col p-3 overflow-visible isolation-isolate rounded-[inherit] shadow-[0_24px_64px_-12px_rgba(0,0,0,0.88)]"
          >
            {/* Layer 2: .tint */}
            <div
              data-testid="nova-glass-tint"
              aria-hidden="true"
              style={{
                backgroundColor: 'rgba(8, 10, 15, 0.96)',
                backdropFilter: 'blur(44px) saturate(1.8)',
                WebkitBackdropFilter: 'blur(44px) saturate(1.8)',
              }}
              className="pointer-events-none absolute inset-0 rounded-[inherit] backdrop-blur-[44px] saturate-[1.8]"
            />

            {/* Layer 3: .glow */}
            <div
              data-testid="nova-glass-glow"
              aria-hidden="true"
              style={{
                background: [
                  `radial-gradient(220px circle at ${isLeft ? '16% 12%' : '84% 12%'}, ${ambientTint}2b, transparent 70%)`,
                  `radial-gradient(180px circle at ${isLeft ? '80% 88%' : '20% 88%'}, ${ambientTint}18, transparent 72%)`,
                ].join(', '),
              }}
              className="pointer-events-none absolute inset-0 rounded-[inherit] transition-all duration-300"
            />

            {/* Layer 4: .sheen */}
            <div
              data-testid="nova-glass-sheen"
              aria-hidden="true"
              style={{
                background: 'linear-gradient(180deg, rgba(255,255,255,0.06), transparent 45%)',
                boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.15)',
              }}
              className="pointer-events-none absolute inset-0 rounded-[inherit]"
            />

            {/* 3-Zone Top Bar */}
            <div className="relative z-10 flex items-center justify-between gap-2 pb-3">
              {/* Left Zone: Home Status Pill */}
              <button
                type="button"
                title="Home"
                aria-label="Home"
                onClick={() => void DesktopApi.focusHome().catch(() => {})}
                className="flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-white/[0.07] border border-white/[0.1] text-zinc-100 hover:bg-white/[0.14] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 transition-colors duration-150 shrink-0"
              >
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full shrink-0 transition-colors duration-200"
                  style={{
                    backgroundColor: ambientTint,
                    boxShadow: `0 0 8px ${ambientTint}cc`,
                  }}
                />
                <span className="text-[11.5px] font-semibold tracking-tight text-zinc-100">
                  NoteBook
                </span>
              </button>

              {/* Center Zone: Segmented Pill Tab Switcher */}
              <div
                role="tablist"
                aria-label="Edge Shelf Tabs"
                className="relative flex items-center gap-0.5 rounded-full bg-white/[0.07] p-0.5 border border-white/[0.09] shrink-0"
              >
                <button
                  type="button"
                  role="tab"
                  aria-label="Pinned"
                  aria-selected={activeTab === 'pinned'}
                  onClick={() => {
                    setActiveTab('pinned');
                    setHoveredIndex(null);
                  }}
                  className={`relative flex items-center justify-center gap-1.5 h-6 rounded-full text-[11.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
                    activeTab === 'pinned'
                      ? 'px-2.5 text-white'
                      : 'w-7 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {activeTab === 'pinned' && (
                    <motion.span
                      layoutId="nova-tab-pill"
                      aria-hidden="true"
                      transition={{ type: 'spring', stiffness: 480, damping: 32 }}
                      className="pointer-events-none absolute inset-0 rounded-full bg-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]"
                    />
                  )}
                  <Pin className="relative z-10 w-3.5 h-3.5 shrink-0" />
                  {activeTab === 'pinned' && (
                    <span className="relative z-10">Pinned</span>
                  )}
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-label="Due"
                  aria-selected={activeTab === 'due'}
                  onClick={() => {
                    setActiveTab('due');
                    setHoveredIndex(null);
                  }}
                  className={`relative flex items-center justify-center gap-1.5 h-6 rounded-full text-[11.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
                    activeTab === 'due'
                      ? 'px-2.5 text-white'
                      : 'w-7 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {activeTab === 'due' && (
                    <motion.span
                      layoutId="nova-tab-pill"
                      aria-hidden="true"
                      transition={{ type: 'spring', stiffness: 480, damping: 32 }}
                      className="pointer-events-none absolute inset-0 rounded-full bg-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]"
                    />
                  )}
                  <CalendarCheck className="relative z-10 w-3.5 h-3.5 shrink-0" />
                  {activeTab === 'due' && (
                    <span className="relative z-10">Due</span>
                  )}
                  {openDueCount > 0 && (
                    <span
                      data-testid="due-badge-dot"
                      aria-hidden="true"
                      className="relative z-10 h-1.5 w-1.5 rounded-full bg-sky-400 shadow-[0_0_6px_rgba(56,189,248,0.9)]"
                    />
                  )}
                </button>
              </div>

              {/* Right Zone: Settings + Live Clock & Date */}
              <div className="flex items-center gap-2 shrink-0">
                <div className="flex flex-col items-end leading-none text-right">
                  <span
                    data-testid="nova-clock-time"
                    className="text-[11px] font-semibold tabular-nums text-zinc-100"
                  >
                    {clockTime}
                  </span>
                  <span
                    data-testid="nova-clock-date"
                    className="text-[9.5px] text-zinc-400 mt-0.5"
                  >
                    {clockDate}
                  </span>
                </div>

                <button
                  type="button"
                  title="Settings"
                  aria-label="Settings"
                  onClick={() => void DesktopApi.openSettings().catch(() => {})}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/[0.07] border border-white/[0.09] text-zinc-300 hover:bg-white/[0.15] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 transition-all duration-150"
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="relative z-10 w-full h-px bg-gradient-to-r from-transparent via-white/[0.14] to-transparent mb-2.5 shrink-0" />

            {/* Tab Content */}
            {activeTab === 'pinned' ? (
              <motion.div
                key="tab-pinned"
                initial={{ opacity: 0, filter: 'blur(4px)' }}
                animate={{ opacity: 1, filter: 'blur(0px)' }}
                transition={{ duration: 0.14 }}
                className="relative z-10"
              >
                {pinnedNotes.length > 0 ? (
                  <div
                    className="flex flex-col gap-1.5 w-full max-h-[calc(100vh-130px)] overflow-y-auto overflow-x-visible px-1 -mx-1 py-0.5"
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
                  <div className="flex flex-col items-center justify-center gap-2 py-6 px-3 text-center">
                    <StickyNoteIcon
                      color="#fef08a"
                      title="No pinned notes"
                      className="w-7 h-7 opacity-65"
                    />
                    <p className="text-[11.5px] text-zinc-400 leading-snug">
                      Pin notes from the <span className="text-zinc-200 font-medium">⋮</span> menu
                    </p>
                  </div>
                )}
              </motion.div>
            ) : (
              <motion.div
                key="tab-due"
                initial={{ opacity: 0, filter: 'blur(4px)' }}
                animate={{ opacity: 1, filter: 'blur(0px)' }}
                transition={{ duration: 0.14 }}
                className="relative z-10"
              >
                {dueTasks.length > 0 ? (
                  <div className="flex flex-col gap-1.5 w-full max-h-[calc(100vh-130px)] overflow-y-auto overflow-x-visible px-1 -mx-1 py-0.5">
                    {dueTasks.map((task) => (
                      <DueTaskRow
                        key={`${task.noteId}:${task.blockId}:${task.rowId}`}
                        task={task}
                        onOpen={(id) => void DesktopApi.openStickyNote(id).catch(() => {})}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center gap-2 py-6 px-3 text-center">
                    <CalendarCheck className="w-7 h-7 text-sky-400/70" />
                    <p className="text-[11.5px] text-zinc-400 leading-snug">
                      No tasks due today
                    </p>
                  </div>
                )}
              </motion.div>
            )}

            {/* Subtle Footer Micro-Hint */}
            {activeTab === 'pinned' && pinnedNotes.length > 0 && (
              <div className="relative z-10 mt-2.5 pt-1.5 border-t border-white/[0.08] text-center">
                <span className="text-[10px] text-zinc-500 tracking-wide">
                  Click to open · Right-click to unpin
                </span>
              </div>
            )}
          </div>
        </motion.aside>
      </div>
    </MotionConfig>
  );
};
