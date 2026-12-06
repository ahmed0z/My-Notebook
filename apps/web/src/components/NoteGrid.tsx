import React from 'react';
import { NoteDto, SpaceDto } from '@notebook/shared';
import { NoteCard } from './NoteCard';

interface NoteGridProps {
  notes: NoteDto[];
  onSelectNote: (note: NoteDto) => void;
  onPinToggle: (note: NoteDto) => void;
  onArchiveToggle: (note: NoteDto) => void;
  onColorChange: (note: NoteDto, color: string) => void;
  onDeleteNote?: (note: NoteDto) => void;
  spaces?: SpaceDto[];
  onMoveNote?: (note: NoteDto, spaceId: string | null) => void;
  showArchived?: boolean;
  emptyMessage?: string;
}

export const NoteGrid: React.FC<NoteGridProps> = ({
  notes,
  onSelectNote,
  onPinToggle,
  onArchiveToggle,
  onColorChange,
  onDeleteNote,
  spaces,
  onMoveNote,
  showArchived = false,
  emptyMessage
}) => {
  const pinnedNotes = showArchived
    ? notes.filter(n => n.isPinned && n.isArchived)
    : notes.filter(n => n.isPinned && !n.isArchived);
  const otherNotes = showArchived
    ? notes.filter(n => !n.isPinned && n.isArchived)
    : notes.filter(n => !n.isPinned && !n.isArchived);

  return (
    <div className="space-y-8">
      {pinnedNotes.length > 0 && (
        <section aria-labelledby="pinned-notes-heading">
          <h3 id="pinned-notes-heading" className="mb-3 px-1 text-xs font-semibold uppercase tracking-wider text-notebook-muted">
            Pinned
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {pinnedNotes.map(n => (
              <NoteCard
                key={n.id}
                note={n}
                onSelect={onSelectNote}
                onPinToggle={onPinToggle}
                onArchiveToggle={onArchiveToggle}
                onColorChange={onColorChange}
                onDelete={onDeleteNote}
                spaces={spaces}
                onMoveNote={onMoveNote}
              />
            ))}
          </div>
        </section>
      )}

      {otherNotes.length > 0 && (
        <section aria-labelledby={pinnedNotes.length > 0 ? 'other-notes-heading' : undefined}>
          {pinnedNotes.length > 0 && (
            <h3 id="other-notes-heading" className="mb-3 px-1 text-xs font-semibold uppercase tracking-wider text-notebook-muted">
              Others
            </h3>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {otherNotes.map(n => (
              <NoteCard
                key={n.id}
                note={n}
                onSelect={onSelectNote}
                onPinToggle={onPinToggle}
                onArchiveToggle={onArchiveToggle}
                onColorChange={onColorChange}
                onDelete={onDeleteNote}
                spaces={spaces}
                onMoveNote={onMoveNote}
              />
            ))}
          </div>
        </section>
      )}

      {pinnedNotes.length === 0 && otherNotes.length === 0 && (
        <div className="py-24 text-center">
          <p className="text-sm text-notebook-muted">
            {emptyMessage || (showArchived ? 'No archived notes' : 'Notes you add appear here')}
          </p>
        </div>
      )}
    </div>
  );
};
