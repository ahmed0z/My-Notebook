import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, MotionConfig } from 'framer-motion';
import { CalendarCheck, CheckCircle2, Circle, ExternalLink, Home, Pin, Settings } from 'lucide-react';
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
  onContextMenu: (e: React.MouseEvent, noteId: string) => void;
}

const DockNoteRow: React.FC<DockNoteRowProps> = ({
  note,
  index,
  isLeft,
  hoveredIndex,
  onHoverChange,
  onOpen,
  onContextMenu,
}) => {
  const label = note.title?.trim() || 'Untitled Note';
  const tint = resolveNoteTint(note.color);
  const isRowHovered = hoveredIndex === index;
  const discreteScale = getDiscreteDockScale(index, hoveredIndex);
  const relativeUpdated = formatRelativeTime(note.updatedAt) || 'Pinned';

  return (
    <motion.div
      data-testid={`dock-note-row-${note.id}`}
      data-scale={discreteScale}
      onMouseEnter={() => onHoverChange(index)}
      onMouseLeave={() => onHoverChange(null)}
      animate={{
        scale: discreteScale,
        x: 0,
      }}
      style={{
        transformOrigin: 'center center',
      }}
      transition={{
        type: 'spring',
        stiffness: 460,
        damping: 26,
        mass: 0.65,
      }}
      className={`group relative flex items-center w-[calc(100%-20px)] mx-auto rounded-2xl bg-[#121726]/95 border border-white/[0.11] will-change-transform ${
        isRowHovered ? 'z-20' : 'z-10'
      }`}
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
        onContextMenu={(e) => onContextMenu(e, note.id)}
        className="relative z-10 flex items-center gap-2.5 w-full min-w-0 px-3 py-2 pr-3 rounded-2xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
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
    </motion.div>
  );
};

interface DueTaskRowProps {
  task: DueTaskItemDto;
  index: number;
  hoveredIndex: number | null;
  onHoverChange: (index: number | null) => void;
  onOpen: (noteId: string) => void;
}

const DueTaskRow: React.FC<DueTaskRowProps> = ({
  task,
  index,
  hoveredIndex,
  onHoverChange,
  onOpen,
}) => {
  const taskText = task.cells.find(Boolean) || 'Untitled task';
  const noteTitle = task.noteTitle?.trim() || 'Untitled Note';
  const discreteScale = getDiscreteDockScale(index, hoveredIndex);
  const isRowHovered = hoveredIndex === index;

  return (
    <motion.button
      type="button"
      data-scale={discreteScale}
      onMouseEnter={() => onHoverChange(index)}
      onMouseLeave={() => onHoverChange(null)}
      animate={{ scale: discreteScale }}
      style={{ transformOrigin: 'center center' }}
      transition={{ type: 'spring', stiffness: 460, damping: 26, mass: 0.65 }}
      title={`${taskText} — ${noteTitle}`}
      aria-label={`${taskText} (${noteTitle})`}
      onClick={() => onOpen(task.noteId)}
      className={`group relative flex items-center gap-2.5 w-[calc(100%-20px)] mx-auto px-3 py-2 rounded-2xl bg-[#121726]/95 border border-white/[0.11] text-left hover:bg-[#192036]/95 hover:border-white/[0.18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 will-change-transform ${
        isRowHovered ? 'z-20' : 'z-10'
      }`}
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
    </motion.button>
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
  const [previewActive, setPreviewActive] = useState(false);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [hoveredDueIndex, setHoveredDueIndex] = useState<number | null>(null);
  const [contextMenu, setContextMenu] = useState<{ noteId: string; x: number; y: number } | null>(
    null,
  );
  const [now, setNow] = useState<Date>(() => new Date());

  const hoverTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const expandFrameRef = useRef<number | null>(null);
  const nativeDrivenRef = useRef(false);
  const hoverGenerationRef = useRef(0);
  const clipRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [shelfTopPx, setShelfTopPx] = useState<number | null>(null);
  const [triggerTopPx, setTriggerTopPx] = useState<number>(() => {
    const viewportH = typeof window !== 'undefined' && window.innerHeight > 0 ? window.innerHeight : 900;
    return Math.min(
      Math.max(0, viewportH - DEFAULT_PILL_CONFIG.triggerHeightPx),
      Math.max(0, Math.round((viewportH - DEFAULT_PILL_CONFIG.triggerHeightPx) / 2 + DEFAULT_PILL_CONFIG.triggerOffsetYPx)),
    );
  });

  useEffect(() => {
    const updatePositions = () => {
      const viewportH = window.innerHeight > 0 ? window.innerHeight : 900;
      const nextTriggerTop = Math.min(
        Math.max(0, viewportH - config.triggerHeightPx),
        Math.max(
          0,
          Math.round((viewportH - config.triggerHeightPx) / 2 + config.triggerOffsetYPx),
        ),
      );
      setTriggerTopPx(nextTriggerTop);

      const shelfH = clipRef.current?.getBoundingClientRect().height || 320;
      const rawTop = Math.round((viewportH - shelfH) / 2 + config.triggerOffsetYPx);
      const clampedTop = Math.min(
        Math.max(12, viewportH - shelfH - 12),
        Math.max(12, rawTop),
      );
      setShelfTopPx(clampedTop);
    };
    updatePositions();
    window.addEventListener('resize', updatePositions);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && clipRef.current) {
      observer = new ResizeObserver(updatePositions);
      observer.observe(clipRef.current);
    }
    return () => {
      window.removeEventListener('resize', updatePositions);
      observer?.disconnect();
    };
  }, [config.triggerHeightPx, config.triggerOffsetYPx, expanded, notes.length]);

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
          setHoveredDueIndex(null);
          setContextMenu(null);
        }
      } else if (event.type === 'pill-preview') {
        setPreviewActive(event.active);
      } else if (event.type === 'note-updated') {
        void refreshNotesAndTasks();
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

  const handleUnpinNote = async (noteId: string) => {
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

  const handleNoteContextMenu = (e: React.MouseEvent, noteId: string) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = clipRef.current?.getBoundingClientRect();
    const menuWidth = 128;
    const menuHeight = 40;
    let x = e.clientX;
    let y = e.clientY;
    if (rect && rect.width > 0 && rect.height > 0) {
      x = Math.max(8, Math.min(e.clientX - rect.left, rect.width - menuWidth - 8));
      y = Math.max(8, Math.min(e.clientY - rect.top, rect.height - menuHeight - 8));
    } else {
      x = Math.max(8, Math.min(e.clientX, 288 - menuWidth - 8));
      y = Math.max(8, Math.min(e.clientY, 200));
    }
    setContextMenu({ noteId, x, y });
  };

  useEffect(() => {
    if (!expanded) {
      setContextMenu(null);
    }
  }, [expanded]);

  useEffect(() => {
    if (!contextMenu) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) {
        return;
      }
      setContextMenu(null);
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [contextMenu]);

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
        if (contextMenu) {
          setContextMenu(null);
          return;
        }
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
  }, [expanded, activeTab, hoveredIndex, pinnedNotes, contextMenu]);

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
  const isMagnifying = hoveredIndex !== null || hoveredDueIndex !== null;

  return (
    <MotionConfig reducedMotion="user">
      <div
        data-testid="floating-pill-container"
        onMouseEnter={handleContainerMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={`relative h-screen w-screen flex items-start ${
          isLeft ? 'justify-start' : 'justify-end'
        } select-none overflow-hidden ${expanded ? 'pointer-events-auto' : 'pointer-events-none'}`}
      >
        {/* Invisible edge-trigger strip fallback for non-win32 / unit tests */}
        <div
          data-testid="floating-pill-trigger"
          data-preview={previewActive ? 'true' : 'false'}
          onMouseEnter={handleTriggerMouseEnter}
          style={{
            width: `${config.triggerWidthPx}px`,
            height: `${config.triggerHeightPx}px`,
            top: `${triggerTopPx}px`,
            backgroundColor: previewActive ? 'rgba(56, 189, 248, 0.55)' : 'rgba(0, 0, 0, 0.01)',
            boxShadow: previewActive ? '0 0 14px rgba(56, 189, 248, 0.75)' : undefined,
          }}
          className={`absolute z-10 pointer-events-auto transition-all duration-150 ${
            isLeft ? 'left-0 rounded-r-full' : 'right-0 rounded-l-full'
          }`}
        />

        {/* Nova Island Flush Side-Edge Shelf — smoothly expands from 280px to 314px when magnifying a row */}
        <motion.aside
          data-testid="floating-pill-panel"
          data-magnified={isMagnifying ? 'true' : 'false'}
          onMouseEnter={handleContainerMouseEnter}
          initial={false}
          animate={
            expanded
              ? {
                  opacity: 1,
                  filter: 'blur(0px)',
                  scale: 1,
                  x: 0,
                  width: isMagnifying ? 314 : 280,
                  transition: { type: 'spring', stiffness: 420, damping: 28 },
                }
              : {
                  opacity: 0,
                  filter: 'blur(6px)',
                  scale: 0.92,
                  x: isLeft ? -28 : 28,
                  width: 280,
                  transition: { duration: 0.16, ease: [0.4, 0, 1, 1] },
                }
          }
          style={{
            transformOrigin: isLeft ? 'left center' : 'right center',
            marginTop: shelfTopPx !== null ? `${shelfTopPx}px` : undefined,
          }}
          className={`relative z-20 w-[280px] ${
            isLeft ? 'rounded-r-[28px] border-l-0' : 'rounded-l-[28px] border-r-0'
          } ${expanded ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        >
          {/* Layer 1: .clip */}
          <div
            ref={clipRef}
            data-testid="nova-glass-clip"
            className="relative flex flex-col p-3 overflow-visible isolation-isolate rounded-[inherit]"
          >
            {/* Layer 2: .tint */}
            <div
              data-testid="nova-glass-tint"
              aria-hidden="true"
              style={{
                background: 'linear-gradient(165deg, rgba(14, 19, 34, 0.97), rgba(6, 9, 17, 0.99))',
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
              {/* Left Zone: Home & Settings Icon Buttons */}
              <div data-testid="edge-top-actions" className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  title="Home"
                  aria-label="Home"
                  onClick={() => void DesktopApi.focusHome().catch(() => {})}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#131827]/95 border border-white/[0.12] text-zinc-200 hover:bg-[#1c243b] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 transition-all duration-150"
                >
                  <Home className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  title="Settings"
                  aria-label="Settings"
                  onClick={() => void DesktopApi.openSettings().catch(() => {})}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#131827]/95 border border-white/[0.12] text-zinc-200 hover:bg-[#1c243b] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 transition-all duration-150"
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Center Zone: Segmented Pill Tab Switcher */}
              <div
                role="tablist"
                aria-label="Edge Shelf Tabs"
                className="relative flex items-center gap-0.5 rounded-full bg-[#131827]/95 p-0.5 border border-white/[0.12] shrink-0"
              >
                <button
                  type="button"
                  role="tab"
                  aria-label="Pinned"
                  aria-selected={activeTab === 'pinned'}
                  onClick={() => {
                    setActiveTab('pinned');
                    setHoveredIndex(null);
                    setHoveredDueIndex(null);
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
                    setHoveredDueIndex(null);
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

              {/* Right Zone: Live Clock & Date */}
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
                    className="flex flex-col gap-1.5 w-full max-h-[calc(100vh-130px)] overflow-y-auto overflow-x-visible [&::-webkit-scrollbar]:hidden [scrollbar-width:none] px-2 -mx-2 py-1.5"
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
                        onContextMenu={handleNoteContextMenu}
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
                  <div
                    className="flex flex-col gap-1.5 w-full max-h-[calc(100vh-130px)] overflow-y-auto overflow-x-visible [&::-webkit-scrollbar]:hidden [scrollbar-width:none] px-2 -mx-2 py-1.5"
                    onMouseLeave={() => setHoveredDueIndex(null)}
                  >
                    {dueTasks.map((task, idx) => (
                      <DueTaskRow
                        key={`${task.noteId}:${task.blockId}:${task.rowId}`}
                        task={task}
                        index={idx}
                        hoveredIndex={hoveredDueIndex}
                        onHoverChange={setHoveredDueIndex}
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

            {contextMenu && (
              <div
                ref={menuRef}
                role="menu"
                data-testid="edge-note-context-menu"
                style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
                className="absolute z-50 min-w-[152px] rounded-xl bg-[#0c101c]/98 border border-white/[0.15] p-1 backdrop-blur-xl shadow-lg"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const targetId = contextMenu.noteId;
                    setContextMenu(null);
                    void DesktopApi.openNoteInMain(targetId).catch(() => {});
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] font-medium text-zinc-100 hover:bg-white/[0.1] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Open in main app</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const targetId = contextMenu.noteId;
                    setContextMenu(null);
                    void handleUnpinNote(targetId);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] font-medium text-rose-300 hover:bg-white/[0.1] hover:text-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 transition-colors"
                >
                  Unpin
                </button>
              </div>
            )}
          </div>
        </motion.aside>
      </div>
    </MotionConfig>
  );
};
