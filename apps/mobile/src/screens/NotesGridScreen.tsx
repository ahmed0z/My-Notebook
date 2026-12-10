import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, RefreshControl, Modal, ScrollView, Image } from 'react-native';
import { NoteDto, SpaceDto } from '@notebook/shared';
import { MobileApiClient } from '../api/mobileClient';
import { MobileNoteCard } from '../components/MobileNoteCard';
import { MobileSearchBar } from '../components/MobileSearchBar';
import { clearToken, clearUsername, saveAvatarUrl, saveEmail } from '../storage/authStorage';
import { useTheme } from '../context/ThemeContext';
import logoImg from '../../assets/logo.png';

interface NotesGridScreenProps {
  onSelectNote: (note: NoteDto) => void;
  onLogout: () => void;
  onToggleSideMenu?: () => void;
  onNavigate?: (screen: 'notes' | 'archive' | 'settings') => void;
  spaces?: SpaceDto[];
  activeSpaceId?: string | null;
  onSelectSpace?: (spaceId: string | null) => void;
  onMoveNote?: (note: NoteDto, spaceId: string | null) => Promise<void>;
}

export const NotesGridScreen: React.FC<NotesGridScreenProps> = ({
  onSelectNote,
  onLogout,
  onToggleSideMenu,
  onNavigate,
  spaces = [],
  activeSpaceId = null,
  onSelectSpace,
  onMoveNote,
}) => {
  const [notes, setNotes] = useState<NoteDto[]>([]);
  const [searchResults, setSearchResults] = useState<NoteDto[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [movingNote, setMovingNote] = useState<NoteDto | null>(null);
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

  const handleLogoutPress = async () => {
    await clearToken();
    await clearUsername();
    await saveAvatarUrl(null);
    await saveEmail(null);
    onLogout();
  };

  const { isDark, toggleTheme, colors } = useTheme();
  const focusProps = (controlId: string, selected?: boolean) => ({
    onFocus: () => setFocusedControl(controlId),
    onBlur: () => setFocusedControl((current) => current === controlId ? null : current),
    ...(selected === undefined ? {} : { accessibilityState: { selected } }),
  });
  const focusStyle = (controlId: string, selected = false) =>
    focusedControl === controlId && [
      styles.focusedControl,
      { borderColor: selected ? colors.accentText : colors.accent },
    ];
  const activeSpace = activeSpaceId ? spaces.find((s) => s.id === activeSpaceId) : null;
  const filteredActiveNotes = activeSpaceId
    ? notes.filter((n) => !n.isArchived && n.spaceId === activeSpaceId)
    : notes.filter((n) => !n.isArchived);
  const displayNotes =
    searchResults !== null ? searchResults.filter((n) => !n.isArchived) : filteredActiveNotes;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <View style={styles.headerTitleGroup}>
          {onToggleSideMenu && (
            <TouchableOpacity
              onPress={onToggleSideMenu}
              style={[
                styles.headerButton,
                styles.menuToggleBtn,
                { backgroundColor: colors.surface },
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
          {activeSpace && onSelectSpace && (
            <TouchableOpacity
              onPress={() => onSelectSpace(null)}
              style={[
                styles.headerButton,
                styles.backBtn,
                { backgroundColor: colors.surface },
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
          {!activeSpace && (
            <Image
              source={logoImg}
              style={{ width: 34, height: 34, borderRadius: 10, marginRight: 4 }}
              accessibilityLabel="NoteBook logo"
            />
          )}
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
            {activeSpace ? `📁 ${activeSpace.name}` : 'NoteBook'}
          </Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={handleRefresh}
            disabled={refreshing}
            style={[
              styles.headerButton,
              styles.themeToggleBtn,
              { backgroundColor: colors.surface, opacity: refreshing ? 0.6 : 1 },
              focusStyle('sync'),
            ]}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel="Sync notes"
            accessibilityRole="button"
            {...focusProps('sync')}
          >
            {refreshing ? (
              <ActivityIndicator size="small" color={colors.text} />
            ) : (
              <Text style={[styles.themeToggleText, { color: colors.text }]}>↻</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            onPress={toggleTheme}
            style={[
              styles.headerButton,
              styles.themeToggleBtn,
              { backgroundColor: colors.surface },
              focusStyle('theme'),
            ]}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel="Toggle theme"
            accessibilityRole="button"
            {...focusProps('theme')}
          >
            <Text style={styles.themeToggleText}>{isDark ? '☀️' : '🌙'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleLogoutPress}
            style={[styles.logoutBtn, focusStyle('logout')]}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel="Sign out"
            accessibilityRole="button"
            {...focusProps('logout')}
          >
            <Text style={[styles.logoutText, { color: colors.textMuted }]}>Sign Out</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.searchContainer}>
        <MobileSearchBar onSearch={handleSearch} />
      </View>

      {onSelectSpace && (
        <View style={styles.spacesContainer}>
          <Text style={[styles.sectionTitle, { color: colors.text }]} accessibilityRole="header">
            Folders
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.spacesList}
          >
            <TouchableOpacity
              onPress={() => onSelectSpace(null)}
              style={[
                styles.spaceChip,
                {
                  backgroundColor: !activeSpaceId ? colors.accent : colors.surface,
                  borderColor: !activeSpaceId ? colors.accent : colors.border,
                },
                focusStyle('space:all', !activeSpaceId),
              ]}
              accessibilityLabel="All Notes"
              accessibilityRole="button"
              {...focusProps('space:all', !activeSpaceId)}
            >
              <Text
                style={[
                  styles.spaceChipText,
                  { color: !activeSpaceId ? colors.accentText : colors.textSecondary },
                ]}
              >
                All Notes
              </Text>
            </TouchableOpacity>
            {spaces.map((space) => {
              const isActive = activeSpaceId === space.id;
              return (
                <TouchableOpacity
                  key={space.id}
                  onPress={() => onSelectSpace(space.id)}
                  style={[
                    styles.spaceChip,
                    {
                      backgroundColor: isActive ? colors.accent : colors.surface,
                      borderColor: isActive ? colors.accent : colors.border,
                    },
                    focusStyle(`space:${space.id}`, isActive),
                  ]}
                  accessibilityLabel={`Open ${space.name}`}
                  accessibilityRole="button"
                  {...focusProps(`space:${space.id}`, isActive)}
                >
                  <Text
                    style={[
                      styles.spaceChipText,
                      { color: isActive ? colors.accentText : colors.textSecondary },
                    ]}
                    numberOfLines={1}
                  >
                    📁 {space.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {loading || searching ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.text} size="large" />
        </View>
      ) : (
        <FlatList
          data={displayNotes}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <MobileNoteCard
              note={item}
              spaces={spaces}
              onPress={onSelectNote}
              onMovePress={(note) => setMovingNote(note)}
            />
          )}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                {searchResults !== null
                  ? 'No matching notes found'
                  : activeSpace
                  ? `No notes in "${activeSpace.name}" yet`
                  : 'No notes found'}
              </Text>
            </View>
          }
        />
      )}

      {/* Move Note Modal */}
      {movingNote && (
        <Modal
          visible={true}
          transparent
          animationType="fade"
          onRequestClose={() => setMovingNote(null)}
        >
          <View style={styles.moveModalOverlay}>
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
                styles.moveModalContent,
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
                    backgroundColor: colors.inputBg,
                  },
                  focusStyle('move:none', !movingNote.spaceId),
                ]}
                onPress={() => handleSelectTargetSpace(null)}
                accessibilityRole="button"
                accessibilityLabel="Move to No Space (General)"
                {...focusProps('move:none', !movingNote.spaceId)}
              >
                <Text style={styles.optionIcon}>📑</Text>
                <Text
                  style={[
                    styles.moveSpaceOptionText,
                    {
                      color: !movingNote.spaceId ? colors.text : colors.textSecondary,
                      fontWeight: !movingNote.spaceId ? '700' : '500',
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
                      backgroundColor: colors.inputBg,
                    },
                    focusStyle(`move:${s.id}`, movingNote.spaceId === s.id),
                  ]}
                  onPress={() => handleSelectTargetSpace(s.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Move to ${s.name}`}
                  {...focusProps(`move:${s.id}`, movingNote.spaceId === s.id)}
                >
                  <Text style={styles.optionIcon}>📁</Text>
                  <Text
                    style={[
                      styles.moveSpaceOptionText,
                      {
                        color: movingNote.spaceId === s.id ? colors.text : colors.textSecondary,
                        fontWeight: movingNote.spaceId === s.id ? '700' : '500',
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
                  { borderColor: colors.border },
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

      <TouchableOpacity
        style={[styles.fab, { backgroundColor: colors.accent }, focusStyle('create')]}
        activeOpacity={0.8}
        onPress={handleCreateNote}
        accessibilityLabel="Create note"
        accessibilityRole="button"
        {...focusProps('create')}
      >
        <Text style={[styles.fabText, { color: colors.accentText }]}>+</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 44,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  headerButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusedControl: {
    borderWidth: 3,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.18,
    shadowRadius: 3,
  },
  menuToggleBtn: {
    flexShrink: 0,
  },
  menuToggleText: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  backBtn: {
    flexShrink: 0,
  },
  backBtnText: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 4,
  },
  themeToggleBtn: {
    flexShrink: 0,
  },
  themeToggleText: {
    fontSize: 18,
  },
  title: {
    flexShrink: 1,
    fontSize: 20,
    fontWeight: '700',
    maxWidth: 180,
  },
  logoutBtn: {
    minHeight: 44,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  logoutText: {
    fontSize: 13,
    fontWeight: '600',
  },
  searchContainer: {
    paddingHorizontal: 16,
  },
  spacesContainer: {
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 8,
    paddingHorizontal: 16,
  },
  spacesList: {
    paddingHorizontal: 16,
    gap: 8,
  },
  spaceChip: {
    minHeight: 48,
    maxWidth: 180,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spaceChipText: {
    fontSize: 14,
    fontWeight: '600',
  },
  moveModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  moveModalContent: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    gap: 8,
  },
  moveModalTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  moveSpaceOption: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    gap: 8,
  },
  optionIcon: {
    fontSize: 16,
  },
  moveSpaceOptionText: {
    fontSize: 14,
  },
  cancelBtn: {
    marginTop: 8,
    minHeight: 48,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 1,
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: 'bold',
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
    paddingTop: 60,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 15,
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 4,
  },
  fabText: {
    fontSize: 32,
    fontWeight: '500',
    lineHeight: 36,
  },
});
