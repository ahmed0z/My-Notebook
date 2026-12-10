import { DueTaskItemDto, NoteDto } from '@notebook/shared';

function parseBlockContent(raw: unknown): Record<string, unknown> | null {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  return typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
}

function collectFromBlockPayload(
  blockType: string,
  payload: Record<string, unknown>,
  nestedBlockId: string | null,
  noteId: string,
  noteTitle: string,
  blockId: string,
  todayIso: string,
  out: DueTaskItemDto[],
): void {
  const type = blockType.toLowerCase();

  if (type === 'task_table') {
    const columns = Array.isArray(payload.columns)
      ? payload.columns.map((c) => (typeof c === 'string' ? c : ''))
      : [];
    const rows = Array.isArray(payload.rows) ? payload.rows : [];
    for (const rawRow of rows) {
      if (!rawRow || typeof rawRow !== 'object') continue;
      const row = rawRow as Record<string, unknown>;
      const rowId = typeof row.id === 'string' ? row.id : '';
      const dueDate = typeof row.dueDate === 'string' ? row.dueDate : '';
      const checked = Boolean(row.checked);
      if (!rowId || !dueDate || checked || dueDate >= todayIso) continue;

      const cells = Array.isArray(row.cells)
        ? row.cells.map((c) => (typeof c === 'string' ? c : ''))
        : [];
      out.push({
        noteId,
        noteTitle: noteTitle || 'Untitled',
        blockId,
        nestedBlockId,
        rowId,
        checked: false,
        cells,
        columns,
        dueDate,
      });
    }
    return;
  }

  if (type === 'toggle' && Array.isArray(payload.children)) {
    for (const child of payload.children) {
      if (!child || typeof child !== 'object') continue;
      const childObj = child as Record<string, unknown>;
      const childId = typeof childObj.id === 'string' ? childObj.id : null;
      const childType = typeof childObj.type === 'string' ? childObj.type : '';
      const childContent = parseBlockContent(childObj.content);
      if (childId && childType && childContent) {
        collectFromBlockPayload(
          childType,
          childContent,
          childId,
          noteId,
          noteTitle,
          blockId,
          todayIso,
          out,
        );
      }
    }
    return;
  }

  if (type === 'columns') {
    for (const side of ['left', 'right'] as const) {
      const sideItems = payload[side];
      if (!Array.isArray(sideItems)) continue;
      for (const child of sideItems) {
        if (!child || typeof child !== 'object') continue;
        const childObj = child as Record<string, unknown>;
        const childId = typeof childObj.id === 'string' ? childObj.id : null;
        const childType = typeof childObj.type === 'string' ? childObj.type : '';
        const childContent = parseBlockContent(childObj.content);
        if (childId && childType && childContent) {
          collectFromBlockPayload(
            childType,
            childContent,
            childId,
            noteId,
            noteTitle,
            blockId,
            todayIso,
            out,
          );
        }
      }
    }
  }
}

/** Collects incomplete tasks whose dueDate is strictly before todayIso across active notes. */
export function collectOverdueTasksFromNotes(
  notes: NoteDto[],
  todayIso: string,
): DueTaskItemDto[] {
  const items: DueTaskItemDto[] = [];
  for (const note of notes) {
    if (note.isArchived) continue;
    for (const block of note.blocks || []) {
      const raw = (block as unknown as { contentJson?: unknown }).contentJson ?? block.content;
      const payload = parseBlockContent(raw);
      if (!payload) continue;
      collectFromBlockPayload(
        block.type,
        payload,
        null,
        note.id,
        note.title,
        block.id,
        todayIso,
        items,
      );
    }
  }
  return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export function makeOverdueTaskKey(item: Pick<DueTaskItemDto, 'noteId' | 'blockId' | 'rowId'>): string {
  return `${item.noteId}:${item.blockId}:${item.rowId}`;
}
