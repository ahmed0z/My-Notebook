import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { NoteDto, SpaceDto } from '@notebook/shared';
import { Pin, Palette, Archive, Trash2, Folder, FolderInput, ChevronRight, Users, CheckCircle2 } from 'lucide-react';
import { ColorPicker } from './ColorPicker';
import { getNoteCardPalettes } from '../utils/noteColor';
import { useTheme } from '../context/ThemeContext';
import { getSpaceDotColor } from './SpaceSelector';
import { useConfirmDialog } from '../context/ConfirmContext';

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
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number; placeBelow?: boolean } | null>(null);
  const [spacePopoverPos, setSpacePopoverPos] = useState<{ top: number; left: number } | null>(null);
  const colorBtnRef = useRef<HTMLButtonElement | null>(null);
  const spaceBtnRef = useRef<HTMLButtonElement | null>(null);
  const { confirm, confirmDialogElement } = useConfirmDialog();
  const { isDark } = useTheme();

  const computeAnchoredPos = (
    rect: DOMRect,
    estWidth: number,
    estHeight: number,
  ): { top: number; left: number } => {
    const pad = 12;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const width = Math.min(estWidth, vw - pad * 2);
    let left = rect.right - width;
    if (left < pad) left = pad;
    if (left + width > vw - pad) left = vw - width - pad;

    let top = rect.top - estHeight - 8;
    if (top < pad) {
      top = Math.min(vh - estHeight - pad, rect.bottom + 8);
    }
    return { top: Math.max(pad, top), left };
  };

  useEffect(() => {
    if (!showColorPicker && !showSpacePicker) return;
    const closeAll = () => {
      setShowColorPicker(false);
      setShowSpacePicker(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAll();
    };
    window.addEventListener('resize', closeAll);
    window.addEventListener('scroll', closeAll, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('resize', closeAll);
      window.removeEventListener('scroll', closeAll, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showColorPicker, showSpacePicker]);

  const { light: lightPalette, dark: darkPalette } = getNoteCardPalettes(note.color);
  const resolved = isDark ? darkPalette : lightPalette;
  const currentSpace = spaces.find(s => s.id === note.spaceId);
  const relativeUpdated = formatRelativeTime(note.updatedAt);
  const isOwner = !note.accessLevel || note.accessLevel === 'owner';
  const isViewOnly = note.accessLevel === 'view';
  const hasMenuOpen = showColorPicker || showSpacePicker;

  // Separate image blocks for Anchor full-bleed top cover gallery (.nc-pics)
  const allBlocks = note.blocks || [];
  const imageUrls: { id: string; url: string; caption?: string }[] = [];
  const bodyBlocks = allBlocks.filter((b) => {
    if (b.type !== 'image') return true;
    try {
      const raw = (b as any).contentJson ?? b.content;
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : (raw || {});
      if (parsed.url) {
        imageUrls.push({ id: b.id, url: parsed.url, caption: parsed.caption });
        return false;
      }
    } catch {
      // ignore
    }
    return false;
  });
  const shownImages = imageUrls.slice(0, 4);
  const hiddenImageCount = imageUrls.length - shownImages.length;

  return (
    <article
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      onClick={() => onSelect(note)}
      data-menu-open={hasMenuOpen ? 'true' : undefined}
      style={{
        backgroundColor: resolved.bg,
        borderColor: resolved.border,
        '--note-border': resolved.border,
        '--note-surface': resolved.surface,
        '--note-muted': resolved.muted,
        '--notebook-card-light-bg': lightPalette.bg,
        '--notebook-card-dark-bg': darkPalette.bg,
      } as React.CSSProperties}
      className={`nc masonry-item group w-full min-w-0 text-left dark:bg-[var(--notebook-card-dark-bg)] ${
        isDragging
          ? 'opacity-45 scale-[0.97] -rotate-1 cursor-grabbing'
          : isDragOver
            ? 'ring-2 ring-[var(--accent)] scale-[1.02] -translate-y-1'
            : ''
      } ${hasMenuOpen ? 'z-30' : isDragOver ? 'z-20' : 'z-0'}`}
    >
      {/* Anchor full-bleed top cover gallery (.nc-pics) */}
      {shownImages.length > 0 && (
        <div className={`nc-pics n${shownImages.length}`}>
          {shownImages.map((img, i) => (
            <div key={img.id} className="ph">
              <img src={img.url} alt={img.caption || 'Note attachment'} />
              {i === shownImages.length - 1 && hiddenImageCount > 0 && (
                <span className="more">+{hiddenImageCount}</span>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="nc-in">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="nc-title break-words text-[var(--ink)] [overflow-wrap:anywhere]">
              {note.title || 'Untitled Note'}
            </h3>
            {!isOwner && (
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                <span
                  className="inline-flex items-center rounded-full px-2 py-0.5 font-medium text-[var(--ink)]"
                  style={{ backgroundColor: resolved.surface }}
                >
                  {isViewOnly ? 'View only' : 'Can edit'}
                </span>
                {(note.ownerName || note.ownerEmail) && (
                  <span className="truncate" style={{ color: resolved.muted }}>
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
              style={{ color: note.isPinned ? 'var(--accent)' : resolved.muted }}
              className={`absolute top-2.5 right-2.5 z-[4] flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-all hover:bg-black/5 hover:text-[var(--ink)] focus-visible:opacity-100 dark:hover:bg-white/10 ${
                note.isPinned ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
              } ${shownImages.length > 0 ? 'bg-[var(--surface)]/90 shadow-[var(--sh-xs)]' : ''}`}
            >
              <Pin className={`w-3.5 h-3.5 ${note.isPinned ? 'fill-[var(--accent)] text-[var(--accent)]' : ''}`} />
            </button>
          )}
        </div>

        {bodyBlocks.length > 0 ? (
          <div className="min-w-0 space-y-1.5 break-words text-[13.5px] leading-[1.5] text-[var(--ink)] [overflow-wrap:anywhere]">
            {bodyBlocks.slice(0, 6).map(b => {
              try {
                const raw = (b as any).contentJson ?? b.content;
                const parsed = typeof raw === 'string' ? JSON.parse(raw) : (raw || {});
                if (b.type === 'text') {
                  if (parsed.level === 'h1' || parsed.level === 'h2' || parsed.level === 'h3') {
                    return (
                      <p key={b.id} className="font-semibold text-[13.5px] leading-[1.35] line-clamp-1">
                        {parsed.text || ''}
                      </p>
                    );
                  }
                  if (parsed.level === 'quote') {
                    return (
                      <blockquote key={b.id} className="nc-quote text-[13px] italic line-clamp-2" style={{ color: resolved.muted }}>
                        {parsed.text || ''}
                      </blockquote>
                    );
                  }
                  return <p key={b.id} className="line-clamp-3">{parsed.text || '...'}</p>;
                }
                if (b.type === 'checklist') {
                  const items = Array.isArray(parsed.items) ? parsed.items : [];
                  const openItems = items.filter((it: any) => !it.checked);
                  const doneCount = items.length - openItems.length;
                  const visibleItems = (openItems.length > 0 ? openItems : items).slice(0, 4);
                  return (
                    <div key={b.id} className="space-y-1.5">
                      {visibleItems.map((it: any) => (
                        <div key={it.id} className="chk flex items-center gap-2 text-[13px] text-[var(--ink)]">
                          <span
                            className={`ck flex h-[14px] w-[14px] shrink-0 items-center justify-center rounded-[6px] border-[1.5px] text-[9px] font-bold leading-none transition-colors ${
                              it.checked
                                ? 'on border-[var(--accent)] bg-[var(--accent)] text-[var(--check-mark)]'
                                : 'border-[var(--field-line)] bg-transparent text-transparent'
                            }`}
                          >
                            {it.checked ? '✓' : ''}
                          </span>
                          <span
                            className={`line-clamp-1 ${it.checked ? 'line-through' : ''}`}
                            style={it.checked ? { color: resolved.muted } : undefined}
                          >
                            {it.text}
                          </span>
                        </div>
                      ))}
                      {doneCount > 0 && openItems.length > 0 && (
                        <div className="flex items-center gap-1 text-[12px] font-medium pt-0.5" style={{ color: resolved.muted }}>
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{doneCount} done</span>
                        </div>
                      )}
                    </div>
                  );
                }
                if (b.type === 'table') {
                  const cols = Array.isArray(parsed.columns) ? parsed.columns.slice(0, 2) : [];
                  const rows = Array.isArray(parsed.rows) ? parsed.rows.slice(0, 2) : [];
                  if (cols.length === 0) {
                    return (
                      <p key={b.id} className="text-xs italic" style={{ color: resolved.muted }}>
                        Empty table
                      </p>
                    );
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
                      style={{ borderColor: resolved.border }}
                      className="mini my-1 grid grid-cols-[1.4fr_1fr] overflow-hidden rounded-[10px] border text-[12.5px]"
                    >
                      {cols.map((col: any, idx: number) => (
                        <span
                          key={(typeof col === 'object' && col?.id) || idx}
                          style={{ backgroundColor: resolved.surface, borderColor: resolved.border }}
                          className={`truncate px-2.5 py-1 font-semibold border-b ${
                            idx === 0 && cols.length > 1 ? 'border-r' : ''
                          } ${rows.length === 0 ? 'border-b-0' : ''}`}
                        >
                          {getColLabel(col, idx)}
                        </span>
                      ))}
                      {cols.length === 1 && rows.length > 0 && (
                        <span
                          className="border-b px-2.5 py-1"
                          style={{ backgroundColor: resolved.surface, borderColor: resolved.border }}
                        />
                      )}
                      {rows.map((row: any, rIdx: number) => {
                        const isLastRow = rIdx === rows.length - 1;
                        const cell0 = getCellValue(row, cols[0], 0);
                        const cell1 = cols[1] !== undefined ? getCellValue(row, cols[1], 1) : '';
                        return (
                          <React.Fragment key={(typeof row === 'object' && !Array.isArray(row) && row?.id) || rIdx}>
                            <span
                              style={{ borderColor: resolved.border }}
                              className={`truncate px-2.5 py-1 ${
                                cols.length > 1 ? 'border-r' : ''
                              } ${!isLastRow ? 'border-b' : ''}`}
                            >
                              {cell0}
                            </span>
                            {cols.length > 1 && (
                              <span
                                style={{ borderColor: resolved.border }}
                                className={`truncate px-2.5 py-1 ${!isLastRow ? 'border-b' : ''}`}
                              >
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
                        <div key={row.id} className="chk flex items-center gap-2 text-[13px] text-[var(--ink)]">
                          <span
                            className={`ck flex h-[14px] w-[14px] shrink-0 items-center justify-center rounded-[6px] border-[1.5px] text-[9px] font-bold leading-none transition-colors ${
                              row.checked
                                ? 'on border-[var(--accent)] bg-[var(--accent)] text-[var(--check-mark)]'
                                : 'border-[var(--field-line)] bg-transparent text-transparent'
                            }`}
                          >
                            {row.checked ? '✓' : ''}
                          </span>
                          <span
                            className={`line-clamp-1 flex-1 ${row.checked ? 'line-through' : ''}`}
                            style={row.checked ? { color: resolved.muted } : undefined}
                          >
                            {row.cells?.[0] || 'Task'}
                          </span>
                        </div>
                      ))}
                    </div>
                  );
                }
                if (b.type === 'image') {
                  return (
                    <div
                      key={b.id}
                      style={{ backgroundColor: resolved.surface }}
                      className="w-full h-24 rounded-[10px] overflow-hidden flex items-center justify-center my-1"
                    >
                      <img src={parsed.url} alt={parsed.caption || 'Note attachment'} className="w-full h-full object-cover" />
                    </div>
                  );
                }
                if (b.type === 'toggle') {
                  return (
                    <div key={b.id} className="flex items-center gap-1 text-[13px] text-[var(--ink)]">
                      <ChevronRight className="w-3.5 h-3.5 shrink-0" style={{ color: resolved.muted }} />
                      <span className="font-medium line-clamp-1">{parsed.title || 'Toggle'}</span>
                    </div>
                  );
                }
                if (b.type === 'columns') {
                  const leftFirst = Array.isArray(parsed.left) ? parsed.left[0] : null;
                  const rightFirst = Array.isArray(parsed.right) ? parsed.right[0] : null;
                  const renderColPreview = (nb: any) => {
                    if (!nb) return <span className="italic" style={{ color: resolved.muted }}>Empty</span>;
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
                    <div key={b.id} className="grid grid-cols-2 gap-1.5 text-xs text-[var(--ink)]">
                      <div className="min-w-0 pr-1 border-r" style={{ borderColor: resolved.border }}>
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
        ) : shownImages.length === 0 ? (
          <p className="text-xs italic" style={{ color: resolved.muted }}>Empty note</p>
        ) : null}

        {/* Anchor .nc-tags chip row */}
        {currentSpace && (
          <div className="nc-tags">
            <span
              data-testid="note-space-chip"
              style={{ backgroundColor: resolved.surface, color: resolved.muted }}
              className="inline-flex min-w-0 items-center gap-1.5 rounded-full px-2 py-[3px] text-[12px] font-medium leading-none"
            >
              <i
                className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: getSpaceDotColor(currentSpace.id) }}
                aria-hidden="true"
              />
              <span className="truncate">{currentSpace.name}</span>
            </span>
          </div>
        )}

        {/* Anchor .nc-foot row */}
        <div className="nc-foot">
          {isOwner && (note.shareCount ?? 0) > 0 && (
            <span
              className="inline-flex items-center gap-1 font-medium"
              style={{ color: resolved.muted }}
              title={`Shared with ${note.shareCount} ${note.shareCount === 1 ? 'person' : 'people'}`}
            >
              <Users className="w-3.5 h-3.5" />
              {note.shareCount}
            </span>
          )}
          {relativeUpdated && <span className="nc-date">{relativeUpdated}</span>}
        </div>
      </div>

      {/* Anchor .nc-acts floating bottom-right elevated card buttons */}
      <div className="nc-acts">
        {!isViewOnly && (
          <div className="relative">
            <button
              ref={colorBtnRef}
              type="button"
              title="Change color"
              aria-label="Change color"
              onClick={(e) => {
                e.stopPropagation();
                if (!showColorPicker && colorBtnRef.current) {
                  setPopoverPos(computeAnchoredPos(colorBtnRef.current.getBoundingClientRect(), 488, 52));
                }
                setShowSpacePicker(false);
                setShowColorPicker(!showColorPicker);
              }}
              className="nc-act-btn"
            >
              <Palette className="w-3.5 h-3.5" />
            </button>
            {showColorPicker &&
              typeof document !== 'undefined' &&
              createPortal(
                <>
                  <div
                    className="fixed inset-0 z-[80]"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowColorPicker(false);
                    }}
                  />
                  <div
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      top: popoverPos ? `${popoverPos.top}px` : undefined,
                      left: popoverPos ? `${popoverPos.left}px` : undefined,
                    }}
                    className="fixed z-[90] max-w-[calc(100vw-24px)]"
                  >
                    <ColorPicker
                      currentColor={note.color}
                      onSelectColor={(hex) => {
                        onColorChange(note, hex);
                        setShowColorPicker(false);
                      }}
                    />
                  </div>
                </>,
                document.body,
              )}
          </div>
        )}

        {isOwner && onMoveNote && (
          <div className="relative">
            <button
              ref={spaceBtnRef}
              type="button"
              title="Move to space"
              aria-label="Move to space"
              onClick={(e) => {
                e.stopPropagation();
                if (!showSpacePicker && spaceBtnRef.current) {
                  setSpacePopoverPos(computeAnchoredPos(spaceBtnRef.current.getBoundingClientRect(), 192, 224));
                }
                setShowColorPicker(false);
                setShowSpacePicker(!showSpacePicker);
              }}
              className="nc-act-btn"
            >
              <FolderInput className="w-3.5 h-3.5" />
            </button>
            {showSpacePicker &&
              typeof document !== 'undefined' &&
              createPortal(
                <>
                  <div
                    className="fixed inset-0 z-[80]"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowSpacePicker(false);
                    }}
                  />
                  <div
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      top: spacePopoverPos ? `${spacePopoverPos.top}px` : undefined,
                      left: spacePopoverPos ? `${spacePopoverPos.left}px` : undefined,
                    }}
                    className="fixed z-[90] w-48 bg-[var(--surface)] border border-[var(--border)] rounded-[14px] shadow-[var(--shadow-menu)] p-1.5 text-xs text-[var(--ink)] max-h-56 overflow-y-auto"
                  >
                    <div className="px-2 py-1 font-semibold text-[var(--muted)] uppercase text-[10px] tracking-wider">
                      Move to space
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onMoveNote(note, null);
                        setShowSpacePicker(false);
                      }}
                      className={`w-full text-left px-2 py-1.5 rounded-lg hover:bg-[var(--subtle)] flex items-center gap-1.5 ${
                        !note.spaceId ? 'font-semibold text-[var(--accent)] bg-[var(--subtle)]' : ''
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
                        className={`w-full text-left px-2 py-1.5 rounded-lg hover:bg-[var(--subtle)] flex items-center gap-1.5 ${
                          note.spaceId === s.id ? 'font-semibold text-[var(--accent)] bg-[var(--subtle)]' : ''
                        }`}
                      >
                        <Folder className="w-3 h-3 text-[var(--muted)] shrink-0" />
                        <span className="truncate">{s.name}</span>
                      </button>
                    ))}
                  </div>
                </>,
                document.body,
              )}
          </div>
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
            className="nc-act-btn"
          >
            <Archive className="w-3.5 h-3.5" />
          </button>
        )}
        {isOwner && onDelete && (
          <button
            type="button"
            data-tone="danger"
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
            className="nc-act-btn"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      {confirmDialogElement}
    </article>
  );
};
