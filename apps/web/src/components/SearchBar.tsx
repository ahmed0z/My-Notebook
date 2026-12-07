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
  placeholder = 'Search notes...',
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
    <div className={`relative flex items-center w-full ${className}`}>
      <Search className="w-4 h-4 text-notebook-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        role="textbox"
        aria-label="Search notes"
        value={query}
        placeholder={placeholder}
        onChange={(e) => setQuery(e.target.value)}
        className="w-full pl-9 pr-16 py-2 rounded-[14px] glass bg-notebook-panel border border-notebook-line text-sm text-notebook-ink placeholder:text-notebook-muted focus:outline-none focus:border-notebook-accent focus:ring-2 focus:ring-notebook-accent/20 transition"
      />
      {query ? (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear search"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-md text-notebook-muted hover:text-notebook-ink transition"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      ) : (
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Open command palette"
          className="hidden sm:inline-flex items-center absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded-[6px] bg-notebook-soft text-[11px] font-medium text-notebook-muted hover:text-notebook-ink transition"
        >
          <kbd className="font-sans">Ctrl K</kbd>
        </button>
      )}
    </div>
  );
};
