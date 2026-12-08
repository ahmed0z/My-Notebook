const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAILY_NOTE_TITLE_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * Validates that a string matches `YYYY-MM-DD` and represents a real calendar date.
 */
export function isValidIsoDate(isoDate: string): boolean {
  const match = ISO_DATE_RE.exec(isoDate);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return isValidCalendarDate(year, month, day);
}

/**
 * Formats an ISO `'YYYY-MM-DD'` date string into `'D/M/YYYY'` without zero-padding (daily note titles).
 */
export function formatDailyNoteTitle(isoDate: string): string {
  const match = ISO_DATE_RE.exec(isoDate.trim());
  if (!match) {
    return isoDate;
  }
  const year = match[1];
  const month = Number(match[2]);
  const day = Number(match[3]);
  return `${day}/${month}/${year}`;
}

/**
 * Formats an ISO `'YYYY-MM-DD'` date string into `'M/D/YYYY'` without zero-padding (task table dates).
 */
export function formatTaskDate(isoDate: string): string {
  const match = ISO_DATE_RE.exec(isoDate.trim());
  if (!match) {
    return isoDate;
  }
  const year = match[1];
  const month = Number(match[2]);
  const day = Number(match[3]);
  return `${month}/${day}/${year}`;
}

/**
 * Parses a `'D/M/YYYY'` daily note title (with optional surrounding whitespace) into `'YYYY-MM-DD'`,
 * returning `null` if the title is not a valid calendar date.
 */
export function parseDailyNoteTitle(title: string): string | null {
  const match = DAILY_NOTE_TITLE_RE.exec(title.trim());
  if (!match) {
    return null;
  }
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (!isValidCalendarDate(year, month, day)) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Returns today's local calendar date formatted as `'YYYY-MM-DD'`.
 */
export function getTodayIsoDate(): string {
  const now = new Date();
  const year = String(now.getFullYear()).padStart(4, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
