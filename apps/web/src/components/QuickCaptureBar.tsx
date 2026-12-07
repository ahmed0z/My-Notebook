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
      className="capture mx-auto mb-8 flex w-full max-w-2xl items-center gap-2 rounded-2xl border border-notebook-line bg-notebook-solid p-2 shadow-[var(--shadow)] backdrop-blur-[26px] saturate-[1.6] transition-shadow focus-within:ring-4 focus-within:ring-notebook-accent/20 motion-reduce:transition-none"
    >
      <input
        type="text"
        placeholder="Take a note..."
        aria-label="Take a note"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className="min-w-0 flex-1 rounded-xl bg-transparent px-3 py-2 text-sm font-medium text-notebook-ink placeholder:text-notebook-muted focus-visible:outline-none"
      />
      <button
        type="submit"
        disabled={!title.trim()}
        title="Create note"
        aria-label="Create note"
        className="btn flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-notebook-accent text-[var(--on)] transition hover:opacity-90 active:scale-95 disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none"
      >
        <Plus className="h-4 w-4" />
      </button>
    </form>
  );
};
