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
      className="mx-auto mb-8 flex w-full max-w-2xl items-center gap-2 rounded-2xl border border-notebook-border bg-notebook-surface p-2 shadow-sm transition-shadow hover:shadow-md motion-reduce:transition-none"
    >
      <input
        type="text"
        placeholder="Take a note..."
        aria-label="Take a note"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className="min-w-0 flex-1 rounded-xl bg-transparent px-3 py-2 text-sm font-medium text-notebook-ink placeholder:text-notebook-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-notebook-focus"
      />
      <button
        type="submit"
        disabled={!title.trim()}
        title="Create note"
        aria-label="Create note"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-notebook-ink text-notebook-surface transition-colors hover:opacity-90 disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none"
      >
        <Plus className="w-4 h-4" />
      </button>
    </form>
  );
};
