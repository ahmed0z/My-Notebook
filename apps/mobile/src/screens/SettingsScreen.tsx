import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import {
  MobileFocusableTextInput as TextInput,
  MobileFocusableTouchable as TouchableOpacity,
} from '../components/MobileFocusable';
import { ANCHOR_ACCENTS, ANCHOR_RADII, AccentColorId, resolveNotePalette } from '@notebook/shared';
import { useTheme } from '../context/ThemeContext';
import { useSettings } from '../context/SettingsContext';
import { fontFamilies } from '../theme/fonts';
import { MobileApiClient } from '../api/mobileClient';
import {
  clearToken,
  clearUsername,
  getUsername,
  saveUsername,
  getAvatarUrl,
  saveAvatarUrl,
  getEmail,
  saveEmail,
  saveToken,
} from '../storage/authStorage';
import { MobileAvatar, GEOMETRIC_AVATAR_PRESETS } from '../components/MobileAvatar';

export interface SettingsScreenProps {
  onBack: () => void;
  onToggleSideMenu?: () => void;
  currentUsername?: string;
  onLogout?: () => void;
  onProfileUpdated?: (profile: { username: string; email?: string | null; avatarUrl?: string | null }) => void;
}

const ACCENT_OPTIONS: { id: AccentColorId; label: string }[] = (
  Object.values(ANCHOR_ACCENTS) as { id: AccentColorId; label: string }[]
).map(({ id, label }) => ({ id, label }));

const THEME_OPTIONS: { value: 'light' | 'dark' | 'system'; label: string; icon: string }[] = [
  { value: 'light', label: 'Light', icon: '☀️' },
  { value: 'dark', label: 'Dark', icon: '🌙' },
  { value: 'system', label: 'System', icon: '📱' },
];

const VIEW_OPTIONS: { value: 'compact' | 'fullscreen'; label: string; icon: string }[] = [
  { value: 'compact', label: 'Compact', icon: '🗗' },
  { value: 'fullscreen', label: 'Full Screen', icon: '⛶' },
];

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  onBack,
  onToggleSideMenu,
  currentUsername,
  onLogout,
  onProfileUpdated,
}) => {
  const { colors, isDark, theme = 'system', setTheme, accent = 'coral', setAccent } = useTheme();
  const { defaultView = 'compact', setDefaultView } = useSettings();
  const subtleBg = colors.subtle ?? colors.inputBg;
  const dividerColor = colors.divider ?? colors.border;
  const primaryButtonBg = colors.inverse ?? colors.buttonBg;
  const primaryButtonText = colors.onInverse ?? colors.buttonText;
  const accentInkColor = colors.accentInk ?? colors.text;
  const checkMarkColor = colors.checkMark ?? (isDark ? '#1c1d21' : '#ffffff');
  const dangerColor = colors.danger ?? '#c0392b';
  const successBg = resolveNotePalette('green', isDark).bg;
  const successText = isDark
    ? (colors.added ?? ANCHOR_ACCENTS.green.dark.ink)
    : ANCHOR_ACCENTS.green.light.ink;
  const errorBg = resolveNotePalette('red', isDark).bg;

  const [loggedInUsername, setLoggedInUsername] = useState<string | null>(currentUsername ?? null);
  const [profileUsername, setProfileUsername] = useState(currentUsername ?? '');
  const [profileEmail, setProfileEmail] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    Promise.all([getUsername(), getAvatarUrl(), getEmail()])
      .then(([u, a, e]) => {
        if (u && !currentUsername) {
          setLoggedInUsername(u);
          setProfileUsername((prev) => prev || u);
        }
        if (a) setAvatarUrl(a);
        if (e) setProfileEmail(e);
      })
      .catch(() => {});

    MobileApiClient.getProfile()
      .then((profile) => {
        setLoggedInUsername(profile.username);
        setProfileUsername(profile.username);
        setProfileEmail(profile.email ?? '');
        setAvatarUrl(profile.avatarUrl ?? null);
        saveUsername(profile.username).catch(() => {});
        saveEmail(profile.email ?? null).catch(() => {});
        saveAvatarUrl(profile.avatarUrl ?? null).catch(() => {});
      })
      .catch(() => {});
  }, [currentUsername]);

  // Change Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Add User state
  const [newUsername, setNewUsername] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [userLoading, setUserLoading] = useState(false);
  const [userMessage, setUserMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSaveProfile = async () => {
    setProfileMessage(null);
    const trimmedUsername = profileUsername.trim();
    if (!trimmedUsername) {
      setProfileMessage({ type: 'error', text: 'Username is required.' });
      return;
    }

    try {
      setProfileLoading(true);
      const trimmedEmail = profileEmail.trim() || null;
      const res = await MobileApiClient.updateProfile({
        username: trimmedUsername,
        email: trimmedEmail,
        avatarUrl: avatarUrl || null,
      });
      setLoggedInUsername(res.username);
      setProfileUsername(res.username);
      setProfileEmail(res.email ?? '');
      setAvatarUrl(res.avatarUrl ?? null);
      if (res.token) {
        await saveToken(res.token);
      }
      await saveUsername(res.username);
      await saveEmail(res.email ?? null);
      await saveAvatarUrl(res.avatarUrl ?? null);
      onProfileUpdated?.({
        username: res.username,
        email: res.email ?? null,
        avatarUrl: res.avatarUrl ?? null,
      });
      setProfileMessage({ type: 'success', text: 'Profile updated successfully.' });
    } catch (err: any) {
      setProfileMessage({ type: 'error', text: err.message || 'Failed to update profile.' });
    } finally {
      setProfileLoading(false);
    }
  };

  const handleChangePassword = async () => {
    setPasswordMessage(null);
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordMessage({ type: 'error', text: 'All password fields are required.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ type: 'error', text: 'New passwords do not match.' });
      return;
    }

    try {
      setPasswordLoading(true);
      await MobileApiClient.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMessage({ type: 'success', text: 'Password changed successfully.' });
    } catch (err: any) {
      setPasswordMessage({ type: 'error', text: err.message || 'Failed to change password.' });
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleCreateUser = async () => {
    setUserMessage(null);
    if (!newUsername.trim() || !newUserPassword) {
      setUserMessage({ type: 'error', text: 'Username and password are required.' });
      return;
    }

    try {
      setUserLoading(true);
      await MobileApiClient.createUser(newUsername.trim(), newUserPassword);
      const createdName = newUsername.trim();
      setNewUsername('');
      setNewUserPassword('');
      setUserMessage({ type: 'success', text: `User "${createdName}" created successfully.` });
    } catch (err: any) {
      setUserMessage({ type: 'error', text: err.message || 'Failed to create user.' });
    } finally {
      setUserLoading(false);
    }
  };

  const handleSignOut = async () => {
    await Promise.all([
      Promise.resolve(clearToken()).catch(() => {}),
      Promise.resolve(clearUsername()).catch(() => {}),
      Promise.resolve(saveAvatarUrl(null)).catch(() => {}),
      Promise.resolve(saveEmail(null)).catch(() => {}),
    ]);
    onLogout?.();
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          {onToggleSideMenu && (
            <TouchableOpacity
              onPress={onToggleSideMenu}
              style={styles.headerBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel="Open menu"
            >
              <Text style={[styles.headerBtnText, { color: colors.text }]}>☰</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={onBack}
            style={styles.headerBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel="Back to notes"
          >
            <Text style={[styles.headerBtnText, { color: colors.text }]}>←</Text>
          </TouchableOpacity>
          <Text style={[styles.title, { color: colors.text }]}>Settings</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Appearance Section */}
        <View
          style={[
            styles.sectionCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionIcon}>🎨</Text>
            <View style={styles.sectionHeaderText}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Appearance
              </Text>
              <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>
                Color themes & display options
              </Text>
            </View>
          </View>
          <View style={styles.themeOptionsContainer}>
            <Text style={[styles.optionLabel, { color: colors.textSecondary }]}>
              Theme
            </Text>
            <View
              style={[
                styles.themeSegmentedControl,
                {
                  backgroundColor: subtleBg,
                  borderColor: colors.border,
                },
              ]}
              accessibilityRole="radiogroup"
            >
              {THEME_OPTIONS.map((option) => {
                const isSelected = theme === option.value;
                return (
                  <TouchableOpacity
                    key={option.value}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={`${option.label} theme`}
                    testID={`theme-option-${option.value}`}
                    onPress={() => setTheme?.(option.value)}
                    style={[
                      styles.themeOptionButton,
                      isSelected && [
                        styles.themeOptionButtonActive,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.border,
                        },
                      ],
                    ]}
                  >
                    <Text style={styles.themeOptionIcon}>{option.icon}</Text>
                    <Text
                      style={[
                        styles.themeOptionText,
                        isSelected ? styles.textSemiBold : styles.textMedium,
                        { color: isSelected ? accentInkColor : colors.textMuted },
                      ]}
                    >
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={styles.accentOptionsContainer}>
            <Text style={[styles.optionLabel, { color: colors.textSecondary }]}>
              Accent Color
            </Text>
            <View
              style={styles.accentGrid}
              accessibilityRole="radiogroup"
              accessibilityLabel="Accent color"
            >
              {ACCENT_OPTIONS.map((opt) => {
                const def = ANCHOR_ACCENTS[opt.id];
                const swatchHex = isDark ? def.dark.strong : def.light.strong;
                const inkHex = isDark ? def.dark.ink : def.light.ink;
                const isSelected = accent === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    testID={`accent-option-${opt.id}`}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={`${opt.label} accent`}
                    onPress={() => setAccent?.(opt.id)}
                    style={[
                      styles.accentChip,
                      {
                        backgroundColor: isSelected ? subtleBg : colors.surface,
                        borderColor: isSelected ? swatchHex : colors.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.accentSwatch,
                        { backgroundColor: swatchHex },
                      ]}
                    >
                      {isSelected && (
                        <Text style={[styles.accentSwatchCheck, { color: checkMarkColor }]}>
                          ✓
                        </Text>
                      )}
                    </View>
                    <Text
                      style={[
                        styles.accentLabel,
                        isSelected ? styles.textSemiBold : styles.textMedium,
                        { color: isSelected ? inkHex : colors.text },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>

        {/* View Preferences Section */}
        <View
          style={[
            styles.sectionCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionIcon}>📐</Text>
            <View style={styles.sectionHeaderText}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                View Preferences
              </Text>
              <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>
                Default opening mode and layout
              </Text>
            </View>
          </View>
          <View style={styles.themeOptionsContainer}>
            <Text style={[styles.optionLabel, { color: colors.textSecondary }]}>
              Default View
            </Text>
            <View
              style={[
                styles.themeSegmentedControl,
                {
                  backgroundColor: subtleBg,
                  borderColor: colors.border,
                },
              ]}
              accessibilityRole="radiogroup"
            >
              {VIEW_OPTIONS.map((option) => {
                const isSelected = defaultView === option.value;
                return (
                  <TouchableOpacity
                    key={option.value}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={`${option.label} view`}
                    testID={`view-option-${option.value}`}
                    onPress={() => setDefaultView?.(option.value)}
                    style={[
                      styles.themeOptionButton,
                      isSelected && [
                        styles.themeOptionButtonActive,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.border,
                        },
                      ],
                    ]}
                  >
                    <Text style={styles.themeOptionIcon}>{option.icon}</Text>
                    <Text
                      style={[
                        styles.themeOptionText,
                        isSelected ? styles.textSemiBold : styles.textMedium,
                        { color: isSelected ? accentInkColor : colors.textMuted },
                      ]}
                    >
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>

        {/* Account Section */}
        <View
          style={[
            styles.sectionCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionIcon}>👤</Text>
            <View style={styles.sectionHeaderText}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Account & Security
              </Text>
              <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>
                Manage your credentials and users
              </Text>
            </View>
          </View>

          {/* Current user */}
          <View
            style={[
              styles.currentUserBox,
              {
                backgroundColor: subtleBg,
                borderColor: colors.border,
              },
            ]}
          >
            <MobileAvatar
              avatarUrl={avatarUrl}
              username={loggedInUsername || currentUsername}
              size={32}
            />
            <Text style={[styles.currentUserLabel, { color: colors.textMuted }]}>
              Current user:
            </Text>
            <Text
              testID="current-username"
              style={[styles.currentUsernameText, { color: colors.text }]}
            >
              {loggedInUsername || currentUsername || 'Anonymous'}
            </Text>
          </View>

          {/* Profile & Avatar Picker */}
          <View style={[styles.subSection, { borderTopColor: dividerColor }]}>
            <Text style={[styles.subSectionTitle, { color: colors.text }]}>
              🪪 Profile & Avatar
            </Text>

            {profileMessage && (
              <Text
                testID="profile-message"
                style={[
                  styles.msgText,
                  profileMessage.type === 'success'
                    ? {
                        backgroundColor: successBg,
                        color: successText,
                      }
                    : {
                        backgroundColor: errorBg,
                        color: dangerColor,
                      },
                ]}
              >
                {profileMessage.text}
              </Text>
            )}

            <View style={styles.avatarPreviewRow}>
              <MobileAvatar
                avatarUrl={avatarUrl}
                username={profileUsername || loggedInUsername || currentUsername}
                size={48}
              />
              <Text style={[styles.avatarHintText, { color: colors.textMuted }]}>
                Choose a geometric avatar preset
              </Text>
            </View>

            <View style={styles.avatarGrid}>
              {GEOMETRIC_AVATAR_PRESETS.map((preset) => {
                const isSelected = avatarUrl === preset.value;
                return (
                  <TouchableOpacity
                    key={preset.id}
                    testID={`avatar-preset-${preset.id}`}
                    accessibilityLabel={`${preset.label} avatar`}
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => setAvatarUrl(preset.value)}
                    style={[
                      styles.avatarPresetBtn,
                      {
                        borderColor: isSelected ? colors.accent : colors.border,
                        backgroundColor: isSelected ? subtleBg : colors.surface,
                      },
                    ]}
                  >
                    <MobileAvatar avatarUrl={preset.value} size={34} />
                  </TouchableOpacity>
                );
              })}
            </View>

            <TextInput
              testID="profile-username-input"
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
              placeholder="Username"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              value={profileUsername}
              onChangeText={setProfileUsername}
            />
            <TextInput
              testID="profile-email-input"
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
              placeholder="Email (optional)"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
              value={profileEmail}
              onChangeText={setProfileEmail}
            />

            <TouchableOpacity
              testID="save-profile-submit"
              disabled={profileLoading}
              onPress={handleSaveProfile}
              style={[styles.submitBtn, { backgroundColor: primaryButtonBg }]}
            >
              <Text style={[styles.submitBtnText, { color: primaryButtonText }]}>
                {profileLoading ? 'Saving...' : 'Save Profile'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Change Password Form */}
          <View style={[styles.subSection, { borderTopColor: dividerColor }]}>
            <Text style={[styles.subSectionTitle, { color: colors.text }]}>
              🔑 Change Password
            </Text>
            <Text style={[styles.sessionAdvisoryText, { color: colors.textMuted }]}>
              Note: Changing your password will not immediately disconnect other active browser or mobile sessions until token expiration.
            </Text>

            {passwordMessage && (
              <Text
                testID="password-message"
                style={[
                  styles.msgText,
                  passwordMessage.type === 'success'
                    ? {
                        backgroundColor: successBg,
                        color: successText,
                      }
                    : {
                        backgroundColor: errorBg,
                        color: dangerColor,
                      },
                ]}
              >
                {passwordMessage.text}
              </Text>
            )}

            <TextInput
              testID="current-password-input"
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
              placeholder="Current password"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              value={currentPassword}
              onChangeText={setCurrentPassword}
            />
            <TextInput
              testID="new-password-input"
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
              placeholder="New password"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              value={newPassword}
              onChangeText={setNewPassword}
            />
            <TextInput
              testID="confirm-password-input"
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
              placeholder="Confirm new password"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              value={confirmPassword}
              onChangeText={setConfirmPassword}
            />

            <TouchableOpacity
              testID="change-password-submit"
              disabled={passwordLoading}
              onPress={handleChangePassword}
              style={[styles.submitBtn, { backgroundColor: primaryButtonBg }]}
            >
              <Text style={[styles.submitBtnText, { color: primaryButtonText }]}>
                {passwordLoading ? 'Updating...' : 'Change Password'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Add New User Form */}
          <View style={[styles.subSection, { borderTopColor: dividerColor }]}>
            <Text style={[styles.subSectionTitle, { color: colors.text }]}>
              ➕ Add New User
            </Text>

            {userMessage && (
              <Text
                testID="user-message"
                style={[
                  styles.msgText,
                  userMessage.type === 'success'
                    ? {
                        backgroundColor: successBg,
                        color: successText,
                      }
                    : {
                        backgroundColor: errorBg,
                        color: dangerColor,
                      },
                ]}
              >
                {userMessage.text}
              </Text>
            )}

            <TextInput
              testID="new-user-username-input"
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
              placeholder="New username"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              value={newUsername}
              onChangeText={setNewUsername}
            />
            <TextInput
              testID="new-user-password-input"
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
              placeholder="Password"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              value={newUserPassword}
              onChangeText={setNewUserPassword}
            />

            <TouchableOpacity
              testID="create-user-submit"
              disabled={userLoading}
              onPress={handleCreateUser}
              style={[styles.submitBtn, { backgroundColor: primaryButtonBg }]}
            >
              <Text style={[styles.submitBtnText, { color: primaryButtonText }]}>
                {userLoading ? 'Creating...' : 'Add User'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Sign out */}
          <View style={[styles.subSection, { borderTopColor: dividerColor }]}>
            <TouchableOpacity
              testID="sign-out-btn"
              accessibilityRole="button"
              accessibilityLabel="Sign out"
              onPress={handleSignOut}
              style={[
                styles.signOutBtn,
                {
                  backgroundColor: colors.surface,
                  borderColor: dangerColor,
                },
              ]}
            >
              <Text style={[styles.signOutBtnText, { color: dangerColor }]}>
                Sign out
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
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
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 36,
    gap: 16,
  },
  sectionCard: {
    borderRadius: ANCHOR_RADII.note,
    borderWidth: 1,
    padding: 18,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  sectionIcon: {
    fontSize: 22,
  },
  sectionHeaderText: {
    flex: 1,
  },
  sectionTitle: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 16.5,
  },
  sectionSubtitle: {
    fontFamily: fontFamilies.sans,
    fontSize: 13,
    marginTop: 2,
  },
  textMedium: {
    fontFamily: fontFamilies.sansMedium,
  },
  textSemiBold: {
    fontFamily: fontFamilies.sansSemiBold,
  },
  themeOptionsContainer: {
    marginTop: 4,
  },
  accentOptionsContainer: {
    marginTop: 16,
  },
  accentGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  accentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: ANCHOR_RADII.lg,
    borderWidth: 1.5,
    gap: 8,
  },
  accentSwatch: {
    width: 18,
    height: 18,
    borderRadius: ANCHOR_RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accentSwatchCheck: {
    fontSize: 10,
    lineHeight: 12,
  },
  accentLabel: {
    fontSize: 13,
  },
  optionLabel: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 13,
    marginBottom: 8,
  },
  themeSegmentedControl: {
    flexDirection: 'row',
    borderRadius: ANCHOR_RADII.lg,
    borderWidth: 1,
    padding: 4,
    gap: 6,
  },
  themeOptionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: ANCHOR_RADII.sm,
    gap: 6,
  },
  themeOptionButtonActive: {
    borderWidth: 1,
  },
  themeOptionIcon: {
    fontSize: 15,
  },
  themeOptionText: {
    fontSize: 13.5,
  },
  currentUserBox: {
    padding: 12,
    borderRadius: ANCHOR_RADII.xl,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  currentUserLabel: {
    fontFamily: fontFamilies.sansMedium,
    fontSize: 13,
  },
  currentUsernameText: {
    fontFamily: fontFamilies.sansBold,
    fontSize: 13,
  },
  subSection: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
  },
  subSectionTitle: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 15,
    marginBottom: 8,
  },
  sessionAdvisoryText: {
    fontFamily: fontFamilies.sans,
    fontSize: 12,
    lineHeight: 16,
    marginBottom: 8,
  },
  input: {
    fontFamily: fontFamilies.sans,
    borderWidth: 1,
    borderRadius: ANCHOR_RADII.lg,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 10,
  },
  submitBtn: {
    borderRadius: ANCHOR_RADII.lg,
    minHeight: 48,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    marginBottom: 4,
  },
  submitBtnText: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 14,
  },
  signOutBtn: {
    borderRadius: ANCHOR_RADII.lg,
    borderWidth: 1,
    minHeight: 48,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutBtnText: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 14,
  },
  msgText: {
    fontFamily: fontFamilies.sansMedium,
    fontSize: 12,
    padding: 8,
    borderRadius: ANCHOR_RADII.sm,
    marginBottom: 8,
  },
  avatarPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
  },
  avatarHintText: {
    fontFamily: fontFamilies.sans,
    fontSize: 12,
    flex: 1,
  },
  avatarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  avatarPresetBtn: {
    padding: 4,
    borderRadius: ANCHOR_RADII.pill,
    borderWidth: 2,
  },
});
