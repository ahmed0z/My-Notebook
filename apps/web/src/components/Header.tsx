import React from 'react';
import { SpaceDto } from '@notebook/shared';
import { Avatar } from './Avatar';
import { SearchBar } from './SearchBar';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { Sun, Moon, LogOut, Menu, ArrowLeft, Folder } from 'lucide-react';

export interface HeaderProps {
  onSearch: (query: string) => void;
  username?: string | null;
  avatarUrl?: string | null;
  onLogout: () => void;
  onToggleSideMenu?: () => void;
  activeSpace?: SpaceDto | null;
  onBackToAllNotes?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onSearch,
  username,
  avatarUrl,
  onLogout,
  onToggleSideMenu,
  activeSpace,
  onBackToAllNotes,
}) => {
  const { isDark, toggleTheme } = useTheme();
  const { avatarUrl: contextAvatarUrl } = useAuth();
  const activeAvatar = avatarUrl !== undefined ? avatarUrl : contextAvatarUrl;

  return (
    <header className="sticky top-0 z-10 bg-notebook-surface border-b border-notebook-border px-4 py-3 sm:px-6 lg:px-8 transition-colors">
      <div className="w-full flex items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-2 min-w-0">
          {onToggleSideMenu && (
            <button
              type="button"
              onClick={onToggleSideMenu}
              title="Open menu"
              aria-label="Open menu"
              className="p-1.5 rounded-lg text-notebook-muted hover:text-notebook-ink hover:bg-notebook-canvas transition shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}

          {activeSpace && onBackToAllNotes && (
            <button
              type="button"
              onClick={onBackToAllNotes}
              title="Back to All Notes"
              aria-label="Back to All Notes"
              className="p-1.5 rounded-lg text-notebook-muted hover:text-notebook-ink hover:bg-notebook-canvas transition shrink-0 mr-1"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}

          <div className="flex items-center gap-2 min-w-0">
            {activeSpace ? (
              <>
                <Folder className="w-5 h-5 text-amber-500 shrink-0" />
                <h1 className="text-xl font-bold tracking-tight text-notebook-ink truncate max-w-[200px] sm:max-w-xs">
                  {activeSpace.name}
                </h1>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <img src="/logo.png" alt="NoteBook" className="w-9 h-9 rounded-lg shrink-0 object-contain" />
                <span className="text-xl font-bold tracking-tight text-notebook-ink">
                  NoteBook
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="min-w-0 flex-1 max-w-md mx-2 sm:mx-4">
          <SearchBar onSearch={onSearch} />
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-1.5 rounded-lg text-notebook-muted hover:text-notebook-ink hover:bg-notebook-canvas transition"
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-notebook-muted" />
            )}
          </button>

          {username && (
            <div className="flex items-center gap-1.5 py-1 px-2 rounded-xl bg-notebook-canvas border border-notebook-border">
              <Avatar avatarUrl={activeAvatar} username={username} size="sm" />
              <span className="text-xs font-medium text-notebook-ink hidden sm:inline">
                {username}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            aria-label="Sign out"
            className="p-1.5 rounded-lg text-notebook-muted hover:text-notebook-ink hover:bg-notebook-canvas transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
