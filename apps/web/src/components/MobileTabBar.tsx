import React from 'react';
import { StickyNote, Plus, Archive } from 'lucide-react';

export interface MobileTabBarProps {
  currentPage: 'home' | 'shared' | 'archive' | 'settings';
  onNavigate: (page: 'home' | 'shared' | 'archive' | 'settings') => void;
  onNewNote: () => void;
}

export const MobileTabBar: React.FC<MobileTabBarProps> = ({
  currentPage,
  onNavigate,
  onNewNote,
}) => {
  return (
    <nav
      aria-label="Mobile Navigation"
      className="tabbar bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-menu)] flex md:hidden fixed left-1/2 -translate-x-1/2 bottom-[calc(14px+env(safe-area-inset-bottom,0px))] gap-1 p-1.5 rounded-full z-20"
    >
      <button
        type="button"
        aria-current={currentPage === 'home' ? 'page' : undefined}
        onClick={() => onNavigate('home')}
        className={`flex flex-col items-center gap-0.5 px-[18px] py-[7px] rounded-full text-[11px] transition ${
          currentPage === 'home'
            ? 'bg-[var(--subtle)] text-[var(--accent)] font-medium'
            : 'text-[var(--muted)] hover:text-[var(--ink)]'
        }`}
      >
        <StickyNote className="w-4 h-4" />
        <span>Notes</span>
      </button>

      <button
        type="button"
        onClick={onNewNote}
        className="fab flex flex-col items-center gap-0.5 px-[18px] py-[7px] rounded-[16px] text-[11px] bg-[var(--inverse)] text-[var(--on-inverse)] font-medium transition hover:opacity-90"
      >
        <Plus className="w-4 h-4" />
        <span>New</span>
      </button>

      <button
        type="button"
        aria-current={currentPage === 'archive' ? 'page' : undefined}
        onClick={() => onNavigate('archive')}
        className={`flex flex-col items-center gap-0.5 px-[18px] py-[7px] rounded-full text-[11px] transition ${
          currentPage === 'archive'
            ? 'bg-[var(--subtle)] text-[var(--accent)] font-medium'
            : 'text-[var(--muted)] hover:text-[var(--ink)]'
        }`}
      >
        <Archive className="w-4 h-4" />
        <span>Archive</span>
      </button>
    </nav>
  );
};
