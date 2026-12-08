export interface DueTaskItemDto {
  noteId: string;
  noteTitle: string;
  blockId: string;
  nestedBlockId?: string | null;
  rowId: string;
  checked: boolean;
  columns: string[];
  cells: string[];
  dueDate: string;
}

export interface CalendarDaySummaryDto {
  date: string;
  hasDailyNote: boolean;
  dueTaskCount: number;
  openTaskCount: number;
}

export interface CalendarSummaryResponse {
  month: string;
  days: CalendarDaySummaryDto[];
}

export interface PatchTaskRowRequest {
  checked?: boolean;
  dueDate?: string;
  cells?: string[];
}
