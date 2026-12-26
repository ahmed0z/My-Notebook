import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Loader2, Maximize2, Minimize2, Minus, X } from 'lucide-react';
import { NoteDto, SpaceDto } from '@notebook/shared';
import { ApiClient } from '../../api/client';
import { DesktopApi, DESKTOP_CLIENT_ID } from '../../api/desktop';
import { StickyNoteCanvas } from './StickyNoteCanvas';

export interface StickyNoteViewProps {
  noteId: string;
}

type ResizeDir = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';

const MIN_STICKY_WIDTH = 280;
const MIN_STICKY_HEIGHT = 300;

const RESIZE_HANDLES: Array<{ dir: ResizeDir; className: string }> = [
  { dir: 'n', className: 'top-0 left-3 right-3 h-1.5 cursor-ns-resize' },
  { dir: 's', className: 'bottom-0 left-3 right-3 h-1.5 cursor-ns-resize' },
  { dir: 'w', className: 'left-0 top-3 bottom-3 w-1.5 cursor-ew-resize' },
  { dir: 'e', className: 'right-0 top-3 bottom-3 w-1.5 cursor-ew-resize' },
  { dir: 'nw', className: 'top-0 left-0 w-3.5 h-3.5 cursor-nwse-resize' },
  { dir: 'ne', className: 'top-0 right-0 w-3.5 h-3.5 cursor-nesw-resize' },
  { dir: 'sw', className: 'bottom-0 left-0 w-3.5 h-3.5 cursor-nesw-resize' },
  { dir: 'se', className: 'bottom-0 right-0 w-3.5 h-3.5 cursor-nwse-resize' },
];

function getPointerScreenCoord(
  ev: { screenX?: number; screenY?: number; clientX?: number; clientY?: number },
): { x: number; y: number } {
  return {
    x: typeof ev.screenX === 'number' && Number.isFinite(ev.screenX) ? ev.screenX : (ev.clientX ?? 0),
    y: typeof ev.screenY === 'number' && Number.isFinite(ev.screenY) ? ev.screenY : (ev.clientY ?? 0),
  };
}

export function computeStickyScale(width: number, height: number): number {
  const ratio = Math.min(width / 420, height / 480);
  return Math.max(0.55, Math.min(1.85, Number.isFinite(ratio) ? ratio : 1));
}

/**
 * Production frameless sticky-note window host (`?desktopMode=sticky&noteId=...`).
 * Renders a 1:1 un-scaled window frame with custom drag, double-click maximize, 8-way resize,
 * and proportional zoom applied strictly to the inner note canvas.
 */
export const StickyNoteView: React.FC<StickyNoteViewProps> = ({ noteId }) => {
  const [note, setNote] = useState<NoteDto | null>(null);
  const [spaces, setSpaces] = useState<SpaceDto[]>([]);
  const [notes, setNotes] = useState<NoteDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [alwaysOnTop, setAlwaysOnTop] = useState(true);
  const [isMaximized, setIsMaximized] = useState(false);
  const [scale, setScale] = useState(() =>
    typeof window !== 'undefined'
      ? computeStickyScale(window.innerWidth || 420, window.innerHeight || 480)
      : 1,
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const restoreSizeRef = useRef<{ width: number; height: number }>({ width: 420, height: 480 });
  const frameRafRef = useRef<number | null>(null);
  const isMaximizedRef = useRef(isMaximized);
  isMaximizedRef.current = isMaximized;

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
    const unsubscribe = DesktopApi.subscribeDesktopEvents((event) => {
      if (
        event.type === 'note-updated' &&
        event.noteId === noteId &&
        event.sourceId !== DESKTOP_CLIENT_ID
      ) {
        void ApiClient.getNote(noteId)
          .then((fresh) => {
            setNote(fresh);
          })
          .catch(() => {});
      }
    });
    return () => {
      unsubscribe();
    };
  }, [noteId]);

  useEffect(() => {
    let active = true;
    void DesktopApi.getStickyFrame(noteId)
      .then((frame) => {
        if (!active) return;
        frameRef.current = frame;
        restoreSizeRef.current = { width: frame.width, height: frame.height };
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [noteId]);

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    html.classList.add('sticky-mode');
    html.style.background = 'transparent';
    html.style.backgroundColor = 'transparent';
    body.style.background = 'transparent';
    body.style.backgroundColor = 'transparent';
    return () => {
      html.classList.remove('sticky-mode');
      html.style.background = '';
      html.style.backgroundColor = '';
      body.style.background = '';
      body.style.backgroundColor = '';
      if (frameRafRef.current !== null) {
        cancelAnimationFrame(frameRafRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const updateScale = (width: number, height: number) => {
      setScale(computeStickyScale(width || 420, height || 480));
    };
    const handleResize = () => {
      updateScale(window.innerWidth || 420, window.innerHeight || 480);
    };
    window.addEventListener('resize', handleResize);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      observer = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          updateScale(width, height);
        }
      });
      observer.observe(containerRef.current);
    }

    return () => {
      window.removeEventListener('resize', handleResize);
      observer?.disconnect();
    };
  }, [loading]);

  const scheduleFrameUpdate = useCallback(
    (nextFrame: { x: number; y: number; width: number; height: number }) => {
      frameRef.current = nextFrame;
      if (frameRafRef.current !== null) {
        cancelAnimationFrame(frameRafRef.current);
      }
      frameRafRef.current = requestAnimationFrame(() => {
        frameRafRef.current = null;
        void DesktopApi.setStickyFrame(noteId, nextFrame).catch(() => {});
      });
    },
    [noteId],
  );

  const resolveCurrentFrame = useCallback(async () => {
    if (frameRef.current) {
      return frameRef.current;
    }
    try {
      const fetched = await DesktopApi.getStickyFrame(noteId);
      frameRef.current = fetched;
      return fetched;
    } catch {
      return {
        x: window.screenX || 100,
        y: window.screenY || 100,
        width: window.innerWidth || 420,
        height: window.innerHeight || 480,
      };
    }
  }, [noteId]);

  const handleToggleAlwaysOnTop = async () => {
    const next = !alwaysOnTop;
    try {
      const res = await DesktopApi.setStickyAlwaysOnTop(noteId, next);
      setAlwaysOnTop(res.alwaysOnTop);
    } catch (err) {
      console.error('Failed to toggle sticky always-on-top', err);
    }
  };

  const handleMinimize = () => {
    void DesktopApi.minimizeStickyNote(noteId).catch((err) => {
      console.error('Failed to minimize sticky note', err);
    });
  };

  const handleToggleMaximize = useCallback(async () => {
    if (!isMaximizedRef.current && frameRef.current) {
      restoreSizeRef.current = {
        width: frameRef.current.width,
        height: frameRef.current.height,
      };
    }
    try {
      const res = await DesktopApi.toggleMaximizeStickyNote(noteId);
      setIsMaximized(res.maximized);
      if (res.frame) {
        frameRef.current = res.frame;
        setScale(computeStickyScale(res.frame.width, res.frame.height));
      }
    } catch (err) {
      console.error('Failed to toggle sticky maximize', err);
    }
  }, [noteId]);

  const handleClose = () => {
    void DesktopApi.closeStickyNote(noteId);
  };

  const handleHeaderPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      if ((e.target as HTMLElement).closest('button, input, a, select, textarea, [data-no-drag]')) {
        return;
      }

      const startCoord = getPointerScreenCoord(e);
      const startScreenX = startCoord.x;
      const startScreenY = startCoord.y;
      let dragOriginX = startScreenX;
      let dragOriginY = startScreenY;
      let hasMoved = false;
      let baseFrame = frameRef.current ?? {
        x: window.screenX || 100,
        y: window.screenY || 100,
        width: window.innerWidth || 420,
        height: window.innerHeight || 480,
      };

      void resolveCurrentFrame().then((resolved) => {
        if (!hasMoved) {
          baseFrame = resolved;
        }
      });

      const onPointerMove = (moveEvent: PointerEvent) => {
        const moveCoord = getPointerScreenCoord(moveEvent);
        const dx = moveCoord.x - dragOriginX;
        const dy = moveCoord.y - dragOriginY;

        if (!hasMoved) {
          if (Math.hypot(dx, dy) < 4) {
            return;
          }
          hasMoved = true;
          if (isMaximizedRef.current) {
            const restoreW = Math.max(MIN_STICKY_WIDTH, restoreSizeRef.current.width);
            const restoreH = Math.max(MIN_STICKY_HEIGHT, restoreSizeRef.current.height);
            baseFrame = {
              x: Math.round(moveCoord.x - restoreW / 2),
              y: Math.round(moveCoord.y - 20),
              width: restoreW,
              height: restoreH,
            };
            dragOriginX = moveCoord.x;
            dragOriginY = moveCoord.y;
            setIsMaximized(false);
            scheduleFrameUpdate(baseFrame);
            return;
          }
        }

        scheduleFrameUpdate({
          x: Math.round(baseFrame.x + dx),
          y: Math.round(baseFrame.y + dy),
          width: baseFrame.width,
          height: baseFrame.height,
        });
      };

      const onPointerUp = () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
      };

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
    },
    [resolveCurrentFrame, scheduleFrameUpdate],
  );

  const startResize = (e: React.PointerEvent<HTMLDivElement>, dir: ResizeDir) => {
    e.preventDefault();
    e.stopPropagation();
    const startCoord = getPointerScreenCoord(e);
    const startScreenX = startCoord.x;
    const startScreenY = startCoord.y;
    let hasResized = false;
    let baseFrame = frameRef.current ?? {
      x: window.screenX || 100,
      y: window.screenY || 100,
      width: window.innerWidth || 420,
      height: window.innerHeight || 480,
    };

    if (!frameRef.current) {
      void resolveCurrentFrame().then((resolved) => {
        if (!hasResized) {
          baseFrame = resolved;
        }
      });
    }

    const onPointerMove = (moveEvent: PointerEvent) => {
      hasResized = true;
      const moveCoord = getPointerScreenCoord(moveEvent);
      const dx = moveCoord.x - startScreenX;
      const dy = moveCoord.y - startScreenY;

      let nextX = baseFrame.x;
      let nextY = baseFrame.y;
      let nextW = baseFrame.width;
      let nextH = baseFrame.height;

      if (dir.includes('e')) nextW = Math.max(MIN_STICKY_WIDTH, baseFrame.width + dx);
      if (dir.includes('s')) nextH = Math.max(MIN_STICKY_HEIGHT, baseFrame.height + dy);
      if (dir.includes('w')) {
        const clampedW = Math.max(MIN_STICKY_WIDTH, baseFrame.width - dx);
        nextX = baseFrame.x + (baseFrame.width - clampedW);
        nextW = clampedW;
      }
      if (dir.includes('n')) {
        const clampedH = Math.max(MIN_STICKY_HEIGHT, baseFrame.height - dy);
        nextY = baseFrame.y + (baseFrame.height - clampedH);
        nextH = clampedH;
      }

      const nextFrame = {
        x: Math.round(nextX),
        y: Math.round(nextY),
        width: Math.round(nextW),
        height: Math.round(nextH),
      };
      restoreSizeRef.current = { width: nextFrame.width, height: nextFrame.height };
      scheduleFrameUpdate(nextFrame);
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
      <div
        ref={containerRef}
        className="h-screen w-screen flex items-center justify-center bg-transparent text-[var(--ink)]"
      >
        <div
          className="rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5"
          style={{ boxShadow: 'var(--shadow-dialog)' }}
        >
          <Loader2 className="w-6 h-6 animate-spin text-[var(--accent)]" />
        </div>
      </div>
    );
  }

  if (error || !note) {
    return (
      <div
        ref={containerRef}
        className="h-screen w-screen flex items-center justify-center bg-transparent text-[var(--ink)] p-4 text-center"
      >
        <div
          className="rounded-[20px] border border-[var(--border)] bg-[var(--surface)] flex flex-col items-center justify-center gap-3 p-5"
          style={{ boxShadow: 'var(--shadow-dialog)' }}
        >
          <p className="text-sm font-medium">{error || 'Note not found'}</p>
          <button
            type="button"
            onClick={handleClose}
            className="px-3 py-1.5 rounded-xl bg-[var(--inverse)] text-[var(--on-inverse)] text-xs font-medium"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  const stickyHeaderControls = (
    <div className="flex items-center gap-0.5" data-no-drag="true">
      <button
        type="button"
        onClick={handleMinimize}
        title="Minimize sticky note"
        aria-label="Minimize sticky note"
        className="rounded-lg p-1.5 text-[var(--muted)] transition hover:bg-[var(--sticky-surface,var(--subtle))] hover:text-[var(--ink)]"
      >
        <Minus className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => void handleToggleMaximize()}
        title={isMaximized ? 'Restore sticky note' : 'Maximize sticky note'}
        aria-label={isMaximized ? 'Restore sticky note' : 'Maximize sticky note'}
        className="rounded-lg p-1.5 text-[var(--muted)] transition hover:bg-[var(--sticky-surface,var(--subtle))] hover:text-[var(--ink)]"
      >
        {isMaximized ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
      </button>
      <button
        type="button"
        onClick={handleClose}
        title="Close sticky note"
        aria-label="Close sticky note"
        className="rounded-lg p-1.5 text-[var(--muted)] transition hover:bg-[var(--danger)] hover:text-[var(--on-danger)]"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  return (
    <div
      ref={containerRef}
      data-testid="sticky-note-root"
      className="h-screen w-screen relative overflow-hidden bg-transparent text-[var(--ink)]"
    >
      <StickyNoteCanvas
        note={note}
        notes={notes}
        spaces={spaces}
        stickyScale={scale}
        isStickyMaximized={isMaximized}
        onHeaderPointerDown={handleHeaderPointerDown}
        stickyHeaderControls={stickyHeaderControls}
        alwaysOnTop={alwaysOnTop}
        onToggleAlwaysOnTop={() => void handleToggleAlwaysOnTop()}
        onToggleMaximize={() => void handleToggleMaximize()}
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

      {/* 8-way window resize handles (hidden while maximized) */}
      {!isMaximized &&
        RESIZE_HANDLES.map(({ dir, className }) => (
          <div
            key={dir}
            data-testid={`sticky-resize-${dir}`}
            onPointerDown={(e) => startResize(e, dir)}
            className={`fixed z-[130] ${className}`}
          />
        ))}
    </div>
  );
};
