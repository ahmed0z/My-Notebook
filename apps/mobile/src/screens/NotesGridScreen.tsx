import React, { useState, useEffect, useCallback } from 'react';
import * as ReactNative from 'react-native';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Modal,
  ScrollView,
} from 'react-native';
import { ANCHOR_RADII, NoteDto, SpaceDto } from '@notebook/shared';
import { MobileApiClient } from '../api/mobileClient';
import { MobileNoteCard } from '../components/MobileNoteCard';
import { MobileSearchBar } from '../components/MobileSearchBar';
import { MobileSpaceSelector } from '../components/MobileSpaceSelector';
import { useTheme } from '../context/ThemeContext';
import { fontFamilies } from '../theme/fonts';

interface NotesGridScreenProps {
  onSelectNote: (note: NoteDto) => void;
  onLogout: () => void;
  onToggleSideMenu?: () => void;
  onNavigate?: (screen: 'notes' | 'archive' | 'settings') => void;
  spaces?: SpaceDto[];
  activeSpaceId?: string | null;
  onSelectSpace?: (spaceId: string | null) => void;
  onMoveNote?: (note: NoteDto, spaceId: string | null) => Promise<void>;
  onCreateSpace?: (name: string, parentSpaceId?: string | null) => Promise<void>;
  onUpdateSpace?: (id: string, updates: { name?: string; parentSpaceId?: string | null }) => Promise<void>;
  onDeleteSpace?: (id: string) => Promise<void>;
}

export const NotesGridScreen: React.FC<NotesGridScreenProps> = ({
  onSelectNote,
  onToggleSideMenu,
  spaces = [],
  activeSpaceId = null,
  onSelectSpace,
  onMoveNote,
  onCreateSpace,
  onUpdateSpace,
  onDeleteSpace,
}) => {
  const [notes, setNotes] = useState<NoteDto[]>([]);
  const [searchResults, setSearchResults] = useState<NoteDto[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [movingNote, setMovingNote] = useState<NoteDto | null>(null);
  const [spaceModalOpen, setSpaceModalOpen] = useState(false);
  const [focusedControl, setFocusedControl] = useState<string | null>(null);

  const loadNotes = async () => {
    try {
      const data = await MobileApiClient.getNotes();
      setNotes(data);
    } catch (err) {
      console.error('Failed to load notes on mobile', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadNotes();
  }, []);

  const handleRefresh = () => {
    setRefreshing(true);
    loadNotes();
  };

  const handleSearch = useCallback(async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchResults(null);
      return;
    }

    try {
      setSearching(true);
      const results = await MobileApiClient.searchNotes(trimmed);
      setSearchResults(results);
    } catch (err) {
      console.error('Failed to search notes on mobile', err);
    } finally {
      setSearching(false);
    }
  }, []);

  const handleCreateNote = async () => {
    try {
      const newNote = await MobileApiClient.createNote('New Note', undefined, activeSpaceId);
      setNotes([newNote, ...notes]);
      if (searchResults !== null) {
        setSearchResults([newNote, ...searchResults]);
      }
      onSelectNote(newNote);
    } catch (err) {
      console.error('Failed to create note on mobile', err);
    }
  };

  const handleSelectTargetSpace = async (targetSpaceId: string | null) => {
    if (!movingNote) return;
    try {
      const updated = await MobileApiClient.moveNote(movingNote.id, targetSpaceId);
      setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
      if (onMoveNote) {
        await onMoveNote(movingNote, targetSpaceId);
      }
    } catch (err) {
      console.error('Failed to move note on mobile', err);
    } finally {
      setMovingNote(null);
    }
  };

  const handleSelectSpaceFromModal = (spaceId: string | null) => {
    if (onSelectSpace) {
      onSelectSpace(spaceId);
    }
    setSpaceModalOpen(false);
  };

  const handleCreateSpace = async (name: string, parentSpaceId?: string | null) => {
    if (onCreateSpace) {
      await onCreateSpace(name, parentSpaceId);
    } else if (typeof MobileApiClient.createSpace === 'function') {
      await MobileApiClient.createSpace(name, parentSpaceId);
    }
  };

  const { colors } = useTheme();
  const overlayColor = colors.overlay ?? 'rgba(28,31,42,0.36)';
  const subtleColor = colors.subtle ?? colors.inputBg;
  const dividerColor = colors.divider ?? colors.border;
  const inverseColor = colors.inverse ?? colors.buttonBg;
  const onInverseColor = colors.onInverse ?? colors.buttonText;
  const accentInkColor = colors.accentInk ?? colors.text;

  const focusProps = (controlId: string, selected?: boolean) => ({
    onFocus: () => setFocusedControl(controlId),
    onBlur: () => setFocusedControl((current) => (current === controlId ? null : current)),
    ...(selected === undefined ? {} : { accessibilityState: { selected } }),
  });
  const focusStyle = (controlId: string, selected = false) =>
    focusedControl === controlId && [
      styles.focusedControl,
      { borderColor: selected ? accentInkColor : colors.accent },
    ];

  const activeSpace = activeSpaceId ? spaces.find((s) => s.id === activeSpaceId) : null;
  const filteredActiveNotes = activeSpaceId
    ? notes.filter((n) => !n.isArchived && n.spaceId === activeSpaceId)
    : notes.filter((n) => !n.isArchived);
  const displayNotes =
    searchResults !== null ? searchResults.filter((n) => !n.isArchived) : filteredActiveNotes;

  const pinnedNotes = displayNotes.filter((n) => n.isPinned);
  const otherNotes = displayNotes.filter((n) => !n.isPinned);
  const pinnedRows: NoteDto[][] = [];
  for (let i = 0; i < pinnedNotes.length; i += 2) {
    pinnedRows.push(pinnedNotes.slice(i, i + 2));
  }

  const listHeader =
    pinnedNotes.length > 0 || otherNotes.length > 0 ? (
      <View style={styles.sectionsHeader}>
        {pinnedNotes.length > 0 && (
          <View style={styles.pinnedSection}>
            <Text
              style={[styles.sectionLabel, { color: colors.textMuted }]}
              accessibilityRole="header"
            >
              {`PINNED ${pinnedNotes.length}`}
            </Text>
            {pinnedRows.map((row, rowIndex) => (
              <View key={`pinned-row-${rowIndex}`} style={styles.gridRow}>
                {row.map((item) => (
                  <View key={item.id} style={styles.gridItem}>
                    <MobileNoteCard
                      note={item}
                      spaces={spaces}
                      onPress={onSelectNote}
                      onMovePress={(note) => setMovingNote(note)}
                    />
                  </View>
                ))}
                {row.length === 1 && <View style={styles.gridItem} />}
              </View>
            ))}
          </View>
        )}
        {otherNotes.length > 0 && (
          <Text
            style={[
              styles.sectionLabel,
              pinnedNotes.length > 0 && styles.othersLabelSpaced,
              { color: colors.textMuted },
            ]}
            accessibilityRole="header"
          >
            {`OTHERS ${otherNotes.length}`}
          </Text>
        )}
      </View>
    ) : null;

  const emptyState = (
    <View style={styles.emptyContainer}>
      <Text style={[styles.emptyText, { color: colors.textMuted }]}>
        {searchResults !== null
          ? 'No matching notes found'
          : activeSpace
          ? `No notes in "${activeSpace.name}" yet`
          : 'No notes found'}
      </Text>
    </View>
  );

  const KeyboardAvoidingWrapper: any = (ReactNative as any).KeyboardAvoidingView ?? View;
  const keyboardBehavior =
    (ReactNative as any).Platform?.OS === 'ios' ? 'padding' : undefined;

  return (
    <KeyboardAvoidingWrapper
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={keyboardBehavior}
    >
      <View style={styles.screenInner}>
      <View style={styles.header}>
        <View style={styles.headerTitleGroup}>
          {activeSpace && onSelectSpace && (
            <TouchableOpacity
              onPress={() => onSelectSpace(null)}
              style={[
                styles.headerButton,
                { backgroundColor: colors.surface, borderColor: colors.border },
                focusStyle('back'),
              ]}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel="Back to All Notes"
              accessibilityRole="button"
              {...focusProps('back')}
            >
              <Text style={[styles.backBtnText, { color: colors.text }]}>←</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={() => setSpaceModalOpen(true)}
            style={[styles.spaceTrigger, focusStyle('spaceSelector')]}
            activeOpacity={0.75}
            hitSlop={{ top: 6, bottom: 6, left: 4, right: 8 }}
            accessibilityLabel="Select space"
            accessibilityRole="button"
            {...focusProps('spaceSelector')}
          >
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
              {activeSpace ? activeSpace.name : 'Notes'}
            </Text>
            <Text style={[styles.titleChevron, { color: colors.textMuted }]}>⌄</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.headerActions}>
          {onToggleSideMenu && (
            <TouchableOpacity
              onPress={onToggleSideMenu}
              style={[
                styles.headerButton,
                { backgroundColor: colors.surface, borderColor: colors.border },
                focusStyle('menu'),
              ]}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel="Open menu"
              accessibilityRole="button"
              {...focusProps('menu')}
            >
              <Text style={[styles.menuToggleText, { color: colors.text }]}>☰</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {loading || searching ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.text} size="large" />
        </View>
      ) : (
        <FlatList
          data={otherNotes}
          numColumns={2}
          columnWrapperStyle={styles.gridRow}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={listHeader}
          renderItem={({ item }) => (
            <View style={styles.gridItem}>
              <MobileNoteCard
                note={item}
                spaces={spaces}
                onPress={onSelectNote}
                onMovePress={(note) => setMovingNote(note)}
              />
            </View>
          )}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={colors.accent}
              colors={[colors.accent]}
            />
          }
          ListEmptyComponent={pinnedNotes.length === 0 ? emptyState : null}
        />
      )}

      {/* Space Selector Modal */}
      {spaceModalOpen && (
        <Modal
          visible={true}
          transparent
          animationType="fade"
          onRequestClose={() => setSpaceModalOpen(false)}
        >
          <View style={[styles.modalOverlay, { backgroundColor: overlayColor }]}>
            <TouchableOpacity
              style={[StyleSheet.absoluteFillObject, focusStyle('space:backdrop')]}
              activeOpacity={1}
              onPress={() => setSpaceModalOpen(false)}
              accessibilityLabel="Close space selector"
              accessibilityRole="button"
              {...focusProps('space:backdrop')}
            />
            <View
              style={[
                styles.modalContent,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <ScrollView style={styles.spaceModalScroll} showsVerticalScrollIndicator={false}>
                <MobileSpaceSelector
                  spaces={spaces}
                  activeSpaceId={activeSpaceId}
                  onSelectSpace={handleSelectSpaceFromModal}
                  onCreateSpace={handleCreateSpace}
                  onUpdateSpace={onUpdateSpace}
                  onDeleteSpace={onDeleteSpace}
                />
              </ScrollView>
              <TouchableOpacity
                onPress={() => setSpaceModalOpen(false)}
                style={[
                  styles.cancelBtn,
                  { borderTopColor: dividerColor },
                  focusStyle('space:close'),
                ]}
                accessibilityRole="button"
                accessibilityLabel="Close spaces"
                {...focusProps('space:close')}
              >
                <Text style={[styles.cancelBtnText, { color: colors.textMuted }]}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}

      {/* Move Note Modal */}
      {movingNote && (
        <Modal
          visible={true}
          transparent
          animationType="fade"
          onRequestClose={() => setMovingNote(null)}
        >
          <View style={[styles.modalOverlay, { backgroundColor: overlayColor }]}>
            <TouchableOpacity
              style={[StyleSheet.absoluteFillObject, focusStyle('move:backdrop')]}
              activeOpacity={1}
              onPress={() => setMovingNote(null)}
              accessibilityLabel="Close move note dialog"
              accessibilityRole="button"
              {...focusProps('move:backdrop')}
            />
            <View
              style={[
                styles.modalContent,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.moveModalTitle, { color: colors.text }]}>
                Move "{movingNote.title || 'Untitled Note'}" to space
              </Text>

              <TouchableOpacity
                style={[
                  styles.moveSpaceOption,
                  !movingNote.spaceId && {
                    backgroundColor: subtleColor,
                  },
                  focusStyle('move:none', !movingNote.spaceId),
                ]}
                onPress={() => handleSelectTargetSpace(null)}
                accessibilityRole="button"
                accessibilityLabel="Move to No Space (General)"
                {...focusProps('move:none', !movingNote.spaceId)}
              >
                <Text
                  style={[
                    styles.moveSpaceOptionText,
                    {
                      color: !movingNote.spaceId ? accentInkColor : colors.textSecondary,
                      fontFamily: !movingNote.spaceId
                        ? fontFamilies.sansBold
                        : fontFamilies.sansMedium,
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
                    styles.moveSpaceOption,
                    movingNote.spaceId === s.id && {
                      backgroundColor: subtleColor,
                    },
                    focusStyle(`move:${s.id}`, movingNote.spaceId === s.id),
                  ]}
                  onPress={() => handleSelectTargetSpace(s.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Move to ${s.name}`}
                  {...focusProps(`move:${s.id}`, movingNote.spaceId === s.id)}
                >
                  <Text
                    style={[
                      styles.moveSpaceOptionText,
                      {
                        color: movingNote.spaceId === s.id ? accentInkColor : colors.textSecondary,
                        fontFamily:
                          movingNote.spaceId === s.id
                            ? fontFamilies.sansBold
                            : fontFamilies.sansMedium,
                      },
                    ]}
                  >
                    {s.name}
                  </Text>
                </TouchableOpacity>
              ))}

              <TouchableOpacity
                onPress={() => setMovingNote(null)}
                style={[
                  styles.cancelBtn,
                  { borderTopColor: dividerColor },
                  focusStyle('move:cancel'),
                ]}
                accessibilityRole="button"
                accessibilityLabel="Cancel move"
                {...focusProps('move:cancel')}
              >
                <Text style={[styles.cancelBtnText, { color: colors.textMuted }]}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}

      {/* Floating Bottom Search + Inverse FAB Bar */}
      <View style={styles.bottomBar}>
        <View style={styles.bottomSearch}>
          <MobileSearchBar onSearch={handleSearch} placeholder="Search notes" />
        </View>
        <TouchableOpacity
          style={[
            styles.fab,
            { backgroundColor: inverseColor },
            focusStyle('create'),
          ]}
          activeOpacity={0.85}
          onPress={handleCreateNote}
          accessibilityLabel="Create note"
          accessibilityRole="button"
          {...focusProps('create')}
        >
          <Text style={[styles.fabText, { color: onInverseColor }]}>+</Text>
        </TouchableOpacity>
      </View>
      </View>
    </KeyboardAvoidingWrapper>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 48,
  },
  screenInner: {
    flex: 1,
    position: 'relative',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 8,
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
    gap: 8,
  },
  headerButton: {
    width: 44,
    height: 44,
    borderRadius: ANCHOR_RADII.xl,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  spaceTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    minHeight: 44,
    paddingHorizontal: 4,
    borderRadius: ANCHOR_RADII.lg,
    gap: 6,
  },
  title: {
    flexShrink: 1,
    fontFamily: fontFamilies.serifBold,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.4,
  },
  titleChevron: {
    fontSize: 20,
    fontWeight: '600',
    marginTop: 2,
  },
  focusedControl: {
    borderWidth: 3,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.16,
    shadowRadius: 3,
  },
  menuToggleText: {
    fontSize: 18,
    fontWeight: '600',
  },
  backBtnText: {
    fontSize: 18,
    fontWeight: '600',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  sectionsHeader: {
    paddingTop: 4,
  },
  pinnedSection: {
    marginBottom: 4,
  },
  sectionLabel: {
    fontFamily: fontFamilies.sansBold,
    fontSize: 11.5,
    letterSpacing: 1.1,
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  othersLabelSpaced: {
    marginTop: 8,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 12,
  },
  gridItem: {
    flex: 1,
    maxWidth: '48.8%',
    minWidth: 0,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 104,
    flexGrow: 1,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    paddingTop: 64,
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: fontFamilies.sans,
    fontSize: 15,
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    width: '100%',
    maxWidth: 360,
    maxHeight: '80%',
    borderRadius: ANCHOR_RADII.dialog,
    padding: 20,
    borderWidth: 1,
    shadowColor: '#2d3142',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 24,
    elevation: 8,
    gap: 8,
  },
  spaceModalScroll: {
    flexGrow: 0,
  },
  moveModalTitle: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 16.5,
    marginBottom: 6,
  },
  moveSpaceOption: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 46,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: ANCHOR_RADII.lg,
  },
  moveSpaceOptionText: {
    fontFamily: fontFamilies.sansMedium,
    fontSize: 14,
  },
  cancelBtn: {
    marginTop: 6,
    minHeight: 44,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 1,
  },
  cancelBtnText: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 14,
  },
  bottomBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  bottomSearch: {
    flex: 1,
    minWidth: 0,
  },
  fab: {
    width: 54,
    height: 54,
    borderRadius: ANCHOR_RADII.note,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 5,
    flexShrink: 0,
  },
  fabText: {
    fontFamily: fontFamilies.sansMedium,
    fontSize: 28,
    lineHeight: 32,
  },
});
