import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDaySummaryDto,
  CalendarSummaryResponse,
  DueTaskItemDto,
  NoteDto,
  formatDailyNoteTitle,
  getTodayIsoDate,
} from '@notebook/shared';
import {
  Calendar as CalendarIcon,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FilePlus2,
  FileText,
  X,
} from 'lucide-react';

export interface CalendarPreferences {
  collapsed?: boolean;
  viewMode?: 'week' | 'month';
  tasksRatio?: number;
}

export interface CalendarFilterBarProps {
  selectedDateIso: string | null;
  isFilteringByDate?: boolean;
  onSelectDate: (isoDate: string | null) => void;
  onClearFilter?: () => void;
  monthIso: string;
  onChangeMonth: (nextMonthIso: string) => void;
  summary: CalendarSummaryResponse | null;
  tasks?: DueTaskItemDto[];
  tasksLoading?: boolean;
  onToggleTask?: (item: DueTaskItemDto) => void;
  overdueTasks?: DueTaskItemDto[];
  onDismissOverdueTask?: (item: DueTaskItemDto) => void;
  onOpenSourceNote?: (noteId: string) => void;
  existingDailyNote: NoteDto | null;
  onOpenDailyNote: (note: NoteDto) => void;
  onCreateDailyNote: (isoDate: string) => void;
  isCreatingDailyNote?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  isNoteOpen?: boolean;
  initialPreferences?: CalendarPreferences | null;
  onPreferencesChange?: (prefs: {
    collapsed: boolean;
    viewMode: 'week' | 'month';
    tasksRatio: number;
  }) => void;
}

const STORAGE_KEY = 'notebook-calendar-collapsed';
const VIEW_MODE_STORAGE_KEY = 'notebook-calendar-view-mode';
const TASKS_RATIO_STORAGE_KEY = 'notebook-calendar-tasks-ratio';
const DEFAULT_MONTH_TASKS_RATIO = 0.48;
const DEFAULT_WEEK_TASKS_RATIO = 0.7;
const MIN_TASKS_RATIO = 0.22;
const MAX_TASKS_RATIO = 0.78;
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function clampTasksRatio(ratio: number): number {
  if (!Number.isFinite(ratio)) return DEFAULT_MONTH_TASKS_RATIO;
  return Math.min(MAX_TASKS_RATIO, Math.max(MIN_TASKS_RATIO, Math.round(ratio * 1000) / 1000));
}

function readInitialCollapsed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function readInitialViewMode(): 'week' | 'month' {
  try {
    return localStorage.getItem(VIEW_MODE_STORAGE_KEY) === 'week' ? 'week' : 'month';
  } catch {
    return 'month';
  }
}

function readInitialTasksRatio(viewMode: 'week' | 'month'): number {
  try {
    const raw = localStorage.getItem(TASKS_RATIO_STORAGE_KEY);
    if (raw !== null) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) {
        return clampTasksRatio(parsed);
      }
    }
  } catch {
    // Ignore storage read failures
  }
  return viewMode === 'week' ? DEFAULT_WEEK_TASKS_RATIO : DEFAULT_MONTH_TASKS_RATIO;
}

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${String(dt.getUTCFullYear()).padStart(4, '0')}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function getWeekDays(anchorIso: string): string[] {
  const [y, m, d] = anchorIso.split('-').map(Number);
  if (!y || !m || !d) return [];
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekday = dt.getUTCDay();
  const sundayIso = shiftIsoDate(anchorIso, -weekday);
  return Array.from({ length: 7 }, (_, i) => shiftIsoDate(sundayIso, i));
}

function parseMonthIso(monthIso: string): { year: number; month: number } {
  const [y, m] = monthIso.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  }
  return { year: y, month: m };
}

function shiftMonthIso(monthIso: string, delta: number): string {
  const { year, month } = parseMonthIso(monthIso);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthIso: string): string {
  const { year, month } = parseMonthIso(monthIso);
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Collapsible Apple Calendar glassy right-sidebar with selected-day tasks on top.
 */
export const CalendarFilterBar: React.FC<CalendarFilterBarProps> = ({
  selectedDateIso,
  isFilteringByDate = false,
  onSelectDate,
  onClearFilter,
  monthIso,
  onChangeMonth,
  summary,
  tasks = [],
  tasksLoading = false,
  onToggleTask,
  overdueTasks = [],
  onDismissOverdueTask,
  onOpenSourceNote,
  existingDailyNote,
  onOpenDailyNote,
  onCreateDailyNote,
  isCreatingDailyNote = false,
  onCollapsedChange,
  isNoteOpen = false,
  initialPreferences,
  onPreferencesChange,
}) => {
  const [collapsed, setCollapsed] = useState<boolean>(readInitialCollapsed);
  const [viewMode, setViewMode] = useState<'week' | 'month'>(readInitialViewMode);
  const [tasksRatio, setTasksRatio] = useState<number>(() =>
    readInitialTasksRatio(readInitialViewMode()),
  );
  const [overdueExpanded, setOverdueExpanded] = useState<boolean>(false);
  const prevNoteOpenRef = useRef(isNoteOpen);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const todayIso = getTodayIsoDate();
  const activeDateIso = selectedDateIso ?? todayIso;

  useEffect(() => {
    if (!initialPreferences) return;
    if (typeof initialPreferences.collapsed === 'boolean') {
      setCollapsed(initialPreferences.collapsed);
      try {
        localStorage.setItem(STORAGE_KEY, String(initialPreferences.collapsed));
      } catch {
        // Ignore storage write failures
      }
    }
    if (initialPreferences.viewMode === 'week' || initialPreferences.viewMode === 'month') {
      setViewMode(initialPreferences.viewMode);
      try {
        localStorage.setItem(VIEW_MODE_STORAGE_KEY, initialPreferences.viewMode);
      } catch {
        // Ignore storage write failures
      }
    }
    if (typeof initialPreferences.tasksRatio === 'number' && Number.isFinite(initialPreferences.tasksRatio)) {
      const clamped = clampTasksRatio(initialPreferences.tasksRatio);
      setTasksRatio(clamped);
      try {
        localStorage.setItem(TASKS_RATIO_STORAGE_KEY, String(clamped));
      } catch {
        // Ignore storage write failures
      }
    }
  }, [initialPreferences]);

  useEffect(() => {
    if (isNoteOpen && !prevNoteOpenRef.current) {
      setCollapsed(true);
    }
    prevNoteOpenRef.current = isNoteOpen;
  }, [isNoteOpen]);

  useEffect(() => {
    onCollapsedChange?.(collapsed);
  }, [collapsed, onCollapsedChange]);

  const persistPreferences = (next: {
    collapsed: boolean;
    viewMode: 'week' | 'month';
    tasksRatio: number;
  }) => {
    try {
      localStorage.setItem(STORAGE_KEY, String(next.collapsed));
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, next.viewMode);
      localStorage.setItem(TASKS_RATIO_STORAGE_KEY, String(next.tasksRatio));
    } catch {
      // Ignore storage write failures
    }
    onPreferencesChange?.(next);
  };

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      persistPreferences({ collapsed: next, viewMode, tasksRatio });
      return next;
    });
  };

  const toggleViewMode = () => {
    const nextMode: 'week' | 'month' = viewMode === 'week' ? 'month' : 'week';
    const nextRatio = nextMode === 'week'
      ? Math.max(tasksRatio, DEFAULT_WEEK_TASKS_RATIO)
      : Math.min(tasksRatio, DEFAULT_MONTH_TASKS_RATIO);
    setViewMode(nextMode);
    setTasksRatio(nextRatio);
    persistPreferences({ collapsed, viewMode: nextMode, tasksRatio: nextRatio });
  };

  const handleShiftPeriod = (delta: -1 | 1) => {
    if (viewMode === 'week') {
      const nextIso = shiftIsoDate(activeDateIso, delta * 7);
      const nextMonth = nextIso.slice(0, 7);
      if (nextMonth !== monthIso) {
        onChangeMonth(nextMonth);
      }
      onSelectDate(nextIso);
      return;
    }
    onChangeMonth(shiftMonthIso(monthIso, delta));
  };

  const handleSplitterPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startY = e.clientY;
    const startRatio = tasksRatio;
    const bodyHeight = Math.max(220, bodyRef.current?.getBoundingClientRect().height ?? 440);
    let latestRatio = startRatio;

    const handleMove = (moveEvent: PointerEvent) => {
      if (typeof moveEvent.clientY !== 'number' || !Number.isFinite(moveEvent.clientY)) return;
      const deltaRatio = (moveEvent.clientY - startY) / bodyHeight;
      latestRatio = clampTasksRatio(startRatio + deltaRatio);
      setTasksRatio(latestRatio);
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      persistPreferences({ collapsed, viewMode, tasksRatio: latestRatio });
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleJumpToday = () => {
    const todayMonth = todayIso.slice(0, 7);
    if (todayMonth !== monthIso) {
      onChangeMonth(todayMonth);
    }
    onSelectDate(todayIso);
  };

  const summaryByDate = useMemo(() => {
    const map = new Map<string, CalendarDaySummaryDto>();
    if (summary?.days) {
      for (const day of summary.days) {
        map.set(day.date, day);
      }
    }
    return map;
  }, [summary]);

  const { year, month } = parseMonthIso(monthIso);
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  const leadingBlanks = Array.from({ length: firstWeekday }, (_, i) => i);
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  const selectedDailyTitle = formatDailyNoteTitle(activeDateIso);

  return (
    <section
      aria-label="Calendar"
      className={`border border-white/55 dark:border-white/10 bg-white/70 dark:bg-zinc-900/65 backdrop-blur-xl shadow-[0_12px_36px_rgba(0,0,0,0.08)] dark:shadow-[0_14px_38px_rgba(0,0,0,0.45)] overflow-hidden transition-[border-radius,box-shadow,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] flex flex-col ${
        collapsed
          ? 'rounded-[20px] w-full'
          : 'rounded-[24px] lg:h-full'
      }`}
    >
      <style>{`
        @keyframes calendarBodyEnter {
          from { opacity: 0; transform: translateY(-6px) scale(0.985); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>
      {/* Apple Glassy Header - clicking anywhere on header/icon toggles collapse */}
      <button
        type="button"
        onClick={toggleCollapsed}
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Expand calendar' : 'Collapse calendar'}
        className={`w-full flex items-center justify-between gap-2.5 bg-white/30 dark:bg-white/[0.02] hover:bg-white/45 dark:hover:bg-white/[0.05] transition-[padding,background-color] duration-200 cursor-pointer text-left ${
          collapsed
            ? 'px-3.5 py-2.5'
            : 'px-4 py-3.5 border-b border-black/5 dark:border-white/10'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-notebook-accent flex items-center justify-center shrink-0 shadow-inner">
            <CalendarIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="text-sm font-semibold tracking-tight text-notebook-ink block leading-tight">
              Calendar
            </span>
            {collapsed && (
              <span className="text-[11px] text-notebook-muted block truncate tabular-nums">
                {selectedDailyTitle}
                {tasks.length > 0 ? ` · ${tasks.length} task${tasks.length === 1 ? '' : 's'}` : ''}
              </span>
            )}
          </div>
        </div>

        <span
          aria-hidden="true"
          className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-black/5 dark:bg-white/10 text-notebook-muted shrink-0"
        >
          {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4 rotate-90" />}
        </span>
      </button>

      {!collapsed && (
        <div
          ref={bodyRef}
          style={{ animation: 'calendarBodyEnter 240ms cubic-bezier(0.22, 1, 0.36, 1)' }}
          className="p-4 flex flex-col flex-1 min-h-0"
        >
          {/* Top Pane: Overdue Bar + (Resize Handle when expanded) + Selected Day Tasks */}
          <div
            data-testid="calendar-tasks-pane"
            className="flex flex-col flex-1 min-h-0 overflow-hidden"
          >
          {/* Collapsible Overdue Tasks Bar (above Today's tasks) */}
          {overdueTasks.length > 0 && (
            <div
              data-testid="overdue-tasks-bar"
              style={
                overdueExpanded
                  ? { flex: `${tasksRatio} 1 0%`, minHeight: '76px' }
                  : undefined
              }
              className={`rounded-2xl border border-red-500/30 bg-red-500/8 dark:bg-red-500/12 overflow-hidden flex flex-col ${
                overdueExpanded ? 'min-h-0' : 'shrink-0 mb-2.5'
              }`}
            >
              <button
                type="button"
                onClick={() => setOverdueExpanded((prev) => !prev)}
                aria-expanded={overdueExpanded}
                aria-label={`Overdue tasks (${overdueTasks.length})`}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-red-500/10 transition-colors cursor-pointer shrink-0"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-semibold text-red-600 dark:text-red-400">
                    Overdue
                  </span>
                  <span
                    data-testid="overdue-tasks-count"
                    className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-red-500 text-white text-[11px] font-bold tabular-nums"
                  >
                    {overdueTasks.length}
                  </span>
                </div>
                <span aria-hidden="true" className="text-red-500 dark:text-red-400 shrink-0">
                  {overdueExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                </span>
              </button>

              {overdueExpanded && (
                <div className="px-2.5 pb-2.5 pt-0.5 space-y-1.5 flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                  {overdueTasks.map((task) => {
                    const label = task.cells.filter(Boolean).join(' · ') || 'Untitled task';
                    return (
                      <div
                        key={`overdue-${task.noteId}-${task.blockId}-${task.rowId}`}
                        className="flex items-start gap-2 rounded-xl bg-white/75 dark:bg-zinc-900/60 px-2.5 py-1.5 border border-red-500/20"
                      >
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={task.checked}
                          aria-label={label}
                          onClick={() => onToggleTask?.(task)}
                          className="mt-0.5 w-[18px] h-[18px] rounded-full border-[1.5px] border-red-500 dark:border-red-400 inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors hover:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-500"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs leading-snug break-words text-notebook-ink font-medium">
                            {label}
                          </p>
                          <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                            <span className="text-red-600 dark:text-red-400 font-medium tabular-nums">
                              {formatDailyNoteTitle(task.dueDate)}
                            </span>
                            {onOpenSourceNote && (
                              <button
                                type="button"
                                onClick={() => onOpenSourceNote(task.noteId)}
                                className="text-notebook-muted hover:text-[var(--accent)] transition-colors truncate"
                              >
                                · {task.noteTitle}
                              </button>
                            )}
                          </div>
                        </div>
                        {onDismissOverdueTask && (
                          <button
                            type="button"
                            onClick={() => onDismissOverdueTask(task)}
                            aria-label={`Dismiss overdue task ${label}`}
                            title="Dismiss and don't remind again"
                            className="p-0.5 rounded-full text-notebook-muted hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Draggable Barrier Between Overdue and Today's Tasks (shown when Overdue is expanded) */}
          {overdueTasks.length > 0 && overdueExpanded && (
            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label="Resize overdue and today tasks"
              data-testid="calendar-split-handle"
              title="Drag to resize overdue and today tasks"
              onPointerDown={handleSplitterPointerDown}
              className="group/splitter py-1.5 flex items-center justify-center cursor-row-resize select-none shrink-0 touch-none"
            >
              <div className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/20 group-hover/splitter:bg-[var(--accent)] transition-colors" />
            </div>
          )}

          {/* Selected Day Tasks on Top of Calendar */}
          <div
            style={
              overdueTasks.length > 0 && overdueExpanded
                ? { flex: `${1 - tasksRatio} 1 0%`, minHeight: '110px' }
                : undefined
            }
            className={`rounded-2xl bg-white/55 dark:bg-white/[0.04] border border-black/5 dark:border-white/10 p-3.5 flex flex-col gap-2.5 shadow-sm min-h-0 ${
              overdueTasks.length > 0 && overdueExpanded ? '' : 'flex-1 min-h-[140px]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-notebook-accent">
                  {activeDateIso === todayIso ? 'Today' : 'Selected Day'}
                </p>
                <p className="text-base font-semibold text-notebook-ink tabular-nums">
                  {selectedDailyTitle}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {existingDailyNote ? (
                  <button
                    type="button"
                    onClick={() => onOpenDailyNote(existingDailyNote)}
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1 text-[11px] font-semibold text-white shadow-sm hover:opacity-90 transition-opacity"
                  >
                    <FileText className="w-3 h-3" />
                    <span>Open &quot;{selectedDailyTitle}&quot;</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isCreatingDailyNote}
                    onClick={() => onCreateDailyNote(activeDateIso)}
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1 text-[11px] font-semibold text-white shadow-sm hover:opacity-90 disabled:opacity-50 transition-opacity"
                  >
                    <FilePlus2 className="w-3 h-3" />
                    <span>
                      {isCreatingDailyNote
                        ? 'Creating...'
                        : `Create "${selectedDailyTitle}"`}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {isFilteringByDate && (
              <div className="flex items-center justify-between text-[11px] text-notebook-muted pt-0.5 shrink-0">
                <span>Filtering notes by {selectedDailyTitle}</span>
                <button
                  type="button"
                  onClick={() => (onClearFilter ? onClearFilter() : onSelectDate(null))}
                  className="inline-flex items-center gap-0.5 font-medium text-[var(--accent)] hover:underline"
                >
                  <X className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              </div>
            )}

            <div className="space-y-1.5 flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-0.5">
              {tasksLoading ? (
                <p className="text-xs text-notebook-muted py-1">Loading tasks...</p>
              ) : tasks.length === 0 ? (
                <p className="text-xs text-notebook-muted py-1">No tasks due on {selectedDailyTitle}</p>
              ) : (
                tasks.map((task) => {
                  const label = task.cells.filter(Boolean).join(' · ') || 'Untitled task';
                  return (
                    <div
                      key={`${task.noteId}-${task.blockId}-${task.rowId}`}
                      className="flex items-start gap-2 rounded-xl bg-white/70 dark:bg-white/[0.05] px-2.5 py-2 border border-black/5 dark:border-white/10"
                    >
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={task.checked}
                        aria-label={label}
                        onClick={() => onToggleTask?.(task)}
                        className={`mt-0.5 w-[20px] h-[20px] rounded-full border-[1.5px] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${
                          task.checked
                            ? 'bg-[var(--yellow)] border-[var(--yellow)]'
                            : 'border-stone-600 dark:border-stone-400 bg-transparent'
                        }`}
                      >
                        {task.checked && (
                          <Check className="w-2.5 h-2.5 text-[#1c1c1e]" strokeWidth={3} />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-xs leading-snug break-words ${
                            task.checked
                              ? 'line-through opacity-60 text-notebook-muted'
                              : 'text-notebook-ink font-medium'
                          }`}
                        >
                          {label}
                        </p>
                        {onOpenSourceNote && (
                          <button
                            type="button"
                            onClick={() => onOpenSourceNote(task.noteId)}
                            className="text-[10px] text-notebook-muted hover:text-[var(--accent)] transition-colors"
                          >
                            From {task.noteTitle}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          </div>

          {/* Bottom Pane: Apple Calendar Glassy Grid (Week or Month) pinned at very bottom */}
          <div
            data-testid="calendar-grid-pane"
            className="space-y-2.5 shrink-0 mt-auto pt-3"
          >
            <div className="flex items-center justify-between gap-1.5 px-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-sm font-semibold text-notebook-ink tracking-tight truncate">
                  {formatMonthLabel(viewMode === 'week' ? activeDateIso.slice(0, 7) : monthIso)}
                </span>
                <button
                  type="button"
                  data-testid="calendar-view-mode-toggle"
                  onClick={toggleViewMode}
                  aria-label={viewMode === 'week' ? 'Expand to month view' : 'Minimize to week view'}
                  title={viewMode === 'week' ? 'Show full month' : 'Minimize to week'}
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-black/5 dark:bg-white/10 text-[10px] font-medium text-notebook-muted hover:text-notebook-ink transition-colors shrink-0"
                >
                  <span>{viewMode === 'week' ? 'Month' : 'Week'}</span>
                  {viewMode === 'week' ? (
                    <ChevronDown className="w-3 h-3" />
                  ) : (
                    <ChevronUp className="w-3 h-3" />
                  )}
                </button>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleJumpToday}
                  className="px-2 py-0.5 rounded-full text-[11px] font-semibold text-notebook-accent hover:bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] transition-colors"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => handleShiftPeriod(-1)}
                  aria-label={viewMode === 'week' ? 'Previous week' : 'Previous month'}
                  className="p-1 rounded-full text-notebook-muted hover:text-notebook-ink hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleShiftPeriod(1)}
                  aria-label={viewMode === 'week' ? 'Next week' : 'Next month'}
                  className="p-1 rounded-full text-notebook-muted hover:text-notebook-ink hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAYS.map((dayName, idx) => (
                <div
                  key={`${dayName}-${idx}`}
                  className="text-[10px] font-semibold uppercase tracking-wider text-notebook-muted py-1"
                >
                  {dayName}
                </div>
              ))}

              {viewMode === 'week'
                ? getWeekDays(activeDateIso).map((iso) => {
                    const day = Number(iso.slice(8, 10));
                    const daySummary = summaryByDate.get(iso);
                    const isSelected = activeDateIso === iso;
                    const isToday = todayIso === iso;
                    const hasNote = Boolean(daySummary?.hasDailyNote);
                    const hasDueTasks = Boolean(daySummary && daySummary.dueTaskCount > 0);
                    return (
                      <button
                        key={iso}
                        type="button"
                        onClick={() => onSelectDate(iso)}
                        aria-pressed={isSelected}
                        className="h-9 flex flex-col items-center justify-center rounded-full transition-colors group"
                      >
                        <span
                          className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium tabular-nums transition-all ${
                            isSelected
                              ? 'bg-[var(--accent)] text-white font-semibold shadow-sm'
                              : isToday
                                ? 'ring-1 ring-[color-mix(in_srgb,var(--accent)_70%,transparent)] text-notebook-accent font-semibold group-hover:bg-black/5 dark:group-hover:bg-white/10'
                                : 'text-notebook-ink group-hover:bg-black/5 dark:group-hover:bg-white/10'
                          }`}
                        >
                          {day}
                        </span>
                        <span className="flex items-center gap-0.5 h-1.5 mt-0.5" aria-hidden="true">
                          {hasNote && (
                            <span
                              className={`w-1 h-1 rounded-full ${
                                isSelected ? 'bg-[var(--accent)]' : 'bg-notebook-muted/70'
                              }`}
                            />
                          )}
                          {hasDueTasks && (
                            <span className="w-1 h-1 rounded-full bg-amber-500" />
                          )}
                        </span>
                      </button>
                    );
                  })
                : (
                  <>
                    {leadingBlanks.map((blank) => (
                      <div key={`blank-${blank}`} className="h-9" />
                    ))}

                    {days.map((day) => {
                      const iso = toIsoDate(year, month, day);
                      const daySummary = summaryByDate.get(iso);
                      const isSelected = activeDateIso === iso;
                      const isToday = todayIso === iso;
                      const hasNote = Boolean(daySummary?.hasDailyNote);
                      const hasDueTasks = Boolean(daySummary && daySummary.dueTaskCount > 0);

                      return (
                        <button
                          key={iso}
                          type="button"
                          onClick={() => onSelectDate(iso)}
                          aria-pressed={isSelected}
                          className="h-9 flex flex-col items-center justify-center rounded-full transition-colors group"
                        >
                          <span
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium tabular-nums transition-all ${
                              isSelected
                                ? 'bg-[var(--accent)] text-white font-semibold shadow-sm'
                                : isToday
                                  ? 'ring-1 ring-[color-mix(in_srgb,var(--accent)_70%,transparent)] text-notebook-accent font-semibold group-hover:bg-black/5 dark:group-hover:bg-white/10'
                                  : 'text-notebook-ink group-hover:bg-black/5 dark:group-hover:bg-white/10'
                            }`}
                          >
                            {day}
                          </span>
                          <span className="flex items-center gap-0.5 h-1.5 mt-0.5" aria-hidden="true">
                            {hasNote && (
                              <span
                                className={`w-1 h-1 rounded-full ${
                                  isSelected ? 'bg-[var(--accent)]' : 'bg-notebook-muted/70'
                                }`}
                              />
                            )}
                            {hasDueTasks && (
                              <span className="w-1 h-1 rounded-full bg-amber-500" />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </>
                )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
