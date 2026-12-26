import React from 'react';
import { render, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  DesktopApi,
  DESKTOP_CLIENT_ID,
  DesktopEvent,
  DesktopPillConfig,
  resetDesktopCacheForTests,
  useDesktopPillPin,
} from '../desktop';

class MockEventSource {
  static instances: MockEventSource[] = [];
  url: string;
  onmessage: ((event: MessageEvent) => void) | null = null;
  closed = false;

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
  }

  emitMessage(data: unknown) {
    this.onmessage?.({ data: JSON.stringify(data) } as MessageEvent);
  }

  close() {
    this.closed = true;
  }
}

const originalFetch = globalThis.fetch;
const originalEventSource = globalThis.EventSource;

describe('DesktopApi', () => {
  beforeEach(() => {
    MockEventSource.instances = [];
    vi.stubGlobal('EventSource', MockEventSource as unknown as typeof EventSource);
    resetDesktopCacheForTests();
  });

  afterEach(() => {
    resetDesktopCacheForTests();
    vi.restoreAllMocks();
    if (originalFetch) {
      globalThis.fetch = originalFetch;
    }
    if (originalEventSource) {
      globalThis.EventSource = originalEventSource;
    } else {
      delete (globalThis as { EventSource?: unknown }).EventSource;
    }
  });

  describe('isDesktopApp', () => {
    it('returns false on HTML SPA fallback (text/html)', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response('<!doctype html><html></html>', {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        }),
      );
      vi.stubGlobal('fetch', fetchMock);

      await expect(DesktopApi.isDesktopApp()).resolves.toBe(false);
    });

    it('returns false on non-2xx response', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ isDesktop: true }), {
          status: 404,
          headers: { 'content-type': 'application/json' },
        }),
      );
      vi.stubGlobal('fetch', fetchMock);

      await expect(DesktopApi.isDesktopApp()).resolves.toBe(false);
    });

    it('returns false on network error', async () => {
      const fetchMock = vi.fn().mockRejectedValue(new TypeError('Network failure'));
      vi.stubGlobal('fetch', fetchMock);

      await expect(DesktopApi.isDesktopApp()).resolves.toBe(false);
    });

    it('returns true on { isDesktop: true } with application/json', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ isDesktop: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
      vi.stubGlobal('fetch', fetchMock);

      await expect(DesktopApi.isDesktopApp()).resolves.toBe(true);
    });

    it('caches status promise so /__desktop/status is fetched only once until reset', async () => {
      const fetchMock = vi.fn().mockImplementation(async () =>
        new Response(JSON.stringify({ isDesktop: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
      vi.stubGlobal('fetch', fetchMock);

      const [first, second] = await Promise.all([
        DesktopApi.isDesktopApp(),
        DesktopApi.isDesktopApp(),
      ]);
      const third = await DesktopApi.isDesktopApp();

      expect(first).toBe(true);
      expect(second).toBe(true);
      expect(third).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      resetDesktopCacheForTests();
      await DesktopApi.isDesktopApp();
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('exposes nativeHover via getStatus()', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ isDesktop: true, nativeHover: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
      vi.stubGlobal('fetch', fetchMock);

      await expect(DesktopApi.getStatus()).resolves.toEqual({
        isDesktop: true,
        nativeHover: true,
      });
    });
  });

  describe('subscribeDesktopEvents', () => {
    it('shares one EventSource across subscribers and closes it when the last unsubscribes', () => {
      const listener1 = vi.fn();
      const listener2 = vi.fn();

      const unsub1 = DesktopApi.subscribeDesktopEvents(listener1);
      const unsub2 = DesktopApi.subscribeDesktopEvents(listener2);

      expect(MockEventSource.instances).toHaveLength(1);
      expect(MockEventSource.instances[0].url).toBe('/__desktop/events');

      const event = { type: 'navigate', target: 'settings' } as const;
      MockEventSource.instances[0].emitMessage(event);

      expect(listener1).toHaveBeenCalledWith(event);
      expect(listener2).toHaveBeenCalledWith(event);

      unsub1();
      expect(MockEventSource.instances[0].closed).toBe(false);

      // Idempotent double-unsubscribe should not close while listener2 is active
      unsub1();
      expect(MockEventSource.instances[0].closed).toBe(false);

      unsub2();
      expect(MockEventSource.instances[0].closed).toBe(true);
    });
  });

  describe('useDesktopPillPin', () => {
    it('shares one EventSource and one pillConfig fetch across N consumers, and rolls back on update failure', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const baseConfig: DesktopPillConfig = {
        enabled: true,
        side: 'right',
        triggerWidthPx: 10,
        triggerHeightPx: 160,
        triggerOffsetYPx: 0,
        hoverSensitivityMs: 120,
        pinnedNoteIds: ['note-1'],
      };

      const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === '/__desktop/status') {
          return new Response(JSON.stringify({ isDesktop: true }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        if (url === '/__desktop/pill-config' && (!init?.method || init.method === 'GET')) {
          return new Response(JSON.stringify(baseConfig), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        if (url === '/__desktop/pill-config' && init?.method === 'PUT') {
          return new Response(JSON.stringify({ error: 'Server error' }), {
            status: 500,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response('Not found', { status: 404 });
      });
      vi.stubGlobal('fetch', fetchMock);

      const latestApi1: { current: ReturnType<typeof useDesktopPillPin> | null } = { current: null };
      const latestApi2: { current: ReturnType<typeof useDesktopPillPin> | null } = { current: null };

      function Consumer({
        noteId,
        onValue,
      }: {
        noteId: string;
        onValue: (val: ReturnType<typeof useDesktopPillPin>) => void;
      }) {
        const val = useDesktopPillPin(noteId);
        onValue(val);
        return null;
      }

      render(
        React.createElement(
          React.Fragment,
          null,
          React.createElement(Consumer, {
            noteId: 'note-1',
            onValue: (v) => {
              latestApi1.current = v;
            },
          }),
          React.createElement(Consumer, {
            noteId: 'note-2',
            onValue: (v) => {
              latestApi2.current = v;
            },
          }),
          React.createElement(Consumer, { noteId: 'note-3', onValue: () => {} }),
        ),
      );

      await waitFor(() => {
        expect(latestApi1.current?.isDesktop).toBe(true);
        expect(latestApi1.current?.isPinnedToPill).toBe(true);
        expect(latestApi2.current?.isPinnedToPill).toBe(false);
      });

      const statusCalls = fetchMock.mock.calls.filter(([u]) => String(u) === '/__desktop/status');
      const configGetCalls = fetchMock.mock.calls.filter(
        ([u, init]) => String(u) === '/__desktop/pill-config' && (!init?.method || init.method === 'GET'),
      );
      expect(statusCalls).toHaveLength(1);
      expect(configGetCalls).toHaveLength(1);
      expect(MockEventSource.instances).toHaveLength(1);

      // Attempt toggle on note-1 when PUT fails -> should roll back to pinned (true)
      await act(async () => {
        await latestApi1.current!.togglePinToPill();
      });

      expect(latestApi1.current?.isPinnedToPill).toBe(true);
      expect(consoleErrorSpy).toHaveBeenCalled();
    });
  });

  describe('themeConfig endpoints', () => {
    it('fetches desktop theme config via GET /__desktop/theme', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ theme: 'dark', accent: 'teal' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
      vi.stubGlobal('fetch', fetchMock);

      await expect(DesktopApi.getThemeConfig()).resolves.toEqual({
        theme: 'dark',
        accent: 'teal',
      });
      expect(fetchMock).toHaveBeenCalledWith(
        '/__desktop/theme',
        expect.objectContaining({ method: 'GET' }),
      );
    });

    it('rejects when GET /__desktop/theme fails so callers can preserve localStorage', async () => {
      const fetchMock = vi.fn().mockRejectedValue(new TypeError('offline'));
      vi.stubGlobal('fetch', fetchMock);

      await expect(DesktopApi.getThemeConfig()).rejects.toThrow('offline');
    });

    it('persists theme config patch via PUT /__desktop/theme with DESKTOP_CLIENT_ID sourceId', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ theme: 'dark', accent: 'indigo' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
      vi.stubGlobal('fetch', fetchMock);

      await expect(DesktopApi.setThemeConfig({ accent: 'indigo' })).resolves.toEqual({
        theme: 'dark',
        accent: 'indigo',
      });

      expect(fetchMock).toHaveBeenCalledWith(
        '/__desktop/theme',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ accent: 'indigo', sourceId: DESKTOP_CLIENT_ID }),
        }),
      );
    });

    it('delivers theme-updated events through subscribeDesktopEvents', () => {
      const listener = vi.fn<[event: DesktopEvent], void>();
      const unsub = DesktopApi.subscribeDesktopEvents(listener);

      const event: DesktopEvent = {
        type: 'theme-updated',
        theme: 'dark',
        accent: 'rose',
        sourceId: 'remote-window',
      };
      MockEventSource.instances[0].emitMessage(event);

      expect(listener).toHaveBeenCalledWith(event);
      unsub();
    });
  });
});
