import React, { useMemo, useState } from 'react';
import {
  CalendarDaySummaryDto,
  CalendarSummaryResponse,
  NoteDto,
  formatDailyNoteTitle,
  getTodayIsoDate,
} from '@notebook/shared';
import {
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FileText,
  Plus,
  X,
} from 'lucide-react';

const STORAGE_KEY = 'notebook-calendar-collapsed';
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export interface CalendarFilterBarProps {
  selectedDateIso: string | null;
  onSelectDate: (isoDate: string | null) => void;
  monthIso: string;
  onChangeMonth: (nextMonthIso: string) => void;
  summary: CalendarSummaryResponse | null;
  existingDailyNote: NoteDto | null;
  onOpenDailyNote: (note: NoteDto) => void;
  onCreateDailyNote: (isoDate: string) => void;
  isCreatingDailyNote?: boolean;
}

function readCollapsedPreference(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function parseMonthIso(monthIso: string): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(monthIso);
  if (match) {
    return { year: Number(match[1]), month: Number(match[2]) };
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

function shiftMonthIso(monthIso: string, delta: -1 | 1): string {
  const { year, month } = parseMonthIso(monthIso);
  const nextMonth = month + delta;
  if (nextMonth < 1) {
    return `${String(year - 1).padStart(4, '0')}-12`;
  }
  if (nextMonth > 12) {
    return `${String(year + 1).padStart(4, '0')}-01`;
  }
  return `${String(year).padStart(4, '0')}-${String(nextMonth).padStart(2, '0')}`;
}

function formatMonthLabel(monthIso: string): string {
  const { year, month } = parseMonthIso(monthIso);
  return new Date(year, month - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

/**
 * Collapsible monthly calendar filter bar for HomePage, supporting day filtering,
 * task/daily-note summary dots, and opening or creating daily notes.
 */
export const CalendarFilterBar: React.FC<CalendarFilterBarProps> = ({
  selectedDateIso,
  onSelectDate,
  monthIso,
  onChangeMonth,
  summary,
  existingDailyNote,
  onOpenDailyNote,
  onCreateDailyNote,
  isCreatingDailyNote = false,
}) => {
  const [collapsed, setCollapsed] = useState<boolean>(readCollapsedPreference);
  const todayIso = getTodayIsoDate();

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(STORAGE_KEY, String(next));
    } catch {
      // ignore storage errors
    }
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
  const firstWeekday = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();

  const formattedSelected = selectedDateIso ? formatDailyNoteTitle(selectedDateIso) : null;

  return (
    <section
      aria-label="Calendar filter"
      className="mx-auto mb-5 w-full max-w-2xl rounded-2xl border border-notebook-line bg-notebook-solid p-3 shadow-[var(--shadow)] backdrop-blur-[26px] saturate-[1.6]"
    >
      {/* Header bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <CalendarIcon className="h-4 w-4 shrink-0 text-notebook-accent" />
          <span className="text-sm font-semibold text-notebook-ink">Calendar</span>
          {collapsed && formattedSelected && (
            <span className="inline-flex items-center rounded-full bg-notebook-accent/15 px-2.5 py-0.5 text-xs font-medium text-notebook-accent">
              {formattedSelected}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleJumpToday}
            className="rounded-lg border border-notebook-line px-2.5 py-1 text-xs font-medium text-notebook-ink transition hover:bg-notebook-canvas"
          >
            Today
          </button>
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Expand calendar' : 'Collapse calendar'}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-notebook-muted transition hover:bg-notebook-canvas hover:text-notebook-ink"
          >
            {collapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Expanded calendar grid */}
      {!collapsed && (
        <div className="mt-3 border-t border-notebook-line pt-3">
          {/* Month navigation */}
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => onChangeMonth(shiftMonthIso(monthIso, -1))}
              aria-label="Previous month"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-notebook-muted transition hover:bg-notebook-canvas hover:text-notebook-ink"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-sm font-semibold text-notebook-ink">
              {formatMonthLabel(monthIso)}
            </span>
            <button
              type="button"
              onClick={() => onChangeMonth(shiftMonthIso(monthIso, 1))}
              aria-label="Next month"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-notebook-muted transition hover:bg-notebook-canvas hover:text-notebook-ink"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS.map((weekday) => (
              <div
                key={weekday}
                className="py-1 text-[11px] font-medium uppercase tracking-wide text-notebook-muted"
              >
                {weekday}
              </div>
            ))}
          </div>

          {/* Day cells */}
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: firstWeekday }).map((_, index) => (
              <div key={`empty-${index}`} aria-hidden="true" className="h-9" />
            ))}
            {Array.from({ length: daysInMonth }, (_, index) => {
              const day = index + 1;
              const isoDate = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const isSelected = selectedDateIso === isoDate;
              const isToday = todayIso === isoDate;
              const daySummary = summaryByDate.get(isoDate);
              const hasDailyNote = daySummary?.hasDailyNote ?? false;
              const hasDueTasks = (daySummary?.dueTaskCount ?? 0) > 0;

              return (
                <button
                  key={isoDate}
                  type="button"
                  data-date={isoDate}
                  aria-pressed={isSelected}
                  title={formatDailyNoteTitle(isoDate)}
                  onClick={() => onSelectDate(isoDate)}
                  className={[
                    'relative flex h-9 flex-col items-center justify-center rounded-lg text-xs font-medium transition',
                    isSelected
                      ? 'bg-notebook-accent text-[var(--on)] shadow-sm'
                      : isToday
                        ? 'border border-notebook-accent text-notebook-accent hover:bg-notebook-accent/10'
                        : 'text-notebook-ink hover:bg-notebook-canvas',
                  ].join(' ')}
                >
                  <span>{day}</span>
                  {(hasDailyNote || hasDueTasks) && (
                    <span className="mt-0.5 flex items-center gap-0.5">
                      {hasDailyNote && (
                        <span
                          aria-hidden="true"
                          className={`h-1 w-1 rounded-full ${
                            isSelected ? 'bg-[var(--on)]' : 'bg-notebook-accent'
                          }`}
                        />
                      )}
                      {hasDueTasks && (
                        <span
                          aria-hidden="true"
                          className={`h-1 w-1 rounded-full ${
                            isSelected ? 'bg-[var(--on)]/80' : 'bg-amber-500'
                          }`}
                        />
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected date action bar */}
      {selectedDateIso && formattedSelected && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-notebook-line pt-2.5">
          <span className="text-xs font-medium text-notebook-muted">
            Selected: <strong className="text-notebook-ink">{formattedSelected}</strong>
          </span>
          <div className="flex items-center gap-2">
            {existingDailyNote ? (
              <button
                type="button"
                onClick={() => onOpenDailyNote(existingDailyNote)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-notebook-accent px-3 py-1.5 text-xs font-medium text-[var(--on)] transition hover:opacity-90"
              >
                <FileText className="h-3.5 w-3.5" />
                {`Open "${formattedSelected}"`}
              </button>
            ) : (
              <button
                type="button"
                disabled={isCreatingDailyNote}
                onClick={() => onCreateDailyNote(selectedDateIso)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-notebook-accent px-3 py-1.5 text-xs font-medium text-[var(--on)] transition hover:opacity-90 disabled:pointer-events-none disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                {`Create "${formattedSelected}"`}
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelectDate(null)}
              className="inline-flex items-center gap-1 rounded-lg border border-notebook-line px-2.5 py-1.5 text-xs font-medium text-notebook-muted transition hover:bg-notebook-canvas hover:text-notebook-ink"
            >
              <X className="h-3.5 w-3.5" />
              Clear
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
