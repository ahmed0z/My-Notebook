import React from 'react';
import { render, renderHook, screen, act, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ThemeProvider, useTheme, getNoteCardColor, THEME_STORAGE_KEY, ACCENT_STORAGE_KEY } from '../src/context/ThemeContext';
import { DESKTOP_CLIENT_ID, resetDesktopCacheForTests } from '../src/api/desktop';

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

const TestConsumer: React.FC = () => {
  const { theme, isDark, toggleTheme, setTheme } = useTheme();
  return (
    <div>
      <span data-testid="theme-value">{theme}</span>
      <span data-testid="is-dark-value">{isDark ? 'true' : 'false'}</span>
      <button data-testid="toggle-btn" onClick={toggleTheme}>Toggle</button>
      <button data-testid="set-dark-btn" onClick={() => setTheme('dark')}>Set Dark</button>
      <button data-testid="set-light-btn" onClick={() => setTheme('light')}>Set Light</button>
      <button data-testid="set-system-btn" onClick={() => setTheme('system')}>Set System</button>
    </div>
  );
};

describe('ThemeContext (Web)', () => {
  let mediaQueryListeners: ((e: MediaQueryListEvent) => void)[] = [];
  let prefersDark = false;

  beforeEach(() => {
    MockEventSource.instances = [];
    vi.stubGlobal('EventSource', MockEventSource as unknown as typeof EventSource);
    resetDesktopCacheForTests();
    localStorage.clear();
    document.documentElement.className = '';
    mediaQueryListeners = [];
    prefersDark = false;

    // Mock matchMedia
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: prefersDark,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn((event: string, handler: (e: MediaQueryListEvent) => void) => {
          if (event === 'change') mediaQueryListeners.push(handler);
        }),
        removeEventListener: vi.fn((event: string, handler: (e: MediaQueryListEvent) => void) => {
          mediaQueryListeners = mediaQueryListeners.filter(h => h !== handler);
        }),
        dispatchEvent: vi.fn(),
      })),
    });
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
    document.documentElement.className = '';
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.style.removeProperty('--accent');
    document.documentElement.style.removeProperty('--accent-ink');
    localStorage.clear();
  });

  it('initializes to system mode and applies prefers-color-scheme match', () => {
    prefersDark = true;
    render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>
    );

    expect(screen.getByTestId('theme-value')).toHaveTextContent('system');
    expect(screen.getByTestId('is-dark-value')).toHaveTextContent('true');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('initializes from localStorage if existing theme is stored', () => {
    localStorage.setItem('notebook_theme', 'dark');
    render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>
    );

    expect(screen.getByTestId('theme-value')).toHaveTextContent('dark');
    expect(screen.getByTestId('is-dark-value')).toHaveTextContent('true');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('toggles theme between light and dark, updating document class and localStorage', () => {
    prefersDark = false;
    render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>
    );

    expect(screen.getByTestId('is-dark-value')).toHaveTextContent('false');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    // Toggle to dark
    fireEvent.click(screen.getByTestId('toggle-btn'));
    expect(screen.getByTestId('theme-value')).toHaveTextContent('dark');
    expect(screen.getByTestId('is-dark-value')).toHaveTextContent('true');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('notebook_theme')).toBe('dark');

    // Toggle back to light
    fireEvent.click(screen.getByTestId('toggle-btn'));
    expect(screen.getByTestId('theme-value')).toHaveTextContent('light');
    expect(screen.getByTestId('is-dark-value')).toHaveTextContent('false');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('notebook_theme')).toBe('light');
  });

  it('allows setting explicit theme mode', () => {
    render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>
    );

    fireEvent.click(screen.getByTestId('set-dark-btn'));
    expect(localStorage.getItem('notebook_theme')).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    fireEvent.click(screen.getByTestId('set-light-btn'));
    expect(localStorage.getItem('notebook_theme')).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    fireEvent.click(screen.getByTestId('set-system-btn'));
    expect(localStorage.getItem('notebook_theme')).toBe('system');
  });

  describe('getNoteCardColor helper', () => {
    it('returns Anchor light palette bg when isDark is false', () => {
      expect(getNoteCardColor('#faafa8', false)).toBe('#ffe8e4');
      expect(getNoteCardColor('#2c2c2e', false)).toBe('#eef0f3');
      expect(getNoteCardColor('', false)).toBe('#ffffff');
      expect(getNoteCardColor(null, false)).toBe('#ffffff');
      expect(getNoteCardColor(undefined, false)).toBe('#ffffff');
    });

    it('returns Anchor dark palette bg when isDark is true', () => {
      expect(getNoteCardColor('#faafa8', true)).toBe('#431f1d');
      expect(getNoteCardColor('#2c2c2e', true)).toBe('#282c30');
      expect(getNoteCardColor('#ffffff', true)).toBe('#1c1d21');
      expect(getNoteCardColor('', true)).toBe('#1c1d21');
      expect(getNoteCardColor(null, true)).toBe('#1c1d21');
    });
  });

  it('provides default coral accent, persists accent changes, and syncs --accent, --accent-ink, and data-theme on documentElement', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    const { result, unmount } = renderHook(() => useTheme(), { wrapper: ThemeProvider });
    expect(result.current.accent).toBe('coral');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#cc5f2d');
    expect(document.documentElement.style.getPropertyValue('--accent-ink')).toBe('#a44004');

    act(() => {
      result.current.setTheme('dark');
    });
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#ef8354');
    expect(document.documentElement.style.getPropertyValue('--accent-ink')).toBe('#fe976c');

    act(() => {
      result.current.setAccent('indigo');
    });
    expect(result.current.accent).toBe('indigo');
    expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe('indigo');
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#8b8ee6');
    expect(document.documentElement.style.getPropertyValue('--accent-ink')).toBe('#adb0f2');
    unmount();
  });

  it('migrates stored violet accent to indigo and falls back invalid accents to coral', () => {
    localStorage.setItem(ACCENT_STORAGE_KEY, 'violet');
    const { result: violetResult, unmount } = renderHook(() => useTheme(), { wrapper: ThemeProvider });
    expect(violetResult.current.accent).toBe('indigo');
    unmount();

    localStorage.setItem(ACCENT_STORAGE_KEY, 'neon');
    const { result: invalidResult } = renderHook(() => useTheme(), { wrapper: ThemeProvider });
    expect(invalidResult.current.accent).toBe('coral');
  });

  it('syncs theme and accent on cross-tab storage events', () => {
    const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });
    expect(result.current.theme).toBe('system');
    expect(result.current.accent).toBe('coral');

    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: THEME_STORAGE_KEY, newValue: 'dark' }));
      window.dispatchEvent(new StorageEvent('storage', { key: ACCENT_STORAGE_KEY, newValue: 'teal' }));
    });

    expect(result.current.theme).toBe('dark');
    expect(result.current.isDark).toBe(true);
    expect(result.current.accent).toBe('teal');
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#52b5b5');
    expect(document.documentElement.style.getPropertyValue('--accent-ink')).toBe('#7fd1d1');
  });

  describe('Desktop host theme persistence & SSE sync', () => {
    it('does not fetch /__desktop/theme, open EventSource, or PUT on web browsers (isDesktop === false)', async () => {
      const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        if (String(input) === '/__desktop/status') {
          return new Response(JSON.stringify({ isDesktop: false }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response('Not found', { status: 404 });
      });
      vi.stubGlobal('fetch', fetchMock);

      const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });
      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith('/__desktop/status', expect.anything());
      });
      // Let microtasks settle
      await act(async () => {
        await Promise.resolve();
      });

      act(() => {
        result.current.setTheme('dark');
        result.current.setAccent('blue');
      });

      expect(MockEventSource.instances).toHaveLength(0);
      expect(fetchMock.mock.calls.some(([url]) => String(url) === '/__desktop/theme')).toBe(false);
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
      expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe('blue');
    });

    it('hydrates from DesktopApi.getThemeConfig() on desktop even when localStorage is empty or stale', async () => {
      // Simulate stale localStorage values in a newly opened Sticky Note / Pill window
      localStorage.setItem(THEME_STORAGE_KEY, 'light');
      localStorage.setItem(ACCENT_STORAGE_KEY, 'coral');

      const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === '/__desktop/status') {
          return new Response(JSON.stringify({ isDesktop: true }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        if (url === '/__desktop/theme' && (!init?.method || init.method === 'GET')) {
          return new Response(JSON.stringify({ theme: 'dark', accent: 'teal' }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response('Not found', { status: 404 });
      });
      vi.stubGlobal('fetch', fetchMock);

      const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });

      await waitFor(() => {
        expect(result.current.theme).toBe('dark');
        expect(result.current.accent).toBe('teal');
      });

      expect(result.current.isDark).toBe(true);
      expect(document.documentElement.classList.contains('dark')).toBe(true);
      expect(document.documentElement.dataset.theme).toBe('dark');
      expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#52b5b5');
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
      expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe('teal');
    });

    it('persists setTheme and setAccent via DesktopApi.setThemeConfig() on desktop', async () => {
      const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === '/__desktop/status') {
          return new Response(JSON.stringify({ isDesktop: true }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        if (url === '/__desktop/theme' && (!init?.method || init.method === 'GET')) {
          return new Response(JSON.stringify({ theme: 'light', accent: 'coral' }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        if (url === '/__desktop/theme' && init?.method === 'PUT') {
          return new Response(String(init.body ?? '{}'), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response('Not found', { status: 404 });
      });
      vi.stubGlobal('fetch', fetchMock);

      const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });

      await waitFor(() => {
        expect(MockEventSource.instances).toHaveLength(1);
      });

      act(() => {
        result.current.setTheme('dark');
      });
      act(() => {
        result.current.setAccent('indigo');
      });

      await waitFor(() => {
        const putCalls = fetchMock.mock.calls.filter(
          ([url, init]) => String(url) === '/__desktop/theme' && init?.method === 'PUT',
        );
        expect(putCalls).toHaveLength(2);
        expect(JSON.parse(String(putCalls[0][1]?.body))).toEqual({
          theme: 'dark',
          sourceId: DESKTOP_CLIENT_ID,
        });
        expect(JSON.parse(String(putCalls[1][1]?.body))).toEqual({
          accent: 'indigo',
          sourceId: DESKTOP_CLIENT_ID,
        });
      });
    });

    it('applies remote theme-updated SSE events and ignores self-originated events matching DESKTOP_CLIENT_ID', async () => {
      const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === '/__desktop/status') {
          return new Response(JSON.stringify({ isDesktop: true }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        if (url === '/__desktop/theme' && (!init?.method || init.method === 'GET')) {
          return new Response(JSON.stringify({ theme: 'light', accent: 'coral' }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response('Not found', { status: 404 });
      });
      vi.stubGlobal('fetch', fetchMock);

      const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });

      await waitFor(() => {
        expect(MockEventSource.instances).toHaveLength(1);
        expect(result.current.theme).toBe('light');
      });

      // Self-echo event MUST be ignored
      act(() => {
        MockEventSource.instances[0].emitMessage({
          type: 'theme-updated',
          theme: 'dark',
          accent: 'rose',
          sourceId: DESKTOP_CLIENT_ID,
        });
      });

      expect(result.current.theme).toBe('light');
      expect(result.current.accent).toBe('coral');
      expect(localStorage.getItem(THEME_STORAGE_KEY)).not.toBe('dark');
      expect(localStorage.getItem(ACCENT_STORAGE_KEY)).not.toBe('rose');

      // Remote event MUST be applied
      act(() => {
        MockEventSource.instances[0].emitMessage({
          type: 'theme-updated',
          theme: 'dark',
          accent: 'rose',
          sourceId: 'other-desktop-window',
        });
      });

      expect(result.current.theme).toBe('dark');
      expect(result.current.isDark).toBe(true);
      expect(result.current.accent).toBe('rose');
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
      expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe('rose');
      expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#e07898');
    });

    it('preserves saved localStorage theme and accent when GET /__desktop/theme fails', async () => {
      localStorage.setItem(THEME_STORAGE_KEY, 'dark');
      localStorage.setItem(ACCENT_STORAGE_KEY, 'indigo');

      const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === '/__desktop/status') {
          return new Response(JSON.stringify({ isDesktop: true }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        if (url === '/__desktop/theme' && (!init?.method || init.method === 'GET')) {
          return new Response(JSON.stringify({ error: 'boom' }), {
            status: 500,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response('Not found', { status: 404 });
      });
      vi.stubGlobal('fetch', fetchMock);

      const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });

      await waitFor(() => {
        expect(fetchMock.mock.calls.some(([url]) => String(url) === '/__desktop/theme')).toBe(true);
      });

      expect(result.current.theme).toBe('dark');
      expect(result.current.accent).toBe('indigo');
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
      expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe('indigo');
    });

    it('does not let a slow initial GET /__desktop/theme overwrite a newer remote SSE event', async () => {
      let resolveThemeGet!: (res: Response) => void;
      const themeGetPromise = new Promise<Response>((resolve) => {
        resolveThemeGet = resolve;
      });

      const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === '/__desktop/status') {
          return new Response(JSON.stringify({ isDesktop: true }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        if (url === '/__desktop/theme' && (!init?.method || init.method === 'GET')) {
          return themeGetPromise;
        }
        return new Response('Not found', { status: 404 });
      });
      vi.stubGlobal('fetch', fetchMock);

      const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });

      await waitFor(() => {
        expect(MockEventSource.instances).toHaveLength(1);
      });

      act(() => {
        MockEventSource.instances[0].emitMessage({
          type: 'theme-updated',
          theme: 'dark',
          accent: 'green',
          sourceId: 'other-desktop-window',
        });
      });

      expect(result.current.theme).toBe('dark');
      expect(result.current.accent).toBe('green');

      await act(async () => {
        resolveThemeGet(
          new Response(JSON.stringify({ theme: 'light', accent: 'coral' }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
        );
        await Promise.resolve();
      });

      expect(result.current.theme).toBe('dark');
      expect(result.current.accent).toBe('green');
    });
  });
});
