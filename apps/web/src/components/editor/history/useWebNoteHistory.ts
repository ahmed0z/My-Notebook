import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applySyncStepToSnapshot,
  areSnapshotsEqual,
  canRedo as canRedoHistory,
  canUndo as canUndoHistory,
  commitHistory,
  createHistory,
  reconcileSnapshotStepByStep,
  redoHistory,
  remapBlockIdInHistory,
  remapBlockIdInSnapshot,
  resetHistory,
  toNoteSnapshot,
  undoHistory,
  type ConfirmedSyncStep,
  type HistoryCommitMode,
  type NoteHistoryState,
  type NoteSnapshot,
  type NoteSyncApiAdapter,
} from '@notebook/shared';
import { ApiClient } from '../../../api/client';

export interface UseWebNoteHistoryOptions {
  noteId: string;
  onBeforeReconcile?: () => void;
  onBlocksRemapped?: (oldId: string, newId: string) => void;
  onSyncSettled?: () => void;
  retryDelaysMs?: number[];
}

export interface WebNoteHistoryController {
  canUndo: boolean;
  canRedo: boolean;
  isSyncing: boolean;
  syncError: boolean;
  initialize: (snapshot: NoteSnapshot) => void;
  resetBaseline: (snapshot: NoteSnapshot) => void;
  recordSnapshot: (snapshot: NoteSnapshot, mode: HistoryCommitMode, coalesceKey?: string) => void;
  remapBlockId: (oldId: string, newId: string) => void;
  enqueueStructuralOp: (task: () => Promise<void>) => Promise<void>;
  markConfirmedStep: (step: ConfirmedSyncStep) => void;
  undo: () => NoteSnapshot | null;
  redo: () => NoteSnapshot | null;
  retrySync: () => Promise<void>;
}

const DEFAULT_RETRY_DELAYS_MS = [1200, 3000];
const EMPTY_SNAPSHOT: NoteSnapshot = toNoteSnapshot('', []);

function createNoteSyncApiAdapter(noteId: string): NoteSyncApiAdapter {
  return {
    updateNoteTitle: async (title: string) => {
      await ApiClient.updateNote(noteId, { title });
    },
    deleteBlock: async (id: string) => {
      await ApiClient.deleteBlock(id);
    },
    addBlock: async (type, contentJson, position) => {
      const created = await ApiClient.addBlock(noteId, type, contentJson, position);
      return { id: created.id };
    },
    patchBlock: async (id: string, contentJson: string) => {
      await ApiClient.patchBlock(id, { contentJson });
    },
    reorderBlocks: async (blockIds: string[]) => {
      await ApiClient.reorderBlocks(noteId, blockIds);
    },
  };
}

interface EnqueueReconcileParams {
  targetSnapshot?: NoteSnapshot;
  clearErrorBeforeStart: boolean;
  resetRetryAttempts: boolean;
}

/**
 * Manages in-memory note undo/redo history and a serialized backend reconciliation queue.
 */
export function useWebNoteHistory(
  options: UseWebNoteHistoryOptions
): WebNoteHistoryController {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  // Mirror the latest rendered prop so in-flight callbacks detect switches even before passive effects run.
  const latestPropNoteIdRef = useRef(options.noteId);
  latestPropNoteIdRef.current = options.noteId;

  const activeNoteIdRef = useRef(options.noteId);
  const sessionVersionRef = useRef(0);
  const isMountedRef = useRef(true);

  const historyRef = useRef<NoteHistoryState>(createHistory(EMPTY_SNAPSHOT));
  const confirmedSnapshotRef = useRef<NoteSnapshot>(toNoteSnapshot('', []));
  const latestTargetSnapshotRef = useRef<NoteSnapshot>(toNoteSnapshot('', []));

  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingSyncCountRef = useRef(0);
  const pendingReconcileCountRef = useRef(0);
  const pendingTargetBoxesRef = useRef<Set<{ current: NoteSnapshot }>>(new Set());

  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryAttemptRef = useRef(0);

  const [canUndoState, setCanUndoState] = useState(false);
  const [canRedoState, setCanRedoState] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState(false);

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current !== null) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const isSessionActive = useCallback((version: number, targetNoteId: string) => {
    return (
      isMountedRef.current &&
      sessionVersionRef.current === version &&
      activeNoteIdRef.current === targetNoteId &&
      latestPropNoteIdRef.current === targetNoteId
    );
  }, []);

  const syncHistoryFlags = useCallback(() => {
    if (!isMountedRef.current) {
      return;
    }
    setCanUndoState(canUndoHistory(historyRef.current));
    setCanRedoState(canRedoHistory(historyRef.current));
  }, []);

  const resetSessionWithSnapshot = useCallback(
    (snapshot: NoteSnapshot) => {
      clearRetryTimer();
      activeNoteIdRef.current = latestPropNoteIdRef.current;
      sessionVersionRef.current += 1;
      queueRef.current = Promise.resolve();
      pendingSyncCountRef.current = 0;
      pendingReconcileCountRef.current = 0;
      pendingTargetBoxesRef.current.clear();
      retryAttemptRef.current = 0;

      const normalized = toNoteSnapshot(snapshot.title, snapshot.blocks);
      historyRef.current = resetHistory(normalized);
      confirmedSnapshotRef.current = toNoteSnapshot(normalized.title, normalized.blocks);
      latestTargetSnapshotRef.current = toNoteSnapshot(normalized.title, normalized.blocks);

      if (isMountedRef.current) {
        setCanUndoState(false);
        setCanRedoState(false);
        setIsSyncing(false);
        setSyncError(false);
      }
    },
    [clearRetryTimer]
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      sessionVersionRef.current += 1;
      clearRetryTimer();
    };
  }, [clearRetryTimer]);

  useEffect(() => {
    if (activeNoteIdRef.current !== options.noteId) {
      activeNoteIdRef.current = options.noteId;
      resetSessionWithSnapshot(EMPTY_SNAPSHOT);
    }
    return () => {
      sessionVersionRef.current += 1;
      clearRetryTimer();
    };
  }, [options.noteId, clearRetryTimer, resetSessionWithSnapshot]);

  const applyBlockIdRemap = useCallback((oldId: string, newId: string) => {
    if (oldId === newId) {
      return;
    }
    historyRef.current = remapBlockIdInHistory(historyRef.current, oldId, newId);
    confirmedSnapshotRef.current = remapBlockIdInSnapshot(
      confirmedSnapshotRef.current,
      oldId,
      newId
    );
    latestTargetSnapshotRef.current = remapBlockIdInSnapshot(
      latestTargetSnapshotRef.current,
      oldId,
      newId
    );
    for (const box of pendingTargetBoxesRef.current) {
      box.current = remapBlockIdInSnapshot(box.current, oldId, newId);
    }
  }, []);

  const enqueueReconcile = useCallback(
    (params: EnqueueReconcileParams): Promise<void> => {
      clearRetryTimer();
      if (params.resetRetryAttempts) {
        retryAttemptRef.current = 0;
      }

      const capturedVersion = sessionVersionRef.current;
      const capturedNoteId = activeNoteIdRef.current;
      const targetBox = params.targetSnapshot
        ? {
            current: toNoteSnapshot(
              params.targetSnapshot.title,
              params.targetSnapshot.blocks
            ),
          }
        : null;

      if (targetBox) {
        pendingTargetBoxesRef.current.add(targetBox);
      }

      pendingSyncCountRef.current += 1;
      pendingReconcileCountRef.current += 1;

      if (isMountedRef.current) {
        setIsSyncing(true);
        if (params.clearErrorBeforeStart) {
          setSyncError(false);
        }
      }

      const runPromise = queueRef.current.then(async () => {
        if (!isSessionActive(capturedVersion, capturedNoteId)) {
          if (targetBox) {
            pendingTargetBoxesRef.current.delete(targetBox);
          }
          return;
        }

        let succeeded = false;
        try {
          const getTarget = () =>
            targetBox ? targetBox.current : latestTargetSnapshotRef.current;

          if (!areSnapshotsEqual(confirmedSnapshotRef.current, getTarget())) {
            await reconcileSnapshotStepByStep(createNoteSyncApiAdapter(capturedNoteId), {
              getConfirmed: () => confirmedSnapshotRef.current,
              setConfirmed: (next) => {
                if (!isSessionActive(capturedVersion, capturedNoteId)) {
                  return;
                }
                confirmedSnapshotRef.current = next;
              },
              getTarget,
              setTarget: (next) => {
                if (!isSessionActive(capturedVersion, capturedNoteId)) {
                  return;
                }
                if (targetBox) {
                  targetBox.current = next;
                } else {
                  latestTargetSnapshotRef.current = next;
                }
              },
              onRemapId: (oldId, newId) => {
                if (!isSessionActive(capturedVersion, capturedNoteId)) {
                  return;
                }
                applyBlockIdRemap(oldId, newId);
                optionsRef.current.onBlocksRemapped?.(oldId, newId);
              },
              isCancelled: () => !isSessionActive(capturedVersion, capturedNoteId),
            });
          }

          if (!isSessionActive(capturedVersion, capturedNoteId)) {
            return;
          }
          succeeded = true;
        } catch {
          if (!isSessionActive(capturedVersion, capturedNoteId)) {
            return;
          }
          // Skip retry scheduling if a newer reconciliation is already queued behind this step.
          const hasQueuedFollowupReconcile = pendingReconcileCountRef.current > 1;
          if (!hasQueuedFollowupReconcile) {
            setSyncError(true);
            const delays = optionsRef.current.retryDelaysMs ?? DEFAULT_RETRY_DELAYS_MS;
            const attemptIdx = retryAttemptRef.current;
            if (attemptIdx < delays.length) {
              retryAttemptRef.current = attemptIdx + 1;
              const delayMs = delays[attemptIdx];
              clearRetryTimer();
              retryTimerRef.current = setTimeout(() => {
                retryTimerRef.current = null;
                if (!isSessionActive(capturedVersion, capturedNoteId)) {
                  return;
                }
                void enqueueReconcile({
                  clearErrorBeforeStart: false,
                  resetRetryAttempts: false,
                });
              }, delayMs);
            }
          }
        } finally {
          if (targetBox) {
            pendingTargetBoxesRef.current.delete(targetBox);
          }
          if (isSessionActive(capturedVersion, capturedNoteId)) {
            pendingReconcileCountRef.current = Math.max(
              0,
              pendingReconcileCountRef.current - 1
            );
            pendingSyncCountRef.current = Math.max(
              0,
              pendingSyncCountRef.current - 1
            );

            if (pendingSyncCountRef.current === 0) {
              setIsSyncing(false);
            }

            if (succeeded && pendingReconcileCountRef.current === 0) {
              retryAttemptRef.current = 0;
              setSyncError(false);
              optionsRef.current.onSyncSettled?.();
            }
          }
        }
      });

      queueRef.current = runPromise.catch(() => undefined);
      return runPromise;
    },
    [applyBlockIdRemap, clearRetryTimer, isSessionActive]
  );

  const initialize = useCallback(
    (snapshot: NoteSnapshot) => {
      resetSessionWithSnapshot(snapshot);
    },
    [resetSessionWithSnapshot]
  );

  const resetBaseline = useCallback(
    (snapshot: NoteSnapshot) => {
      resetSessionWithSnapshot(snapshot);
    },
    [resetSessionWithSnapshot]
  );

  const recordSnapshot = useCallback(
    (snapshot: NoteSnapshot, mode: HistoryCommitMode, coalesceKey?: string) => {
      const normalized = toNoteSnapshot(snapshot.title, snapshot.blocks);
      const nextHistory = commitHistory(historyRef.current, normalized, {
        mode,
        coalesceKey,
      });
      historyRef.current = nextHistory;
      latestTargetSnapshotRef.current = toNoteSnapshot(
        nextHistory.present.title,
        nextHistory.present.blocks
      );
      syncHistoryFlags();
    },
    [syncHistoryFlags]
  );

  const remapBlockId = useCallback(
    (oldId: string, newId: string) => {
      applyBlockIdRemap(oldId, newId);
    },
    [applyBlockIdRemap]
  );

  const enqueueStructuralOp = useCallback(
    (task: () => Promise<void>): Promise<void> => {
      if (!isMountedRef.current) {
        return Promise.resolve();
      }
      const capturedVersion = sessionVersionRef.current;
      const capturedNoteId = activeNoteIdRef.current;

      pendingSyncCountRef.current += 1;
      setIsSyncing(true);

      const runPromise = queueRef.current.then(async () => {
        if (!isSessionActive(capturedVersion, capturedNoteId)) {
          return;
        }
        await task();
      });

      const settledPromise = runPromise.finally(() => {
        if (isSessionActive(capturedVersion, capturedNoteId)) {
          pendingSyncCountRef.current = Math.max(
            0,
            pendingSyncCountRef.current - 1
          );
          if (pendingSyncCountRef.current === 0) {
            setIsSyncing(false);
          }
        }
      });

      queueRef.current = settledPromise.catch(() => undefined);
      return settledPromise;
    },
    [isSessionActive]
  );

  const markConfirmedStep = useCallback((step: ConfirmedSyncStep) => {
    confirmedSnapshotRef.current = applySyncStepToSnapshot(
      confirmedSnapshotRef.current,
      step
    );
  }, []);

  const applyHistoryTransition = useCallback(
    (direction: 'undo' | 'redo'): NoteSnapshot | null => {
      if (!isMountedRef.current) {
        return null;
      }
      const current = historyRef.current;
      const canTransition =
        direction === 'undo' ? canUndoHistory(current) : canRedoHistory(current);
      if (!canTransition) {
        return null;
      }

      const nextHistory =
        direction === 'undo' ? undoHistory(current) : redoHistory(current);
      historyRef.current = nextHistory;

      const restoredTarget = toNoteSnapshot(
        nextHistory.present.title,
        nextHistory.present.blocks
      );
      latestTargetSnapshotRef.current = toNoteSnapshot(
        restoredTarget.title,
        restoredTarget.blocks
      );

      syncHistoryFlags();
      optionsRef.current.onBeforeReconcile?.();

      void enqueueReconcile({
        targetSnapshot: restoredTarget,
        clearErrorBeforeStart: true,
        resetRetryAttempts: true,
      });

      return restoredTarget;
    },
    [enqueueReconcile, syncHistoryFlags]
  );

  const undo = useCallback(() => applyHistoryTransition('undo'), [applyHistoryTransition]);

  const redo = useCallback(() => applyHistoryTransition('redo'), [applyHistoryTransition]);

  const retrySync = useCallback((): Promise<void> => {
    clearRetryTimer();
    retryAttemptRef.current = 0;
    if (!isMountedRef.current) {
      return Promise.resolve();
    }
    optionsRef.current.onBeforeReconcile?.();
    return enqueueReconcile({
      clearErrorBeforeStart: true,
      resetRetryAttempts: true,
    });
  }, [clearRetryTimer, enqueueReconcile]);

  return useMemo(
    () => ({
      canUndo: canUndoState,
      canRedo: canRedoState,
      isSyncing,
      syncError,
      initialize,
      resetBaseline,
      recordSnapshot,
      remapBlockId,
      enqueueStructuralOp,
      markConfirmedStep,
      undo,
      redo,
      retrySync,
    }),
    [
      canUndoState,
      canRedoState,
      isSyncing,
      syncError,
      initialize,
      resetBaseline,
      recordSnapshot,
      remapBlockId,
      enqueueStructuralOp,
      markConfirmedStep,
      undo,
      redo,
      retrySync,
    ]
  );
}
