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
  FilePlus2,
  FileText,
  X,
} from 'lucide-react';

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
}

const STORAGE_KEY = 'notebook-calendar-collapsed';
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function readInitialCollapsed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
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
}) => {
  const [collapsed, setCollapsed] = useState<boolean>(readInitialCollapsed);
  const [overdueExpanded, setOverdueExpanded] = useState<boolean>(false);
  const prevNoteOpenRef = useRef(isNoteOpen);
  const todayIso = getTodayIsoDate();
  const activeDateIso = selectedDateIso ?? todayIso;

  useEffect(() => {
    if (isNoteOpen && !prevNoteOpenRef.current) {
      setCollapsed(true);
    }
    prevNoteOpenRef.current = isNoteOpen;
  }, [isNoteOpen]);

  useEffect(() => {
    onCollapsedChange?.(collapsed);
  }, [collapsed, onCollapsedChange]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        // Ignore storage write failures
      }
      return next;
    });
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
          style={{ animation: 'calendarBodyEnter 240ms cubic-bezier(0.22, 1, 0.36, 1)' }}
          className="p-4 flex flex-col gap-3 flex-1 min-h-0"
        >
          {/* Collapsible Overdue Tasks Bar (above Today's tasks) */}
          {overdueTasks.length > 0 && (
            <div
              data-testid="overdue-tasks-bar"
              className="rounded-2xl border border-red-500/30 bg-red-500/8 dark:bg-red-500/12 overflow-hidden shrink-0"
            >
              <button
                type="button"
                onClick={() => setOverdueExpanded((prev) => !prev)}
                aria-expanded={overdueExpanded}
                aria-label={`Overdue tasks (${overdueTasks.length})`}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-red-500/10 transition-colors cursor-pointer"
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
                <div className="px-2.5 pb-2.5 pt-0.5 space-y-1.5 max-h-[156px] overflow-y-auto custom-scrollbar">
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

          {/* Selected Day Tasks on Top of Calendar */}
          <div className="rounded-2xl bg-white/55 dark:bg-white/[0.04] border border-black/5 dark:border-white/10 p-3.5 flex flex-col gap-2.5 flex-1 min-h-[160px] shadow-sm">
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

          {/* Apple Calendar Glassy Grid */}
          <div className="space-y-2.5 shrink-0 pt-1">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-sm font-semibold text-notebook-ink tracking-tight">
                {formatMonthLabel(monthIso)}
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleJumpToday}
                  className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold text-notebook-accent hover:bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] transition-colors"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => onChangeMonth(shiftMonthIso(monthIso, -1))}
                  aria-label="Previous month"
                  className="p-1 rounded-full text-notebook-muted hover:text-notebook-ink hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onChangeMonth(shiftMonthIso(monthIso, 1))}
                  aria-label="Next month"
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
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
