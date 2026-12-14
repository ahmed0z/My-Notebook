import React, { useState, useEffect, useRef } from 'react';
import { NoteDto, SpaceDto } from '@notebook/shared';
import {
  MoreVertical,
  Archive,
  ArchiveRestore,
  Trash2,
  FolderInput,
  Folder,
  ChevronRight,
  ChevronLeft,
  Check,
  Maximize2,
  PanelRight,
  Layers,
  Share2,
  ALargeSmall,
  Palette
} from 'lucide-react';
import { useConfirmDialog } from '../../context/ConfirmContext';
import { useDesktopPillPin } from '../../api/desktop';
import { KEEP_COLORS } from '../ColorPicker';

export interface NoteActionsMenuProps {
  note: NoteDto;
  spaces: SpaceDto[];
  onArchiveToggle: () => void;
  onDelete: () => void;
  onMoveToSpace: (spaceId: string | null) => void;
  onShare?: () => void;
  isFullWidth?: boolean;
  onToggleFullWidth?: (fullWidth: boolean) => void;
  isStickyMode?: boolean;
  alwaysOnTop?: boolean;
  onToggleAlwaysOnTop?: () => void;
  onToggleFormattingBar?: () => void;
  isFormattingBarOpen?: boolean;
  onSelectColor?: (hex: string) => void;
  selectedColor?: string;
}

export const NoteActionsMenu: React.FC<NoteActionsMenuProps> = ({
  note,
  spaces = [],
  onArchiveToggle,
  onDelete,
  onMoveToSpace,
  onShare,
  isFullWidth = false,
  onToggleFullWidth,
  isStickyMode = false,
  alwaysOnTop = false,
  onToggleAlwaysOnTop,
  onToggleFormattingBar,
  isFormattingBarOpen = false,
  onSelectColor,
  selectedColor
}) => {
  const isOwner = !note.accessLevel || note.accessLevel === 'owner';
  const isViewOnly = note.accessLevel === 'view';
  const [isOpen, setIsOpen] = useState(false);
  const [showFolderSubmenu, setShowFolderSubmenu] = useState(false);
  const { confirm, confirmDialogElement } = useConfirmDialog();
  const { isDesktop, isPinnedToPill, togglePinToPill } = useDesktopPillPin(note.id);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setShowFolderSubmenu(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (showFolderSubmenu) {
          setShowFolderSubmenu(false);
        } else {
          setIsOpen(false);
        }
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, showFolderSubmenu]);

  const handleDelete = async () => {
    setIsOpen(false);
    const confirmed = await confirm({
      title: 'Delete note',
      message: `Delete "${note.title || 'Untitled Note'}"? This action cannot be undone.`,
      confirmLabel: 'Delete',
      tone: 'danger',
    });
    if (confirmed) {
      onDelete();
    }
  };

  const handleArchive = async () => {
    setIsOpen(false);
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
    onArchiveToggle();
  };

  if (!isOwner && !onToggleFullWidth && !isDesktop && !isStickyMode) {
    return null;
  }

  const handleSelectSpace = (spaceId: string | null) => {
    onMoveToSpace(spaceId);
    setShowFolderSubmenu(false);
    setIsOpen(false);
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        title="Note options"
        aria-label="Note options"
        aria-haspopup="true"
        aria-expanded={isOpen}
        onClick={() => {
          setIsOpen(!isOpen);
          setShowFolderSubmenu(false);
        }}
        className="p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 transition flex items-center justify-center min-w-[36px] min-h-[36px]"
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {isOpen && (
        <div
          data-testid="note-actions-menu-dropdown"
          className="absolute right-0 top-11 z-50 w-52 bg-white dark:bg-stone-900 border border-stone-200/90 dark:border-stone-800 rounded-2xl shadow-xl p-1.5 text-xs text-stone-800 dark:text-stone-200 space-y-0.5 animate-in fade-in zoom-in-95 duration-100"
        >
          {!showFolderSubmenu ? (
            <>
              {/* Notion-style Full Width Toggle */}
              {!isStickyMode && onToggleFullWidth && (
                <>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => onToggleFullWidth(!isFullWidth)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onToggleFullWidth(!isFullWidth);
                      }
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800/80 transition text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <Maximize2 className="w-4 h-4 text-stone-500 shrink-0" />
                      <span>Full width</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-label="Toggle full width"
                      aria-checked={isFullWidth}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFullWidth(!isFullWidth);
                      }}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        isFullWidth ? 'bg-amber-600 dark:bg-amber-500' : 'bg-stone-300 dark:bg-stone-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                          isFullWidth ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                  <div className="h-px bg-stone-100 dark:bg-stone-800 my-1" />
                </>
              )}

              {/* Sticky Mode: Text Formatting & Color Palette */}
              {isStickyMode && !isViewOnly && (
                <>
                  {onToggleFormattingBar && (
                    <button
                      type="button"
                      onClick={() => {
                        onToggleFormattingBar();
                        setIsOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800/80 transition text-left"
                    >
                      <div className="flex items-center gap-2">
                        <ALargeSmall
                          className={`w-4 h-4 shrink-0 ${
                            isFormattingBarOpen
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-stone-500'
                          }`}
                        />
                        <span>Text formatting</span>
                      </div>
                      {isFormattingBarOpen && (
                        <span className="inline-block h-2 w-2 rounded-full bg-amber-500" />
                      )}
                    </button>
                  )}

                  {onSelectColor && (
                    <div
                      data-testid="sticky-menu-color-palette"
                      className="px-2.5 py-2 space-y-1.5"
                    >
                      <div className="flex items-center gap-2 text-[11px] font-medium text-stone-500 dark:text-stone-400">
                        <Palette className="w-3.5 h-3.5 shrink-0" />
                        <span>Color</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {KEEP_COLORS.map((c) => {
                          const isSelected =
                            (selectedColor || note.color || '#ffffff').toLowerCase() ===
                            c.hex.toLowerCase();
                          return (
                            <button
                              key={c.hex}
                              type="button"
                              title={c.name}
                              aria-label={c.name}
                              aria-pressed={isSelected}
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectColor(c.hex);
                                setIsOpen(false);
                              }}
                              className={`w-5 h-5 rounded-full flex items-center justify-center transition-transform hover:scale-110 ${
                                isSelected
                                  ? 'ring-2 ring-amber-400 ring-offset-1 ring-offset-stone-900'
                                  : 'border border-white/20'
                              }`}
                              style={{ backgroundColor: c.hex }}
                            >
                              {isSelected && (
                                <Check
                                  className={`w-2.5 h-2.5 stroke-[3] ${
                                    c.hex.toLowerCase() === '#2c2c2e'
                                      ? 'text-white'
                                      : 'text-stone-900'
                                  }`}
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  <div className="h-px bg-stone-100 dark:bg-stone-800 my-1" />
                </>
              )}

              {/* Desktop Floating Edge Bar Pin / Unpin */}
              {isDesktop && (
                <button
                  type="button"
                  onClick={() => {
                    void togglePinToPill();
                    setIsOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800/80 transition text-left"
                >
                  <PanelRight
                    className={`w-4 h-4 shrink-0 ${
                      isPinnedToPill ? 'text-amber-600 dark:text-amber-400' : 'text-stone-500'
                    }`}
                  />
                  <span>{isPinnedToPill ? 'Unpin from edge bar' : 'Pin to edge bar'}</span>
                </button>
              )}

              {/* Sticky Note Always on Top */}
              {isStickyMode && onToggleAlwaysOnTop && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={alwaysOnTop}
                  onClick={() => {
                    onToggleAlwaysOnTop();
                    setIsOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800/80 transition text-left"
                >
                  <div className="flex items-center gap-2">
                    <Layers
                      className={`w-4 h-4 shrink-0 ${
                        alwaysOnTop ? 'text-amber-600 dark:text-amber-400' : 'text-stone-500'
                      }`}
                    />
                    <span>Always on top</span>
                  </div>
                  <span
                    className={`inline-block h-2 w-2 rounded-full ${
                      alwaysOnTop ? 'bg-amber-500' : 'bg-stone-300 dark:bg-stone-600'
                    }`}
                  />
                </button>
              )}

              {/* Share (owner only) */}
              {isOwner && onShare && (
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onShare();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800/80 transition text-left"
                >
                  <Share2 className="w-4 h-4 text-stone-500 shrink-0" />
                  <span>Share note</span>
                </button>
              )}

              {isOwner && (
                <>
                  {/* Change Folder */}
                  <button
                    type="button"
                    onClick={() => setShowFolderSubmenu(true)}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800/80 transition text-left"
                  >
                    <div className="flex items-center gap-2">
                      <FolderInput className="w-4 h-4 text-stone-500 shrink-0" />
                      <span>Change folder</span>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-stone-400" />
                  </button>

                  {/* Archive / Unarchive */}
                  <button
                    type="button"
                    onClick={() => void handleArchive()}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800/80 transition text-left"
                  >
                    {note.isArchived ? (
                      <>
                        <ArchiveRestore className="w-4 h-4 text-stone-500 shrink-0" />
                        <span>Unarchive note</span>
                      </>
                    ) : (
                      <>
                        <Archive className="w-4 h-4 text-stone-500 shrink-0" />
                        <span>Archive note</span>
                      </>
                    )}
                  </button>

                  <div className="h-px bg-stone-100 dark:bg-stone-800 my-1" />

                  {/* Delete */}
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition text-left font-medium"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" />
                    <span>Delete note</span>
                  </button>
                </>
              )}
            </>
          ) : (
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setShowFolderSubmenu(false)}
                className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 font-semibold text-[11px] uppercase tracking-wider"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Back to options</span>
              </button>

              <div className="h-px bg-stone-100 dark:bg-stone-800 my-1" />

              <div className="max-h-48 overflow-y-auto custom-scrollbar space-y-0.5">
                <button
                  type="button"
                  onClick={() => handleSelectSpace(null)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800/80 transition text-left ${
                    !note.spaceId ? 'font-semibold text-amber-600 dark:text-amber-400' : ''
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <Folder className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                    <span className="truncate">No folder (General)</span>
                  </div>
                  {!note.spaceId && <Check className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />}
                </button>

                {spaces.map(s => {
                  const isCurrent = note.spaceId === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleSelectSpace(s.id)}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800/80 transition text-left ${
                        isCurrent ? 'font-semibold text-amber-600 dark:text-amber-400' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span className="truncate">{s.name}</span>
                      </div>
                      {isCurrent && <Check className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
      {confirmDialogElement}
    </div>
  );
};
