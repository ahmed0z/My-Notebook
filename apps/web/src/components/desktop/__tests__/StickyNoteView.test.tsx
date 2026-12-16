import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NoteDto } from '@notebook/shared';
import { StickyNoteView } from '../StickyNoteView';
import { DesktopApi } from '../../../api/desktop';
import { ApiClient } from '../../../api/client';
import { ThemeProvider } from '../../../context/ThemeContext';
import { SettingsProvider } from '../../../context/SettingsContext';
import { ConfirmProvider } from '../../../context/ConfirmContext';

const sampleNote: NoteDto = {
  id: 'sticky-note-1',
  title: 'Sticky Scratchpad',
  color: '#fef08a',
  position: 0,
  isPinned: false,
  isArchived: false,
  createdAt: '2026-12-10T08:00:00.000Z',
  updatedAt: '2026-12-10T08:00:00.000Z',
  blocks: [
    {
      id: 'blk-1',
      noteId: 'sticky-note-1',
      type: 'text',
      position: 0,
      content: { text: 'Remember to ship Task 3', level: 'paragraph' },
      createdAt: '2026-12-10T08:00:00.000Z',
      updatedAt: '2026-12-10T08:00:00.000Z',
    },
  ],
};

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <ThemeProvider>
      <SettingsProvider>
        <ConfirmProvider>{ui}</ConfirmProvider>
      </SettingsProvider>
    </ThemeProvider>
  );
}

describe('StickyNoteView', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(ApiClient, 'getNote').mockResolvedValue(sampleNote);
    vi.spyOn(ApiClient, 'getSpaces').mockResolvedValue([]);
    vi.spyOn(ApiClient, 'getNotes').mockResolvedValue([sampleNote]);
    vi.spyOn(ApiClient, 'getBacklinks').mockResolvedValue([]);
    vi.spyOn(ApiClient, 'updateNote').mockResolvedValue(sampleNote);
    vi.spyOn(DesktopApi, 'setStickyAlwaysOnTop').mockResolvedValue({ alwaysOnTop: false });
    vi.spyOn(DesktopApi, 'minimizeStickyNote').mockResolvedValue(undefined);
    vi.spyOn(DesktopApi, 'toggleMaximizeStickyNote').mockResolvedValue({ maximized: true });
    vi.spyOn(DesktopApi, 'closeStickyNote').mockResolvedValue(undefined);
  });

  it('renders compact sticky header [color dot] [title] [3-dots] [close] without duplicate body title or main chrome', async () => {
    renderWithProviders(<StickyNoteView noteId="sticky-note-1" />);

    const headerTitle = await screen.findByRole('textbox', { name: /sticky note title/i });
    expect(headerTitle).toHaveValue('Sticky Scratchpad');
    expect(screen.getByTestId('sticky-header-color-dot')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Note title' })).not.toBeInTheDocument();

    const textbox = await screen.findByRole('textbox', { name: /text block content/i });
    expect(textbox).toHaveAttribute('data-value', 'Remember to ship Task 3');
    expect(screen.getByRole('button', { name: /note options/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /close sticky note/i })).toBeInTheDocument();

    // Separate header buttons should not clutter the sticky header bar
    expect(screen.queryByTestId('formatting-bar-toggle')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /change color/i })).not.toBeInTheDocument();

    // Ensure main app chrome is absent
    expect(screen.queryByTestId('side-menu')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /mobile/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /all notes/i })).not.toBeInTheDocument();
  });

  it('edits header title and persists via ApiClient.updateNote', async () => {
    renderWithProviders(<StickyNoteView noteId="sticky-note-1" />);

    const headerTitle = await screen.findByRole('textbox', { name: /sticky note title/i });
    fireEvent.change(headerTitle, { target: { value: 'Updated Sticky Title' } });

    await waitFor(
      () => {
        expect(ApiClient.updateNote).toHaveBeenCalledWith('sticky-note-1', {
          title: 'Updated Sticky Title',
        });
      },
      { timeout: 2000 }
    );
  });

  it('keeps header title readOnly and hides Formatting and Color in NoteActionsMenu when accessLevel is view', async () => {
    vi.spyOn(ApiClient, 'getNote').mockResolvedValue({
      ...sampleNote,
      accessLevel: 'view',
    });

    renderWithProviders(<StickyNoteView noteId="sticky-note-1" />);

    const headerTitle = await screen.findByRole('textbox', { name: /sticky note title/i });
    expect(headerTitle).toHaveAttribute('readonly');
    expect(screen.getByText('View only')).toBeInTheDocument();

    const optionsBtn = await screen.findByLabelText(/note options/i);
    fireEvent.click(optionsBtn);

    expect(screen.queryByText(/text formatting/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId('sticky-menu-color-palette')).not.toBeInTheDocument();
  }, 15000);

  it('exposes Text formatting and Color palette inside NoteActionsMenu in sticky mode', async () => {
    renderWithProviders(<StickyNoteView noteId="sticky-note-1" />);

    const optionsBtn = await screen.findByLabelText(/note options/i);
    fireEvent.click(optionsBtn);

    const formattingBtn = await screen.findByText(/text formatting/i);
    fireEvent.click(formattingBtn);
    expect(screen.getByTestId('formatting-bar')).toBeInTheDocument();

    // Re-open menu and pick a color swatch
    fireEvent.click(optionsBtn);
    const palette = await screen.findByTestId('sticky-menu-color-palette');
    expect(palette).toBeInTheDocument();

    const mintBtn = screen.getByLabelText('Mint');
    fireEvent.click(mintBtn);

    await waitFor(() => {
      expect(ApiClient.updateNote).toHaveBeenCalledWith('sticky-note-1', {
        color: '#e2f6d3',
      });
    });
  }, 15000);

  it('updates --sticky-scale down toward 0.71 on 300x340 resize and forces dark class on sticky shell', async () => {
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 300 });
    Object.defineProperty(window, 'innerHeight', { writable: true, configurable: true, value: 340 });

    renderWithProviders(<StickyNoteView noteId="sticky-note-1" />);

    await screen.findByRole('textbox', { name: /sticky note title/i });

    fireEvent(window, new Event('resize'));

    const scaled = screen.getByTestId('sticky-scaled-content');
    expect(scaled).toHaveAttribute('data-sticky-scale', '0.71');
    expect(scaled.style.getPropertyValue('--sticky-scale')).toBe('0.71');
    expect(scaled).not.toHaveClass('h-screen');
    expect(scaled).not.toHaveClass('w-screen');
    const expectedSmallSize = `${(100 / (340 / 480)).toFixed(4)}%`;
    expect(scaled.style.width).toBe(expectedSmallSize);
    expect(scaled.style.height).toBe(expectedSmallSize);

    const dialog = screen.getByTestId('block-editor-modal-dialog');
    expect(dialog.className).toContain('dark');
  });

  it('scales up proportionally to 1.85 cap on 840x960 (large/maximized) resize with inline zoom style', async () => {
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 840 });
    Object.defineProperty(window, 'innerHeight', { writable: true, configurable: true, value: 960 });

    renderWithProviders(<StickyNoteView noteId="sticky-note-1" />);

    await screen.findByRole('textbox', { name: /sticky note title/i });

    fireEvent(window, new Event('resize'));

    const scaled = screen.getByTestId('sticky-scaled-content');
    expect(scaled).toHaveAttribute('data-sticky-scale', '1.85');
    expect(scaled.style.getPropertyValue('--sticky-scale')).toBe('1.85');
    expect(scaled.style.zoom).toBe('1.85');
    expect(scaled).not.toHaveClass('h-screen');
    expect(scaled).not.toHaveClass('w-screen');
    const expectedLargeSize = `${(100 / 1.85).toFixed(4)}%`;
    expect(scaled.style.width).toBe(expectedLargeSize);
    expect(scaled.style.height).toBe(expectedLargeSize);
  });

  it('toggles Always on top inside the 3-dots Note options menu via DesktopApi.setStickyAlwaysOnTop', async () => {
    renderWithProviders(<StickyNoteView noteId="sticky-note-1" />);

    const optionsBtn = await screen.findByRole('button', { name: /note options/i });
    fireEvent.click(optionsBtn);

    const alwaysOnTopSwitch = await screen.findByRole('switch', { name: /always on top/i });
    fireEvent.click(alwaysOnTopSwitch);

    await waitFor(() => {
      expect(DesktopApi.setStickyAlwaysOnTop).toHaveBeenCalledWith('sticky-note-1', false);
    });
  });

  it('renders 8-way resize handles and scaled content container', async () => {
    renderWithProviders(<StickyNoteView noteId="sticky-note-1" />);

    await screen.findByDisplayValue('Sticky Scratchpad');
    expect(screen.getByTestId('sticky-scaled-content')).toBeInTheDocument();
    expect(screen.getByTestId('sticky-resize-se')).toBeInTheDocument();
    expect(screen.getByTestId('sticky-resize-nw')).toBeInTheDocument();
  });

  it('closes sticky window when close button is clicked', async () => {
    renderWithProviders(<StickyNoteView noteId="sticky-note-1" />);

    const closeBtn = await screen.findByRole('button', { name: /close sticky note/i });
    fireEvent.click(closeBtn);

    expect(DesktopApi.closeStickyNote).toHaveBeenCalledWith('sticky-note-1');
  });

  it('uses transparent outer wrapper with sticky-mode class and supports minimize, maximize, and header double-click', async () => {
    renderWithProviders(<StickyNoteView noteId="sticky-note-1" />);

    const root = await screen.findByTestId('sticky-note-root');
    expect(root.className).toContain('bg-transparent');
    expect(document.documentElement.classList.contains('sticky-mode')).toBe(true);

    const minimizeBtn = screen.getByRole('button', { name: /minimize sticky note/i });
    fireEvent.click(minimizeBtn);
    expect(DesktopApi.minimizeStickyNote).toHaveBeenCalledWith('sticky-note-1');

    const maximizeBtn = screen.getByRole('button', { name: /maximize sticky note/i });
    fireEvent.click(maximizeBtn);
    await waitFor(() => {
      expect(DesktopApi.toggleMaximizeStickyNote).toHaveBeenCalledWith('sticky-note-1');
    });
    expect(await screen.findByRole('button', { name: /restore sticky note/i })).toBeInTheDocument();

    const header = screen.getByTestId('note-editor-header');
    fireEvent.doubleClick(header);
    await waitFor(() => {
      expect(DesktopApi.toggleMaximizeStickyNote).toHaveBeenCalledTimes(2);
    });
  });

  it('automatically updates --sticky-scale via ResizeObserver when container resizes', async () => {
    let observerCallback: ResizeObserverCallback | null = null;
    const originalResizeObserver = globalThis.ResizeObserver;
    class MockResizeObserver {
      constructor(cb: ResizeObserverCallback) {
        observerCallback = cb;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

    try {
      renderWithProviders(<StickyNoteView noteId="sticky-note-1" />);
      const scaledWrapper = await screen.findByTestId('sticky-scaled-content');

      act(() => {
        observerCallback?.(
          [{ contentRect: { width: 320, height: 360 } } as ResizeObserverEntry],
          {} as ResizeObserver,
        );
      });

      expect(scaledWrapper).toHaveAttribute('data-sticky-scale', '0.75');
    } finally {
      globalThis.ResizeObserver = originalResizeObserver;
    }
  });

  it('keeps sticky title input compact (w-auto max-w-[55%], without flex-1) so header space remains draggable', async () => {
    renderWithProviders(<StickyNoteView noteId="sticky-note-1" />);

    const headerTitle = await screen.findByRole('textbox', { name: /sticky note title/i });
    expect(headerTitle).not.toHaveClass('flex-1');
    expect(headerTitle).toHaveClass('w-auto');
    expect(headerTitle).toHaveClass('max-w-[55%]');
  });
});
