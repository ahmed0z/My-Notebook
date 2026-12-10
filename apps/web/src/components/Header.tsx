import React from 'react';
import { SpaceDto } from '@notebook/shared';
import { Avatar } from './Avatar';
import { SearchBar } from './SearchBar';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { Sun, Moon, LogOut, Menu, ArrowLeft, Folder, RefreshCw } from 'lucide-react';

export interface HeaderProps {
  onSearch: (query: string) => void;
  username?: string | null;
  avatarUrl?: string | null;
  onLogout: () => void;
  onToggleSideMenu?: () => void;
  activeSpace?: SpaceDto | null;
  onBackToAllNotes?: () => void;
  backLabel?: string;
  sectionLabel?: string;
  sectionIcon?: React.ReactNode;
  onOpenCommandPalette?: () => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  onSearch,
  username,
  avatarUrl,
  onLogout,
  onToggleSideMenu,
  activeSpace,
  onBackToAllNotes,
  backLabel = 'Back to All Notes',
  sectionLabel,
  sectionIcon,
  onOpenCommandPalette,
  onRefresh,
  isRefreshing = false,
}) => {
  const { isDark, toggleTheme } = useTheme();
  const { avatarUrl: contextAvatarUrl } = useAuth();
  const activeAvatar = avatarUrl !== undefined ? avatarUrl : contextAvatarUrl;

  return (
    <header className="sticky top-0 z-10 px-4 py-2 sm:px-6 lg:px-8 transition-colors">
      <div className="w-full flex items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {onToggleSideMenu && (
            <button
              type="button"
              onClick={onToggleSideMenu}
              title="Open menu"
              aria-label="Open menu"
              className="w-[42px] h-[42px] rounded-[14px] glass flex items-center justify-center text-notebook-muted hover:text-notebook-ink transition shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}

          {(activeSpace || sectionLabel) && onBackToAllNotes && (
            <button
              type="button"
              onClick={onBackToAllNotes}
              title={backLabel}
              aria-label={backLabel}
              className="w-[42px] h-[42px] rounded-[14px] glass flex items-center justify-center text-notebook-muted hover:text-notebook-ink transition shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}

          <div className="flex items-center gap-2 min-w-0">
            {activeSpace ? (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-[14px] glass min-w-0">
                <Folder className="w-4 h-4 text-amber-500 shrink-0" />
                <h1 className="text-sm font-semibold tracking-tight text-notebook-ink truncate max-w-[160px] sm:max-w-xs">
                  {activeSpace.name}
                </h1>
              </div>
            ) : sectionLabel ? (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-[14px] glass min-w-0">
                {sectionIcon}
                <h1 className="text-sm font-semibold tracking-tight text-notebook-ink truncate max-w-[160px] sm:max-w-xs">
                  {sectionLabel}
                </h1>
              </div>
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

        <div className="min-w-0 flex-1 max-w-[560px] mx-1 sm:mx-3">
          <SearchBar onSearch={onSearch} onOpenCommandPalette={onOpenCommandPalette} />
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              title="Sync notes"
              aria-label="Sync notes"
              className="w-[42px] h-[42px] rounded-[14px] glass flex items-center justify-center text-notebook-muted hover:text-notebook-ink transition shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="w-[42px] h-[42px] rounded-[14px] glass flex items-center justify-center text-notebook-muted hover:text-notebook-ink transition shrink-0"
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-notebook-muted" />
            )}
          </button>

          {username && (
            <div className="flex items-center gap-1.5 py-1.5 px-2.5 rounded-[14px] glass">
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
            className="w-[42px] h-[42px] rounded-[14px] glass flex items-center justify-center text-notebook-muted hover:text-notebook-ink transition shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
