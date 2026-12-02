import { useEffect, useMemo, useRef, useState } from 'react';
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
import { MobileApiClient } from '../../../api/mobileClient';

export interface UseMobileNoteHistoryOptions {
  noteId: string;
  onBeforeReconcile?: () => void;
  onBlocksRemapped?: (oldId: string, newId: string) => void;
  onSyncSettled?: () => void;
  retryDelaysMs?: number[];
}

export interface MobileNoteHistoryController {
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

function createMobileNoteSyncApiAdapter(noteId: string): NoteSyncApiAdapter {
  return {
    updateNoteTitle: async (title: string) => {
      await MobileApiClient.updateNote(noteId, { title });
    },
    deleteBlock: async (id: string) => {
      await MobileApiClient.deleteBlock(id);
    },
    addBlock: async (type, contentJson, position) => {
      const created = await MobileApiClient.addBlock(noteId, type, contentJson, position);
      return { id: created.id };
    },
    patchBlock: async (id: string, contentJson: string) => {
      await MobileApiClient.patchBlock(id, { contentJson });
    },
    reorderBlocks: async (blockIds: string[]) => {
      await MobileApiClient.reorderBlocks(noteId, blockIds);
    },
  };
}

interface EnqueueReconcileParams {
  targetSnapshot?: NoteSnapshot;
  clearErrorBeforeStart: boolean;
  resetRetryAttempts: boolean;
}

interface InternalActions {
  clearRetryTimer: () => void;
  resetSessionWithSnapshot: (snapshot: NoteSnapshot) => void;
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

/**
 * Manages in-memory mobile note undo/redo history and a serialized backend reconciliation queue.
 */
export function useMobileNoteHistory(
  options: UseMobileNoteHistoryOptions,
): MobileNoteHistoryController {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  // Mirror the latest rendered prop so in-flight callbacks detect switches before passive effects run.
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

  const setCanUndoRef = useRef(setCanUndoState);
  setCanUndoRef.current = setCanUndoState;
  const setCanRedoRef = useRef(setCanRedoState);
  setCanRedoRef.current = setCanRedoState;
  const setIsSyncingRef = useRef(setIsSyncing);
  setIsSyncingRef.current = setIsSyncing;
  const setSyncErrorRef = useRef(setSyncError);
  setSyncErrorRef.current = setSyncError;

  const actionsRef = useRef<InternalActions | null>(null);

  if (!actionsRef.current) {
    const clearRetryTimer = () => {
      if (retryTimerRef.current !== null) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };

    const isSessionActive = (version: number, targetNoteId: string) =>
      isMountedRef.current &&
      sessionVersionRef.current === version &&
      activeNoteIdRef.current === targetNoteId &&
      latestPropNoteIdRef.current === targetNoteId;

    const syncHistoryFlags = () => {
      if (!isMountedRef.current) {
        return;
      }
      setCanUndoRef.current(canUndoHistory(historyRef.current));
      setCanRedoRef.current(canRedoHistory(historyRef.current));
    };

    const resetSessionWithSnapshot = (snapshot: NoteSnapshot) => {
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
        setCanUndoRef.current(false);
        setCanRedoRef.current(false);
        setIsSyncingRef.current(false);
        setSyncErrorRef.current(false);
      }
    };

    const applyBlockIdRemap = (oldId: string, newId: string) => {
      if (oldId === newId) {
        return;
      }
      historyRef.current = remapBlockIdInHistory(historyRef.current, oldId, newId);
      confirmedSnapshotRef.current = remapBlockIdInSnapshot(
        confirmedSnapshotRef.current,
        oldId,
        newId,
      );
      latestTargetSnapshotRef.current = remapBlockIdInSnapshot(
        latestTargetSnapshotRef.current,
        oldId,
        newId,
      );
      for (const box of pendingTargetBoxesRef.current) {
        box.current = remapBlockIdInSnapshot(box.current, oldId, newId);
      }
    };

    const enqueueReconcile = (params: EnqueueReconcileParams): Promise<void> => {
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
              params.targetSnapshot.blocks,
            ),
          }
        : null;

      if (targetBox) {
        pendingTargetBoxesRef.current.add(targetBox);
      }

      pendingSyncCountRef.current += 1;
      pendingReconcileCountRef.current += 1;

      if (isMountedRef.current) {
        setIsSyncingRef.current(true);
        if (params.clearErrorBeforeStart) {
          setSyncErrorRef.current(false);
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
            await reconcileSnapshotStepByStep(createMobileNoteSyncApiAdapter(capturedNoteId), {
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
          const hasQueuedFollowupReconcile = pendingReconcileCountRef.current > 1;
          if (!hasQueuedFollowupReconcile) {
            setSyncErrorRef.current(true);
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
              pendingReconcileCountRef.current - 1,
            );
            pendingSyncCountRef.current = Math.max(0, pendingSyncCountRef.current - 1);

            if (pendingSyncCountRef.current === 0) {
              setIsSyncingRef.current(false);
            }

            if (succeeded && pendingReconcileCountRef.current === 0) {
              retryAttemptRef.current = 0;
              setSyncErrorRef.current(false);
              optionsRef.current.onSyncSettled?.();
            }
          }
        }
      });

      queueRef.current = runPromise.catch(() => undefined);
      return runPromise;
    };

    const applyHistoryTransition = (direction: 'undo' | 'redo'): NoteSnapshot | null => {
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
        nextHistory.present.blocks,
      );
      latestTargetSnapshotRef.current = toNoteSnapshot(
        restoredTarget.title,
        restoredTarget.blocks,
      );

      syncHistoryFlags();
      optionsRef.current.onBeforeReconcile?.();

      void enqueueReconcile({
        targetSnapshot: restoredTarget,
        clearErrorBeforeStart: true,
        resetRetryAttempts: true,
      });

      return restoredTarget;
    };

    actionsRef.current = {
      clearRetryTimer,
      resetSessionWithSnapshot,
      initialize: (snapshot: NoteSnapshot) => {
        resetSessionWithSnapshot(snapshot);
      },
      resetBaseline: (snapshot: NoteSnapshot) => {
        resetSessionWithSnapshot(snapshot);
      },
      recordSnapshot: (
        snapshot: NoteSnapshot,
        mode: HistoryCommitMode,
        coalesceKey?: string,
      ) => {
        const normalized = toNoteSnapshot(snapshot.title, snapshot.blocks);
        const nextHistory = commitHistory(historyRef.current, normalized, {
          mode,
          coalesceKey,
        });
        historyRef.current = nextHistory;
        latestTargetSnapshotRef.current = toNoteSnapshot(
          nextHistory.present.title,
          nextHistory.present.blocks,
        );
        syncHistoryFlags();
      },
      remapBlockId: (oldId: string, newId: string) => {
        applyBlockIdRemap(oldId, newId);
      },
      enqueueStructuralOp: (task: () => Promise<void>): Promise<void> => {
        if (!isMountedRef.current) {
          return Promise.resolve();
        }
        const capturedVersion = sessionVersionRef.current;
        const capturedNoteId = activeNoteIdRef.current;

        pendingSyncCountRef.current += 1;
        setIsSyncingRef.current(true);

        const runPromise = queueRef.current.then(async () => {
          if (!isSessionActive(capturedVersion, capturedNoteId)) {
            return;
          }
          await task();
        });

        const settledPromise = runPromise.finally(() => {
          if (isSessionActive(capturedVersion, capturedNoteId)) {
            pendingSyncCountRef.current = Math.max(0, pendingSyncCountRef.current - 1);
            if (pendingSyncCountRef.current === 0) {
              setIsSyncingRef.current(false);
            }
          }
        });

        queueRef.current = settledPromise.catch(() => undefined);
        return settledPromise;
      },
      markConfirmedStep: (step: ConfirmedSyncStep) => {
        confirmedSnapshotRef.current = applySyncStepToSnapshot(
          confirmedSnapshotRef.current,
          step,
        );
      },
      undo: () => applyHistoryTransition('undo'),
      redo: () => applyHistoryTransition('redo'),
      retrySync: (): Promise<void> => {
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
      },
    };
  }

  const actions = actionsRef.current;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      sessionVersionRef.current += 1;
      actions.clearRetryTimer();
    };
  }, []);

  useEffect(() => {
    if (activeNoteIdRef.current !== options.noteId) {
      activeNoteIdRef.current = options.noteId;
      actions.resetSessionWithSnapshot(EMPTY_SNAPSHOT);
    }
    return () => {
      sessionVersionRef.current += 1;
      actions.clearRetryTimer();
    };
  }, [options.noteId]);

  return useMemo(
    () => ({
      canUndo: canUndoState,
      canRedo: canRedoState,
      isSyncing,
      syncError,
      initialize: actions.initialize,
      resetBaseline: actions.resetBaseline,
      recordSnapshot: actions.recordSnapshot,
      remapBlockId: actions.remapBlockId,
      enqueueStructuralOp: actions.enqueueStructuralOp,
      markConfirmedStep: actions.markConfirmedStep,
      undo: actions.undo,
      redo: actions.redo,
      retrySync: actions.retrySync,
    }),
    [canUndoState, canRedoState, isSyncing, syncError, actions],
  );
}
