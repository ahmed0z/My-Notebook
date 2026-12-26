import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { ANCHOR_RADII, NoteDto } from '@notebook/shared';
import { MobileApiClient } from '../api/mobileClient';
import { MobileNoteCard } from '../components/MobileNoteCard';
import { MobileFocusableTouchable } from '../components/MobileFocusable';
import { useTheme } from '../context/ThemeContext';
import { fontFamilies } from '../theme/fonts';

export interface ArchiveScreenProps {
  onBack: () => void;
  onSelectNote: (note: NoteDto) => void;
  onToggleSideMenu?: () => void;
}

export const ArchiveScreen: React.FC<ArchiveScreenProps> = ({
  onBack,
  onSelectNote,
  onToggleSideMenu,
}) => {
  const [archivedNotes, setArchivedNotes] = useState<NoteDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { colors, isDark, toggleTheme } = useTheme();

  const loadArchivedNotes = useCallback(async () => {
    try {
      const allNotes = await MobileApiClient.getNotes();
      const filtered = allNotes.filter((n) => n.isArchived);
      setArchivedNotes(filtered);
    } catch (err) {
      console.error('Failed to load archived notes on mobile', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadArchivedNotes();
  }, [loadArchivedNotes]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadArchivedNotes();
  };

  const handleUnarchive = async (note: NoteDto) => {
    // Optimistic UI update
    setArchivedNotes((prev) => prev.filter((n) => n.id !== note.id));
    try {
      await MobileApiClient.updateNote(note.id, { isArchived: false });
    } catch (err) {
      console.error('Failed to unarchive note on mobile', err);
      // Revert if error
      loadArchivedNotes();
    }
  };

  const handleDelete = async (note: NoteDto) => {
    setArchivedNotes((prev) => prev.filter((n) => n.id !== note.id));
    try {
      await MobileApiClient.deleteNote(note.id);
    } catch (err) {
      console.error('Failed to delete archived note on mobile', err);
      loadArchivedNotes();
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          {onToggleSideMenu && (
            <MobileFocusableTouchable
              onPress={onToggleSideMenu}
              style={styles.headerBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel="Open menu"
            >
              <Text style={[styles.headerBtnText, { color: colors.text }]}>☰</Text>
            </MobileFocusableTouchable>
          )}
          <MobileFocusableTouchable
            onPress={onBack}
            style={styles.headerBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel="Back to notes"
          >
            <Text style={[styles.headerBtnText, { color: colors.text }]}>←</Text>
          </MobileFocusableTouchable>
          <Text style={[styles.title, { color: colors.text }]}>Archive</Text>
        </View>
        <MobileFocusableTouchable
          onPress={toggleTheme}
          style={styles.headerBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityLabel="Toggle theme"
        >
          <Text style={{ fontSize: 16 }}>{isDark ? '☀️' : '🌙'}</Text>
        </MobileFocusableTouchable>
      </View>

      {/* Content */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      ) : (
        <FlatList
          data={archivedNotes}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <MobileNoteCard
              note={item}
              onPress={onSelectNote}
              onUnarchive={handleUnarchive}
              onDelete={handleDelete}
            />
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
          ListEmptyComponent={
            <View
              style={[
                styles.emptyContainer,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={[styles.emptyIconWrap, { backgroundColor: colors.subtle ?? colors.inputBg }]}>
                <Text style={styles.emptyIcon}>📦</Text>
              </View>
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                No archived notes
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 50,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerBtn: {
    minWidth: 44,
    minHeight: 44,
    padding: 8,
    borderRadius: ANCHOR_RADII.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBtnText: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 20,
  },
  title: {
    fontFamily: fontFamilies.serifBold,
    fontSize: 28,
    lineHeight: 34,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 32,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    marginTop: 28,
    padding: 24,
    borderWidth: 1,
    borderRadius: ANCHOR_RADII.note,
    alignItems: 'center',
    gap: 12,
  },
  emptyIconWrap: {
    width: 64,
    height: 64,
    borderRadius: ANCHOR_RADII.note,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIcon: {
    fontSize: 30,
  },
  emptyText: {
    fontFamily: fontFamilies.sansMedium,
    fontSize: 15,
    lineHeight: 22,
  },
});
