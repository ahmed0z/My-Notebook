import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from './context/AuthContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { SettingsProvider } from './context/SettingsContext';
import { ConfirmProvider } from './context/ConfirmContext';
import { SetupPage } from './pages/SetupPage';
import { LoginPage } from './pages/LoginPage';
import { HomePage } from './pages/HomePage';
import { ArchivePage } from './pages/ArchivePage';
import { SettingsPage } from './pages/SettingsPage';
import { SideMenu } from './components/SideMenu';
import { MobileTabBar } from './components/MobileTabBar';
import { CommandPalette } from './components/CommandPalette';
import { BlockEditorModal } from './components/editor/BlockEditorModal';
import { ApiClient } from './api/client';
import { DesktopApi, DESKTOP_CLIENT_ID } from './api/desktop';
import { FloatingPillView } from './components/desktop/FloatingPillView';
import { StickyNoteView } from './components/desktop/StickyNoteView';
import { NoteDto, SpaceDto } from '@notebook/shared';
import { Loader2 } from 'lucide-react';

export const AppContent: React.FC = () => {
  const { token, isConfigured, isLoading, serverWaking, logout } = useAuth();
  const { toggleTheme } = useTheme();
  const searchParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const desktopMode = searchParams?.get('desktopMode');
  const stickyNoteId = searchParams?.get('noteId');
  const isDesktopSubWindow = desktopMode === 'pill' || (desktopMode === 'sticky' && Boolean(stickyNoteId));
  const [notes, setNotes] = useState<NoteDto[]>([]);
  const [spaces, setSpaces] = useState<SpaceDto[]>([]);
  const [activeSpaceId, setActiveSpaceId] = useState<string | null>(null);
  const [notesLoading, setNotesLoading] = useState(true);
  const [selectedNote, setSelectedNote] = useState<NoteDto | null>(null);
  const [activePage, setActivePage] = useState<'home' | 'shared' | 'archive' | 'settings'>('home');
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('notebook_master_sidebar_open');
      if (saved !== null) return saved === 'false';
      return false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      const nextIsMobile = window.innerWidth < 768;
      setIsMobile(nextIsMobile);
      if (!nextIsMobile) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem('notebook_master_sidebar_open', String(!next));
      } catch {}
      return next;
    });
  }, []);

  const toggleSideMenu = useCallback(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setMobileMenuOpen(prev => !prev);
    } else {
      toggleSidebarCollapsed();
    }
  }, [toggleSidebarCollapsed]);

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Ctrl+\ or Cmd+\ toggles master sidebar (Notion convention)
      if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
        e.preventDefault();
        toggleSideMenu();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (!token) return;
        e.preventDefault();
        setCommandPaletteOpen(prev => !prev);
      } else if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'n' &&
        token &&
        !isDesktopSubWindow
      ) {
        const target = e.target as HTMLElement | null;
        const typing = target?.closest?.('input, textarea, select, [contenteditable="true"]');
        const inDialog = Boolean(document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]'));
        if (!typing && !inDialog) {
          e.preventDefault();
          void ApiClient.createNote('Untitled', undefined, activeSpaceId || undefined)
            .then((newNote) => {
              setNotes((prev) => [newNote, ...prev]);
              setSelectedNote(newNote);
            })
            .catch((err) => console.error('Failed to create note via shortcut', err));
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [toggleSideMenu, token, isDesktopSubWindow, activeSpaceId]);

  const loadNotes = useCallback(async () => {
    try {
      setNotesLoading(true);
      const data = await ApiClient.getNotes();
      setNotes(data);
    } catch (err) {
      console.error('Failed to load notes in App', err);
    } finally {
      setNotesLoading(false);
    }
  }, []);

  const [isSyncing, setIsSyncing] = useState(false);

  const loadSpaces = useCallback(async () => {
    try {
      const data = await ApiClient.getSpaces();
      setSpaces(data);
    } catch (err) {
      console.error('Failed to load spaces in App', err);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setIsSyncing(true);
    try {
      await Promise.all([loadNotes(), loadSpaces()]);
    } finally {
      setIsSyncing(false);
    }
  }, [loadNotes, loadSpaces]);

  useEffect(() => {
    if (token && !isDesktopSubWindow) {
      loadNotes();
      loadSpaces();
    }
  }, [token, isDesktopSubWindow, loadNotes, loadSpaces]);

  useEffect(() => {
    if (!token || isDesktopSubWindow) {
      return;
    }
    let active = true;
    let unsubscribe: (() => void) | null = null;
    void DesktopApi.isDesktopApp().then((isDesktop) => {
      if (!active || !isDesktop) return;
      unsubscribe = DesktopApi.subscribeDesktopEvents((event) => {
        if (event.type === 'navigate') {
          if (event.target === 'home') {
            setActivePage('home');
            setSelectedNote(null);
          } else if (event.target === 'settings') {
            setActivePage('settings');
            setSelectedNote(null);
          } else if (event.target === 'note' && event.noteId) {
            setActivePage('home');
            void ApiClient.getNote(event.noteId)
              .then((fresh) => {
                if (active) setSelectedNote(fresh);
              })
              .catch(() => {});
          }
        } else if (event.type === 'note-updated' && event.sourceId !== DESKTOP_CLIENT_ID) {
          void loadNotes();
          setSelectedNote((prev) => {
            if (!prev || prev.id !== event.noteId) return prev;
            void ApiClient.getNote(event.noteId)
              .then((fresh) => {
                if (active) {
                  setSelectedNote((curr) => (curr && curr.id === fresh.id ? fresh : curr));
                }
              })
              .catch(() => {});
            return prev;
          });
        }
      });
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [token, isDesktopSubWindow, loadNotes]);

  const handleNoteCreated = (newNote: NoteDto) => {
    setNotes(prev => [newNote, ...prev]);
    setSelectedNote(newNote);
  };

  const handleNoteUpdated = (updated: NoteDto) => {
    setNotes(prev => prev.map(n => n.id === updated.id ? { ...n, ...updated } : n));
    setSelectedNote(prev => prev && prev.id === updated.id ? { ...prev, ...updated } : prev);
  };

  const handleDeleteNote = async (noteId: string) => {
    // Optimistic deletion: update UI instantly without waiting for network
    setNotes(prev => prev.filter(n => n.id !== noteId));
    if (selectedNote?.id === noteId) {
      setSelectedNote(null);
    }
    try {
      await ApiClient.deleteNote(noteId);
    } catch (err) {
      console.error('Failed to delete note on server', err);
    }
  };

  const handleCreateSpace = async (name: string, parentSpaceId?: string | null) => {
    const created = await ApiClient.createSpace(name, parentSpaceId);
    setSpaces(prev => [...prev, created]);
  };

  const handleUpdateSpace = async (id: string, updates: { name?: string; parentSpaceId?: string | null }) => {
    const updated = await ApiClient.updateSpace(id, updates);
    setSpaces(prev => prev.map(s => s.id === id ? updated : s));
  };

  const handleDeleteSpace = async (id: string) => {
    await ApiClient.deleteSpace(id);
    await loadSpaces();
    await loadNotes();
    if (activeSpaceId === id) {
      setActiveSpaceId(null);
    }
  };

  const handleMoveNote = async (note: NoteDto, spaceId: string | null) => {
    try {
      const updated = await ApiClient.moveNote(note.id, spaceId);
      handleNoteUpdated(updated);
    } catch (err) {
      console.error('Failed to move note', err);
    }
  };

  if (serverWaking) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--bg)] text-[var(--ink)] gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-[var(--ink)]" />
        <p className="text-sm font-medium">Connecting to server...</p>
        <p className="text-xs text-[var(--muted)]">MonsterASP is starting up from idle state. Retrying automatically.</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--ink)]">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
    );
  }

  if (isConfigured === false) {
    return <SetupPage />;
  }

  if (!token) {
    return <LoginPage />;
  }

  if (desktopMode === 'pill') {
    return <FloatingPillView />;
  }

  if (desktopMode === 'sticky' && stickyNoteId) {
    return <StickyNoteView noteId={stickyNoteId} />;
  }

  const handleReorderNotes = (reorderedSectionNotes: NoteDto[]) => {
    const posMap = new Map(reorderedSectionNotes.map((n, idx) => [n.id, idx]));
    setNotes(prev =>
      prev
        .map(n => (posMap.has(n.id) ? { ...n, position: posMap.get(n.id)! } : n))
        .sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || a.position - b.position),
    );
  };

  const handleCreateNoteInSpace = async (spaceId?: string | null) => {
    try {
      const newNote = await ApiClient.createNote('Untitled', undefined, spaceId || activeSpaceId || undefined);
      handleNoteCreated(newNote);
    } catch (err) {
      console.error('Failed to create note in space', err);
    }
  };

  const sharedCount = notes.filter(
    (n) => !n.isArchived && n.accessLevel && n.accessLevel !== 'owner',
  ).length;
  const archivedCount = notes.filter(
    (n) => n.isArchived && (!n.accessLevel || n.accessLevel === 'owner'),
  ).length;

  return (
    <div className="h-screen w-screen overflow-hidden bg-[var(--bg)] text-[var(--ink)] transition-colors flex">
      {/* Anchor Permanent Collapsible Left Sidebar */}
      <SideMenu
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        isCollapsed={isMobile ? false : sidebarCollapsed}
        onToggleCollapse={toggleSidebarCollapsed}
        onLogout={logout}
        sharedCount={sharedCount}
        archivedCount={archivedCount}
        onNavigate={(page) => {
          setActivePage(page);
          setSelectedNote(null);
        }}
        currentPage={activePage}
        spaces={spaces}
        notes={notes}
        activeSpaceId={activeSpaceId}
        selectedNoteId={selectedNote?.id || null}
        onSelectSpace={(spaceId) => {
          setActiveSpaceId(spaceId);
          setActivePage('home');
          setSelectedNote(null);
        }}
        onSelectNote={(note) => {
          setSelectedNote(note);
          setActivePage('home');
        }}
        onCreateNote={handleCreateNoteInSpace}
        onCreateSpace={handleCreateSpace}
        onUpdateSpace={handleUpdateSpace}
        onDeleteSpace={handleDeleteSpace}
      />

      {/* Main Workspace Canvas */}
      <div className="flex-1 h-full min-w-0 relative flex flex-col overflow-hidden transition-all duration-300 ease-in-out">
        <div className="flex-1 w-full h-full overflow-y-auto custom-scrollbar">
          {(activePage === 'home' || activePage === 'shared') && (
            <HomePage
              notes={notes}
              loading={notesLoading}
              onRefresh={refreshAll}
              isRefreshing={isSyncing}
              onSelectNote={(note) => setSelectedNote(note)}
              onNoteCreated={handleNoteCreated}
              onNoteUpdated={handleNoteUpdated}
              onNoteDeleted={handleDeleteNote}
              onToggleSideMenu={toggleSideMenu}
              activeSpaceId={activePage === 'shared' ? null : activeSpaceId}
              spaces={spaces}
              onSelectSpace={setActiveSpaceId}
              onMoveNote={handleMoveNote}
              onReorderNotes={handleReorderNotes}
              onOpenCommandPalette={() => setCommandPaletteOpen(true)}
              isNoteOpen={Boolean(selectedNote)}
              showSharedOnly={activePage === 'shared'}
            />
          )}

          {activePage === 'archive' && (
            <ArchivePage
              notes={notes}
              loading={notesLoading}
              onRefresh={refreshAll}
              isRefreshing={isSyncing}
              onSelectNote={(note) => setSelectedNote(note)}
              onNoteUpdated={handleNoteUpdated}
              onNoteDeleted={handleDeleteNote}
              onBack={() => setActivePage('home')}
              onToggleSideMenu={toggleSideMenu}
              onOpenCommandPalette={() => setCommandPaletteOpen(true)}
            />
          )}

          {activePage === 'settings' && (
            <SettingsPage
              onBack={() => setActivePage('home')}
              onToggleSideMenu={toggleSideMenu}
            />
          )}
        </div>

        {/* Note Editor Modal layered over workspace canvas */}
        {selectedNote && (
          <BlockEditorModal
            note={selectedNote}
            notes={notes}
            spaces={spaces}
            isMasterSidebarOpen={isMobile ? mobileMenuOpen : !sidebarCollapsed}
            onToggleMasterSidebar={toggleSideMenu}
            onClose={() => setSelectedNote(null)}
            onNoteUpdated={handleNoteUpdated}
            onDeleteNote={handleDeleteNote}
            onOpenNote={async (targetId) => {
              try {
                const fullNote = await ApiClient.getNote(targetId);
                setSelectedNote(fullNote);
              } catch (err) {
                console.error('Failed to open linked note', err);
              }
            }}
          />
        )}
      </div>

      {/* Mobile Bottom Tabbar */}
      {!selectedNote && (
        <MobileTabBar
          currentPage={activePage}
          onNavigate={(page) => {
            setActivePage(page);
            setSelectedNote(null);
          }}
          onNewNote={() => handleCreateNoteInSpace(activeSpaceId)}
        />
      )}

      <CommandPalette
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        notes={notes}
        spaces={spaces}
        onSelectNote={(note) => {
          setSelectedNote(note);
          setActivePage('home');
        }}
        onCreateNote={() => handleCreateNoteInSpace(activeSpaceId)}
        onToggleTheme={toggleTheme}
        onNavigate={(page) => {
          setActivePage(page);
          setSelectedNote(null);
        }}
      />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <SettingsProvider>
        <ConfirmProvider>
          <AppContent />
        </ConfirmProvider>
      </SettingsProvider>
    </ThemeProvider>
  );
};

export default App;
