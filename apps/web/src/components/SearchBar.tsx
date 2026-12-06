import React, { useState, useEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';

export interface SearchBarProps {
  value?: string;
  placeholder?: string;
  debounceMs?: number;
  className?: string;
  onSearch: (query: string) => void;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  value = '',
  placeholder = 'Search notes...',
  debounceMs = 300,
  className = '',
  onSearch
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
    <div className={`relative flex items-center w-full min-w-[240px] rounded-full bg-white dark:bg-stone-800 shadow-[0_4px_16px_rgba(60,40,160,0.08)] ${className}`}>
      <Search aria-hidden="true" className="w-[18px] h-[18px] text-[#5B5780] dark:text-stone-400 absolute left-5 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        role="textbox"
        aria-label="Search notes"
        value={query}
        placeholder={placeholder}
        onChange={(e) => setQuery(e.target.value)}
        className="w-full pl-12 pr-10 py-3 rounded-full bg-transparent border-0 text-sm text-[#1B1740] dark:text-stone-100 placeholder-[#5B5780] dark:placeholder-stone-500 focus:outline-none focus:ring-2 focus:ring-[#5B3FF0]/25 dark:focus:ring-stone-400/20 transition"
      />
      {query && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear search"
          className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#5B5780] hover:text-[#1B1740] dark:hover:text-stone-200 transition"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
