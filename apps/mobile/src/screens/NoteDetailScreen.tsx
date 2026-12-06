import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  ActivityIndicator,
  Modal
} from 'react-native';
import { NoteDto, BlockDto, SpaceDto, NoteSnapshot, toNoteSnapshot } from '@notebook/shared';
import { MobileApiClient } from '../api/mobileClient';
import { MobileBlockEditor, MobileBlockEditorBridge } from '../components/editor/MobileBlockEditor';
import { MobileFormattingBar } from '../components/editor/MobileFormattingBar';
import {
  MobileFormattingProvider,
  useMobileFormatting,
} from '../components/editor/formattingUtils';
import { useMobileNoteHistory } from '../components/editor/history/useMobileNoteHistory';
import { useTheme } from '../context/ThemeContext';
import { useSettings } from '../context/SettingsContext';

interface NoteDetailScreenProps {
  noteId: string;
  onBack: () => void;
  onOpenNote?: (noteId: string) => void;
  spaces?: SpaceDto[];
}

const NoteDetailScreenContent: React.FC<NoteDetailScreenProps> = ({ noteId, onBack, onOpenNote, spaces: initialSpaces }) => {
  const { defaultView } = useSettings();
  const { activeState, applyStyle, applyBgColor, clearFormatting, setActiveTarget } =
    useMobileFormatting();
  const [activeNoteId, setActiveNoteId] = useState(noteId);
  const prevPropNoteIdRef = useRef(noteId);
  const propNoteSwitched = prevPropNoteIdRef.current !== noteId;
  if (propNoteSwitched) {
    prevPropNoteIdRef.current = noteId;
    if (activeNoteId !== noteId) {
      setActiveNoteId(noteId);
    }
  }
  const effectiveNoteId = propNoteSwitched ? noteId : activeNoteId;

  const [note, setNote] = useState<NoteDto | null>(null);
  const [blocks, setBlocks] = useState<BlockDto[]>([]);
  const [spaces, setSpaces] = useState<SpaceDto[]>(initialSpaces || []);
  const [loading, setLoading] = useState(true);
  const [isFullScreen, setIsFullScreen] = useState(defaultView === 'fullscreen');
  const [isFormattingBarOpen, setIsFormattingBarOpen] = useState(false);
  const [showSpaceModal, setShowSpaceModal] = useState(false);

  const noteRef = useRef<NoteDto | null>(note);
  noteRef.current = note;
  const liveBlocksRef = useRef<BlockDto[]>(blocks);
  const activeNoteIdRef = useRef(effectiveNoteId);
  activeNoteIdRef.current = effectiveNoteId;
  const noteSessionVersionRef = useRef(0);
  const historyEpochRef = useRef(0);
  const isMountedRef = useRef(true);
  const titleSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const editorBridgeRef = useRef<MobileBlockEditorBridge | null>(null);

  const clearTitleSaveTimer = () => {
    if (titleSaveTimerRef.current !== null) {
      clearTimeout(titleSaveTimerRef.current);
      titleSaveTimerRef.current = null;
    }
  };

  const cancelPendingSaveTimers = () => {
    historyEpochRef.current += 1;
    clearTitleSaveTimer();
    editorBridgeRef.current?.cancelPendingSaves();
  };

  const isNoteSessionActive = (targetNoteId: string, opSessionVersion: number) =>
    isMountedRef.current &&
    activeNoteIdRef.current === targetNoteId &&
    noteSessionVersionRef.current === opSessionVersion;

  const history = useMobileNoteHistory({
    noteId: effectiveNoteId,
    onBeforeReconcile: cancelPendingSaveTimers,
    onBlocksRemapped: (oldId, newId) => {
      editorBridgeRef.current?.remapBlockId(oldId, newId);
    },
  });

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      cancelPendingSaveTimers();
    };
  }, []);

  useEffect(() => {
    setActiveTarget(null);
  }, [effectiveNoteId, setActiveTarget]);

  useEffect(() => {
    let cancelled = false;
    const targetId = effectiveNoteId;
    activeNoteIdRef.current = targetId;
    cancelPendingSaveTimers();
    noteSessionVersionRef.current += 1;
    const opSessionVersion = noteSessionVersionRef.current;

    const fetchNote = async () => {
      try {
        setLoading(true);
        const data = await MobileApiClient.getNote(targetId);
        if (cancelled || !isNoteSessionActive(targetId, opSessionVersion)) {
          return;
        }
        const loadedBlocks = data.blocks || [];
        noteRef.current = data;
        liveBlocksRef.current = loadedBlocks;
        setNote(data);
        setBlocks(loadedBlocks);
        historyEpochRef.current += 1;
        history.initialize(toNoteSnapshot(data.title, loadedBlocks));
      } catch (err) {
        console.error('Failed to load note details on mobile', err);
      } finally {
        if (!cancelled && isNoteSessionActive(targetId, opSessionVersion)) {
          setLoading(false);
        }
      }
    };
    void fetchNote();
    return () => {
      cancelled = true;
      cancelPendingSaveTimers();
      noteSessionVersionRef.current += 1;
    };
  }, [effectiveNoteId]);

  useEffect(() => {
    MobileApiClient.getSpaces().then(setSpaces).catch(() => {});
  }, []);

  const applyRestoredSnapshot = (snapshot: NoteSnapshot) => {
    const currentNote = noteRef.current;
    if (!currentNote) return;
    const targetNoteId = currentNote.id;
    const existingById = new Map(liveBlocksRef.current.map((b) => [b.id, b]));
    const restoredBlocks: BlockDto[] = snapshot.blocks.map((b, idx) => {
      const existing = existingById.get(b.id);
      return {
        id: b.id,
        noteId: targetNoteId,
        type: b.type,
        content: b.content,
        contentJson: JSON.stringify(b.content),
        position: idx,
        createdAt: existing?.createdAt ?? '',
        updatedAt: existing?.updatedAt ?? '',
      } as BlockDto & { contentJson: string };
    });

    liveBlocksRef.current = restoredBlocks;
    setBlocks(restoredBlocks);

    const nextNote: NoteDto = {
      ...currentNote,
      title: snapshot.title,
      blocks: restoredBlocks,
    };
    noteRef.current = nextNote;
    setNote(nextNote);
  };

  const handleUndo = () => {
    const restored = history.undo();
    if (!restored) return;
    applyRestoredSnapshot(restored);
  };

  const handleRedo = () => {
    const restored = history.redo();
    if (!restored) return;
    applyRestoredSnapshot(restored);
  };

  const handleMoveNote = async (targetSpaceId: string | null) => {
    const currentNote = noteRef.current;
    if (!currentNote) return;
    const targetNoteId = currentNote.id;
    const opSessionVersion = noteSessionVersionRef.current;
    try {
      const updated = await MobileApiClient.moveNote(targetNoteId, targetSpaceId);
      if (!isNoteSessionActive(targetNoteId, opSessionVersion)) return;
      setNote((prev) => {
        if (!prev || prev.id !== targetNoteId) return prev;
        const merged: NoteDto = {
          ...updated,
          title: prev.title,
          blocks: liveBlocksRef.current,
        };
        noteRef.current = merged;
        return merged;
      });
    } catch (err) {
      console.error('Failed to move note on mobile detail', err);
    } finally {
      setShowSpaceModal(false);
    }
  };

  const handleOpenNote = async (targetIdOrTitle: string) => {
    const startNoteId = activeNoteIdRef.current;
    const startSessionVersion = noteSessionVersionRef.current;
    let targetId = targetIdOrTitle;
    try {
      const allNotes = await MobileApiClient.getNotes();
      if (!isNoteSessionActive(startNoteId, startSessionVersion)) {
        return;
      }
      const match = allNotes.find(
        n => n.id === targetIdOrTitle || n.title.toLowerCase() === targetIdOrTitle.toLowerCase(),
      );
      if (match) targetId = match.id;
    } catch {
      // ignore
    }

    if (!isNoteSessionActive(startNoteId, startSessionVersion)) {
      return;
    }

    cancelPendingSaveTimers();
    noteSessionVersionRef.current += 1;

    if (onOpenNote) {
      onOpenNote(targetId);
    } else {
      if (targetId === startNoteId) {
        return;
      }
      activeNoteIdRef.current = targetId;
      setNote(null);
      liveBlocksRef.current = [];
      setBlocks([]);
      setLoading(true);
      setActiveNoteId(targetId);
    }
  };

  const saveTitleUpdate = async (
    targetNoteId: string,
    newTitle: string,
    opSessionVersion: number,
  ) => {
    if (!isNoteSessionActive(targetNoteId, opSessionVersion)) {
      return;
    }
    const opHistoryEpoch = historyEpochRef.current;
    try {
      const serverUpdated = await MobileApiClient.updateNote(targetNoteId, { title: newTitle });
      if (!isNoteSessionActive(targetNoteId, opSessionVersion)) {
        return;
      }
      history.markConfirmedStep({ type: 'title', title: newTitle });
      if (opHistoryEpoch !== historyEpochRef.current) {
        void history.retrySync();
      }
      setNote((prev) => {
        if (!prev || prev.id !== targetNoteId) return prev;
        const merged = { ...prev, ...serverUpdated };
        if (prev.title !== newTitle) {
          merged.title = prev.title;
        }
        noteRef.current = merged;
        return merged;
      });
    } catch (err) {
      console.error('Failed to update title', err);
    }
  };

  const handleTitleChange = (newTitle: string) => {
    const currentNote = noteRef.current;
    if (!currentNote) return;
    const updated = { ...currentNote, title: newTitle };
    noteRef.current = updated;
    setNote(updated);

    history.recordSnapshot(
      toNoteSnapshot(newTitle, liveBlocksRef.current),
      'coalesce',
      'title',
    );

    clearTitleSaveTimer();
    const targetNoteId = currentNote.id;
    const opSessionVersion = noteSessionVersionRef.current;
    titleSaveTimerRef.current = setTimeout(() => {
      titleSaveTimerRef.current = null;
      void saveTitleUpdate(targetNoteId, newTitle, opSessionVersion);
    }, 1200);
  };

  const handlePinToggle = async () => {
    const currentNote = noteRef.current;
    if (!currentNote) return;
    const isPinned = !currentNote.isPinned;
    const optimistic = { ...currentNote, isPinned };
    noteRef.current = optimistic;
    setNote(optimistic);
    try {
      await MobileApiClient.updateNote(currentNote.id, { isPinned });
    } catch (err) {
      console.error('Failed to toggle pin', err);
    }
  };

  const handleDelete = async () => {
    const currentNote = noteRef.current;
    if (!currentNote) return;
    cancelPendingSaveTimers();
    try {
      await MobileApiClient.deleteNote(currentNote.id);
      onBack();
    } catch (err) {
      console.error('Failed to delete note', err);
    }
  };

  const { isDark, colors, getNoteCardColor } = useTheme();

  if (loading || !note) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.text} size="large" />
      </View>
    );
  }

  const cardBg = getNoteCardColor(note.color, isDark);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[
        styles.container,
        isFullScreen ? styles.fullscreenContainer : styles.compactContainer,
        { backgroundColor: cardBg },
        !isFullScreen && { borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)' }
      ]}
    >
      {/* Header bar */}
      <View style={[styles.header, { borderBottomColor: isDark ? 'rgba(255,255,255,0.08)' : '#EEEAFB' }]}>
        <TouchableOpacity
          onPress={onBack}
          style={[styles.backBtn, { backgroundColor: isDark ? colors.surface : '#FFFFFF' }]}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel="Back to notes"
        >
          <Text style={[styles.backText, { color: colors.text }]}>←</Text>
        </TouchableOpacity>

        <View style={styles.savedIndicator} accessibilityLabel="Saved">
          <View style={styles.savedDot} />
          <Text style={[styles.savedText, { color: colors.textMuted }]}>Saved</Text>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={() => setShowMoreMenu((prev) => !prev)}
            style={[styles.moreBtn, { backgroundColor: isDark ? colors.surface : '#FFFFFF' }]}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="More options"
            accessibilityState={{ expanded: showMoreMenu }}
          >
            <Text style={[styles.moreText, { color: colors.text }]}>•••</Text>
          </TouchableOpacity>
        </View>
      </View>

      {showMoreMenu && (
        <View style={[styles.moreMenuBar, { backgroundColor: isDark ? colors.surface : '#FFFFFF', borderBottomColor: isDark ? 'rgba(255,255,255,0.08)' : '#EEEAFB' }]}>
          <TouchableOpacity
            onPress={() => {
              setIsFormattingBarOpen((prev) => !prev);
              setShowMoreMenu(false);
            }}
            style={[
              styles.iconBtn,
              isFormattingBarOpen && {
                backgroundColor: isDark ? 'rgba(255,255,255,0.12)' : '#ECE8FF',
                borderRadius: 10,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Text formatting"
            accessibilityState={{ expanded: isFormattingBarOpen }}
            testID="toggle-formatting-bar-btn"
          >
            <Text style={[styles.iconText, styles.formattingIconText, { color: colors.text }]}>Aa</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              setIsFullScreen(prev => !prev);
              setShowMoreMenu(false);
            }}
            style={styles.iconBtn}
            accessibilityLabel={isFullScreen ? 'Exit full screen' : 'Full screen'}
            testID="toggle-fullscreen-btn"
          >
            <Text style={styles.iconText}>{isFullScreen ? '🗗' : '⛶'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              setShowSpaceModal(true);
              setShowMoreMenu(false);
            }}
            style={styles.iconBtn}
            accessibilityLabel="Move note to space"
          >
            <Text style={styles.iconText}>📁</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              handlePinToggle();
              setShowMoreMenu(false);
            }}
            style={styles.iconBtn}
            accessibilityLabel={note.isPinned ? 'Unpin' : 'Pin note'}
          >
            <Text style={styles.iconText}>{note.isPinned ? '📌' : '📍'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              setShowMoreMenu(false);
              handleDelete();
            }}
            style={styles.iconBtn}
            accessibilityLabel="Delete note"
          >
            <Text style={styles.iconText}>🗑️</Text>
          </TouchableOpacity>
        </View>
      )}

      <MobileFormattingBar
        isOpen={isFormattingBarOpen}
        activeState={activeState}
        onApplyStyle={applyStyle}
        onApplyBgColor={applyBgColor}
        onClearFormatting={clearFormatting}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        onUndo={handleUndo}
        onRedo={handleRedo}
      />

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View
          style={[
            styles.coverBanner,
            { backgroundColor: isDark ? '#2E264D' : '#CFC4FF' },
          ]}
          accessibilityElementsHidden
        />
        <TextInput
          style={[styles.titleInput, { color: colors.text }]}
          value={note.title}
          placeholder="Title"
          accessibilityLabel="Note title"
          placeholderTextColor={colors.textMuted}
          onChangeText={handleTitleChange}
        />

        <MobileBlockEditor
          noteId={note.id}
          initialBlocks={blocks}
          noteTitle={note.title}
          history={history}
          onRestoreNoteSnapshot={applyRestoredSnapshot}
          onBlocksChange={(nextBlocks) => {
            liveBlocksRef.current = nextBlocks;
          }}
          historyEpochRef={historyEpochRef}
          editorBridgeRef={editorBridgeRef}
          onOpenNote={handleOpenNote}
        />
      </ScrollView>

      {/* Move to Space Modal */}
      {showSpaceModal && (
        <Modal
          visible={true}
          transparent
          animationType="fade"
          onRequestClose={() => setShowSpaceModal(false)}
        >
          <View style={styles.modalOverlay}>
            <TouchableOpacity
              style={StyleSheet.absoluteFillObject}
              activeOpacity={1}
              onPress={() => setShowSpaceModal(false)}
            />
            <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Move to Space</Text>

              <TouchableOpacity
                style={[
                  styles.spaceOption,
                  !note.spaceId && { backgroundColor: isDark ? '#292524' : '#e7e5e4' },
                ]}
                onPress={() => handleMoveNote(null)}
              >
                <Text style={styles.optionIcon}>📑</Text>
                <Text
                  style={[
                    styles.spaceOptionText,
                    {
                      color: !note.spaceId ? colors.text : colors.textSecondary,
                      fontWeight: !note.spaceId ? '700' : '500',
                    },
                  ]}
                >
                  No Space (General)
                </Text>
              </TouchableOpacity>

              {spaces.map((s) => (
                <TouchableOpacity
                  key={s.id}
                  style={[
                    styles.spaceOption,
                    note.spaceId === s.id && { backgroundColor: isDark ? '#292524' : '#e7e5e4' },
                  ]}
                  onPress={() => handleMoveNote(s.id)}
                >
                  <Text style={styles.optionIcon}>📁</Text>
                  <Text
                    style={[
                      styles.spaceOptionText,
                      {
                        color: note.spaceId === s.id ? colors.text : colors.textSecondary,
                        fontWeight: note.spaceId === s.id ? '700' : '500',
                      },
                    ]}
                  >
                    {s.name}
                  </Text>
                </TouchableOpacity>
              ))}

              <TouchableOpacity
                onPress={() => setShowSpaceModal(false)}
                style={[styles.cancelBtn, { borderColor: colors.border }]}
              >
                <Text style={[styles.cancelText, { color: colors.textMuted }]}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}
    </KeyboardAvoidingView>
  );
};

export const NoteDetailScreen: React.FC<NoteDetailScreenProps> = (props) => (
  <MobileFormattingProvider>
    <NoteDetailScreenContent {...props} />
  </MobileFormattingProvider>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 50,
  },
  compactContainer: {
    marginHorizontal: 12,
    marginVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  fullscreenContainer: {
    marginHorizontal: 0,
    marginVertical: 0,
    borderRadius: 0,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fafaf9',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.05)',
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#3C28A0',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 14,
    elevation: 3,
  },
  backText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1B1740',
  },
  savedIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  savedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#2BC7A0',
  },
  savedText: {
    fontSize: 13,
    fontWeight: '700',
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  moreBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#3C28A0',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 14,
    elevation: 3,
  },
  moreText: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 1,
  },
  moreMenuBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  iconBtn: {
    padding: 8,
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: {
    fontSize: 16,
  },
  formattingIconText: {
    fontSize: 14,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 96,
  },
  coverBanner: {
    height: 72,
    borderRadius: 24,
    marginBottom: 16,
    width: '100%',
  },
  titleInput: {
    fontSize: 32,
    fontWeight: '800',
    color: '#1B1740',
    marginBottom: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 320,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    gap: 8,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 6,
  },
  spaceOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    gap: 8,
  },
  optionIcon: {
    fontSize: 16,
  },
  spaceOptionText: {
    fontSize: 14,
  },
  cancelBtn: {
    marginTop: 8,
    paddingVertical: 10,
    alignItems: 'center',
    borderTopWidth: 1,
  },
  cancelText: {
    fontSize: 14,
    fontWeight: 'bold',
  },
});
