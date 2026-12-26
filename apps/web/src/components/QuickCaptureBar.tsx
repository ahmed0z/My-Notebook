import React, { useState } from 'react';
import { Plus } from 'lucide-react';

interface QuickCaptureBarProps {
  onCreate: (title: string) => void;
}

export const QuickCaptureBar: React.FC<QuickCaptureBarProps> = ({ onCreate }) => {
  const [title, setTitle] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onCreate(title.trim());
    setTitle('');
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto mb-5 flex w-full max-w-2xl items-center gap-2 rounded-[16px] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 shadow-[var(--shadow-raised)] transition-colors focus-within:border-[var(--field-line)] motion-reduce:transition-none"
    >
      <input
        type="text"
        placeholder="Take a note..."
        aria-label="Take a note"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className="min-w-0 flex-1 rounded-[10px] bg-transparent px-2.5 py-1.5 text-[14px] font-medium text-[var(--ink)] placeholder:text-[var(--muted)] focus-visible:outline-none"
      />
      <button
        type="submit"
        disabled={!title.trim()}
        title="Create note"
        aria-label="Create note"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--inverse)] text-[var(--on-inverse)] transition hover:opacity-90 active:scale-95 disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none"
      >
        <Plus className="h-4 w-4" />
      </button>
    </form>
  );
};
