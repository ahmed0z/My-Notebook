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
  noteCount?: number;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export const Header: React.FC<HeaderProps> = ({
  onSearch,
  username,
  avatarUrl,
  onLogout,
  onToggleSideMenu,
  activeSpace,
  onBackToAllNotes,
  noteCount,
}) => {
  const { isDark, toggleTheme } = useTheme();
  const { avatarUrl: contextAvatarUrl } = useAuth();
  const activeAvatar = avatarUrl !== undefined ? avatarUrl : contextAvatarUrl;

  return (
    <header className="sticky top-0 z-10 bg-[#F7F6FB]/80 dark:bg-stone-900/90 backdrop-blur-md border-b border-[#EEEAFB] dark:border-stone-800 px-4 py-3 sm:px-6 lg:px-8 transition-colors">
      <div className="w-full flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 min-w-0">
          {onToggleSideMenu && (
            <button
              type="button"
              onClick={onToggleSideMenu}
              title="Open menu"
              aria-label="Open menu"
              className="p-1.5 rounded-lg text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-200/50 dark:hover:bg-stone-800 transition shrink-0"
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
              className="p-1.5 rounded-lg text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-200/50 dark:hover:bg-stone-800 transition shrink-0 mr-1"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}

          <div className="flex items-center gap-2 min-w-0">
            {activeSpace ? (
              <>
                <Folder className="w-5 h-5 text-amber-500 shrink-0" />
                <h1 className="text-xl font-extrabold tracking-tight text-[#1B1740] dark:text-stone-100 truncate max-w-[200px] sm:max-w-xs">
                  {activeSpace.name}
                </h1>
              </>
            ) : username ? (
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-[#1B1740] dark:text-stone-100 truncate">
                  {getGreeting()}, {username}
                </h1>
                {typeof noteCount === 'number' && (
                  <p className="text-xs text-[#5B5780] dark:text-stone-400">
                    You have {noteCount} {noteCount === 1 ? 'note' : 'notes'}
                  </p>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-[12px] bg-[#5B3FF0] flex items-center justify-center text-white font-extrabold text-base shrink-0">
                  N
                </div>
                <span className="text-xl font-extrabold tracking-tight text-[#1B1740] dark:text-stone-100">
                  NoteBook
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex-1 max-w-md mx-4">
          <SearchBar onSearch={onSearch} />
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-1.5 rounded-lg text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-200/50 dark:hover:bg-stone-800 transition"
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-stone-600 dark:text-stone-300" />
            )}
          </button>

          {username && (
            <div className="flex items-center gap-1.5 py-1 px-2 rounded-xl bg-stone-100/70 dark:bg-stone-800/60 border border-stone-200/50 dark:border-stone-700/50">
              <Avatar avatarUrl={activeAvatar} username={username} size="sm" />
              <span className="text-xs font-medium text-stone-700 dark:text-stone-300 hidden sm:inline">
                {username}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            aria-label="Sign out"
            className="p-1.5 rounded-lg text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-200/50 dark:hover:bg-stone-800 transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
