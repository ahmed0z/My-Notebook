import React from 'react';
import { DueTaskItemDto, formatDailyNoteTitle } from '@notebook/shared';
import { CalendarClock, Loader2 } from 'lucide-react';

export interface DueTasksPanelProps {
  dailyDateIso: string;
  items: DueTaskItemDto[];
  isLoading?: boolean;
  onToggleTask: (item: DueTaskItemDto) => void;
  onRescheduleTask: (item: DueTaskItemDto, nextDueDate: string) => void;
  onOpenSourceNote?: (noteId: string) => void;
}

/** Displays incoming due tasks from other notes inside a daily note. */
export const DueTasksPanel: React.FC<DueTasksPanelProps> = ({
  dailyDateIso,
  items,
  isLoading = false,
  onToggleTask,
  onRescheduleTask,
  onOpenSourceNote,
}) => {
  if (!isLoading && items.length === 0) {
    return null;
  }

  const formattedDate = formatDailyNoteTitle(dailyDateIso);

  return (
    <section
      aria-label={`Due on ${formattedDate}`}
      className="rounded-[12px] border border-[var(--accent)]/35 bg-[color-mix(in_srgb,var(--accent)_6%,var(--surface))] p-3.5 mb-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <CalendarClock className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <h3 className="text-sm font-semibold text-[var(--ink)] truncate">
            {`Due on ${formattedDate}`}
          </h3>
          <span className="inline-flex items-center justify-center rounded-full bg-[var(--subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--muted)]">
            {items.length}
          </span>
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--accent)] text-[var(--check-mark)] shrink-0">
            Due today
          </span>
        </div>
      </div>

      {isLoading && items.length === 0 ? (
        <div className="flex items-center gap-2 py-2 text-xs text-notebook-muted">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>Loading due tasks...</span>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((item) => {
            const primaryText = item.cells.filter(Boolean).join(' · ') || 'Untitled task';
            const sourceLabel = `From ${item.noteTitle}`;
            const rowKey = `${item.noteId}:${item.blockId}:${item.nestedBlockId ?? ''}:${item.rowId}`;

            return (
              <div
                key={rowKey}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <input
                    type="checkbox"
                    checked={item.checked}
                    aria-label={`Mark ${primaryText} complete`}
                    onChange={() => onToggleTask(item)}
                    className="h-4 w-4 rounded border-[var(--field-line)] accent-[var(--accent)] cursor-pointer shrink-0"
                  />
                  <span
                    className={`text-sm text-notebook-ink truncate ${
                      item.checked ? 'line-through opacity-60' : ''
                    }`}
                  >
                    {primaryText}
                  </span>
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--accent)]/15 text-[var(--accent)] shrink-0">
                    Due today
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="date"
                    aria-label={`Due date for ${item.cells[0] || 'task'}`}
                    value={item.dueDate}
                    onChange={(e) => {
                      if (e.target.value) {
                        onRescheduleTask(item, e.target.value);
                      }
                    }}
                    className="w-[120px] bg-transparent text-xs text-notebook-muted border border-notebook-line rounded px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                  />
                  {onOpenSourceNote ? (
                    <button
                      type="button"
                      onClick={() => onOpenSourceNote(item.noteId)}
                      className="text-xs font-medium px-2 py-0.5 rounded-full border border-notebook-line bg-notebook-soft text-notebook-muted hover:text-notebook-ink hover:border-[var(--accent)] transition-colors cursor-pointer"
                    >
                      {sourceLabel}
                    </button>
                  ) : (
                    <span className="text-xs font-medium px-2 py-0.5 rounded-full border border-notebook-line bg-notebook-soft text-notebook-muted">
                      {sourceLabel}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
