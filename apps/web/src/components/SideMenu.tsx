import React, { useState } from 'react';
import {
  StickyNote,
  Archive,
  Settings,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Folder,
  FolderOpen,
  FileText,
  Plus
} from 'lucide-react';
import { SpaceDto, NoteDto } from '@notebook/shared';
import { SpaceSelector } from './SpaceSelector';
import { Avatar } from './Avatar';
import { useAuth } from '../context/AuthContext';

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
        className={`w-full flex items-center gap-2 py-1.5 pr-2.5 rounded-xl text-xs transition text-left group ${
          isActive
            ? 'bg-amber-100/90 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 font-semibold shadow-xs'
            : 'text-notebook-muted hover:bg-notebook-canvas hover:text-notebook-ink'
        }`}
      >
        <FileText className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-amber-600 dark:text-amber-400' : 'text-notebook-muted group-hover:text-notebook-ink'}`} />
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
          className={`group flex items-center justify-between py-1.5 pr-2 rounded-xl text-xs font-medium transition cursor-pointer ${
            isSpaceActive && !selectedNoteId
            ? 'bg-notebook-canvas text-notebook-ink font-semibold'
              : 'text-notebook-muted hover:bg-notebook-canvas'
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
              className="p-0.5 rounded text-notebook-muted hover:text-notebook-ink"
            >
              {isCollapsed ? (
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>
            {isCollapsed ? (
              <Folder className="w-3.5 h-3.5 text-amber-500/80 shrink-0" />
            ) : (
              <FolderOpen className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            )}
            <span className="truncate">
              {node.space.name}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <span className="text-[10px] text-notebook-muted font-mono px-1">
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
                className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 p-0.5 rounded hover:bg-notebook-canvas text-notebook-muted hover:text-notebook-ink transition"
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
        className={`fixed top-0 bottom-0 left-0 w-64 bg-notebook-surface text-notebook-ink border-r border-notebook-border z-50 flex flex-col shadow-xl md:shadow-none transition-transform duration-300 ease-in-out motion-reduce:transition-none ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-notebook-border">
          <div className="flex items-center gap-2">
            <img src="/logo.png" alt="NoteBook" className="w-7 h-7 rounded-md shrink-0 object-contain" />
            <span className="text-lg font-bold tracking-tight text-notebook-ink">
              NoteBook
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Collapse menu"
            aria-label="Collapse menu"
            className="p-1.5 rounded-lg text-notebook-muted hover:text-notebook-ink hover:bg-notebook-canvas transition"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Items & Notion-style Tree */}
        <nav className="flex-1 px-3 py-4 space-y-4 overflow-y-auto custom-scrollbar">
          {/* Top Level Nav Items */}
          <div className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = currentPage === item.id && !selectedNoteId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onNavigate(item.id);
                    if (item.id === 'home' && onSelectSpace) {
                      onSelectSpace(null);
                    }
                    onClose();
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                    isActive
                      ? 'bg-notebook-canvas text-notebook-ink font-semibold shadow-sm'
                      : 'text-notebook-muted hover:bg-notebook-canvas hover:text-notebook-ink'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-notebook-ink' : 'text-notebook-muted'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Hierarchical Notion-style Spaces Tree with Nested Notes */}
          <div className="pt-3 border-t border-notebook-border space-y-2">
            <div className="flex items-center justify-between px-2 text-[11px] font-semibold text-notebook-muted uppercase tracking-wider">
              <span>Spaces</span>
              {onCreateNote && (
                <button
                  type="button"
                  title="Create new note"
                  aria-label="Create new note"
                  onClick={() => onCreateNote(null)}
                  className="p-1 rounded hover:bg-notebook-canvas text-notebook-muted hover:text-notebook-ink transition"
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
                <div className="px-2 py-1 text-[10px] font-semibold text-notebook-muted uppercase tracking-wider">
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
            <div className="pt-3 border-t border-notebook-border">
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
        </nav>

        {/* Footer info & Profile */}
        <div className="px-4 py-3 border-t border-notebook-border flex items-center gap-2.5">
          <Avatar avatarUrl={avatarUrl} username={username} size="md" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-notebook-ink truncate">
              {username || 'NoteBook User'}
            </p>
            <div className="flex items-center justify-between gap-1 text-[11px] text-notebook-muted">
              <span className="truncate">Personal Workspace</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-notebook-canvas text-notebook-muted font-medium shrink-0">v0.1.3 Beta</span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
