import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NoteDto, resolveNotePalette } from '@notebook/shared';
import { StickyNoteView } from '../StickyNoteView';
import { DesktopApi, DesktopEvent } from '../../../api/desktop';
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
    localStorage.removeItem('notebook_theme');
    document.documentElement.classList.remove('dark');
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 420 });
    Object.defineProperty(window, 'innerHeight', { writable: true, configurable: true, value: 480 });
    vi.spyOn(ApiClient, 'getNote').mockResolvedValue(sampleNote);
    vi.spyOn(ApiClient, 'getSpaces').mockResolvedValue([]);
    vi.spyOn(ApiClient, 'getNotes').mockResolvedValue([sampleNote]);
    vi.spyOn(ApiClient, 'getBacklinks').mockResolvedValue([]);
    vi.spyOn(ApiClient, 'updateNote').mockResolvedValue(sampleNote);
    vi.spyOn(ApiClient, 'patchBlock').mockResolvedValue(sampleNote.blocks![0]);
    vi.spyOn(ApiClient, 'addBlock').mockResolvedValue(sampleNote.blocks![0]);
    vi.spyOn(ApiClient, 'deleteBlock').mockResolvedValue(undefined);
    vi.spyOn(ApiClient, 'reorderBlocks').mockResolvedValue(undefined);
    vi.spyOn(DesktopApi, 'setStickyAlwaysOnTop').mockResolvedValue({ alwaysOnTop: false });
    vi.spyOn(DesktopApi, 'getStickyFrame').mockResolvedValue({
      x: 100,
      y: 120,
      width: 420,
      height: 480,
    });
    vi.spyOn(DesktopApi, 'setStickyFrame').mockImplementation(async (_id, frame) => ({
      x: frame.x ?? 100,
      y: frame.y ?? 120,
      width: frame.width ?? 420,
      height: frame.height ?? 480,
    }));
    vi.spyOn(DesktopApi, 'minimizeStickyNote').mockResolvedValue(undefined);
    vi.spyOn(DesktopApi, 'toggleMaximizeStickyNote').mockResolvedValue({ maximized: true });
    vi.spyOn(DesktopApi, 'closeStickyNote').mockResolvedValue(undefined);
    vi.spyOn(DesktopApi, 'subscribeDesktopEvents').mockImplementation(() => () => {});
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

  it('updates --sticky-scale down toward 0.71 on 300x340 resize without forcing dark class on sticky shell', async () => {
    localStorage.setItem('notebook_theme', 'light');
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

    const root = screen.getByTestId('sticky-note-root');
    const dialog = screen.getByTestId('block-editor-modal-dialog');
    expect(root.className).not.toContain('dark');
    expect(dialog.className).not.toContain('dark');
    expect(dialog.className).not.toContain('sticky-obsidian-shell');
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

  it('keeps sticky title input compact (w-auto max-w-[52%], without flex-1) so header space remains draggable', async () => {
    renderWithProviders(<StickyNoteView noteId="sticky-note-1" />);

    const headerTitle = await screen.findByRole('textbox', { name: /sticky note title/i });
    expect(headerTitle).not.toHaveClass('flex-1');
    expect(headerTitle).toHaveClass('w-auto');
    expect(headerTitle).toHaveClass('max-w-[52%]');
  });

  it('keeps header and compact toolbar at 1:1 scale while zooming only the note canvas, hides resize handles when maximized, and ignores Escape close', async () => {
    renderWithProviders(<StickyNoteView noteId="sticky-note-1" />);

    const header = await screen.findByTestId('note-editor-header');
    const scaled = screen.getByTestId('sticky-scaled-content');
    const contentArea = screen.getByTestId('modal-editor-content-area');
    const toolbar = screen.getByTestId('editor-toolbar');
    const dialog = screen.getByTestId('block-editor-modal-dialog');

    expect(scaled.contains(contentArea)).toBe(true);
    expect(scaled.contains(header)).toBe(false);
    expect(scaled.contains(toolbar)).toBe(false);
    expect(toolbar.textContent).not.toContain('Task Table');
    expect(dialog.className).toContain('rounded-[20px]');
    expect(screen.getByTestId('sticky-resize-se')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(DesktopApi.closeStickyNote).not.toHaveBeenCalled();

    // Maximize -> switches to rounded-none and hides resize handles
    fireEvent.click(screen.getByRole('button', { name: /maximize sticky note/i }));
    await waitFor(() => {
      expect(dialog.className).toContain('rounded-none');
      expect(screen.queryByTestId('sticky-resize-se')).not.toBeInTheDocument();
    });
  });

  it('drags sticky window via pointer threshold without moving on plain clicks', async () => {
    const originalRaf = window.requestAnimationFrame;
    window.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    }) as typeof requestAnimationFrame;

    try {
      renderWithProviders(<StickyNoteView noteId="sticky-note-1" />);
      const header = await screen.findByTestId('note-editor-header');

      // Wait for initial getStickyFrame resolve
      await waitFor(() => {
        expect(DesktopApi.getStickyFrame).toHaveBeenCalledWith('sticky-note-1');
      });

      // Small jitter (<4px) should not move
      fireEvent.pointerDown(header, { button: 0, clientX: 200, clientY: 140 });
      fireEvent(window, Object.assign(new Event('pointermove'), { screenX: 201, screenY: 141 }));
      fireEvent(window, new Event('pointerup'));
      expect(DesktopApi.setStickyFrame).not.toHaveBeenCalled();

      // Dragging >4px moves window smoothly
      fireEvent(header, Object.assign(new Event('pointerdown', { bubbles: true }), { button: 0, screenX: 200, screenY: 140 }));
      fireEvent(window, Object.assign(new Event('pointermove'), { screenX: 245, screenY: 170 }));
      fireEvent(window, new Event('pointerup'));

      await waitFor(() => {
        expect(DesktopApi.setStickyFrame).toHaveBeenCalledWith('sticky-note-1', {
          x: 145,
          y: 150,
          width: 420,
          height: 480,
        });
      });
    } finally {
      window.requestAnimationFrame = originalRaf;
    }
  });

  it('renders Anchor light note palette in light mode and dark note palette in dark mode without ForcedThemeProvider or sticky-obsidian-shell', async () => {
    const sandNote: NoteDto = { ...sampleNote, color: '#fff8b8' };
    vi.spyOn(ApiClient, 'getNote').mockResolvedValue(sandNote);

    const lightPalette = resolveNotePalette('#fff8b8', false);
    const darkPalette = resolveNotePalette('#fff8b8', true);

    localStorage.setItem('notebook_theme', 'light');
    const { unmount } = renderWithProviders(<StickyNoteView noteId="sticky-note-1" />);
    const lightRoot = await screen.findByTestId('sticky-note-root');
    const lightDialog = screen.getByTestId('block-editor-modal-dialog');
    expect(lightRoot.className).not.toContain('dark');
    expect(lightDialog.className).not.toContain('dark');
    expect(lightDialog.className).not.toContain('sticky-obsidian-shell');
    expect(lightDialog.style.getPropertyValue('--sticky-bg')).toBe(lightPalette.bg);
    expect(lightDialog.style.getPropertyValue('--sticky-border')).toBe(lightPalette.border);
    expect(lightDialog.style.getPropertyValue('--sticky-surface')).toBe(lightPalette.surface);
    expect(lightDialog.style.getPropertyValue('--sticky-muted')).toBe(lightPalette.muted);
    expect(lightDialog.style.boxShadow).toBe('var(--shadow-dialog)');
    expect(lightDialog).toHaveStyle({
      backgroundColor: lightPalette.bg,
      border: `1px solid ${lightPalette.border}`,
    });
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    unmount();

    localStorage.setItem('notebook_theme', 'dark');
    renderWithProviders(<StickyNoteView noteId="sticky-note-1" />);
    const darkRoot = await screen.findByTestId('sticky-note-root');
    const darkDialog = screen.getByTestId('block-editor-modal-dialog');
    expect(darkRoot.className).not.toContain('dark');
    expect(darkDialog.className).not.toContain('dark');
    expect(darkDialog.className).not.toContain('sticky-obsidian-shell');
    expect(darkDialog.style.getPropertyValue('--sticky-bg')).toBe(darkPalette.bg);
    expect(darkDialog.style.getPropertyValue('--sticky-border')).toBe(darkPalette.border);
    expect(darkDialog.style.getPropertyValue('--sticky-surface')).toBe(darkPalette.surface);
    expect(darkDialog.style.getPropertyValue('--sticky-muted')).toBe(darkPalette.muted);
    expect(darkDialog.style.boxShadow).toBe('var(--shadow-dialog)');
    expect(darkDialog).toHaveStyle({
      backgroundColor: darkPalette.bg,
      border: `1px solid ${darkPalette.border}`,
    });
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('renders loading and error shells without forced dark class or sticky-obsidian-shell', async () => {
    let rejectNote!: (err: Error) => void;
    vi.spyOn(ApiClient, 'getNote').mockImplementation(
      () => new Promise<NoteDto>((_resolve, reject) => {
        rejectNote = reject;
      }),
    );

    const { container } = renderWithProviders(<StickyNoteView noteId="sticky-note-1" />);
    expect(container.innerHTML).not.toContain('sticky-obsidian-shell');
    expect(container.firstElementChild?.className).not.toContain('dark');

    await act(async () => {
      rejectNote(new Error('Boom'));
    });

    expect(await screen.findByText('Boom')).toBeInTheDocument();
    expect(container.innerHTML).not.toContain('sticky-obsidian-shell');
    expect(container.firstElementChild?.className).not.toContain('dark');
  });

  it('renders 3+ column tables as card-stacks, task tables as normal compact tables with checkboxes/due pills and confirm delete, splits columns vertically, and syncs cross-window updates', async () => {
    let sseCallback: ((event: DesktopEvent) => void) | null = null;
    vi.spyOn(DesktopApi, 'subscribeDesktopEvents').mockImplementation((cb) => {
      sseCallback = cb;
      return () => {};
    });

    const getNoteSpy = vi.spyOn(ApiClient, 'getNote').mockResolvedValue({
      ...sampleNote,
      blocks: [
        {
          id: 'tbl-3col',
          noteId: 'sticky-note-1',
          type: 'table',
          position: 0,
          content: {
            columns: ['Item', 'Qty', 'Price'],
            rows: [['Matcha', '2', '$14']],
          },
          createdAt: '2026-12-10T08:00:00.000Z',
          updatedAt: '2026-12-10T08:00:00.000Z',
        },
        {
          id: 'task-tbl-1',
          noteId: 'sticky-note-1',
          type: 'task_table',
          position: 1,
          content: {
            columns: ['Task', 'Owner'],
            rows: [
              {
                id: 'r-1',
                checked: false,
                cells: ['Ship build', 'Alex'],
                dueDate: '2026-12-17',
              },
            ],
          },
          createdAt: '2026-12-10T08:00:00.000Z',
          updatedAt: '2026-12-10T08:00:00.000Z',
        },
        {
          id: 'chk-1',
          noteId: 'sticky-note-1',
          type: 'checklist',
          position: 2,
          content: {
            items: [
              { id: 'c1', text: 'First', checked: true },
              { id: 'c2', text: 'Second', checked: false },
            ],
          },
          createdAt: '2026-12-10T08:00:00.000Z',
          updatedAt: '2026-12-10T08:00:00.000Z',
        },
        {
          id: 'split-1',
          noteId: 'sticky-note-1',
          type: 'columns',
          position: 3,
          content: {
            leftRatio: 0.5,
            left: [{ id: 'left-1', type: 'text', content: { text: 'First half', level: 'paragraph' } }],
            right: [{ id: 'right-1', type: 'text', content: { text: 'Second half', level: 'paragraph' } }],
          },
          createdAt: '2026-12-10T08:00:00.000Z',
          updatedAt: '2026-12-10T08:00:00.000Z',
        },
      ],
    });

    renderWithProviders(<StickyNoteView noteId="sticky-note-1" />);

    const cardStack = await screen.findByTestId('sticky-table-card-stack');
    expect(cardStack).toBeInTheDocument();
    expect(screen.getByDisplayValue('Matcha')).toBeInTheDocument();
    expect(screen.getByDisplayValue('$14')).toBeInTheDocument();

    // No block X button anywhere
    expect(screen.queryByRole('button', { name: /remove block/i })).not.toBeInTheDocument();

    // Split columns render both left & right vertically
    const splitContainer = screen.getByTestId('sticky-split-blocks');
    expect(splitContainer).toBeInTheDocument();
    expect(screen.getByText('First half')).toBeInTheDocument();
    expect(screen.getByText('Second half')).toBeInTheDocument();

    // Task table renders inside a normal table element with checkbox, owner column, and due date
    const taskTableContainer = screen.getByTestId('sticky-task-table-cards');
    expect(taskTableContainer.querySelector('table')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Alex')).toBeInTheDocument();
    const taskCheckbox = screen.getByRole('checkbox', { name: 'Ship build' });
    expect(taskCheckbox).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(taskCheckbox);
    expect(taskCheckbox).toHaveAttribute('aria-checked', 'true');
    expect(taskCheckbox.style.backgroundColor).toBe('var(--accent)');
    expect(taskCheckbox.style.borderColor).toBe('var(--accent)');

    // No obsidian/cyan glass classes inside sticky card blocks
    expect(cardStack.innerHTML).not.toContain('text-zinc-');
    expect(cardStack.innerHTML).not.toContain('bg-white/[0.0');
    expect(taskTableContainer.innerHTML).not.toContain('#38bdf8');
    expect(taskTableContainer.innerHTML).not.toContain('#0b0d14');

    // Deleting a task requires confirmation dialog before removing
    fireEvent.click(screen.getByRole('button', { name: /delete task/i }));
    const confirmDialog = await screen.findByTestId('in-app-confirm-dialog');
    expect(confirmDialog).toHaveTextContent('Delete task?');
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));
    await waitFor(() => {
      expect(screen.queryByDisplayValue('Ship build')).not.toBeInTheDocument();
    });

    const checklistCard = screen.getByTestId('sticky-checklist-card');
    expect(checklistCard).toHaveTextContent('1/2');

    // Incoming note-updated SSE refreshes note UI from main app
    getNoteSpy.mockResolvedValueOnce({
      ...sampleNote,
      title: 'Synced From Main App',
      blocks: [
        {
          id: 'blk-synced',
          noteId: 'sticky-note-1',
          type: 'text',
          position: 0,
          content: { text: 'Synced body line', level: 'paragraph' },
          createdAt: '2026-12-10T08:00:00.000Z',
          updatedAt: '2026-12-10T08:00:00.000Z',
        },
      ],
    });
    act(() => {
      sseCallback?.({ type: 'note-updated', noteId: 'sticky-note-1', sourceId: 'other-window' });
    });
    expect(await screen.findByDisplayValue('Synced From Main App')).toBeInTheDocument();
    expect(await screen.findByText('Synced body line')).toBeInTheDocument();
  });
});
