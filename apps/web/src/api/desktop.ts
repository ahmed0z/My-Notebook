import { useState, useEffect, useCallback } from 'react';
import { ThemeMode, AccentColorId, DEFAULT_ACCENT } from '@notebook/shared';

export interface DesktopThemeConfig {
  theme: ThemeMode;
  accent: AccentColorId;
}

export const DEFAULT_THEME_CONFIG: DesktopThemeConfig = {
  theme: 'system',
  accent: DEFAULT_ACCENT,
};

export interface DesktopPillConfig {
  enabled: boolean;
  side: 'left' | 'right';
  triggerWidthPx: number;
  triggerHeightPx: number;
  triggerOffsetYPx: number;
  hoverSensitivityMs: number;
  pinnedNoteIds: string[];
}

export const DESKTOP_CLIENT_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `client-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export type DesktopEvent =
  | { type: 'navigate'; target: 'home' | 'settings' | 'note'; noteId?: string }
  | { type: 'pill-config-updated'; config: DesktopPillConfig }
  | { type: 'pill-state'; expanded: boolean }
  | { type: 'pill-preview'; active: boolean }
  | { type: 'note-updated'; noteId: string; sourceId?: string }
  | { type: 'theme-updated'; theme: ThemeMode; accent: AccentColorId; sourceId?: string };

export const DEFAULT_PILL_CONFIG: DesktopPillConfig = {
  enabled: true,
  side: 'right',
  triggerWidthPx: 10,
  triggerHeightPx: 160,
  triggerOffsetYPx: 0,
  hoverSensitivityMs: 120,
  pinnedNoteIds: [],
};

export interface DesktopStatus {
  isDesktop: boolean;
  nativeHover: boolean;
}

// Module-level caches & shared reference-counted subscriptions
let desktopStatusPromise: Promise<DesktopStatus> | null = null;

let sharedEventSource: EventSource | null = null;
const eventListeners = new Set<(event: DesktopEvent) => void>();

let sharedPillConfig: DesktopPillConfig | null = null;
let pillConfigFetchPromise: Promise<DesktopPillConfig> | null = null;
const pillConfigSubscribers = new Set<(config: DesktopPillConfig) => void>();
let storeUnsubscribeSse: (() => void) | null = null;
let storeWindowListenerAttached = false;

function notifyPillConfigSubscribers(config: DesktopPillConfig) {
  sharedPillConfig = config;
  for (const listener of [...pillConfigSubscribers]) {
    listener(config);
  }
}

function handleStoreLocalUpdate(e: Event) {
  const custom = e as CustomEvent<DesktopPillConfig>;
  if (custom.detail?.pinnedNoteIds) {
    notifyPillConfigSubscribers(custom.detail);
  }
}

function subscribePillConfigStore(listener: (config: DesktopPillConfig) => void): () => void {
  pillConfigSubscribers.add(listener);

  if (pillConfigSubscribers.size === 1) {
    storeUnsubscribeSse = DesktopApi.subscribeDesktopEvents((event) => {
      if (event.type === 'pill-config-updated') {
        notifyPillConfigSubscribers(event.config);
      }
    });
    if (typeof window !== 'undefined' && !storeWindowListenerAttached) {
      window.addEventListener('notebook-pill-config-updated', handleStoreLocalUpdate);
      storeWindowListenerAttached = true;
    }
  }

  if (sharedPillConfig) {
    listener(sharedPillConfig);
  } else if (!pillConfigFetchPromise) {
    pillConfigFetchPromise = DesktopApi.getPillConfig()
      .then((cfg) => {
        if (pillConfigSubscribers.size > 0) {
          notifyPillConfigSubscribers(cfg);
        }
        return cfg;
      })
      .finally(() => {
        pillConfigFetchPromise = null;
      });
  }

  let unsubscribed = false;
  return () => {
    if (unsubscribed) return;
    unsubscribed = true;
    pillConfigSubscribers.delete(listener);
    if (pillConfigSubscribers.size === 0) {
      storeUnsubscribeSse?.();
      storeUnsubscribeSse = null;
      if (typeof window !== 'undefined' && storeWindowListenerAttached) {
        window.removeEventListener('notebook-pill-config-updated', handleStoreLocalUpdate);
        storeWindowListenerAttached = false;
      }
      sharedPillConfig = null;
      pillConfigFetchPromise = null;
    }
  };
}

/**
 * Resets module-level desktop detection, SSE, and pill-config caches (for unit tests).
 */
export function resetDesktopCacheForTests(): void {
  desktopStatusPromise = null;
  if (sharedEventSource) {
    sharedEventSource.close();
    sharedEventSource = null;
  }
  eventListeners.clear();
  storeUnsubscribeSse?.();
  storeUnsubscribeSse = null;
  if (typeof window !== 'undefined' && storeWindowListenerAttached) {
    window.removeEventListener('notebook-pill-config-updated', handleStoreLocalUpdate);
    storeWindowListenerAttached = false;
  }
  pillConfigSubscribers.clear();
  sharedPillConfig = null;
  pillConfigFetchPromise = null;
}

async function desktopFetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    throw new Error(`Desktop endpoint ${url} failed with status ${res.status}`);
  }
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new Error(`Desktop endpoint ${url} returned non-JSON response`);
  }
  return (await res.json()) as T;
}

export const DesktopApi = {
  /**
   * Fetches and caches desktop host status (`isDesktop` and `nativeHover`).
   */
  getStatus(): Promise<DesktopStatus> {
    if (!desktopStatusPromise) {
      desktopStatusPromise = (async () => {
        try {
          const data = await desktopFetchJson<{ isDesktop?: boolean; nativeHover?: boolean }>(
            '/__desktop/status',
            { method: 'GET' },
          );
          return {
            isDesktop: data?.isDesktop === true,
            nativeHover: data?.nativeHover === true,
          };
        } catch {
          return { isDesktop: false, nativeHover: false };
        }
      })();
    }
    return desktopStatusPromise;
  },

  /**
   * Detects whether the web app is running inside the desktop Electrobun host.
   * Gracefully returns false in standard web browsers (including SPA HTML fallbacks).
   * Caches the status request at module level so `/__desktop/status` is fetched only once.
   */
  isDesktopApp(): Promise<boolean> {
    return this.getStatus().then((status) => status.isDesktop);
  },

  async getThemeConfig(): Promise<DesktopThemeConfig> {
    return desktopFetchJson<DesktopThemeConfig>('/__desktop/theme', { method: 'GET' });
  },

  async setThemeConfig(patch: Partial<DesktopThemeConfig>): Promise<DesktopThemeConfig> {
    return desktopFetchJson<DesktopThemeConfig>('/__desktop/theme', {
      method: 'PUT',
      body: JSON.stringify({ ...patch, sourceId: DESKTOP_CLIENT_ID }),
    });
  },

  async getPillConfig(): Promise<DesktopPillConfig> {
    try {
      return await desktopFetchJson<DesktopPillConfig>('/__desktop/pill-config', { method: 'GET' });
    } catch {
      return { ...DEFAULT_PILL_CONFIG, pinnedNoteIds: [] };
    }
  },

  async updatePillConfig(patch: Partial<DesktopPillConfig>): Promise<DesktopPillConfig> {
    const updated = await desktopFetchJson<DesktopPillConfig>('/__desktop/pill-config', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    notifyPillConfigSubscribers(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('notebook-pill-config-updated', { detail: updated }));
    }
    return updated;
  },

  async openPill(): Promise<{ expanded: boolean }> {
    return desktopFetchJson<{ expanded: boolean }>('/__desktop/pill-open', { method: 'POST' });
  },

  async closePill(): Promise<{ expanded: boolean }> {
    return desktopFetchJson<{ expanded: boolean }>('/__desktop/pill-close', { method: 'POST' });
  },

  async focusHome(): Promise<void> {
    await desktopFetchJson('/__desktop/focus-home', { method: 'POST' });
  },

  async openSettings(): Promise<void> {
    await desktopFetchJson('/__desktop/open-settings', { method: 'POST' });
  },

  async openNoteInMain(noteId: string): Promise<void> {
    await desktopFetchJson('/__desktop/open-note-in-main', {
      method: 'POST',
      body: JSON.stringify({ noteId }),
    });
  },

  async notifyNoteUpdated(noteId: string): Promise<void> {
    const isDesktop = await this.isDesktopApp();
    if (!isDesktop || !noteId) return;
    await desktopFetchJson('/__desktop/note-updated', {
      method: 'POST',
      body: JSON.stringify({ noteId, sourceId: DESKTOP_CLIENT_ID }),
    });
  },

  async openStickyNote(
    noteId: string,
  ): Promise<{ ok: boolean; noteId: string; alwaysOnTop: boolean; focused: boolean }> {
    return desktopFetchJson(`/__desktop/sticky/${encodeURIComponent(noteId)}`, {
      method: 'POST',
    });
  },

  async setStickyAlwaysOnTop(
    noteId: string,
    alwaysOnTop?: boolean,
  ): Promise<{ alwaysOnTop: boolean }> {
    return desktopFetchJson<{ alwaysOnTop: boolean }>(
      `/__desktop/sticky/${encodeURIComponent(noteId)}/always-on-top`,
      {
        method: 'POST',
        body: JSON.stringify(alwaysOnTop === undefined ? {} : { alwaysOnTop }),
      },
    );
  },

  async getStickyFrame(
    noteId: string,
  ): Promise<{ x: number; y: number; width: number; height: number }> {
    return desktopFetchJson(`/__desktop/sticky/${encodeURIComponent(noteId)}/frame`, {
      method: 'GET',
    });
  },

  async setStickyFrame(
    noteId: string,
    frame: { x?: number; y?: number; width?: number; height?: number },
  ): Promise<{ x: number; y: number; width: number; height: number }> {
    return desktopFetchJson(`/__desktop/sticky/${encodeURIComponent(noteId)}/frame`, {
      method: 'POST',
      body: JSON.stringify(frame),
    });
  },

  async minimizeStickyNote(noteId: string): Promise<void> {
    await desktopFetchJson(`/__desktop/sticky/${encodeURIComponent(noteId)}/minimize`, {
      method: 'POST',
    });
  },

  async toggleMaximizeStickyNote(
    noteId: string,
  ): Promise<{ maximized: boolean; frame?: { x: number; y: number; width: number; height: number } }> {
    return desktopFetchJson<{
      maximized: boolean;
      frame?: { x: number; y: number; width: number; height: number };
    }>(`/__desktop/sticky/${encodeURIComponent(noteId)}/maximize`, {
      method: 'POST',
    });
  },

  async closeStickyNote(noteId: string): Promise<void> {
    await desktopFetchJson(`/__desktop/sticky/${encodeURIComponent(noteId)}/close`, {
      method: 'POST',
    });
  },

  /**
   * Subscribes to Server-Sent Events from the desktop host via a shared,
   * reference-counted EventSource connection. Returns an unsubscribe function.
   */
  subscribeDesktopEvents(onEvent: (event: DesktopEvent) => void): () => void {
    if (typeof EventSource === 'undefined') {
      return () => {};
    }

    eventListeners.add(onEvent);
    if (!sharedEventSource) {
      sharedEventSource = new EventSource('/__desktop/events');
      sharedEventSource.onmessage = (msg) => {
        try {
          const parsed = JSON.parse(msg.data) as DesktopEvent;
          if (parsed && typeof parsed === 'object' && 'type' in parsed) {
            for (const listener of [...eventListeners]) {
              listener(parsed);
            }
          }
        } catch {
          // Ignore malformed SSE payloads
        }
      };
    }

    let unsubscribed = false;
    return () => {
      if (unsubscribed) return;
      unsubscribed = true;
      eventListeners.delete(onEvent);
      if (eventListeners.size === 0 && sharedEventSource) {
        sharedEventSource.close();
        sharedEventSource = null;
      }
    };
  },
};

/**
 * React hook for desktop-only floating pill pin/unpin state.
 * Always returns `isDesktop: false` on standard web browsers.
 */
export function useDesktopPillPin(noteId: string) {
  const [isDesktop, setIsDesktop] = useState(false);
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    let unsubscribeStore: (() => void) | null = null;

    void DesktopApi.isDesktopApp().then((desktop) => {
      if (!active || !desktop) return;
      setIsDesktop(true);
      unsubscribeStore = subscribePillConfigStore((cfg) => {
        if (active) {
          setPinnedIds(cfg.pinnedNoteIds);
        }
      });
    });

    return () => {
      active = false;
      unsubscribeStore?.();
    };
  }, []);

  const isPinnedToPill = pinnedIds.includes(noteId);

  const togglePinToPill = useCallback(async () => {
    const previousConfig = sharedPillConfig;
    const previousIds = previousConfig ? previousConfig.pinnedNoteIds : pinnedIds;
    const nextIds = previousIds.includes(noteId)
      ? previousIds.filter((id) => id !== noteId)
      : [...previousIds, noteId];

    if (previousConfig) {
      notifyPillConfigSubscribers({ ...previousConfig, pinnedNoteIds: nextIds });
    } else {
      setPinnedIds(nextIds);
    }

    try {
      await DesktopApi.updatePillConfig({ pinnedNoteIds: nextIds });
    } catch (err) {
      if (previousConfig) {
        notifyPillConfigSubscribers(previousConfig);
      } else {
        setPinnedIds(previousIds);
      }
      console.error('Failed to update floating pill pinned notes', err);
    }
  }, [noteId, pinnedIds]);

  return { isDesktop, isPinnedToPill, togglePinToPill };
}
