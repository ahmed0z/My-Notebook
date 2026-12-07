import React, { useState } from 'react';
import {
  StickyNote,
  Archive,
  Settings,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  FileText,
  Plus
} from 'lucide-react';
import { SpaceDto, NoteDto } from '@notebook/shared';
import { SpaceSelector, getSpaceDotColor } from './SpaceSelector';
import { Avatar } from './Avatar';
import { useAuth } from '../context/AuthContext';
import { useTheme, ACCENT_PALETTES, AccentColor } from '../context/ThemeContext';

export interface SideMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (page: 'home' | 'archive' | 'settings') => void;
  currentPage: 'home' | 'archive' | 'settings';
  spaces?: SpaceDto[];
  notes?: NoteDto[];
  activeSpaceId?: string | null;
  selectedNoteId?: string | null;
  onSelectSpace?: (spaceId: string | null) => void;
  onSelectNote?: (note: NoteDto) => void;
  onCreateSpace?: (name: string, parentSpaceId?: string | null) => Promise<void>;
  onUpdateSpace?: (id: string, updates: { name?: string; parentSpaceId?: string | null }) => Promise<void>;
  onDeleteSpace?: (id: string) => Promise<void>;
  onCreateNote?: (spaceId?: string | null) => void;
}

interface NavItem {
  id: 'home' | 'archive' | 'settings';
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Notes', icon: StickyNote },
  { id: 'archive', label: 'Archive', icon: Archive },
  { id: 'settings', label: 'Settings', icon: Settings }
];

interface SpaceNode {
  space: SpaceDto;
  children: SpaceNode[];
}

function buildSpaceTree(spaces: SpaceDto[]): SpaceNode[] {
  const map = new Map<string, SpaceNode>();
  for (const s of spaces) {
    map.set(s.id, { space: s, children: [] });
  }
  const roots: SpaceNode[] = [];
  for (const s of spaces) {
    const node = map.get(s.id)!;
    if (s.parentSpaceId && map.has(s.parentSpaceId)) {
      map.get(s.parentSpaceId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

export const SideMenu: React.FC<SideMenuProps> = ({
  isOpen,
  onClose,
  onNavigate,
  currentPage,
  spaces = [],
  notes = [],
  activeSpaceId = null,
  selectedNoteId = null,
  onSelectSpace,
  onSelectNote,
  onCreateSpace,
  onUpdateSpace,
  onDeleteSpace,
  onCreateNote
}) => {
  const { username, avatarUrl } = useAuth();
  const { accent, setAccent, isDark } = useTheme();
  const [collapsedFolderIds, setCollapsedFolderIds] = useState<Set<string>>(new Set());

  const toggleFolder = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCollapsedFolderIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const activeNotes = notes.filter(n => !n.isArchived);
  const tree = buildSpaceTree(spaces);
  const unassignedNotes = activeNotes.filter(n => !n.spaceId);

  const handleNoteClick = (note: NoteDto) => {
    if (onSelectNote) {
      onSelectNote(note);
    }
    // Only close drawer on mobile viewports (< 768px)
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      onClose();
    }
  };

  const handleSpaceClick = (spaceId: string | null) => {
    if (onSelectSpace) {
      onSelectSpace(spaceId);
      onNavigate('home');
    }
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      onClose();
    }
  };

  const renderNoteItem = (n: NoteDto, depth: number) => {
    const isActive = n.id === selectedNoteId;
    return (
      <button
        key={n.id}
        type="button"
        onClick={() => handleNoteClick(n)}
        style={{ paddingLeft: `${(depth + 1) * 14 + 10}px` }}
        className={`w-full flex items-center gap-2 py-1.5 pr-2.5 rounded-[9px] text-xs transition text-left group ${
          isActive
            ? 'bg-[var(--soft)] text-[var(--ink)] font-semibold'
            : 'text-[var(--muted)] hover:bg-[var(--soft)] hover:text-[var(--ink)]'
        }`}
      >
        <FileText className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[var(--accent)]' : 'text-[var(--muted)] group-hover:text-[var(--ink)]'}`} />
        <span className="truncate flex-1">{n.title || 'Untitled Note'}</span>
      </button>
    );
  };

  const renderSpaceNode = (node: SpaceNode, depth = 0) => {
    const isCollapsed = collapsedFolderIds.has(node.space.id);
    const folderNotes = activeNotes.filter(n => n.spaceId === node.space.id);
    const isSpaceActive = activeSpaceId === node.space.id;

    return (
      <div key={node.space.id} className="space-y-0.5">
        <div
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
          className={`group flex items-center justify-between py-1.5 pr-2 rounded-[9px] text-xs font-medium transition cursor-pointer ${
            isSpaceActive && !selectedNoteId
              ? 'bg-[var(--soft)] text-[var(--ink)] font-semibold'
              : 'text-[var(--muted)] hover:bg-[var(--soft)] hover:text-[var(--ink)]'
          }`}
        >
          <div
            className="flex items-center gap-1.5 min-w-0 flex-1"
            onClick={() => handleSpaceClick(node.space.id)}
          >
            <button
              type="button"
              aria-label={`Toggle ${node.space.name} folder`}
              onClick={(e) => toggleFolder(node.space.id, e)}
              className="p-0.5 rounded text-[var(--muted)] hover:text-[var(--ink)]"
            >
              {isCollapsed ? (
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>
            <span
              className="dot w-[10px] h-[10px] rounded-[3px] shrink-0 mx-[3.5px]"
              style={{ backgroundColor: getSpaceDotColor(node.space.id) }}
              aria-hidden="true"
            />
            <span className="truncate">
              {node.space.name}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <span className="text-[10px] text-[var(--muted)] font-mono px-1">
              {folderNotes.length}
            </span>
            {onCreateNote && (
              <button
                type="button"
                title={`New note in ${node.space.name}`}
                aria-label={`New note in ${node.space.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onCreateNote(node.space.id);
                }}
                className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 p-0.5 rounded hover:bg-[var(--soft)] text-[var(--muted)] hover:text-[var(--ink)] transition"
              >
                <Plus className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Space notes when expanded */}
        {!isCollapsed && (
          <div className="space-y-0.5">
            {folderNotes.map(n => renderNoteItem(n, depth))}
            {node.children.map(child => renderSpaceNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Backdrop overlay for mobile drawer */}
      {isOpen && (
        <div
          data-testid="side-menu-backdrop"
          className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 md:hidden transition-opacity animate-in fade-in duration-200"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Persistent Master Sidebar */}
      <aside
        data-testid="side-menu"
        aria-label="Main Navigation"
        className={`z-50 transition-transform duration-300 ease-in-out motion-reduce:transition-none ${
          isOpen
            ? 'fixed top-0 bottom-0 left-0 p-3 w-[284px] md:sticky md:top-0 md:h-screen md:w-[272px] md:shrink-0 md:py-3 md:pl-3 md:pr-0 translate-x-0'
            : 'fixed top-0 bottom-0 left-0 p-3 w-[284px] -translate-x-full'
        }`}
      >
        <div className="glass isolate h-full w-full md:w-[260px] rounded-[22px] p-4 shadow-[var(--shadow)] dark:bg-[rgba(14,15,19,0.6)] flex flex-col gap-[18px] text-[var(--ink)]">
          {/* Brand Header */}
          <div className="brand flex items-center justify-between px-1">
            <div className="flex items-center gap-2.5">
              <div
                className="mark w-7 h-7 rounded-[9px] shrink-0"
                style={{ background: 'linear-gradient(140deg, #9db4ff, #c9b5f5 60%, #f6cdbd)' }}
                aria-hidden="true"
              />
              <span className="text-[18px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                NoteBook
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              title="Collapse menu"
              aria-label="Collapse menu"
              className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--soft)] transition"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Items & Spaces Tree */}
          <nav className="flex-1 space-y-[18px] overflow-y-auto custom-scrollbar pr-0.5">
            {/* Top Level Nav Items */}
            <div className="nav flex flex-col gap-0.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = currentPage === item.id && !selectedNoteId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => {
                      onNavigate(item.id);
                      if (item.id === 'home' && onSelectSpace) {
                        onSelectSpace(null);
                      }
                      onClose();
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-[7px] rounded-[9px] text-sm text-left transition ${
                      isActive
                        ? 'bg-[var(--soft)] text-[var(--ink)] font-semibold'
                        : 'text-[var(--ink)] font-medium hover:bg-[var(--soft)]'
                    }`}
                  >
                    <Icon className="ico w-4 h-4 shrink-0 text-[var(--accent)]" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Spaces Section */}
            <div className="space-y-1">
              <div className="sec flex items-center justify-between px-2.5 pb-1 text-xs font-semibold text-[var(--muted)]">
                <span>Spaces</span>
                {onCreateNote && (
                  <button
                    type="button"
                    title="Create new note"
                    aria-label="Create new note"
                    onClick={() => onCreateNote(null)}
                    className="p-1 rounded hover:bg-[var(--soft)] text-[var(--muted)] hover:text-[var(--ink)] transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="space-y-0.5">
                {tree.map(node => renderSpaceNode(node, 0))}
              </div>

              {/* Unassigned / General Notes */}
              {unassignedNotes.length > 0 && (
                <div className="pt-2">
                  <div className="px-2.5 py-1 text-[10px] font-semibold text-[var(--muted)] uppercase tracking-wider">
                    General Notes
                  </div>
                  <div className="space-y-0.5">
                    {unassignedNotes.map(n => renderNoteItem(n, 0))}
                  </div>
                </div>
              )}
            </div>

            {/* Manage Spaces Selector if provided */}
            {onSelectSpace && onCreateSpace && (
              <div className="pt-2 border-t border-[var(--line)]">
                <SpaceSelector
                  spaces={spaces}
                  activeSpaceId={activeSpaceId}
                  onSelectSpace={(spaceId) => {
                    onSelectSpace(spaceId);
                    onNavigate('home');
                    if (typeof window !== 'undefined' && window.innerWidth < 768) {
                      onClose();
                    }
                  }}
                  onCreateSpace={onCreateSpace || (async () => {})}
                  onUpdateSpace={onUpdateSpace || (async () => {})}
                  onDeleteSpace={onDeleteSpace || (async () => {})}
                />
              </div>
            )}

            {/* Accent Selector */}
            <div className="space-y-1.5">
              <div className="sec px-2.5 pb-0.5 text-xs font-semibold text-[var(--muted)]">
                Accent
              </div>
              <div className="acc flex items-center gap-2 px-2.5 py-0.5">
                {(Object.entries(ACCENT_PALETTES) as [AccentColor, { light: string; dark: string; label: string }][]).map(
                  ([key, palette]) => {
                    const color = isDark ? palette.dark : palette.light;
                    const isSelected = accent === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-label={`${key} accent`}
                        aria-pressed={isSelected}
                        title={palette.label}
                        onClick={() => setAccent(key)}
                        style={{
                          backgroundColor: color,
                          ['--c' as string]: color,
                        }}
                        className={`w-[22px] h-[22px] rounded-full transition-shadow ${
                          isSelected
                            ? 'shadow-[0_0_0_2px_var(--solid),0_0_0_4px_var(--c)]'
                            : 'shadow-[0_0_0_1px_var(--line)]'
                        }`}
                      />
                    );
                  }
                )}
              </div>
            </div>
          </nav>

          {/* Footer Profile (.me) */}
          <div className="me mt-auto flex items-center gap-2.5 p-2 rounded-xl bg-[var(--soft)]">
            <Avatar avatarUrl={avatarUrl} username={username} size="md" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[var(--ink)] truncate">
                {username || 'NoteBook User'}
              </p>
              <p className="text-[11px] text-[var(--muted)] truncate">
                {spaces.length} spaces
              </p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
