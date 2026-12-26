import React, { useState } from 'react';
import { ApiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  Lock,
  Mail,
  User,
  KeyRound,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  ShieldCheck,
} from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');

  // Sign In state
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Sign Up state
  const [signupUsername, setSignupUsername] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirmPassword, setSignupConfirmPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showSignupConfirmPassword, setShowSignupConfirmPassword] = useState(false);

  // Forgot Password state
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);

  // Status state
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleTabSwitch = (newMode: 'login' | 'signup') => {
    setMode(newMode);
    setError(null);
    setSuccessMessage(null);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginUsername.trim() || !loginPassword) return;

    try {
      setLoading(true);
      setError(null);
      const res = await ApiClient.login(loginUsername.trim(), loginPassword);
      login(res.token, res.username, res.email, res.avatarUrl);
    } catch (err: any) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedUsername = signupUsername.trim();
    const trimmedEmail = signupEmail.trim();

    if (!trimmedUsername || !trimmedEmail || !signupPassword || !signupConfirmPassword) {
      setError('Please fill in all fields');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      setError('Please enter a valid email address');
      return;
    }

    if (signupPassword.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    if (signupPassword !== signupConfirmPassword) {
      setError('Passwords do not match');
      return;
    }

    try {
      setLoading(true);
      const res = await ApiClient.register(trimmedUsername, trimmedEmail, signupPassword);
      login(res.token, res.username, res.email, res.avatarUrl);
    } catch (err: any) {
      setError(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestResetCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim()) return;

    try {
      setLoading(true);
      setError(null);
      await ApiClient.forgotPassword(resetEmail.trim());
      setSuccessMessage('A 6-digit verification code has been sent to your email. Check your inbox and enter it below.');
      setResetStep('verify');
    } catch (err: any) {
      setError(err.message || 'Failed to request reset code');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetCode.trim() || !newPassword || !confirmNewPassword) {
      setError('Please fill in all fields');
      return;
    }

    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setError('Passwords do not match');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      await ApiClient.resetPassword(resetEmail.trim(), resetCode.trim(), newPassword);
      setSuccessMessage('Password reset successfully! You can now sign in with your new password.');
      setMode('login');
      setLoginUsername(resetEmail.trim());
      setLoginPassword(newPassword);
      setResetStep('request');
    } catch (err: any) {
      setError(err.message || 'Failed to reset password');
    } finally {
      setLoading(false);
    }
  };

  const inputBaseClass =
    'w-full py-2.5 rounded-[10px] border border-[var(--border)] bg-[var(--subtle)] text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--field-line)] focus:ring-2 focus:ring-[var(--accent)]/25 focus:outline-none text-sm transition-all';
  const primaryBtnClass =
    'w-full py-2.5 rounded-[10px] bg-[var(--inverse)] text-[var(--on-inverse)] font-medium text-sm hover:opacity-90 transition-all active:scale-[0.99] disabled:opacity-50';

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--bg)] text-[var(--ink)] transition-colors">
      <div className="max-w-md w-full bg-[var(--surface)] border border-[var(--border)] p-8 rounded-[20px] shadow-[var(--shadow-raised)] space-y-6 transition-all">
        {mode !== 'forgot' ? (
          <>
            {/* Segmented Control */}
            <div
              role="tablist"
              aria-label="Authentication Options"
              className="grid grid-cols-2 p-1 bg-[var(--subtle)] rounded-[12px] border border-[var(--border)]"
            >
              <button
                type="button"
                role="tab"
                id="tab-login"
                aria-selected={mode === 'login'}
                aria-controls="panel-login"
                onClick={() => handleTabSwitch('login')}
                className={`py-2 text-sm font-medium rounded-[9px] transition-all ${
                  mode === 'login'
                    ? 'bg-[var(--surface)] text-[var(--ink)] font-semibold shadow-sm'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                id="tab-signup"
                aria-selected={mode === 'signup'}
                aria-controls="panel-signup"
                onClick={() => handleTabSwitch('signup')}
                className={`py-2 text-sm font-medium rounded-[9px] transition-all ${
                  mode === 'signup'
                    ? 'bg-[var(--surface)] text-[var(--ink)] font-semibold shadow-sm'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                Create Account
              </button>
            </div>

            {/* Header / Hero */}
            <div className="text-center space-y-2">
              <div className="mark mx-auto flex h-16 w-16 items-center justify-center rounded-[16px] bg-[var(--subtle)] border border-[var(--border)]">
                <img
                  src="/logo.png"
                  alt="NoteBook"
                  className="w-12 h-12 object-contain"
                />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)]">
                {mode === 'login' ? 'Unlock NoteBook' : 'Create Account'}
              </h1>
              <p className="text-sm text-[var(--muted)]">
                {mode === 'login'
                  ? 'Sign in to access your personal workspace'
                  : 'Start your journey with a private, dedicated workspace'}
              </p>
            </div>

            {/* Error & Success Feedback Banners */}
            {error && (
              <div
                role="alert"
                className="p-3.5 text-xs bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-200 border border-red-200 dark:border-red-800 rounded-2xl flex items-center gap-2.5 animate-in fade-in"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {successMessage && (
              <div
                role="status"
                className="p-3.5 text-xs bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 rounded-2xl flex items-center gap-2.5 animate-in fade-in"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMessage}</span>
              </div>
            )}

            {/* Forms */}
            {mode === 'login' ? (
              <form
                id="panel-login"
                role="tabpanel"
                aria-labelledby="tab-login"
                onSubmit={handleLoginSubmit}
                className="space-y-4"
              >
                <div>
                  <label
                    htmlFor="login-username"
                    className="block text-xs font-semibold text-[var(--ink)] mb-1"
                  >
                    Username or Email
                  </label>
                  <div className="relative">
                    <input
                      id="login-username"
                      type="text"
                      required
                      value={loginUsername}
                      onChange={(e) => setLoginUsername(e.target.value)}
                      className={`${inputBaseClass} pl-10 pr-4`}
                      placeholder="Username or email"
                      aria-label="Username or Email"
                    />
                    <User className="w-4 h-4 text-[var(--muted)] absolute left-3.5 top-3 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-semibold text-[var(--ink)]"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setError(null);
                        setSuccessMessage(null);
                      }}
                      className="text-xs text-[var(--muted)] hover:text-[var(--ink)] transition"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showLoginPassword ? 'text' : 'password'}
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className={`${inputBaseClass} pl-10 pr-10`}
                      placeholder="••••••••••••"
                      aria-label="Password"
                    />
                    <Lock className="w-4 h-4 text-[var(--muted)] absolute left-3.5 top-3 pointer-events-none" />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword(!showLoginPassword)}
                      className="absolute right-3 top-2.5 p-0.5 text-[var(--muted)] hover:text-[var(--ink)] transition-colors"
                      aria-label="Toggle password visibility"
                    >
                      {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className={primaryBtnClass}
                >
                  {loading ? 'Authenticating...' : 'Sign In'}
                </button>
              </form>
            ) : (
              <form
                id="panel-signup"
                role="tabpanel"
                aria-labelledby="tab-signup"
                onSubmit={handleSignupSubmit}
                className="space-y-4"
              >
                <div>
                  <label
                    htmlFor="signup-username"
                    className="block text-xs font-semibold text-[var(--ink)] mb-1"
                  >
                    Username
                  </label>
                  <div className="relative">
                    <input
                      id="signup-username"
                      type="text"
                      required
                      value={signupUsername}
                      onChange={(e) => setSignupUsername(e.target.value)}
                      className={`${inputBaseClass} pl-10 pr-4`}
                      placeholder="Your username"
                      aria-label="Username"
                    />
                    <User className="w-4 h-4 text-[var(--muted)] absolute left-3.5 top-3 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="signup-email"
                    className="block text-xs font-semibold text-[var(--ink)] mb-1"
                  >
                    Email Address
                  </label>
                  <div className="relative">
                    <input
                      id="signup-email"
                      type="email"
                      required
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      className={`${inputBaseClass} pl-10 pr-4`}
                      placeholder="name@example.com"
                      aria-label="Email Address"
                    />
                    <Mail className="w-4 h-4 text-[var(--muted)] absolute left-3.5 top-3 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="signup-password"
                    className="block text-xs font-semibold text-[var(--ink)] mb-1"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="signup-password"
                      type={showSignupPassword ? 'text' : 'password'}
                      required
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      className={`${inputBaseClass} pl-10 pr-10`}
                      placeholder="••••••••••••"
                      aria-label="Password"
                    />
                    <Lock className="w-4 h-4 text-[var(--muted)] absolute left-3.5 top-3 pointer-events-none" />
                    <button
                      type="button"
                      onClick={() => setShowSignupPassword(!showSignupPassword)}
                      className="absolute right-3 top-2.5 p-0.5 text-[var(--muted)] hover:text-[var(--ink)] transition-colors"
                      aria-label="Toggle password visibility"
                    >
                      {showSignupPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="signup-confirm-password"
                    className="block text-xs font-semibold text-[var(--ink)] mb-1"
                  >
                    Confirm Password
                  </label>
                  <div className="relative">
                    <input
                      id="signup-confirm-password"
                      type={showSignupConfirmPassword ? 'text' : 'password'}
                      required
                      value={signupConfirmPassword}
                      onChange={(e) => setSignupConfirmPassword(e.target.value)}
                      className={`${inputBaseClass} pl-10 pr-10`}
                      placeholder="••••••••••••"
                      aria-label="Confirm Password"
                    />
                    <KeyRound className="w-4 h-4 text-[var(--muted)] absolute left-3.5 top-3 pointer-events-none" />
                    <button
                      type="button"
                      onClick={() => setShowSignupConfirmPassword(!showSignupConfirmPassword)}
                      className="absolute right-3 top-2.5 p-0.5 text-[var(--muted)] hover:text-[var(--ink)] transition-colors"
                      aria-label="Toggle password visibility"
                    >
                      {showSignupConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Workspace Privacy & Isolation Hint */}
                <div className="p-3 rounded-[12px] bg-[var(--subtle)] border border-[var(--border)] text-xs text-[var(--muted)] flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>Your workspace, spaces, and notes are private and isolated to your account.</span>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className={primaryBtnClass}
                >
                  {loading ? 'Creating Account...' : 'Create Workspace & Account'}
                </button>
              </form>
            )}
          </>
        ) : (
          /* Forgot Password Mode */
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setSuccessMessage(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] hover:text-[var(--ink)] transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Sign In</span>
            </button>

            <div className="text-center space-y-1">
              <div className="w-12 h-12 rounded-[14px] bg-[var(--subtle)] text-[var(--accent)] flex items-center justify-center mx-auto border border-[var(--border)]">
                <KeyRound className="w-5 h-5" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)]">
                {resetStep === 'request' ? 'Reset Password' : 'Enter Reset Code'}
              </h1>
              <p className="text-sm text-[var(--muted)]">
                {resetStep === 'request'
                  ? 'Enter your account email to receive a 6-digit verification code'
                  : `Verification code sent to ${resetEmail}. Enter your 6-digit code and choose a new password.`}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3.5 text-xs bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-200 border border-red-200 dark:border-red-800 rounded-2xl flex items-center gap-2.5 animate-in fade-in"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {successMessage && (
              <div
                role="status"
                className="p-3.5 text-xs bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 rounded-2xl flex items-center gap-2.5 animate-in fade-in"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMessage}</span>
              </div>
            )}

            {resetStep === 'request' ? (
              <form onSubmit={handleRequestResetCode} className="space-y-4">
                <div>
                  <label
                    htmlFor="reset-email"
                    className="block text-xs font-semibold text-[var(--ink)] mb-1"
                  >
                    Email Address
                  </label>
                  <div className="relative">
                    <input
                      id="reset-email"
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      className={`${inputBaseClass} pl-10 pr-4`}
                      placeholder="name@example.com"
                      aria-label="Email Address"
                    />
                    <Mail className="w-4 h-4 text-[var(--muted)] absolute left-3.5 top-3 pointer-events-none" />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className={primaryBtnClass}
                >
                  {loading ? 'Sending code...' : 'Send Verification Code via Email'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirmResetPassword} className="space-y-4">
                <div>
                  <label
                    htmlFor="reset-code"
                    className="block text-xs font-semibold text-[var(--ink)] mb-1"
                  >
                    6-Digit Verification Code
                  </label>
                  <input
                    id="reset-code"
                    type="text"
                    required
                    maxLength={6}
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value.replace(/\D/g, ''))}
                    className={`${inputBaseClass} px-3.5 font-mono tracking-widest text-center text-lg`}
                    placeholder="123456"
                    aria-label="6-Digit Verification Code"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reset-new-password"
                    className="block text-xs font-semibold text-[var(--ink)] mb-1"
                  >
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      id="reset-new-password"
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className={`${inputBaseClass} pl-10 pr-10`}
                      placeholder="••••••••••••"
                      aria-label="New Password"
                    />
                    <Lock className="w-4 h-4 text-[var(--muted)] absolute left-3.5 top-3 pointer-events-none" />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-3 top-2.5 p-0.5 text-[var(--muted)] hover:text-[var(--ink)] transition-colors"
                      aria-label="Toggle password visibility"
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reset-confirm-new-password"
                    className="block text-xs font-semibold text-[var(--ink)] mb-1"
                  >
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <input
                      id="reset-confirm-new-password"
                      type={showConfirmNewPassword ? 'text' : 'password'}
                      required
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      className={`${inputBaseClass} pl-10 pr-10`}
                      placeholder="••••••••••••"
                      aria-label="Confirm New Password"
                    />
                    <KeyRound className="w-4 h-4 text-[var(--muted)] absolute left-3.5 top-3 pointer-events-none" />
                    <button
                      type="button"
                      onClick={() => setShowConfirmNewPassword(!showConfirmNewPassword)}
                      className="absolute right-3 top-2.5 p-0.5 text-[var(--muted)] hover:text-[var(--ink)] transition-colors"
                      aria-label="Toggle password visibility"
                    >
                      {showConfirmNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setResetStep('request');
                      setError(null);
                    }}
                    className="flex-1 py-2.5 rounded-[10px] border border-[var(--border)] bg-[var(--subtle)] text-[var(--ink)] text-sm font-medium hover:opacity-80 transition"
                  >
                    Resend Code
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 py-2.5 rounded-[10px] bg-[var(--inverse)] text-[var(--on-inverse)] font-medium text-sm hover:opacity-90 transition disabled:opacity-50"
                  >
                    {loading ? 'Resetting...' : 'Reset Password'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
