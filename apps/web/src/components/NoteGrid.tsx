import React, { useState } from 'react';
import { NoteDto, SpaceDto } from '@notebook/shared';
import { Pin } from 'lucide-react';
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
  onReorderNotes?: (reorderedSectionNotes: NoteDto[]) => void;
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
  onReorderNotes,
  showArchived = false,
  emptyMessage
}) => {
  const [draggedNoteId, setDraggedNoteId] = useState<string | null>(null);
  const [dragOverNoteId, setDragOverNoteId] = useState<string | null>(null);

  const pinnedNotes = showArchived
    ? notes.filter(n => n.isPinned && n.isArchived)
    : notes.filter(n => n.isPinned && !n.isArchived);
  const otherNotes = showArchived
    ? notes.filter(n => !n.isPinned && n.isArchived)
    : notes.filter(n => !n.isPinned && !n.isArchived);

  const canReorder = Boolean(onReorderNotes) && !showArchived;

  const handleDragStart = (noteId: string) => (e: React.DragEvent<HTMLDivElement>) => {
    setDraggedNoteId(noteId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', noteId);
  };

  const handleDragOver = (targetId: string, sectionNotes: NoteDto[]) => (e: React.DragEvent<HTMLDivElement>) => {
    if (!draggedNoteId || draggedNoteId === targetId) return;
    const isSameSection = sectionNotes.some(n => n.id === draggedNoteId);
    if (!isSameSection) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverNoteId !== targetId) {
      setDragOverNoteId(targetId);
    }
  };

  const handleDrop = (targetId: string, sectionNotes: NoteDto[]) => (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const sourceId = draggedNoteId || e.dataTransfer.getData('text/plain');
    setDraggedNoteId(null);
    setDragOverNoteId(null);
    if (!sourceId || sourceId === targetId || !onReorderNotes) return;

    const fromIdx = sectionNotes.findIndex(n => n.id === sourceId);
    const toIdx = sectionNotes.findIndex(n => n.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const nextSection = [...sectionNotes];
    const [moved] = nextSection.splice(fromIdx, 1);
    nextSection.splice(toIdx, 0, moved);
    onReorderNotes(nextSection);
  };

  const handleDragEnd = () => {
    setDraggedNoteId(null);
    setDragOverNoteId(null);
  };

  const renderSectionCards = (sectionNotes: NoteDto[]) =>
    sectionNotes.map(n => (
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
        draggable={canReorder}
        isDragging={draggedNoteId === n.id}
        isDragOver={dragOverNoteId === n.id}
        onDragStart={canReorder ? handleDragStart(n.id) : undefined}
        onDragOver={canReorder ? handleDragOver(n.id, sectionNotes) : undefined}
        onDragLeave={canReorder ? () => setDragOverNoteId(prev => (prev === n.id ? null : prev)) : undefined}
        onDrop={canReorder ? handleDrop(n.id, sectionNotes) : undefined}
        onDragEnd={canReorder ? handleDragEnd : undefined}
      />
    ));

  return (
    <div className="space-y-8">
      {pinnedNotes.length > 0 && (
        <section aria-labelledby="pinned-notes-heading">
          <h3 id="pinned-notes-heading" className="lbl mb-3 flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
            <Pin className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
            <span>Pinned</span>
            <span className="tabular-nums opacity-75">{pinnedNotes.length}</span>
          </h3>
          <div className="masonry-grid">
            {renderSectionCards(pinnedNotes)}
          </div>
        </section>
      )}

      {otherNotes.length > 0 && (
        <section aria-labelledby={pinnedNotes.length > 0 ? 'other-notes-heading' : undefined}>
          {pinnedNotes.length > 0 && (
            <h3 id="other-notes-heading" className="lbl mb-3 flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
              <span>Others</span>
              <span className="tabular-nums opacity-75">{otherNotes.length}</span>
            </h3>
          )}
          <div className="masonry-grid">
            {renderSectionCards(otherNotes)}
          </div>
        </section>
      )}

      {pinnedNotes.length === 0 && otherNotes.length === 0 && (
        <div className="py-24 text-center">
          <p className="text-sm text-[var(--muted)]">
            {emptyMessage || (showArchived ? 'No archived notes' : 'No notes yet. Click "New note" or press N to start!')}
          </p>
        </div>
      )}
    </div>
  );
};
