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
      className="capture mb-8 flex w-full max-w-[660px] items-center gap-3 rounded-2xl border border-notebook-line bg-notebook-solid p-2 pl-4 backdrop-blur-[26px] saturate-[1.6] transition-shadow focus-within:ring-4 focus-within:ring-notebook-accent/20 motion-reduce:transition-none"
    >
      <Plus className="h-5 w-5 shrink-0 text-notebook-accent" aria-hidden="true" />
      <input
        type="text"
        placeholder="Capture a thought, or type [[ to link a note"
        aria-label="Take a note"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className="min-w-0 flex-1 bg-transparent py-1.5 text-sm font-medium text-notebook-ink placeholder:text-notebook-muted focus-visible:outline-none"
      />
      <button
        type="submit"
        disabled={!title.trim()}
        title="Create note"
        aria-label="Create note"
        className="btn shrink-0 rounded-[11px] bg-notebook-accent px-4 py-2 text-sm font-semibold text-[var(--on)] transition hover:opacity-90 active:scale-95 disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none"
      >
        Add note
      </button>
    </form>
  );
};
