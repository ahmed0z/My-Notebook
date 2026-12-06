import React, { useState } from 'react';
import { NoteDto, SpaceDto } from '@notebook/shared';
import { Pin, Palette, Archive, Trash2, Folder, FolderInput, ChevronRight } from 'lucide-react';
import { ColorPicker, KEEP_COLORS } from './ColorPicker';
import { useTheme } from '../context/ThemeContext';

const NOTE_COLOR_ALIASES: Record<string, string> = {
  yellow: 'Sand',
  coral: 'Coral',
  blue: 'Sage',
};

const getDisplayedNoteColor = (color?: string | null) => {
  const paletteName = color ? NOTE_COLOR_ALIASES[color.trim().toLowerCase()] : undefined;
  return paletteName
    ? KEEP_COLORS.find((paletteColor) => paletteColor.name === paletteName)?.hex ?? color
    : color;
};

interface NoteCardProps {
  note: NoteDto;
  onSelect: (note: NoteDto) => void;
  onPinToggle: (note: NoteDto) => void;
  onArchiveToggle: (note: NoteDto) => void;
  onColorChange: (note: NoteDto, color: string) => void;
  onDelete?: (note: NoteDto) => void;
  spaces?: SpaceDto[];
  onMoveNote?: (note: NoteDto, spaceId: string | null) => void;
}

export const NoteCard: React.FC<NoteCardProps> = ({
  note,
  onSelect,
  onPinToggle,
  onArchiveToggle,
  onColorChange,
  onDelete,
  spaces = [],
  onMoveNote
}) => {
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showSpacePicker, setShowSpacePicker] = useState(false);
  const { getNoteCardColor } = useTheme();

  const displayColor = getDisplayedNoteColor(note.color);
  const lightCardBg = getNoteCardColor(displayColor, false);
  const mappedDarkCardBg = getNoteCardColor(displayColor, true);
  const darkCardBg = mappedDarkCardBg === lightCardBg
    ? getNoteCardColor(undefined, true)
    : mappedDarkCardBg;
  const currentSpace = spaces.find(s => s.id === note.spaceId);

  return (
    <div
      onClick={() => onSelect(note)}
      style={{
        '--notebook-card-light-bg': lightCardBg,
        '--notebook-card-dark-bg': darkCardBg,
      } as React.CSSProperties}
      className={`group relative flex h-full min-w-0 cursor-pointer flex-col justify-between rounded-2xl border border-notebook-border bg-[var(--notebook-card-light-bg)] p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-notebook-focus hover:shadow-md motion-reduce:transform-none motion-reduce:transition-none dark:bg-[var(--notebook-card-dark-bg)] ${
        (showColorPicker || showSpacePicker) ? 'z-30' : 'z-0'
      }`}
    >
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="min-w-0 flex-1">
            <h3 className="break-words text-base font-semibold leading-snug text-stone-900 dark:text-stone-100 line-clamp-2 [overflow-wrap:anywhere]">
              {note.title || 'Untitled Note'}
            </h3>
            {currentSpace && (
              <div className="mt-1 flex min-w-0 items-center gap-1 text-[11px] font-medium text-notebook-focus">
                <Folder className="h-3 w-3 shrink-0" />
                <span className="truncate">{currentSpace.name}</span>
              </div>
            )}
          </div>
          <button
            type="button"
            title={note.isPinned ? 'Unpin' : 'Pin note'}
            aria-label={note.isPinned ? 'Unpin' : 'Pin note'}
            onClick={(e) => {
              e.stopPropagation();
              onPinToggle(note);
            }}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-stone-600 transition-opacity hover:bg-black/5 hover:text-stone-900 focus-visible:opacity-100 dark:text-stone-300 dark:hover:bg-white/10 dark:hover:text-white ${
              note.isPinned ? 'opacity-100 text-stone-900 dark:text-white' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
            }`}
          >
            <Pin className={`w-4 h-4 ${note.isPinned ? 'fill-stone-900 dark:fill-stone-100' : ''}`} />
          </button>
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
                    <div key={b.id} className="space-y-0.5">
                      {items.slice(0, 2).map((it: any) => (
                        <div key={it.id} className="flex items-center gap-1.5 text-xs text-stone-700 dark:text-stone-300">
                          <span className="w-3.5 h-3.5 rounded-md border border-stone-400 dark:border-stone-500 bg-transparent flex items-center justify-center text-[9px] text-stone-700 dark:text-stone-300 shrink-0">
                            {it.checked ? '✓' : ''}
                          </span>
                          <span className={`line-clamp-1 ${it.checked ? 'line-through text-stone-400 dark:text-stone-500' : ''}`}>{it.text}</span>
                        </div>
                      ))}
                    </div>
                  );
                }
                if (b.type === 'table') {
                  return <p key={b.id} className="text-xs text-stone-500 dark:text-stone-400 italic">Table ({parsed.columns?.length || 0} cols)</p>;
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
                    if (!nb) return <span className="text-stone-400 dark:text-stone-500 italic">Empty</span>;
                    const c = nb.content || {};
                    if (nb.type === 'text') return <span className="line-clamp-2">{c.text || '...'}</span>;
                    if (nb.type === 'checklist') return <span className="line-clamp-1">{c.items?.[0]?.text || 'Checklist'}</span>;
                    if (nb.type === 'table') return <span className="italic">Table</span>;
                    if (nb.type === 'image') return <span className="italic">Image</span>;
                    if (nb.type === 'toggle') return <span className="line-clamp-1">{c.title || 'Toggle'}</span>;
                    return null;
                  };
                  return (
                    <div key={b.id} className="grid grid-cols-2 gap-1.5 text-xs text-stone-600 dark:text-stone-300">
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
          <p className="text-xs italic text-stone-600 dark:text-stone-300">Empty note</p>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-black/10 pt-2 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 dark:border-white/15">
        <div className="flex items-center gap-1">
          <div className="relative">
            <button
              type="button"
              title="Change color"
              aria-label="Change color"
              onClick={(e) => {
                e.stopPropagation();
                setShowColorPicker(!showColorPicker);
              }}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-stone-700 transition hover:bg-black/5 hover:text-stone-900 focus-visible:opacity-100 dark:text-stone-200 dark:hover:bg-white/10 dark:hover:text-white"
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
                <div className="absolute bottom-11 left-0 z-50">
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

          {onMoveNote && (
            <div className="relative">
              <button
                type="button"
                title="Move to space"
                aria-label="Move to space"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSpacePicker(!showSpacePicker);
                }}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-stone-700 transition hover:bg-black/5 hover:text-stone-900 focus-visible:opacity-100 dark:text-stone-200 dark:hover:bg-white/10 dark:hover:text-white"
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
                    className="absolute bottom-11 left-0 z-50 w-48 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl shadow-lg p-1.5 text-xs text-stone-800 dark:text-stone-200 max-h-56 overflow-y-auto"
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
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            title={note.isArchived ? 'Unarchive' : 'Archive'}
            aria-label={note.isArchived ? 'Unarchive' : 'Archive'}
            onClick={(e) => {
              e.stopPropagation();
              onArchiveToggle(note);
            }}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-stone-700 transition hover:bg-black/5 hover:text-stone-900 focus-visible:opacity-100 dark:text-stone-200 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <Archive className="w-3.5 h-3.5" />
          </button>
          {onDelete && (
            <button
              type="button"
              title="Delete note"
              aria-label="Delete note"
              onClick={(e) => {
                e.stopPropagation();
                if (window.confirm(`Delete "${note.title || 'Untitled Note'}"?`)) {
                  onDelete(note);
                }
              }}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-stone-700 transition hover:bg-red-50 hover:text-red-600 focus-visible:opacity-100 dark:text-stone-200 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
