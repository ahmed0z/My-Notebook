import React from 'react';
import { SpaceDto } from '@notebook/shared';
import { SearchBar } from './SearchBar';
import { useTheme } from '../context/ThemeContext';
import { Sun, Moon, Menu, ArrowLeft, RefreshCw } from 'lucide-react';

export interface HeaderProps {
  onSearch: (query: string) => void;
  /** Kept optional for backwards compatibility; desktop profile lives in SideMenu footer. */
  username?: string | null;
  /** Kept optional for backwards compatibility; desktop profile lives in SideMenu footer. */
  avatarUrl?: string | null;
  /** Kept optional for backwards compatibility; Sign out lives in SideMenu footer. */
  onLogout?: () => void;
  onToggleSideMenu?: () => void;
  activeSpace?: SpaceDto | null;
  onBackToAllNotes?: () => void;
  backLabel?: string;
  sectionLabel?: string;
  sectionIcon?: React.ReactNode;
  noteCount?: number;
  onOpenCommandPalette?: () => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  onSearch,
  onToggleSideMenu,
  activeSpace,
  onBackToAllNotes,
  backLabel = 'Back to All Notes',
  sectionLabel,
  sectionIcon,
  noteCount,
  onOpenCommandPalette,
  onRefresh,
  isRefreshing = false,
}) => {
  const { isDark, toggleTheme } = useTheme();
  const titleText = activeSpace ? activeSpace.name : sectionLabel || 'Notes';

  return (
    <header className="sticky top-0 z-10 flex min-h-16 items-center gap-2.5 bg-[var(--bg)]/90 backdrop-blur-[12px] px-4 pt-3 pb-2.5 sm:px-7 transition-colors">
      <div className="flex items-center gap-2 min-w-0">
        {onToggleSideMenu && (
          <button
            type="button"
            onClick={onToggleSideMenu}
            title="Open menu"
            aria-label="Open menu"
            className="md:hidden inline-flex h-9.5 w-9.5 items-center justify-center rounded-[10px] bg-transparent text-[var(--muted)] hover:bg-[var(--subtle)] hover:text-[var(--ink)] transition-colors shrink-0"
          >
            <Menu className="w-[18px] h-[18px]" />
          </button>
        )}

        {(activeSpace || sectionLabel) && onBackToAllNotes && (
          <button
            type="button"
            onClick={onBackToAllNotes}
            title={backLabel}
            aria-label={backLabel}
            className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-transparent text-[var(--muted)] hover:bg-[var(--subtle)] hover:text-[var(--ink)] transition-colors shrink-0"
          >
            <ArrowLeft className="w-[18px] h-[18px]" />
          </button>
        )}

        <div className="flex items-center gap-2 min-w-0">
          {sectionIcon && !activeSpace && sectionIcon}
          <h1 className="m-0 min-w-0 truncate whitespace-nowrap font-sans text-[21px] sm:text-[23px] font-bold tracking-[-0.022em] text-[var(--ink)] leading-[1.2] max-w-[180px] sm:max-w-xs">
            {titleText}
          </h1>
          {noteCount !== undefined && (
            <span
              data-testid="header-note-count"
              className="ml-0.5 text-[14px] font-medium tracking-normal tabular-nums text-[var(--muted)] shrink-0"
            >
              {noteCount}
            </span>
          )}
        </div>
      </div>

      {/* Anchor app-page.tsx right-aligned search + borderless TopBarButtons */}
      <div className="ml-auto flex min-w-0 items-center gap-1.5">
        <div className="hidden sm:block w-[220px] md:w-[270px] lg:w-[300px] lg:focus-within:w-[360px] transition-[width] duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)]">
          <SearchBar onSearch={onSearch} onOpenCommandPalette={onOpenCommandPalette} />
        </div>

        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            title="Sync notes"
            aria-label="Sync notes"
            className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-[10px] bg-transparent text-[var(--muted)] hover:bg-[color-mix(in_srgb,var(--ink)_6%,transparent)] hover:text-[var(--ink)] transition-colors shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`w-[17px] h-[17px] ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
        )}

        <button
          type="button"
          onClick={toggleTheme}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-[10px] bg-transparent text-[var(--muted)] hover:bg-[color-mix(in_srgb,var(--ink)_6%,transparent)] hover:text-[var(--ink)] transition-colors shrink-0"
        >
          {isDark ? (
            <Sun className="w-[17px] h-[17px] text-[var(--accent)]" />
          ) : (
            <Moon className="w-[17px] h-[17px]" />
          )}
        </button>
      </div>
    </header>
  );
};
