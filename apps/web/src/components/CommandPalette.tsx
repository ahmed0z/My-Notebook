import React, { useState, useEffect, useRef, useMemo } from 'react';
import { NoteDto, SpaceDto } from '@notebook/shared';
import { Plus, FileText, Moon, Archive, Settings } from 'lucide-react';

export interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  notes: NoteDto[];
  spaces: SpaceDto[];
  onSelectNote: (note: NoteDto) => void;
  onCreateNote: () => void;
  onToggleTheme: () => void;
  onNavigate: (page: 'home' | 'archive' | 'settings') => void;
}

interface PaletteItem {
  id: string;
  label: string;
  badge?: string;
  icon: React.ReactNode;
  action: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  notes,
  spaces,
  onSelectNote,
  onCreateNote,
  onToggleTheme,
  onNavigate,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const spaceNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of spaces) {
      map.set(s.id, s.name);
    }
    return map;
  }, [spaces]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
      inputRef.current?.focus();
    }
  }, [isOpen]);

  // Capture Escape while palette is open so it closes cleanly without propagating to underlying modals.
  useEffect(() => {
    if (!isOpen) return;
    const handleCaptureKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleCaptureKeyDown, true);
    return () => window.removeEventListener('keydown', handleCaptureKeyDown, true);
  }, [isOpen, onClose]);

  const items: PaletteItem[] = useMemo(() => {
    const q = query.trim().toLowerCase();

    const newNoteCmd: PaletteItem = {
      id: 'cmd-new-note',
      label: 'New note',
      badge: 'N',
      icon: <Plus className="w-4 h-4 shrink-0" />,
      action: () => {
        onCreateNote();
        onClose();
      },
    };

    const otherCmds: PaletteItem[] = [
      {
        id: 'cmd-switch-theme',
        label: 'Switch theme',
        badge: 'T',
        icon: <Moon className="w-4 h-4 shrink-0" />,
        action: () => {
          onToggleTheme();
          onClose();
        },
      },
      {
        id: 'cmd-archive',
        label: 'Archive',
        icon: <Archive className="w-4 h-4 shrink-0" />,
        action: () => {
          onNavigate('archive');
          onClose();
        },
      },
      {
        id: 'cmd-settings',
        label: 'Settings',
        icon: <Settings className="w-4 h-4 shrink-0" />,
        action: () => {
          onNavigate('settings');
          onClose();
        },
      },
    ];

    const matchingNotes: PaletteItem[] = notes
      .filter((note) => !note.isArchived)
      .filter((note) => {
        if (!q) return true;
        const title = (note.title || 'Untitled').toLowerCase();
        return title.includes(q);
      })
      .slice(0, 8)
      .map((note) => ({
        id: `note-${note.id}`,
        label: note.title || 'Untitled',
        badge: note.spaceId ? spaceNameById.get(note.spaceId) : undefined,
        icon: <FileText className="w-4 h-4 shrink-0" />,
        action: () => {
          onSelectNote(note);
          onClose();
        },
      }));

    const matchesQuery = (item: PaletteItem) =>
      !q || item.label.toLowerCase().includes(q);

    const result: PaletteItem[] = [];
    if (matchesQuery(newNoteCmd)) result.push(newNoteCmd);
    result.push(...matchingNotes);
    result.push(...otherCmds.filter(matchesQuery));
    return result;
  }, [query, notes, spaceNameById, onCreateNote, onSelectNote, onToggleTheme, onNavigate, onClose]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!isOpen) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && ['z', 'y'].includes((e.key || '').toLowerCase())) {
      e.stopPropagation();
      e.nativeEvent?.stopPropagation?.();
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent?.stopPropagation?.();
      onClose();
      return;
    }

    if (items.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent?.stopPropagation?.();
      setActiveIndex((prev) => (prev + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent?.stopPropagation?.();
      setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent?.stopPropagation?.();
      const item = items[activeIndex];
      if (item) {
        item.action();
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[var(--overlay)] grid place-items-start justify-center pt-[14vh]"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onKeyDown={handleKeyDown}
        className="w-[min(560px,92vw)] bg-[var(--surface)] border border-[var(--border)] rounded-[20px] shadow-[var(--shadow-dialog)] overflow-hidden"
      >
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search notes or run a command"
          className="w-full border-0 border-b border-[var(--divider)] bg-transparent px-5 py-4 text-[17px] text-[var(--ink)] placeholder:text-[var(--muted)] outline-none focus:outline-none"
        />

        <ul className="list-none m-0 p-1.5 max-h-[60vh] overflow-y-auto">
          {items.length === 0 ? (
            <li className="px-3 py-4 text-sm text-[var(--muted)] text-center">
              No matching notes or commands
            </li>
          ) : (
            items.map((item, idx) => {
              const isActive = idx === activeIndex;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={item.action}
                    onMouseEnter={() => setActiveIndex(idx)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-[10px] text-left text-sm text-[var(--ink)] transition ${
                      isActive
                        ? 'bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] ring-1 ring-[color-mix(in_srgb,var(--accent)_35%,transparent)]'
                        : 'hover:bg-[var(--subtle)]'
                    }`}
                  >
                    <span className={isActive ? 'text-[var(--accent)]' : 'text-[var(--muted)]'}>{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                    {item.badge && (
                      <small className="ml-auto text-xs text-[var(--muted)] shrink-0">
                        {item.badge}
                      </small>
                    )}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
};
