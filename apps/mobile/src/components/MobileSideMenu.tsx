import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, Dimensions, Image, ScrollView } from 'react-native';
import { SpaceDto } from '@notebook/shared';
import { useTheme } from '../context/ThemeContext';
import { MobileSpaceSelector } from './MobileSpaceSelector';
import { MobileAvatar } from './MobileAvatar';
import logoImg from '../../assets/logo.png';

export interface MobileSideMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (screen: 'notes' | 'archive' | 'settings') => void;
  currentScreen: 'notes' | 'archive' | 'settings';
  username?: string | null;
  avatarUrl?: string | null;
  spaces?: SpaceDto[];
  activeSpaceId?: string | null;
  onSelectSpace?: (spaceId: string | null) => void;
  onCreateSpace?: (name: string, parentSpaceId?: string | null) => Promise<void>;
  onUpdateSpace?: (id: string, updates: { name?: string; parentSpaceId?: string | null }) => Promise<void>;
  onDeleteSpace?: (id: string) => Promise<void>;
}

interface NavItem {
  id: 'notes' | 'archive' | 'settings';
  label: string;
  icon: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'notes', label: 'Notes', icon: '📝' },
  { id: 'archive', label: 'Archive', icon: '📦' },
  { id: 'settings', label: 'Settings', icon: '⚙️' },
];

export const MobileSideMenu: React.FC<MobileSideMenuProps> = ({
  isOpen,
  onClose,
  onNavigate,
  currentScreen,
  username = null,
  avatarUrl = null,
  spaces = [],
  activeSpaceId = null,
  onSelectSpace,
  onCreateSpace,
  onUpdateSpace,
  onDeleteSpace,
}) => {
  const { colors } = useTheme();
  const [focusedControl, setFocusedControl] = useState<string | null>(null);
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

  if (!isOpen) return null;

  return (
    <Modal
      visible={isOpen}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        {/* Backdrop */}
        <TouchableOpacity
          style={[styles.backdrop, focusStyle('backdrop')]}
          activeOpacity={1}
          onPress={onClose}
          accessibilityLabel="Close menu backdrop"
          {...focusProps('backdrop')}
        />

        {/* Drawer content */}
        <View
          style={[
            styles.drawer,
            {
              backgroundColor: colors.surface,
              borderRightColor: colors.border,
            },
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Image
                source={logoImg}
                style={{ width: 28, height: 28, borderRadius: 6 }}
                accessibilityLabel="NoteBook logo"
              />
              <Text style={[styles.title, { color: colors.text }]}>NoteBook</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={[styles.closeBtn, focusStyle('close')]}
              accessibilityLabel="Close menu"
              accessibilityRole="button"
              {...focusProps('close')}
            >
              <Text style={[styles.closeBtnText, { color: colors.textMuted }]}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Navigation Items */}
          <ScrollView
            style={styles.navContainer}
            contentContainerStyle={styles.navContent}
            showsVerticalScrollIndicator={false}
          >
            {NAV_ITEMS.map((item) => {
              const isActive = currentScreen === item.id;
              return (
                <TouchableOpacity
                  key={item.id}
                  style={[
                    styles.navItem,
                    isActive && { backgroundColor: colors.accent },
                    focusStyle(`nav:${item.id}`, isActive),
                  ]}
                  activeOpacity={0.7}
                  onPress={() => {
                    onNavigate(item.id);
                    onClose();
                  }}
                  accessibilityLabel={item.label}
                  accessibilityRole="button"
                  {...focusProps(`nav:${item.id}`, isActive)}
                >
                  <Text style={styles.navIcon}>{item.icon}</Text>
                  <Text
                    style={[
                      styles.navText,
                      {
                        color: isActive ? colors.accentText : colors.textSecondary,
                        fontWeight: isActive ? '700' : '500',
                      },
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}

            {/* Spaces section */}
            {onSelectSpace && (
              <View style={[styles.spacesSection, { borderTopColor: colors.border }]}>
                <MobileSpaceSelector
                  spaces={spaces}
                  activeSpaceId={activeSpaceId}
                  onSelectSpace={(spaceId) => {
                    onSelectSpace(spaceId);
                    onNavigate('notes');
                    onClose();
                  }}
                  onCreateSpace={onCreateSpace || (async () => {})}
                  onUpdateSpace={onUpdateSpace}
                  onDeleteSpace={onDeleteSpace}
                />
              </View>
            )}
          </ScrollView>

          {/* Footer */}
          <View style={[styles.footer, { borderTopColor: colors.border }]}>
            <View style={styles.footerUserRow}>
              <MobileAvatar avatarUrl={avatarUrl} username={username} size={28} />
              <Text style={[styles.footerText, { color: colors.textMuted }]} numberOfLines={1}>
                {username || 'NoteBook Mobile'}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    flexDirection: 'row',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  drawer: {
    width: Math.min(Dimensions.get('window').width * 0.86, 360),
    height: '100%',
    borderRightWidth: 1,
    paddingTop: 44,
    paddingBottom: 16,
    justifyContent: 'space-between',
    zIndex: 10,
    elevation: 16,
    shadowColor: '#000',
    shadowOffset: { width: 4, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  closeBtn: {
    width: 44,
    height: 44,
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
  closeBtnText: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  navContainer: {
    flex: 1,
  },
  navContent: {
    flexGrow: 1,
    paddingVertical: 16,
    paddingHorizontal: 12,
    gap: 8,
  },
  spacesSection: {
    borderTopWidth: 1,
    marginTop: 10,
    paddingTop: 10,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    gap: 12,
  },
  navIcon: {
    fontSize: 18,
  },
  navText: {
    fontSize: 15,
  },
  footer: {
    minHeight: 68,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 8,
    borderTopWidth: 1,
  },
  footerUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  footerText: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
});
