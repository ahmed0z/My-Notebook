import React, { useState } from 'react';
import { ApiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ShieldCheck } from 'lucide-react';

export const SetupPage: React.FC = () => {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) return;

    try {
      setLoading(true);
      setError(null);
      const res = await ApiClient.setup(username, password);
      login(res.token, res.username);
    } catch (err: any) {
      setError(err.message || 'Setup failed');
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-[10px] border border-[var(--border)] bg-[var(--subtle)] text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--field-line)] focus:ring-2 focus:ring-[var(--accent)]/25 focus:outline-none text-sm transition-all';

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--bg)] text-[var(--ink)] transition-colors">
      <div className="max-w-md w-full bg-[var(--surface)] border border-[var(--border)] p-8 rounded-[20px] shadow-[var(--shadow-raised)] space-y-6">
        <div className="text-center space-y-2">
          <div className="mark mx-auto flex h-16 w-16 items-center justify-center rounded-[16px] bg-[var(--subtle)] border border-[var(--border)]">
            <img
              src="/logo.png"
              alt="NoteBook"
              className="w-12 h-12 object-contain"
            />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)]">Welcome to NoteBook</h1>
          <p className="text-sm text-[var(--muted)]">
            Create your owner credentials. This is a one-time setup and will lock permanently after creation.
          </p>
        </div>

        {error && (
          <div className="p-3 text-xs bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 rounded-xl border border-red-200 dark:border-red-900/60">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--ink)] mb-1">Username</label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className={inputClass}
              placeholder="e.g. owner"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--ink)] mb-1">Master Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
              placeholder="••••••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-[10px] bg-[var(--inverse)] text-[var(--on-inverse)] font-medium text-sm hover:opacity-90 transition flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <ShieldCheck className="w-4 h-4" />
            {loading ? 'Configuring...' : 'Initialize NoteBook'}
          </button>
        </form>
      </div>
    </div>
  );
};
