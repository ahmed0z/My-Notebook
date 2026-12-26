import React, { useState } from 'react';
import {
  StickyNote,
  Archive,
  Settings,
  ChevronRight,
  ChevronDown,
  FileText,
  Plus,
  Users,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import { SpaceDto, NoteDto } from '@notebook/shared';
import { SpaceSelector, getSpaceDotColor } from './SpaceSelector';
import { Avatar } from './Avatar';
import { useAuth } from '../context/AuthContext';

export interface SideMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (page: 'home' | 'shared' | 'archive' | 'settings') => void;
  currentPage: 'home' | 'shared' | 'archive' | 'settings';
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
  onLogout?: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  sharedCount?: number;
  archivedCount?: number;
}

interface NavItem {
  id: 'home' | 'shared' | 'archive';
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Notes', icon: StickyNote },
  { id: 'shared', label: 'Shared with me', icon: Users },
  { id: 'archive', label: 'Archive', icon: Archive },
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

function isMobileViewport(): boolean {
  return typeof window !== 'undefined' && window.innerWidth < 768;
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
  onCreateNote,
  onLogout,
  isCollapsed = false,
  onToggleCollapse,
  sharedCount,
  archivedCount,
}) => {
  const { username, avatarUrl, logout } = useAuth();
  const [collapsedFolderIds, setCollapsedFolderIds] = useState<Set<string>>(new Set());
  const [spacesSectionCollapsed, setSpacesSectionCollapsed] = useState(false);

  const handleLogout = () => {
    if (onLogout) {
      onLogout();
    } else {
      logout();
    }
    if (isMobileViewport()) {
      onClose();
    }
  };

  const handleCollapseToggle = () => {
    if (onToggleCollapse) {
      onToggleCollapse();
    } else {
      onClose();
    }
  };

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

  const activeNotes = notes.filter(n => !n.isArchived && (!n.accessLevel || n.accessLevel === 'owner'));
  const resolvedSharedCount =
    sharedCount !== undefined
      ? sharedCount
      : notes.filter(n => !n.isArchived && n.accessLevel && n.accessLevel !== 'owner').length;
  const resolvedArchivedCount =
    archivedCount !== undefined
      ? archivedCount
      : notes.filter(n => n.isArchived && (!n.accessLevel || n.accessLevel === 'owner')).length;

  const navCounts: Record<'home' | 'shared' | 'archive', number> = {
    home: activeNotes.length,
    shared: resolvedSharedCount,
    archive: resolvedArchivedCount,
  };

  const tree = buildSpaceTree(spaces);
  const unassignedNotes = activeNotes.filter(n => !n.spaceId);

  const handleNavClick = (page: 'home' | 'shared' | 'archive' | 'settings') => {
    onNavigate(page);
    if (page === 'home' && onSelectSpace) {
      onSelectSpace(null);
    }
    if (isMobileViewport()) {
      onClose();
    }
  };

  const handleNoteClick = (note: NoteDto) => {
    if (onSelectNote) {
      onSelectNote(note);
    }
    if (isMobileViewport()) {
      onClose();
    }
  };

  const handleSpaceClick = (spaceId: string | null) => {
    if (onSelectSpace) {
      onSelectSpace(spaceId);
      onNavigate('home');
    }
    if (isMobileViewport()) {
      onClose();
    }
  };

  const handleCreateNoteClick = (spaceId?: string | null) => {
    onCreateNote?.(spaceId);
    if (isMobileViewport()) {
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
        className={`w-full flex items-center gap-2 py-1.5 pr-2.5 rounded-[9px] text-xs transition-colors text-left group ${
          isActive
            ? 'bg-[var(--surface)] shadow-[var(--shadow-raised)] text-[var(--ink)] font-semibold'
            : 'text-[var(--muted)] hover:bg-[var(--subtle)] hover:text-[var(--ink)]'
        }`}
      >
        <FileText className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[var(--accent)]' : 'text-[var(--muted)] group-hover:text-[var(--ink)]'}`} />
        <span className="truncate flex-1">{n.title || 'Untitled Note'}</span>
      </button>
    );
  };

  const renderSpaceNode = (node: SpaceNode, depth = 0) => {
    const isFolderCollapsed = collapsedFolderIds.has(node.space.id);
    const folderNotes = activeNotes.filter(n => n.spaceId === node.space.id);
    const isSpaceActive = activeSpaceId === node.space.id;

    return (
      <div key={node.space.id} className="space-y-0.5">
        <div
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
          className={`group flex items-center justify-between py-1.5 pr-2 rounded-[9px] text-xs font-medium transition-colors cursor-pointer ${
            isSpaceActive && !selectedNoteId
              ? 'bg-[var(--surface)] shadow-[var(--shadow-raised)] text-[var(--ink)] font-semibold'
              : 'text-[var(--muted)] hover:bg-[var(--subtle)] hover:text-[var(--ink)]'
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
              {isFolderCollapsed ? (
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>
            <span
              className="dot w-[9px] h-[9px] rounded-[3px] shrink-0 mx-[3px]"
              style={{ backgroundColor: getSpaceDotColor(node.space.id) }}
              aria-hidden="true"
            />
            <span className="truncate">{node.space.name}</span>
          </div>

          <div className="flex items-center gap-1">
            <span className="text-[11px] font-mono tabular-nums text-[var(--muted)] px-1 group-hover:hidden group-focus-within:hidden">
              {folderNotes.length}
            </span>
            {onCreateNote && (
              <button
                type="button"
                title={`New note in ${node.space.name}`}
                aria-label={`New note in ${node.space.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  handleCreateNoteClick(node.space.id);
                }}
                className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 p-0.5 rounded hover:bg-[var(--subtle)] text-[var(--muted)] hover:text-[var(--ink)] transition-opacity"
              >
                <Plus className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {!isFolderCollapsed && (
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
          className="fixed inset-0 bg-[var(--overlay)] z-40 md:hidden transition-opacity"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Anchor Permanent Collapsible Sidebar / Mobile Overlay Drawer */}
      <aside
        data-testid="side-menu"
        aria-label="Main Navigation"
        className={`fixed top-0 bottom-0 left-0 z-50 h-screen bg-[var(--sidebar)] border-r border-[var(--divider)] flex flex-col text-[var(--ink)] transition-[transform,width] duration-200 ease-in-out motion-reduce:transition-none md:sticky md:top-0 md:translate-x-0 md:shrink-0 ${
          isCollapsed ? 'w-[64px]' : 'w-[248px]'
        } ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        {isCollapsed ? (
          <div className="flex flex-col items-center h-full py-3.5 px-2 gap-3">
            {/* Brand Logo */}
            <img
              src="/logo.png"
              alt="NoteBook"
              className="w-7 h-7 rounded-[8px] shrink-0 object-contain"
              title="NoteBook"
            />

            {/* Expand Rail Button (top) */}
            <button
              type="button"
              onClick={handleCollapseToggle}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              className="w-9 h-9 rounded-[10px] flex items-center justify-center text-[var(--muted)] hover:bg-[var(--subtle)] hover:text-[var(--ink)] transition-colors shrink-0"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>

            {/* New note inverse CTA */}
            <button
              type="button"
              onClick={() => handleCreateNoteClick(activeSpaceId)}
              title="New note"
              aria-label="New note"
              className="w-9 h-9 rounded-[10px] bg-[var(--inverse)] text-[var(--on-inverse)] flex items-center justify-center transition hover:opacity-90 active:scale-95 motion-reduce:transition-none shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>

            {/* Primary Nav Icons */}
            <nav
              data-testid="side-menu-primary-nav"
              className="flex flex-col items-center gap-1 w-full"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = currentPage === item.id && !selectedNoteId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={item.label}
                    aria-label={item.label}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => handleNavClick(item.id)}
                    className={`w-9 h-9 rounded-[10px] flex items-center justify-center transition-colors ${
                      isActive
                        ? 'bg-[var(--surface)] shadow-[var(--shadow-raised)] text-[var(--accent)]'
                        : 'text-[var(--muted)] hover:bg-[var(--subtle)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                  </button>
                );
              })}
            </nav>

            <div className="flex-1" />

            <div className="w-8 border-t border-[var(--divider)]" />

            {/* Collapsed Footer Profile */}
            <div
              data-testid="side-menu-footer"
              className="flex flex-col items-center gap-1.5"
            >
              <div title={username || 'NoteBook User'}>
                <Avatar avatarUrl={avatarUrl} username={username} size="sm" />
              </div>
              <button
                type="button"
                onClick={() => handleNavClick('settings')}
                title="Settings"
                aria-label="Settings"
                aria-current={currentPage === 'settings' ? 'page' : undefined}
                className={`w-9 h-9 rounded-[10px] flex items-center justify-center transition-colors ${
                  currentPage === 'settings'
                    ? 'bg-[var(--surface)] shadow-[var(--shadow-raised)] text-[var(--accent)]'
                    : 'text-[var(--muted)] hover:bg-[var(--subtle)] hover:text-[var(--ink)]'
                }`}
              >
                <Settings className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
                className="w-9 h-9 rounded-[10px] flex items-center justify-center text-[var(--muted)] hover:bg-[var(--subtle)] hover:text-[var(--danger)] transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col h-full">
            {/* Brand Header with top Collapse button */}
            <div className="flex items-center justify-between px-4 pt-4 pb-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src="/logo.png"
                  alt="NoteBook"
                  className="w-7 h-7 rounded-[8px] shrink-0 object-contain"
                />
                <span className="text-[17px] font-bold tracking-[-0.025em] text-[var(--ink)] truncate">
                  NoteBook
                </span>
              </div>
              <button
                type="button"
                onClick={handleCollapseToggle}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                className="hidden md:inline-flex items-center justify-center w-8 h-8 rounded-[8px] text-[var(--muted)] hover:bg-[var(--subtle)] hover:text-[var(--ink)] transition-colors shrink-0"
              >
                <PanelLeftClose className="w-4 h-4 shrink-0" />
              </button>
              <button
                type="button"
                onClick={onClose}
                title="Close menu"
                aria-label="Close menu"
                className="md:hidden p-1.5 rounded-[8px] text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--subtle)] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Full-width inverse + New note CTA with Anchor N kbd pill */}
            <div className="px-3 pb-3 shrink-0">
              <button
                type="button"
                aria-keyshortcuts="N"
                onClick={() => handleCreateNoteClick(activeSpaceId)}
                className="w-full h-[38px] flex items-center gap-2 pl-[11.5px] pr-2.5 rounded-[10px] bg-[var(--inverse)] text-[var(--on-inverse)] text-[14px] font-semibold shadow-[var(--sh-control)] transition hover:opacity-90 active:scale-[0.98] motion-reduce:transition-none"
              >
                <Plus className="w-[17px] h-[17px] shrink-0" />
                <span className="flex-1 text-left">New note</span>
                <kbd
                  aria-hidden="true"
                  className="hidden md:inline-grid place-items-center min-w-[20px] h-[20px] px-[5px] rounded-[6px] text-[11.5px] font-medium leading-none bg-[var(--on-inverse)]/16 text-[var(--on-inverse)]"
                >
                  N
                </kbd>
              </button>
            </div>

            {/* Scrollable Navigation & Spaces */}
            <nav className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-3 space-y-4 pb-3">
              {/* Top Level Nav Items */}
              <div data-testid="side-menu-primary-nav" className="flex flex-col gap-0.5">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = currentPage === item.id && !selectedNoteId;
                  const count = navCounts[item.id];
                  const showCount = count > 0 || item.id === 'home';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => handleNavClick(item.id)}
                      className={`w-full h-[34px] flex items-center gap-3 pl-[11.5px] pr-2 rounded-[10px] text-[14px] text-left transition-[background-color,color,box-shadow] ${
                        isActive
                          ? 'bg-[var(--surface)] shadow-[var(--sh-xs),0_0_0_1px_color-mix(in_srgb,var(--border)_55%,transparent)] text-[var(--ink)] font-semibold'
                          : 'text-[var(--muted)] font-medium hover:bg-[color-mix(in_srgb,var(--ink)_6%,transparent)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
                        }`}
                      />
                      <span className="truncate flex-1">{item.label}</span>
                      {showCount && (
                        <span className="text-[11.5px] font-medium tabular-nums text-[var(--muted)]">
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Collapsible Spaces Section */}
              {onSelectSpace && onCreateSpace ? (
                <div className="space-y-1">
                  <SpaceSelector
                    spaces={spaces}
                    activeSpaceId={activeSpaceId}
                    onSelectSpace={(spaceId) => {
                      onSelectSpace(spaceId);
                      onNavigate('home');
                      if (isMobileViewport()) {
                        onClose();
                      }
                    }}
                    onCreateSpace={onCreateSpace}
                    onUpdateSpace={onUpdateSpace || (async () => {})}
                    onDeleteSpace={onDeleteSpace || (async () => {})}
                    notes={activeNotes}
                    selectedNoteId={selectedNoteId}
                    onSelectNote={handleNoteClick}
                    onCreateNote={onCreateNote}
                    collapsible
                    isSectionCollapsed={spacesSectionCollapsed}
                    onToggleSectionCollapse={() => setSpacesSectionCollapsed(prev => !prev)}
                  />
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="flex items-center justify-between px-2 pb-1">
                    <button
                      type="button"
                      onClick={() => setSpacesSectionCollapsed(prev => !prev)}
                      aria-label={spacesSectionCollapsed ? 'Expand spaces section' : 'Collapse spaces section'}
                      aria-expanded={!spacesSectionCollapsed}
                      className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] hover:text-[var(--ink)] transition-colors"
                    >
                      {spacesSectionCollapsed ? (
                        <ChevronRight className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                      <span>Spaces</span>
                      <span className="ml-1 font-mono tabular-nums text-[10.5px] font-normal">
                        {spaces.length}
                      </span>
                    </button>
                    {onCreateNote && (
                      <button
                        type="button"
                        title="Create new note"
                        aria-label="Create new note"
                        onClick={() => handleCreateNoteClick(null)}
                        className="p-1 rounded-[6px] hover:bg-[var(--subtle)] text-[var(--muted)] hover:text-[var(--ink)] transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {!spacesSectionCollapsed && (
                    <>
                      <div className="space-y-0.5">
                        {tree.map(node => renderSpaceNode(node, 0))}
                      </div>

                      {unassignedNotes.length > 0 && (
                        <div className="pt-2">
                          <div className="px-2.5 py-1 text-[10.5px] font-semibold text-[var(--muted)] uppercase tracking-[0.06em]">
                            General Notes
                          </div>
                          <div className="space-y-0.5">
                            {unassignedNotes.map(n => renderNoteItem(n, 0))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </nav>

            {/* Footer Profile Row with Settings & Sign out */}
            <div
              data-testid="side-menu-footer"
              className="mt-auto border-t border-[var(--divider)] px-3 py-2.5 flex items-center gap-2 shrink-0"
            >
              <Avatar avatarUrl={avatarUrl} username={username} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] font-semibold text-[var(--ink)] truncate leading-tight">
                  {username || 'NoteBook User'}
                </p>
                <p className="text-[11px] text-[var(--muted)] truncate leading-tight">
                  {spaces.length} {spaces.length === 1 ? 'space' : 'spaces'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleNavClick('settings')}
                title="Settings"
                aria-label="Settings"
                aria-current={currentPage === 'settings' ? 'page' : undefined}
                className={`p-1.5 rounded-[8px] transition-colors shrink-0 ${
                  currentPage === 'settings'
                    ? 'bg-[var(--surface)] shadow-[var(--shadow-raised)] text-[var(--accent)]'
                    : 'text-[var(--muted)] hover:bg-[var(--subtle)] hover:text-[var(--ink)]'
                }`}
              >
                <Settings className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
                className="p-1.5 rounded-[8px] text-[var(--muted)] hover:bg-[var(--subtle)] hover:text-[var(--danger)] transition-colors shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </aside>
    </>
  );
};
