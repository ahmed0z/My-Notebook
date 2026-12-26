import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, Dimensions, Image, ScrollView } from 'react-native';
import { ANCHOR_RADII, SpaceDto } from '@notebook/shared';
import { useTheme } from '../context/ThemeContext';
import { fontFamilies } from '../theme/fonts';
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
  onLogout?: () => void;
  onToggleTheme?: () => void;
  isDark?: boolean;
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
  onLogout,
  onToggleTheme,
  isDark,
}) => {
  const { colors, isDark: themeIsDark, toggleTheme } = useTheme();
  const [focusedControl, setFocusedControl] = useState<string | null>(null);

  const resolvedIsDark = isDark !== undefined ? isDark : themeIsDark;
  const handleToggleTheme = onToggleTheme ?? toggleTheme;
  const sidebarColor = colors.sidebar ?? colors.surface;
  const dividerColor = colors.divider ?? colors.border;
  const overlayColor = colors.overlay ?? 'rgba(28, 31, 42, 0.36)';
  const accentInkColor = colors.accentInk ?? colors.text;
  const dangerColor = colors.danger ?? '#c0392b';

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
          style={[styles.backdrop, { backgroundColor: overlayColor }, focusStyle('backdrop')]}
          activeOpacity={1}
          onPress={onClose}
          accessibilityLabel="Close menu backdrop"
          {...focusProps('backdrop')}
        />

        {/* Drawer content */}
        <View
          testID="side-menu-drawer"
          style={[
            styles.drawer,
            {
              backgroundColor: sidebarColor,
              borderRightColor: dividerColor,
            },
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: dividerColor }]}>
            <View style={styles.brandRow}>
              <Image
                source={logoImg}
                style={styles.brandLogo}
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
                    isActive && {
                      backgroundColor: colors.surface,
                      borderWidth: 1,
                      borderColor: colors.border,
                    },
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
                        color: isActive ? accentInkColor : colors.textSecondary,
                        fontFamily: isActive ? fontFamilies.sansBold : fontFamilies.sansMedium,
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
              <View style={[styles.spacesSection, { borderTopColor: dividerColor }]}>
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
          <View style={[styles.footer, { borderTopColor: dividerColor }]}>
            <View style={styles.footerUserRow}>
              <MobileAvatar avatarUrl={avatarUrl} username={username} size={32} />
              <View style={styles.footerUserMeta}>
                <Text style={[styles.footerText, { color: colors.text }]} numberOfLines={1}>
                  {username || 'NoteBook Mobile'}
                </Text>
                <Text style={[styles.footerSubtext, { color: colors.textMuted }]} numberOfLines={1}>
                  {spaces.length} {spaces.length === 1 ? 'space' : 'spaces'}
                </Text>
              </View>
            </View>
            <View style={styles.footerActionsRow}>
              <TouchableOpacity
                onPress={handleToggleTheme}
                style={[
                  styles.footerActionBtn,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                  focusStyle('theme-toggle'),
                ]}
                activeOpacity={0.75}
                accessibilityLabel="Theme toggle"
                accessibilityRole="button"
                testID="side-menu-theme-toggle"
                {...focusProps('theme-toggle')}
              >
                <Text style={[styles.footerActionText, { color: colors.text }]} numberOfLines={1}>
                  {resolvedIsDark ? '☀️ Light' : '🌙 Dark'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  onLogout?.();
                  onClose();
                }}
                style={[
                  styles.footerActionBtn,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                  focusStyle('sign-out'),
                ]}
                activeOpacity={0.75}
                accessibilityLabel="Sign out"
                accessibilityRole="button"
                testID="side-menu-sign-out"
                {...focusProps('sign-out')}
              >
                <Text style={[styles.signOutText, { color: dangerColor }]} numberOfLines={1}>
                  Sign out
                </Text>
              </TouchableOpacity>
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
    shadowOpacity: 0.2,
    shadowRadius: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandLogo: {
    width: 28,
    height: 28,
    borderRadius: ANCHOR_RADII.sm,
  },
  title: {
    fontFamily: fontFamilies.sansBold,
    fontSize: 19,
    letterSpacing: -0.3,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: ANCHOR_RADII.md,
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
    fontFamily: fontFamilies.sansBold,
    fontSize: 17,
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
    minHeight: 50,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: ANCHOR_RADII.lg,
    gap: 12,
  },
  navIcon: {
    fontSize: 18,
  },
  navText: {
    fontSize: 15,
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 8,
    borderTopWidth: 1,
    gap: 12,
  },
  footerUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  footerUserMeta: {
    flex: 1,
    minWidth: 0,
  },
  footerText: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 13.5,
  },
  footerSubtext: {
    fontFamily: fontFamilies.sans,
    fontSize: 11.5,
  },
  footerActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  footerActionBtn: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: ANCHOR_RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  footerActionText: {
    fontFamily: fontFamilies.sansMedium,
    fontSize: 13,
  },
  signOutText: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 13,
  },
});
