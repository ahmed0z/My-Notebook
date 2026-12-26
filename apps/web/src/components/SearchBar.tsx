import React, { useState, useEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';

export interface SearchBarProps {
  value?: string;
  placeholder?: string;
  debounceMs?: number;
  className?: string;
  onSearch: (query: string) => void;
  onOpenCommandPalette?: () => void;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  value = '',
  placeholder = 'Search notes',
  debounceMs = 300,
  className = '',
  onSearch,
  onOpenCommandPalette
}) => {
  const [query, setQuery] = useState(value);
  const isFirstRender = useRef(true);
  const prevValueRef = useRef(value);
  const onSearchRef = useRef(onSearch);
  onSearchRef.current = onSearch;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync external value changes if provided
  useEffect(() => {
    if (prevValueRef.current !== value) {
      prevValueRef.current = value;
      setQuery(value);
    }
  }, [value]);

  // Debounced callback
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    timerRef.current = setTimeout(() => {
      onSearchRef.current(query);
    }, debounceMs);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [query, debounceMs]);

  const handleClear = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setQuery('');
    onSearchRef.current('');
  };

  return (
    <label
      data-search-field=""
      className={`group/search relative flex h-[38px] w-full items-center gap-2 rounded-[10px] bg-[var(--surface)] pl-3 pr-2 shadow-[inset_0_0_0_1px_var(--field-line),var(--sh-xs)] transition-[box-shadow,width] duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)] focus-within:shadow-[inset_0_0_0_2px_var(--accent)] ${className}`}
    >
      <Search className="w-4 h-4 text-[var(--muted)] shrink-0 pointer-events-none" aria-hidden="true" />
      <input
        type="text"
        role="textbox"
        aria-label="Search notes"
        value={query}
        placeholder={placeholder}
        onChange={(e) => setQuery(e.target.value)}
        className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-[14px] text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none focus-visible:outline-none"
      />
      {query ? (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear search"
          className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-[8px] bg-transparent p-0 text-[var(--muted)] hover:bg-[var(--subtle)] hover:text-[var(--ink)] transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      ) : (
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Open command palette"
          className="hidden sm:inline-grid shrink-0 group-focus-within/search:hidden"
        >
          <kbd className="nc-kbd">⌘K</kbd>
        </button>
      )}
    </label>
  );
};
