import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  ActivityIndicator,
  Modal
} from 'react-native';
import {
  MobileFocusableTextInput as TextInput,
  MobileFocusableTouchable as TouchableOpacity,
} from '../components/MobileFocusable';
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
        <ActivityIndicator color={colors.accent} size="large" />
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
        !isFullScreen && { borderColor: colors.border }
      ]}
    >
      {/* Header bar */}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <TouchableOpacity
          onPress={onBack}
          style={styles.backBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityLabel="Back to notes"
        >
          <Text style={[styles.backText, { color: colors.text }]}>← Back</Text>
        </TouchableOpacity>

        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={() => setIsFormattingBarOpen((prev) => !prev)}
            style={[
              styles.iconBtn,
              isFormattingBarOpen && {
                backgroundColor: colors.inputBg,
                borderColor: colors.border,
                borderWidth: 1,
                borderRadius: 12,
              },
            ]}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Text formatting"
            accessibilityState={{ expanded: isFormattingBarOpen }}
            testID="toggle-formatting-bar-btn"
          >
            <Text style={[styles.iconText, styles.formattingIconText, { color: colors.text }]}>Aa</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setIsFullScreen(prev => !prev)}
            style={styles.iconBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel={isFullScreen ? 'Exit full screen' : 'Full screen'}
            testID="toggle-fullscreen-btn"
          >
            <Text style={styles.iconText}>{isFullScreen ? '🗗' : '⛶'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setShowSpaceModal(true)}
            style={styles.iconBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel="Move note to space"
          >
            <Text style={styles.iconText}>📁</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handlePinToggle}
            style={styles.iconBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel={note.isPinned ? 'Unpin' : 'Pin note'}
          >
            <Text style={styles.iconText}>{note.isPinned ? '📌' : '📍'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleDelete}
            style={styles.iconBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel="Delete note"
          >
            <Text style={styles.iconText}>🗑️</Text>
          </TouchableOpacity>
        </View>
      </View>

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
                  !note.spaceId && { backgroundColor: colors.inputBg },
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
                    note.spaceId === s.id && { backgroundColor: colors.inputBg },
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
    marginHorizontal: 16,
    marginVertical: 16,
    borderRadius: 24,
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
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.05)',
  },
  backBtn: {
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  backText: {
    fontSize: 15,
    fontWeight: '700',
  },
  headerActions: {
    flexDirection: 'row',
    gap: 6,
  },
  iconBtn: {
    padding: 6,
  },
  iconText: {
    fontSize: 16,
  },
  formattingIconText: {
    fontSize: 14,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 22,
    paddingBottom: 48,
  },
  titleInput: {
    fontSize: 28,
    lineHeight: 36,
    fontWeight: '700',
    marginBottom: 16,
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
    borderRadius: 22,
    padding: 20,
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
    minHeight: 44,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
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
