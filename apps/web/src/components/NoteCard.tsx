import React, { useState } from 'react';
import { NoteDto, SpaceDto } from '@notebook/shared';
import { Pin, Palette, Archive, Trash2, Folder, FolderInput, ChevronRight, StickyNote, Users } from 'lucide-react';
import { ColorPicker } from './ColorPicker';
import { getNoteCardBackgrounds, isDarkColorHex } from '../utils/noteColor';
import { getSpaceDotColor } from './SpaceSelector';
import { useConfirmDialog } from '../context/ConfirmContext';
import { useDesktopPillPin } from '../api/desktop';

export function formatRelativeTime(isoDate: string): string {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

interface NoteCardProps {
  note: NoteDto;
  onSelect: (note: NoteDto) => void;
  onPinToggle: (note: NoteDto) => void;
  onArchiveToggle: (note: NoteDto) => void;
  onColorChange: (note: NoteDto, color: string) => void;
  onDelete?: (note: NoteDto) => void;
  spaces?: SpaceDto[];
  onMoveNote?: (note: NoteDto, spaceId: string | null) => void;
  draggable?: boolean;
  isDragging?: boolean;
  isDragOver?: boolean;
  onDragStart?: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragOver?: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragLeave?: () => void;
  onDrop?: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragEnd?: () => void;
}

export const NoteCard: React.FC<NoteCardProps> = ({
  note,
  onSelect,
  onPinToggle,
  onArchiveToggle,
  onColorChange,
  onDelete,
  spaces = [],
  onMoveNote,
  draggable = false,
  isDragging = false,
  isDragOver = false,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
}) => {
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showSpacePicker, setShowSpacePicker] = useState(false);
  const { confirm, confirmDialogElement } = useConfirmDialog();
  const { isDesktop, isPinnedToPill, togglePinToPill } = useDesktopPillPin(note.id);

  const { light: lightCardBg, dark: darkCardBg } = getNoteCardBackgrounds(note.color);
  const isLightDarkBg = isDarkColorHex(lightCardBg);
  const currentSpace = spaces.find(s => s.id === note.spaceId);
  const relativeUpdated = formatRelativeTime(note.updatedAt);
  const isOwner = !note.accessLevel || note.accessLevel === 'owner';
  const isViewOnly = note.accessLevel === 'view';

  return (
    <div
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      onClick={() => onSelect(note)}
      style={{
        '--notebook-card-light-bg': lightCardBg,
        '--notebook-card-dark-bg': darkCardBg,
      } as React.CSSProperties}
      className={`card masonry-item group relative flex w-full min-w-0 cursor-pointer flex-col justify-between rounded-[18px] border border-notebook-line bg-[var(--notebook-card-light-bg)] p-[18px] pb-[14px] text-left shadow-[var(--shadow)] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-[3px] hover:shadow-md active:scale-[0.985] motion-reduce:transform-none motion-reduce:transition-none dark:bg-[var(--notebook-card-dark-bg)] ${
        isLightDarkBg ? 'dark' : ''
      } ${
        isDragging
          ? 'opacity-45 scale-[0.97] -rotate-1 shadow-lg cursor-grabbing'
          : isDragOver
            ? 'ring-2 ring-[var(--accent)] scale-[1.02] -translate-y-1 shadow-xl'
            : ''
      } ${
        (showColorPicker || showSpacePicker) ? 'z-30' : isDragOver ? 'z-20' : 'z-0'
      }`}
    >
      <div className="min-w-0">
        <div className="mb-2 flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="break-words text-[17px] font-semibold leading-[1.25] tracking-[-0.015em] text-stone-900 dark:text-stone-100 line-clamp-2 [overflow-wrap:anywhere]">
              {note.title || 'Untitled Note'}
            </h3>
            {!isOwner && (
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="inline-flex items-center rounded-full bg-black/10 dark:bg-white/15 px-2 py-0.5 font-medium text-stone-800 dark:text-stone-100">
                  {isViewOnly ? 'View only' : 'Can edit'}
                </span>
                {(note.ownerName || note.ownerEmail) && (
                  <span className="truncate text-stone-600 dark:text-stone-300">
                    by {note.ownerName || note.ownerEmail}
                  </span>
                )}
              </div>
            )}
          </div>
          {isOwner && (
            <button
              type="button"
              title={note.isPinned ? 'Unpin' : 'Pin note'}
              aria-label={note.isPinned ? 'Unpin' : 'Pin note'}
              onClick={(e) => {
                e.stopPropagation();
                onPinToggle(note);
              }}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-stone-600 transition-opacity hover:bg-black/5 hover:text-stone-900 focus-visible:opacity-100 dark:text-stone-300 dark:hover:bg-white/10 dark:hover:text-white ${
                note.isPinned ? 'opacity-100 text-[var(--accent)]' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
              }`}
            >
              <Pin className={`w-4 h-4 ${note.isPinned ? 'fill-[var(--accent)] text-[var(--accent)]' : ''}`} />
            </button>
          )}
        </div>

        {note.blocks && note.blocks.length > 0 ? (
          <div className="my-2 min-w-0 space-y-1.5 break-words text-sm text-stone-700 dark:text-stone-200 [overflow-wrap:anywhere]">
            {note.blocks.slice(0, 3).map(b => {
              try {
                const raw = (b as any).contentJson ?? b.content;
                const parsed = typeof raw === 'string' ? JSON.parse(raw) : (raw || {});
                if (b.type === 'text') {
                  return <p key={b.id} className="line-clamp-2">{parsed.text || '...'}</p>;
                }
                if (b.type === 'checklist') {
                  const items = parsed.items || [];
                  return (
                    <div key={b.id} className="space-y-1.5">
                      {items.slice(0, 2).map((it: any) => (
                        <div key={it.id} className="chk flex items-center gap-2 text-xs text-stone-700 dark:text-stone-200">
                          <span
                            className={`ck flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] text-[10px] font-bold transition-colors ${
                              it.checked
                                ? 'on border-[var(--yellow)] bg-[var(--yellow)] text-[#1c1c1e]'
                                : 'border-stone-600 dark:border-stone-400 bg-transparent text-transparent'
                            }`}
                          >
                            {it.checked ? '✓' : ''}
                          </span>
                          <span className={`line-clamp-1 ${it.checked ? 'line-through text-stone-800 dark:text-stone-200' : ''}`}>{it.text}</span>
                        </div>
                      ))}
                    </div>
                  );
                }
                if (b.type === 'table') {
                  const cols = Array.isArray(parsed.columns) ? parsed.columns.slice(0, 2) : [];
                  const rows = Array.isArray(parsed.rows) ? parsed.rows.slice(0, 2) : [];
                  if (cols.length === 0) {
                    return <p key={b.id} className="text-xs italic text-stone-800 dark:text-stone-300">Empty table</p>;
                  }
                  const getColLabel = (col: any, idx: number) =>
                    typeof col === 'string' ? (col || `Col ${idx + 1}`) : (col?.name || `Col ${idx + 1}`);
                  const getCellValue = (row: any, col: any, idx: number) => {
                    if (Array.isArray(row)) return row[idx] ?? '';
                    if (row && typeof row === 'object' && col && typeof col === 'object' && col.id) {
                      return row.cells?.[col.id] ?? '';
                    }
                    return '';
                  };
                  return (
                    <div
                      key={b.id}
                      className="mini my-1 grid grid-cols-[1.4fr_1fr] overflow-hidden rounded-[10px] border border-notebook-line text-[12.5px]"
                    >
                      {cols.map((col: any, idx: number) => (
                        <span
                          key={(typeof col === 'object' && col?.id) || idx}
                          className={`truncate bg-notebook-soft px-2.5 py-1 font-semibold border-b border-notebook-line ${
                            idx === 0 && cols.length > 1 ? 'border-r border-notebook-line' : ''
                          } ${rows.length === 0 ? 'border-b-0' : ''}`}
                        >
                          {getColLabel(col, idx)}
                        </span>
                      ))}
                      {cols.length === 1 && rows.length > 0 && (
                        <span className="border-b border-notebook-line bg-notebook-soft px-2.5 py-1" />
                      )}
                      {rows.map((row: any, rIdx: number) => {
                        const isLastRow = rIdx === rows.length - 1;
                        const cell0 = getCellValue(row, cols[0], 0);
                        const cell1 = cols[1] !== undefined ? getCellValue(row, cols[1], 1) : '';
                        return (
                          <React.Fragment key={(typeof row === 'object' && !Array.isArray(row) && row?.id) || rIdx}>
                            <span
                              className={`truncate px-2.5 py-1 ${
                                cols.length > 1 ? 'border-r border-notebook-line' : ''
                              } ${!isLastRow ? 'border-b border-notebook-line' : ''}`}
                            >
                              {cell0}
                            </span>
                            {cols.length > 1 && (
                              <span className={`truncate px-2.5 py-1 ${!isLastRow ? 'border-b border-notebook-line' : ''}`}>
                                {cell1}
                              </span>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  );
                }
                if (b.type === 'task_table') {
                  const rows = Array.isArray(parsed.rows) ? parsed.rows : [];
                  return (
                    <div key={b.id} className="space-y-1.5">
                      {rows.slice(0, 2).map((row: any) => (
                        <div key={row.id} className="chk flex items-center gap-2 text-xs text-stone-700 dark:text-stone-200">
                          <span
                            className={`ck flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] text-[10px] font-bold transition-colors ${
                              row.checked
                                ? 'on border-[var(--yellow)] bg-[var(--yellow)] text-[#1c1c1e]'
                                : 'border-stone-600 dark:border-stone-400 bg-transparent text-transparent'
                            }`}
                          >
                            {row.checked ? '✓' : ''}
                          </span>
                          <span className={`line-clamp-1 flex-1 ${row.checked ? 'line-through text-stone-800 dark:text-stone-200' : ''}`}>
                            {row.cells?.[0] || 'Task'}
                          </span>
                        </div>
                      ))}
                    </div>
                  );
                }
                if (b.type === 'image') {
                  return (
                    <div key={b.id} className="w-full h-24 rounded-lg overflow-hidden bg-stone-100 dark:bg-stone-800 flex items-center justify-center my-1">
                      <img src={parsed.url} alt={parsed.caption || 'Note attachment'} className="w-full h-full object-cover" />
                    </div>
                  );
                }
                if (b.type === 'toggle') {
                  return (
                    <div key={b.id} className="flex items-center gap-1 text-xs text-stone-700 dark:text-stone-300">
                      <ChevronRight className="w-3.5 h-3.5 text-stone-500 dark:text-stone-400 shrink-0" />
                      <span className="font-medium line-clamp-1">{parsed.title || 'Toggle'}</span>
                    </div>
                  );
                }
                if (b.type === 'columns') {
                  const leftFirst = Array.isArray(parsed.left) ? parsed.left[0] : null;
                  const rightFirst = Array.isArray(parsed.right) ? parsed.right[0] : null;
                  const renderColPreview = (nb: any) => {
                    if (!nb) return <span className="text-stone-800 dark:text-stone-400 italic">Empty</span>;
                    const c = nb.content || {};
                    if (nb.type === 'text') return <span className="line-clamp-2">{c.text || '...'}</span>;
                    if (nb.type === 'checklist') return <span className="line-clamp-1">{c.items?.[0]?.text || 'Checklist'}</span>;
                    if (nb.type === 'table') return <span className="italic">Table</span>;
                    if (nb.type === 'task_table') return <span className="italic">Task Table</span>;
                    if (nb.type === 'image') return <span className="italic">Image</span>;
                    if (nb.type === 'toggle') return <span className="line-clamp-1">{c.title || 'Toggle'}</span>;
                    return null;
                  };
                  return (
                    <div key={b.id} className="grid grid-cols-2 gap-1.5 text-xs text-stone-800 dark:text-stone-200">
                      <div className="min-w-0 pr-1 border-r border-stone-200/70 dark:border-stone-700/70">
                        {renderColPreview(leftFirst)}
                      </div>
                      <div className="min-w-0 pl-1">
                        {renderColPreview(rightFirst)}
                      </div>
                    </div>
                  );
                }
              } catch {
                return null;
              }
              return null;
            })}
          </div>
        ) : (
          <p className="text-xs italic text-stone-800 dark:text-stone-200">Empty note</p>
        )}
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-black/10 pt-1.5 dark:border-white/15">
        <div className="foot flex min-w-0 flex-1 items-center gap-1.5 text-[11px] text-stone-700 dark:text-stone-300">
          {currentSpace && (
            <>
              <i
                className="inline-block h-2 w-2 shrink-0 rounded-[3px]"
                style={{ backgroundColor: getSpaceDotColor(currentSpace.id) }}
                aria-hidden="true"
              />
              <span className="truncate font-medium">{currentSpace.name}</span>
            </>
          )}
          {currentSpace && relativeUpdated && <span aria-hidden="true">·</span>}
          {relativeUpdated && <span className="shrink-0">{relativeUpdated}</span>}
          {isOwner && (note.shareCount ?? 0) > 0 && (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-black/5 dark:bg-white/10 px-1.5 py-0.5 text-[10px] font-medium"
              title={`Shared with ${note.shareCount} ${note.shareCount === 1 ? 'person' : 'people'}`}
            >
              <Users className="w-2.5 h-2.5" />
              {note.shareCount}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          {!isViewOnly && (
          <div className="relative">
            <button
              type="button"
              title="Change color"
              aria-label="Change color"
              onClick={(e) => {
                e.stopPropagation();
                setShowColorPicker(!showColorPicker);
              }}
              className="flex h-7 w-7 items-center justify-center rounded-md text-stone-700 transition hover:bg-black/5 hover:text-stone-900 focus-visible:opacity-100 dark:text-stone-200 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <Palette className="w-3.5 h-3.5" />
            </button>
            {showColorPicker && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowColorPicker(false);
                  }}
                />
                <div className="absolute bottom-8 left-0 z-50">
                  <ColorPicker
                    currentColor={note.color}
                    onSelectColor={(hex) => {
                      onColorChange(note, hex);
                      setShowColorPicker(false);
                    }}
                  />
                </div>
              </>
            )}
          </div>
          )}

          {isOwner && onMoveNote && (
            <div className="relative">
              <button
                type="button"
                title="Move to space"
                aria-label="Move to space"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSpacePicker(!showSpacePicker);
                }}
                className="flex h-7 w-7 items-center justify-center rounded-md text-stone-700 transition hover:bg-black/5 hover:text-stone-900 focus-visible:opacity-100 dark:text-stone-200 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <FolderInput className="w-3.5 h-3.5" />
              </button>
              {showSpacePicker && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowSpacePicker(false);
                    }}
                  />
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute bottom-8 left-0 z-50 w-48 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl shadow-lg p-1.5 text-xs text-stone-800 dark:text-stone-200 max-h-56 overflow-y-auto"
                  >
                    <div className="px-2 py-1 font-semibold text-stone-400 dark:text-stone-500 uppercase text-[10px] tracking-wider">
                      Move to space
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onMoveNote(note, null);
                        setShowSpacePicker(false);
                      }}
                      className={`w-full text-left px-2 py-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-1.5 ${
                        !note.spaceId ? 'font-semibold text-amber-600 dark:text-amber-400' : ''
                      }`}
                    >
                      <span className="truncate">No space (General)</span>
                    </button>
                    {spaces.map(s => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          onMoveNote(note, s.id);
                          setShowSpacePicker(false);
                        }}
                        className={`w-full text-left px-2 py-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-1.5 ${
                          note.spaceId === s.id ? 'font-semibold text-amber-600 dark:text-amber-400' : ''
                        }`}
                      >
                        <Folder className="w-3 h-3 text-stone-400 shrink-0" />
                        <span className="truncate">{s.name}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {isDesktop && (
            <button
              type="button"
              title={isPinnedToPill ? 'Unpin from floating pill' : 'Pin to floating pill'}
              aria-label={isPinnedToPill ? 'Unpin from floating pill' : 'Pin to floating pill'}
              onClick={(e) => {
                e.stopPropagation();
                void togglePinToPill();
              }}
              className={`flex h-7 w-7 items-center justify-center rounded-md transition hover:bg-black/5 focus-visible:opacity-100 dark:hover:bg-white/10 ${
                isPinnedToPill
                  ? 'text-[var(--accent)]'
                  : 'text-stone-700 hover:text-stone-900 dark:text-stone-200 dark:hover:text-white'
              }`}
            >
              <StickyNote className="w-3.5 h-3.5" />
            </button>
          )}

          {isOwner && (
            <button
              type="button"
              title={note.isArchived ? 'Unarchive' : 'Archive'}
              aria-label={note.isArchived ? 'Unarchive' : 'Archive'}
              onClick={async (e) => {
                e.stopPropagation();
                if (!note.isArchived && (note.shareCount ?? 0) > 0) {
                  const confirmed = await confirm({
                    title: 'Archive shared note',
                    message: `This note is currently shared with ${note.shareCount} ${note.shareCount === 1 ? 'person' : 'people'}. Archiving it will remove all shares.`,
                    confirmLabel: 'Archive',
                    tone: 'danger',
                  });
                  if (!confirmed) {
                    return;
                  }
                }
                onArchiveToggle(note);
              }}
              className="flex h-7 w-7 items-center justify-center rounded-md text-stone-700 transition hover:bg-black/5 hover:text-stone-900 focus-visible:opacity-100 dark:text-stone-200 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <Archive className="w-3.5 h-3.5" />
            </button>
          )}
          {isOwner && onDelete && (
            <button
              type="button"
              title="Delete note"
              aria-label="Delete note"
              onClick={async (e) => {
                e.stopPropagation();
                const confirmed = await confirm({
                  title: 'Delete note',
                  message: `Delete "${note.title || 'Untitled Note'}"? This action cannot be undone.`,
                  confirmLabel: 'Delete',
                  tone: 'danger',
                });
                if (confirmed) {
                  onDelete(note);
                }
              }}
              className="flex h-7 w-7 items-center justify-center rounded-md text-stone-700 transition hover:bg-red-50 hover:text-red-600 focus-visible:opacity-100 dark:text-stone-200 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
      {confirmDialogElement}
    </div>
  );
};
