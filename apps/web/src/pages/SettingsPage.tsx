import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Menu,
  Settings,
  Palette,
  Layout,
  User,
  Sun,
  Moon,
  Monitor,
  Minimize2,
  Maximize2,
  KeyRound,
  LogOut,
  Mail,
  Camera,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Send,
  Upload,
  PanelRight
} from 'lucide-react';
import { useTheme, ACCENT_PALETTES, AccentColor } from '../context/ThemeContext';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import { ApiClient } from '../api/client';
import { DesktopApi, DesktopPillConfig } from '../api/desktop';
import { Avatar, GEOMETRIC_AVATAR_PRESETS } from '../components/Avatar';

export interface SettingsPageProps {
  onBack?: () => void;
  onToggleSideMenu?: () => void;
}

const THEME_OPTIONS = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
] as const;

const VIEW_OPTIONS = [
  { value: 'compact', label: 'Compact', description: 'modal layout', icon: Minimize2 },
  { value: 'fullscreen', label: 'Full Screen', description: 'expanded layout', icon: Maximize2 },
] as const;

export const SettingsPage: React.FC<SettingsPageProps> = ({
  onBack,
  onToggleSideMenu
}) => {
  const { theme, setTheme, isDark, accent, setAccent } = useTheme();
  const { defaultView, setDefaultView } = useSettings();
  const { username, email, avatarUrl, updateUser, logout } = useAuth();

  // Profile Edit state
  const [profileUsername, setProfileUsername] = useState(username || '');
  const [profileEmail, setProfileEmail] = useState(email || '');
  const [profileAvatarUrl, setProfileAvatarUrl] = useState(avatarUrl || '');
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync profile state when auth context changes
  useEffect(() => {
    if (username) setProfileUsername(username);
    if (email) setProfileEmail(email);
    if (avatarUrl !== undefined) setProfileAvatarUrl(avatarUrl || '');
  }, [username, email, avatarUrl]);

  // Password Reset with Code state
  const [pwStep, setPwStep] = useState<'request' | 'verify'>('request');
  const [pwCode, setPwCode] = useState('');
  const [pwNewPassword, setPwNewPassword] = useState('');
  const [pwConfirmPassword, setPwConfirmPassword] = useState('');
  const [pwLoading, setPwLoading] = useState(false);
  const [pwMessage, setPwMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Desktop Floating Pill settings (hidden on web browsers)
  const [isDesktop, setIsDesktop] = useState(false);
  const [pillConfig, setPillConfig] = useState<DesktopPillConfig | null>(null);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | null = null;
    void DesktopApi.isDesktopApp().then(async (desktop) => {
      if (!active || !desktop) return;
      setIsDesktop(true);
      const cfg = await DesktopApi.getPillConfig();
      if (!active) return;
      setPillConfig(cfg);
      unsubscribe = DesktopApi.subscribeDesktopEvents((event) => {
        if (event.type === 'pill-config-updated') {
          setPillConfig(event.config);
        }
      });
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  const handleUpdatePillConfig = async (patch: Partial<DesktopPillConfig>) => {
    if (!pillConfig) return;
    const previousConfig = pillConfig;
    setPillConfig({ ...pillConfig, ...patch });
    try {
      const updated = await DesktopApi.updatePillConfig(patch);
      setPillConfig(updated);
    } catch (err) {
      setPillConfig(previousConfig);
      console.error('Failed to update floating pill config', err);
    }
  };

  // Avatar file upload handler
  const handleAvatarFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setAvatarUploading(true);
      setProfileMessage(null);
      const res = await ApiClient.uploadImage(file);
      setProfileAvatarUrl(res.url);
      setProfileMessage({ type: 'success', text: 'Avatar uploaded! Click "Save Profile" to apply changes.' });
    } catch (err: any) {
      setProfileMessage({ type: 'error', text: err.message || 'Failed to upload avatar image.' });
    } finally {
      setAvatarUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // Profile save handler
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMessage(null);

    const trimmedUsername = profileUsername.trim();
    if (!trimmedUsername || trimmedUsername.length < 3) {
      setProfileMessage({ type: 'error', text: 'Username must be at least 3 characters.' });
      return;
    }

    try {
      setProfileLoading(true);
      const res = await ApiClient.updateProfile({
        username: trimmedUsername,
        avatarUrl: profileAvatarUrl.trim() || null,
        email: profileEmail.trim() || null,
      });

      updateUser(res.username, res.email, res.avatarUrl, res.token);
      setProfileMessage({ type: 'success', text: 'Profile updated successfully across your workspace.' });
    } catch (err: any) {
      setProfileMessage({ type: 'error', text: err.message || 'Failed to update profile.' });
    } finally {
      setProfileLoading(false);
    }
  };

  // Request password verification code handler
  const handleRequestPasswordCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMessage(null);

    const targetEmail = profileEmail.trim() || email?.trim();
    if (!targetEmail) {
      setPwMessage({ type: 'error', text: 'Please set and save an email address on your profile first.' });
      return;
    }

    try {
      setPwLoading(true);
      const res = await ApiClient.requestPasswordCode();
      setPwMessage({
        type: 'success',
        text: res.message || `A 6-digit verification code has been sent to ${targetEmail}. Please check your inbox and enter it below.`
      });
      setPwStep('verify');
    } catch (err: any) {
      // Fallback: try calling forgotPassword directly with the email
      try {
        const fallbackRes = await ApiClient.forgotPassword(targetEmail);
        setPwMessage({
          type: 'success',
          text: fallbackRes.message || `A verification code has been sent to ${targetEmail}.`
        });
        setPwStep('verify');
      } catch (fallbackErr: any) {
        setPwMessage({ type: 'error', text: fallbackErr.message || err.message || 'Failed to send verification code.' });
      }
    } finally {
      setPwLoading(false);
    }
  };

  // Verify code and reset password handler
  const handleResetPasswordWithCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMessage(null);

    const targetEmail = profileEmail.trim() || email?.trim();
    if (!targetEmail) {
      setPwMessage({ type: 'error', text: 'Email is required to verify code.' });
      return;
    }

    if (!pwCode.trim()) {
      setPwMessage({ type: 'error', text: 'Please enter the 6-digit verification code sent to your email.' });
      return;
    }

    if (!pwNewPassword || pwNewPassword.length < 6) {
      setPwMessage({ type: 'error', text: 'New password must be at least 6 characters.' });
      return;
    }

    if (pwNewPassword !== pwConfirmPassword) {
      setPwMessage({ type: 'error', text: 'New passwords do not match.' });
      return;
    }

    try {
      setPwLoading(true);
      await ApiClient.resetPassword(targetEmail, pwCode.trim(), pwNewPassword);
      setPwCode('');
      setPwNewPassword('');
      setPwConfirmPassword('');
      setPwStep('request');
      setPwMessage({ type: 'success', text: 'Password changed successfully!' });
    } catch (err: any) {
      setPwMessage({ type: 'error', text: err.message || 'Failed to reset password. Please verify the code and try again.' });
    } finally {
      setPwLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] pb-20 text-[var(--ink)] transition-colors">
      {/* Header */}
      <header className="sticky top-0 z-10 bg-[var(--bg)] border-b border-[var(--divider)] px-4 py-3 transition-colors sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            {onToggleSideMenu && (
              <button
                type="button"
                onClick={onToggleSideMenu}
                title="Open menu"
                aria-label="Open menu"
                className="w-10 h-10 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center text-[var(--muted)] hover:bg-[var(--subtle)] hover:text-[var(--ink)] transition shrink-0 md:hidden"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                title="Back to notes"
                aria-label="Back to notes"
                className="w-10 h-10 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center text-[var(--muted)] hover:bg-[var(--subtle)] hover:text-[var(--ink)] transition shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div className="flex items-center gap-2 pl-1">
              <Settings className="w-5 h-5 text-[var(--accent)]" />
              <h1 className="text-xl font-bold tracking-tight text-[var(--ink)]">
                Settings
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={logout}
              title="Sign out"
              aria-label="Sign out"
              className="flex items-center gap-1.5 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--muted)] transition hover:bg-[var(--subtle)] hover:text-[var(--danger)]"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {/* Appearance Section */}
        <section
          data-testid="settings-section-theme"
          className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-raised)]"
        >
          <div className="flex items-start gap-4">
            <div className="rounded-[10px] bg-[var(--subtle)] p-2.5 text-[var(--accent)]">
              <Palette className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex-1 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-[var(--ink)]">
                  Appearance
                </h2>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  Customize the theme, accent color, and interface styling
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3">
                {THEME_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const isActive = theme === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      data-testid={`theme-option-${opt.value}`}
                      onClick={() => setTheme(opt.value)}
                      className={`flex flex-col items-center gap-2 p-3.5 rounded-[12px] border text-xs font-medium transition ${
                        isActive
                          ? 'border-[var(--accent)] bg-[var(--subtle)] text-[var(--ink)]'
                          : 'border-[var(--border)] text-[var(--muted)] hover:border-[var(--field-line)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Accent Color Picker */}
              <div className="space-y-2 pt-1">
                <div className="text-xs font-semibold text-[var(--ink)]">
                  Accent Color
                </div>
                <div className="acc flex items-center gap-3 py-1">
                  {(Object.entries(ACCENT_PALETTES) as [AccentColor, (typeof ACCENT_PALETTES)[AccentColor]][]).map(
                    ([key, palette]) => {
                      const color = isDark ? palette.dark.strong : palette.light.strong;
                      const isSelected = accent === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          aria-label={`${key} accent`}
                          aria-pressed={isSelected}
                          title={palette.label}
                          onClick={() => setAccent(key)}
                          style={{
                            backgroundColor: color,
                            ['--c' as string]: color,
                          }}
                          className={`w-[26px] h-[26px] rounded-full transition-shadow ${
                            isSelected
                              ? 'shadow-[0_0_0_2px_var(--surface),0_0_0_4px_var(--c)]'
                              : 'shadow-[0_0_0_1px_var(--border)]'
                          }`}
                        />
                      );
                    }
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Note Editor View Section */}
        <section
          data-testid="settings-section-layout"
          className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-raised)]"
        >
          <div className="flex items-start gap-4">
            <div className="rounded-[10px] bg-[var(--subtle)] p-2.5 text-[var(--accent)]">
              <Layout className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex-1 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-[var(--ink)]">
                  Note Editor View
                </h2>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  Choose default modal or fullscreen presentation when opening notes
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {VIEW_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const isActive = defaultView === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      data-testid={`view-option-${opt.value}`}
                      onClick={() => setDefaultView(opt.value)}
                      className={`flex items-start gap-3 p-3.5 rounded-[12px] border text-left transition ${
                        isActive
                          ? 'border-[var(--accent)] bg-[var(--subtle)] text-[var(--ink)]'
                          : 'border-[var(--border)] text-[var(--muted)] hover:border-[var(--field-line)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <Icon className="w-5 h-5 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-xs font-semibold text-[var(--ink)]">
                          {opt.label}
                        </div>
                        <div className="text-xs text-[var(--muted)]">
                          {opt.description}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Desktop Floating Pill Section */}
        {isDesktop && pillConfig && (
          <section
            data-testid="settings-section-floating-pill"
            className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-raised)]"
          >
            <div className="flex items-start gap-4">
              <div className="rounded-[10px] bg-[var(--subtle)] p-2.5 text-[var(--accent)]">
                <PanelRight className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="flex-1 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-[var(--ink)]">
                      Floating Pill
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--muted)]">
                      Configure the always-on-top edge launcher for quick home, settings, and sticky notes
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Enable floating pill"
                    aria-checked={pillConfig.enabled}
                    onClick={() => void handleUpdatePillConfig({ enabled: !pillConfig.enabled })}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 transition-colors duration-200 ${
                      pillConfig.enabled
                        ? 'bg-[var(--accent)] border-transparent'
                        : 'bg-[var(--subtle)] border-[var(--border)]'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-[var(--surface)] shadow-sm transition duration-200 ${
                        pillConfig.enabled ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Screen Edge Side */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-[var(--ink)]">
                    Screen Edge
                  </span>
                  <div className="grid grid-cols-2 gap-3 max-w-xs">
                    {(['left', 'right'] as const).map((side) => {
                      const active = pillConfig.side === side;
                      return (
                        <button
                          key={side}
                          type="button"
                          onClick={() => void handleUpdatePillConfig({ side })}
                          className={`px-3 py-2 rounded-[10px] border text-xs font-medium capitalize transition ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--subtle)] text-[var(--ink)]'
                              : 'border-[var(--border)] text-[var(--muted)] hover:border-[var(--field-line)] hover:text-[var(--ink)]'
                          }`}
                        >
                          {side}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Active Area Width */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="pill-trigger-width" className="font-medium text-[var(--ink)]">
                      Active Area Width
                    </label>
                    <span className="font-mono text-[var(--muted)]">{pillConfig.triggerWidthPx}px</span>
                  </div>
                  <input
                    id="pill-trigger-width"
                    type="range"
                    min={4}
                    max={40}
                    step={1}
                    value={pillConfig.triggerWidthPx}
                    onChange={(e) =>
                      void handleUpdatePillConfig({ triggerWidthPx: Number(e.target.value) })
                    }
                    className="w-full accent-[var(--accent)]"
                  />
                </div>

                {/* Active Area Height */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="pill-trigger-height" className="font-medium text-[var(--ink)]">
                      Active Area Height
                    </label>
                    <span className="font-mono text-[var(--muted)]">{pillConfig.triggerHeightPx}px</span>
                  </div>
                  <input
                    id="pill-trigger-height"
                    type="range"
                    min={60}
                    max={600}
                    step={10}
                    value={pillConfig.triggerHeightPx}
                    onChange={(e) =>
                      void handleUpdatePillConfig({ triggerHeightPx: Number(e.target.value) })
                    }
                    className="w-full accent-[var(--accent)]"
                  />
                </div>

                {/* Vertical Position */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="pill-trigger-offset-y" className="font-medium text-[var(--ink)]">
                      Vertical Position
                    </label>
                    <span className="font-mono text-[var(--muted)]">{pillConfig.triggerOffsetYPx}px</span>
                  </div>
                  <input
                    id="pill-trigger-offset-y"
                    type="range"
                    min={-400}
                    max={400}
                    step={10}
                    value={pillConfig.triggerOffsetYPx}
                    onChange={(e) =>
                      void handleUpdatePillConfig({ triggerOffsetYPx: Number(e.target.value) })
                    }
                    className="w-full accent-[var(--accent)]"
                  />
                </div>

                {/* Hover Sensitivity */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="pill-hover-sensitivity" className="font-medium text-[var(--ink)]">
                      Hover Sensitivity
                    </label>
                    <span className="font-mono text-[var(--muted)]">{pillConfig.hoverSensitivityMs}ms</span>
                  </div>
                  <input
                    id="pill-hover-sensitivity"
                    type="range"
                    min={0}
                    max={1000}
                    step={20}
                    value={pillConfig.hoverSensitivityMs}
                    onChange={(e) =>
                      void handleUpdatePillConfig({ hoverSensitivityMs: Number(e.target.value) })
                    }
                    className="w-full accent-[var(--accent)]"
                  />
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Profile & Account Section */}
        <section
          data-testid="settings-section-account"
          className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-raised)]"
        >
          <div className="flex items-start gap-4">
            <div className="rounded-[10px] bg-[var(--subtle)] p-2.5 text-[var(--accent)]">
              <User className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex-1 space-y-6">
              <div>
                <h2 className="text-base font-semibold text-[var(--ink)]">
                  Profile & Workspace
                </h2>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  Update your username, avatar icon, and registered recovery email
                </p>
              </div>

              {/* Profile Edit Form */}
              <form onSubmit={handleSaveProfile} className="space-y-4">
                {profileMessage && (
                  <div
                    data-testid="profile-message"
                    className={`text-xs p-3 rounded-2xl border flex items-center gap-2 ${
                      profileMessage.type === 'success'
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                        : 'bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60'
                    }`}
                  >
                    {profileMessage.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{profileMessage.text}</span>
                  </div>
                )}

                {/* Avatar Selection & Preview */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[var(--ink)]">
                    Profile Avatar
                  </label>
                  <div className="flex items-center gap-4">
                    {/* Live Avatar Preview */}
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--subtle)]">
                      <Avatar
                        avatarUrl={profileAvatarUrl || null}
                        username={profileUsername}
                        size="lg"
                        className="w-full h-full rounded-none border-0 shadow-none"
                      />
                    </div>

                    {/* Geometric Preset Avatars */}
                    <div className="flex-1">
                      <p className="mb-1.5 text-[11px] text-[var(--muted)]">
                        Choose a geometric avatar or upload an image:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {GEOMETRIC_AVATAR_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            data-testid={`avatar-preset-${preset.id}`}
                            data-avatar-value={preset.value}
                            aria-label={preset.label}
                            title={preset.label}
                            onClick={() => setProfileAvatarUrl(preset.value)}
                            className={`w-8 h-8 rounded-[10px] p-0.5 flex items-center justify-center border transition ${
                              profileAvatarUrl === preset.value
                                ? 'scale-105 border-[var(--accent)] bg-[var(--subtle)]'
                                : 'border-[var(--border)] hover:bg-[var(--subtle)]'
                            }`}
                          >
                            <Avatar
                              avatarUrl={preset.value}
                              username={preset.label}
                              size="md"
                              className="w-full h-full rounded-lg"
                            />
                          </button>
                        ))}

                        {/* File Upload Button */}
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={avatarUploading}
                          title="Upload avatar image"
                          className="flex items-center gap-1 rounded-[10px] border border-dashed border-[var(--border)] px-2.5 py-1 text-xs text-[var(--muted)] transition hover:border-[var(--accent)] hover:bg-[var(--subtle)]"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>{avatarUploading ? 'Uploading...' : 'Upload'}</span>
                        </button>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleAvatarFileUpload}
                          className="hidden"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="profile-username"
                      className="mb-1 block text-xs font-semibold text-[var(--ink)]"
                    >
                      Username
                    </label>
                    <input
                      id="profile-username"
                      type="text"
                      data-testid="current-username"
                      value={profileUsername}
                      onChange={(e) => setProfileUsername(e.target.value)}
                      placeholder="Your unique username"
                      className="w-full rounded-[10px] border border-[var(--border)] bg-[var(--subtle)] px-3.5 py-2.5 text-xs text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--field-line)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/25"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="profile-email"
                      className="mb-1 block text-xs font-semibold text-[var(--ink)]"
                    >
                      Email Address
                    </label>
                    <input
                      id="profile-email"
                      type="email"
                      value={profileEmail}
                      onChange={(e) => setProfileEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full rounded-[10px] border border-[var(--border)] bg-[var(--subtle)] px-3.5 py-2.5 text-xs text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--field-line)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/25"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={profileLoading}
                  data-testid="save-profile-submit"
                  className="rounded-[10px] bg-[var(--inverse)] px-4 py-2 text-xs font-medium text-[var(--on-inverse)] transition hover:opacity-90 disabled:opacity-50"
                >
                  {profileLoading ? 'Saving...' : 'Save Profile'}
                </button>
              </form>

              {/* Password Change via Email Code Section */}
              <div className="space-y-4 border-t border-[var(--divider)] pt-6">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-[var(--accent)]" />
                  <h3 className="text-sm font-semibold text-[var(--ink)]">
                    Change Password via Email Code
                  </h3>
                </div>
                <p className="text-xs text-[var(--muted)]">
                  To ensure security, a 6-digit verification code is delivered to your registered email address before changing your password.
                </p>

                {pwMessage && (
                  <div
                    data-testid="password-message"
                    className={`text-xs p-3 rounded-2xl border flex items-center gap-2 ${
                      pwMessage.type === 'success'
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                        : 'bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60'
                    }`}
                  >
                    {pwMessage.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{pwMessage.text}</span>
                  </div>
                )}

                {pwStep === 'request' ? (
                  <form onSubmit={handleRequestPasswordCode} className="space-y-3">
                    <p className="text-xs text-[var(--muted)]">
                      Verification code will be sent to: <span className="font-semibold text-[var(--ink)]">{profileEmail || email || '(no email set)'}</span>
                    </p>
                    <button
                      type="submit"
                      disabled={pwLoading || (!profileEmail && !email)}
                      data-testid="request-pw-code-btn"
                      className="flex items-center gap-1.5 rounded-[10px] bg-[var(--inverse)] px-4 py-2 text-xs font-medium text-[var(--on-inverse)] transition hover:opacity-90 disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{pwLoading ? 'Sending...' : 'Send Verification Code via Email'}</span>
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleResetPasswordWithCode} className="space-y-3.5">
                    <div>
                      <label
                        htmlFor="pw-reset-code"
                        className="mb-1 block text-xs font-semibold text-[var(--ink)]"
                      >
                        6-Digit Verification Code
                      </label>
                      <input
                        id="pw-reset-code"
                        type="text"
                        maxLength={6}
                        data-testid="pw-reset-code-input"
                        value={pwCode}
                        onChange={(e) => setPwCode(e.target.value)}
                        placeholder="123456"
                        className="w-full max-w-xs rounded-[10px] border border-[var(--border)] bg-[var(--subtle)] px-3.5 py-2.5 text-center font-mono text-sm tracking-widest text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--field-line)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/25"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="pw-new-password"
                          className="mb-1 block text-xs font-semibold text-[var(--ink)]"
                        >
                          New Password
                        </label>
                        <input
                          id="pw-new-password"
                          type="password"
                          data-testid="new-password-input"
                          value={pwNewPassword}
                          onChange={(e) => setPwNewPassword(e.target.value)}
                          placeholder="Min 6 characters"
                          className="w-full rounded-[10px] border border-[var(--border)] bg-[var(--subtle)] px-3.5 py-2.5 text-xs text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--field-line)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/25"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="pw-confirm-password"
                          className="mb-1 block text-xs font-semibold text-[var(--ink)]"
                        >
                          Confirm New Password
                        </label>
                        <input
                          id="pw-confirm-password"
                          type="password"
                          data-testid="confirm-password-input"
                          value={pwConfirmPassword}
                          onChange={(e) => setPwConfirmPassword(e.target.value)}
                          placeholder="Re-enter new password"
                          className="w-full rounded-[10px] border border-[var(--border)] bg-[var(--subtle)] px-3.5 py-2.5 text-xs text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--field-line)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/25"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="submit"
                        disabled={pwLoading}
                        data-testid="confirm-pw-change-btn"
                        className="rounded-[10px] bg-[var(--inverse)] px-4 py-2 text-xs font-medium text-[var(--on-inverse)] transition hover:opacity-90 disabled:opacity-50"
                      >
                        {pwLoading ? 'Updating...' : 'Change Password'}
                      </button>

                      <button
                        type="button"
                        onClick={() => setPwStep('request')}
                        className="text-xs text-[var(--muted)] hover:text-[var(--ink)]"
                      >
                        Resend code
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* App Version & Info */}
        <div className="flex items-center justify-center gap-2 pb-6 pt-2 text-center text-xs text-[var(--muted)]">
          <span>NoteBook</span>
          <span>•</span>
          <span className="rounded-full border border-[var(--border)] bg-[var(--subtle)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--muted)]">
            v0.1.3 Beta
          </span>
        </div>
      </main>
    </div>
  );
};
