import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Loader2, X } from 'lucide-react';
import { NoteDto, SpaceDto } from '@notebook/shared';
import { ApiClient } from '../../api/client';
import { DesktopApi } from '../../api/desktop';
import { BlockEditorModal } from '../editor/BlockEditorModal';

export interface StickyNoteViewProps {
  noteId: string;
}

type ResizeDir = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';

const RESIZE_HANDLES: Array<{ dir: ResizeDir; className: string }> = [
  { dir: 'n', className: 'top-0 left-2 right-2 h-1.5 cursor-ns-resize' },
  { dir: 's', className: 'bottom-0 left-2 right-2 h-1.5 cursor-ns-resize' },
  { dir: 'w', className: 'left-0 top-2 bottom-2 w-1.5 cursor-ew-resize' },
  { dir: 'e', className: 'right-0 top-2 bottom-2 w-1.5 cursor-ew-resize' },
  { dir: 'nw', className: 'top-0 left-0 w-3 h-3 cursor-nwse-resize' },
  { dir: 'ne', className: 'top-0 right-0 w-3 h-3 cursor-nesw-resize' },
  { dir: 'sw', className: 'bottom-0 left-0 w-3 h-3 cursor-nesw-resize' },
  { dir: 'se', className: 'bottom-0 right-0 w-3 h-3 cursor-nwse-resize' },
];

function computeStickyScale(width: number, height: number): number {
  const ratio = Math.min(width / 420, height / 480);
  return Math.max(0.72, Math.min(1.12, Number.isFinite(ratio) ? ratio : 1));
}

/**
 * Stripped-down, resizable live note editor rendered inside a dedicated sticky BrowserWindow (`?desktopMode=sticky&noteId=...`).
 */
export const StickyNoteView: React.FC<StickyNoteViewProps> = ({ noteId }) => {
  const [note, setNote] = useState<NoteDto | null>(null);
  const [spaces, setSpaces] = useState<SpaceDto[]>([]);
  const [notes, setNotes] = useState<NoteDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [alwaysOnTop, setAlwaysOnTop] = useState(true);
  const [scale, setScale] = useState(() =>
    typeof window !== 'undefined'
      ? computeStickyScale(window.innerWidth || 420, window.innerHeight || 480)
      : 1,
  );
  const resizeRafRef = useRef<number | null>(null);

  const loadNoteData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [loadedNote, loadedSpaces, loadedNotes] = await Promise.all([
        ApiClient.getNote(noteId),
        ApiClient.getSpaces().catch(() => [] as SpaceDto[]),
        ApiClient.getNotes().catch(() => [] as NoteDto[]),
      ]);
      setNote(loadedNote);
      setSpaces(loadedSpaces);
      setNotes(loadedNotes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sticky note');
    } finally {
      setLoading(false);
    }
  }, [noteId]);

  useEffect(() => {
    void loadNoteData();
  }, [loadNoteData]);

  useEffect(() => {
    const handleResize = () => {
      setScale(computeStickyScale(window.innerWidth || 420, window.innerHeight || 480));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleToggleAlwaysOnTop = async () => {
    const next = !alwaysOnTop;
    try {
      const res = await DesktopApi.setStickyAlwaysOnTop(noteId, next);
      setAlwaysOnTop(res.alwaysOnTop);
    } catch (err) {
      console.error('Failed to toggle sticky always-on-top', err);
    }
  };

  const handleClose = () => {
    void DesktopApi.closeStickyNote(noteId);
  };

  const startResize = async (e: React.PointerEvent<HTMLDivElement>, dir: ResizeDir) => {
    e.preventDefault();
    e.stopPropagation();
    const startScreenX = e.screenX;
    const startScreenY = e.screenY;

    let baseFrame: { x: number; y: number; width: number; height: number };
    try {
      baseFrame = await DesktopApi.getStickyFrame(noteId);
    } catch {
      baseFrame = {
        x: window.screenX || 100,
        y: window.screenY || 100,
        width: window.innerWidth || 420,
        height: window.innerHeight || 480,
      };
    }

    const onPointerMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.screenX - startScreenX;
      const dy = moveEvent.screenY - startScreenY;

      let nextX = baseFrame.x;
      let nextY = baseFrame.y;
      let nextW = baseFrame.width;
      let nextH = baseFrame.height;

      if (dir.includes('e')) nextW = Math.max(260, baseFrame.width + dx);
      if (dir.includes('s')) nextH = Math.max(280, baseFrame.height + dy);
      if (dir.includes('w')) {
        const clampedW = Math.max(260, baseFrame.width - dx);
        nextX = baseFrame.x + (baseFrame.width - clampedW);
        nextW = clampedW;
      }
      if (dir.includes('n')) {
        const clampedH = Math.max(280, baseFrame.height - dy);
        nextY = baseFrame.y + (baseFrame.height - clampedH);
        nextH = clampedH;
      }

      if (resizeRafRef.current !== null) {
        cancelAnimationFrame(resizeRafRef.current);
      }
      resizeRafRef.current = requestAnimationFrame(() => {
        void DesktopApi.setStickyFrame(noteId, {
          x: Math.round(nextX),
          y: Math.round(nextY),
          width: Math.round(nextW),
          height: Math.round(nextH),
        }).catch(() => {});
      });
    };

    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  if (loading) {
    return (
      <div className="dark h-screen w-screen flex items-center justify-center bg-[#0b0d14] text-[#f4f5f8]">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  if (error || !note) {
    return (
      <div className="dark h-screen w-screen flex flex-col items-center justify-center gap-3 bg-[#0b0d14] text-[#f4f5f8] p-4 text-center">
        <p className="text-sm font-medium">{error || 'Note not found'}</p>
        <button
          type="button"
          onClick={handleClose}
          className="px-3 py-1.5 rounded-xl bg-[var(--accent)] text-[var(--on)] text-xs font-medium"
        >
          Close
        </button>
      </div>
    );
  }

  const stickyHeaderControls = (
    <button
      type="button"
      onClick={handleClose}
      title="Close sticky note"
      aria-label="Close sticky note"
      className="rounded-xl p-2 text-notebook-muted transition hover:bg-notebook-soft hover:text-notebook-ink"
    >
      <X className="w-4 h-4" />
    </button>
  );

  return (
    <div className="dark h-screen w-screen relative overflow-hidden bg-[#0b0d14] text-[#f4f5f8]">
      <div
        data-testid="sticky-scaled-content"
        data-sticky-scale={scale.toFixed(2)}
        className="sticky-scaled-content relative h-screen w-screen flex flex-col overflow-hidden"
        style={
          {
            '--sticky-scale': scale.toFixed(2),
          } as React.CSSProperties
        }
      >
        <BlockEditorModal
          note={note}
          notes={notes}
          spaces={spaces}
          isStickyMode
          stickyHeaderControls={stickyHeaderControls}
          alwaysOnTop={alwaysOnTop}
          onToggleAlwaysOnTop={() => void handleToggleAlwaysOnTop()}
          onClose={handleClose}
          onNoteUpdated={(updated) => setNote((prev) => (prev ? { ...prev, ...updated } : updated))}
          onDeleteNote={async (deletedId) => {
            if (note.accessLevel && note.accessLevel !== 'owner') {
              return;
            }
            try {
              await ApiClient.deleteNote(deletedId);
            } finally {
              void DesktopApi.closeStickyNote(noteId);
            }
          }}
          onOpenNote={async (targetId) => {
            await DesktopApi.openStickyNote(targetId);
          }}
        />
      </div>

      {/* 8-way window resize handles */}
      {RESIZE_HANDLES.map(({ dir, className }) => (
        <div
          key={dir}
          data-testid={`sticky-resize-${dir}`}
          onPointerDown={(e) => void startResize(e, dir)}
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
          className={`fixed z-[130] ${className}`}
        />
      ))}
    </div>
  );
};
