import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as SecureStore from 'expo-secure-store';
import {
  saveToken,
  getToken,
  clearToken,
  saveUsername,
  getUsername,
  clearUsername,
  saveDefaultView,
  getDefaultView,
  saveAvatarUrl,
  getAvatarUrl,
  saveEmail,
  getEmail,
  saveAccent,
  getAccent,
  ACCENT_KEY,
} from '../src/storage/authStorage';

const mockStore: Record<string, string> = {};

vi.mock('expo-secure-store', () => ({
  setItemAsync: vi.fn(async (k: string, v: string) => { mockStore[k] = v; }),
  getItemAsync: vi.fn(async (k: string) => mockStore[k] ?? null),
  deleteItemAsync: vi.fn(async (k: string) => { delete mockStore[k]; }),
}));

describe('authStorage', () => {
  beforeEach(() => {
    for (const k of Object.keys(mockStore)) delete mockStore[k];
    vi.clearAllMocks();
  });

  it('saves and retrieves jwt securely', async () => {
    await saveToken('token-123');
    const token = await getToken();
    expect(token).toBe('token-123');
    await clearToken();
    expect(await getToken()).toBeNull();
  });

  it('saves, retrieves, and clears username securely', async () => {
    expect(await getUsername()).toBeNull();
    await saveUsername('alice');
    expect(await getUsername()).toBe('alice');
    await clearUsername();
    expect(await getUsername()).toBeNull();
  });

  it('saves and retrieves default opening view', async () => {
    expect(await getDefaultView()).toBeNull();
    await saveDefaultView('fullscreen');
    expect(await getDefaultView()).toBe('fullscreen');
    await saveDefaultView('compact');
    expect(await getDefaultView()).toBe('compact');
  });

  it('saves and retrieves avatarUrl securely', async () => {
    expect(await getAvatarUrl()).toBeNull();
    await saveAvatarUrl('shape:orb');
    expect(await getAvatarUrl()).toBe('shape:orb');
    await saveAvatarUrl(null);
    expect(await getAvatarUrl()).toBeNull();
  });

  it('saves and retrieves email securely', async () => {
    expect(await getEmail()).toBeNull();
    await saveEmail('alice@example.com');
    expect(await getEmail()).toBe('alice@example.com');
    await saveEmail(null);
    expect(await getEmail()).toBeNull();
  });

  it('saves and retrieves accent under notebook_accent key', async () => {
    expect(ACCENT_KEY).toBe('notebook_accent');
    expect(await getAccent()).toBeNull();
    await saveAccent('indigo');
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('notebook_accent', 'indigo');
    expect(await getAccent()).toBe('indigo');
    expect(SecureStore.getItemAsync).toHaveBeenCalledWith('notebook_accent');
  });
});
