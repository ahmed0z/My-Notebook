import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NoteDto } from '@notebook/shared';
import { FloatingPillView } from '../FloatingPillView';
import { DesktopApi, DesktopPillConfig } from '../../../api/desktop';
import { ApiClient } from '../../../api/client';

const sampleNotes: NoteDto[] = [
  {
    id: 'note-1',
    title: 'Grocery List',
    color: '#fef08a',
    position: 0,
    isPinned: true,
    isArchived: false,
    createdAt: '2026-12-10T08:00:00.000Z',
    updatedAt: '2026-12-10T08:00:00.000Z',
    blocks: [],
  },
  {
    id: 'note-2',
    title: 'Project Ideas',
    color: '#bae6fd',
    position: 1,
    isPinned: false,
    isArchived: false,
    createdAt: '2026-12-10T08:00:00.000Z',
    updatedAt: '2026-12-10T08:00:00.000Z',
    blocks: [],
  },
];

const defaultConfig: DesktopPillConfig = {
  enabled: true,
  side: 'right',
  triggerWidthPx: 10,
  triggerHeightPx: 160,
  hoverSensitivityMs: 120,
  pinnedNoteIds: ['note-1', 'note-2'],
};

describe('FloatingPillView', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(DesktopApi, 'getPillConfig').mockResolvedValue(defaultConfig);
    vi.spyOn(DesktopApi, 'updatePillConfig').mockImplementation(async (patch) => ({
      ...defaultConfig,
      ...patch,
    }));
    vi.spyOn(DesktopApi, 'openPill').mockResolvedValue({ expanded: true });
    vi.spyOn(DesktopApi, 'closePill').mockResolvedValue({ expanded: false });
    vi.spyOn(DesktopApi, 'focusHome').mockResolvedValue(undefined);
    vi.spyOn(DesktopApi, 'openSettings').mockResolvedValue(undefined);
    vi.spyOn(DesktopApi, 'openStickyNote').mockResolvedValue({
      ok: true,
      noteId: 'note-1',
      alwaysOnTop: true,
      focused: false,
    });
    vi.spyOn(DesktopApi, 'subscribeDesktopEvents').mockImplementation(() => () => {});
    vi.spyOn(ApiClient, 'getNotes').mockResolvedValue(sampleNotes);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders permanent Home and Settings buttons and pinned note icons tinted with note color and title tooltip', async () => {
    render(<FloatingPillView />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /home/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /settings/i })).toBeInTheDocument();
    });

    const note1Btn = await screen.findByRole('button', { name: /grocery list/i });
    const note2Btn = await screen.findByRole('button', { name: /project ideas/i });

    expect(note1Btn).toHaveAttribute('title', 'Grocery List');
    expect(note2Btn).toHaveAttribute('title', 'Project Ideas');

    const icon1 = note1Btn.querySelector('svg[data-testid="sticky-note-icon"]');
    const icon2 = note2Btn.querySelector('svg[data-testid="sticky-note-icon"]');
    expect(icon1).toBeInTheDocument();
    expect(icon2).toBeInTheDocument();

    const path1 = icon1?.querySelector('[data-testid="sticky-note-body"]');
    const path2 = icon2?.querySelector('[data-testid="sticky-note-body"]');
    expect(path1).toHaveAttribute('fill', '#fef08a');
    expect(path2).toHaveAttribute('fill', '#bae6fd');
  });

  it('waits hoverSensitivityMs on trigger hover before calling openPill, and calls closePill on mouse leave', async () => {
    vi.useFakeTimers();

    await act(async () => {
      render(<FloatingPillView />);
    });

    // Flush initial load promises
    await act(async () => {
      await Promise.resolve();
    });

    const pillPanel = screen.getByTestId('floating-pill-panel');
    expect(pillPanel.className).toContain('opacity-0');

    const pillContainer = screen.getByTestId('floating-pill-container');
    fireEvent.mouseEnter(pillContainer);

    expect(DesktopApi.openPill).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(119);
    });
    expect(DesktopApi.openPill).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(2);
    });
    expect(DesktopApi.openPill).toHaveBeenCalledTimes(1);

    fireEvent.mouseLeave(pillContainer);
    expect(DesktopApi.closePill).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    expect(DesktopApi.closePill).toHaveBeenCalledTimes(1);
  });

  it('calls DesktopApi.openStickyNote(note.id) when clicking a pinned note', async () => {
    render(<FloatingPillView />);

    const note1Btn = await screen.findByRole('button', { name: /grocery list/i });
    fireEvent.click(note1Btn);

    expect(DesktopApi.openStickyNote).toHaveBeenCalledWith('note-1');
  });

  it('calls focusHome and openSettings when Home and Settings buttons are clicked', async () => {
    render(<FloatingPillView />);

    const homeBtn = await screen.findByRole('button', { name: /home/i });
    const settingsBtn = await screen.findByRole('button', { name: /settings/i });

    fireEvent.click(homeBtn);
    expect(DesktopApi.focusHome).toHaveBeenCalledTimes(1);

    fireEvent.click(settingsBtn);
    expect(DesktopApi.openSettings).toHaveBeenCalledTimes(1);
  });

  it('unpins a note on right-click (contextmenu) and rolls back if updatePillConfig fails', async () => {
    render(<FloatingPillView />);

    const note1Btn = await screen.findByRole('button', { name: /grocery list/i });
    expect(screen.getByRole('button', { name: /project ideas/i })).toBeInTheDocument();

    fireEvent.contextMenu(note1Btn);

    await waitFor(() => {
      expect(DesktopApi.updatePillConfig).toHaveBeenCalledWith({ pinnedNoteIds: ['note-2'] });
      expect(screen.queryByRole('button', { name: /grocery list/i })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /project ideas/i })).toBeInTheDocument();

    // Now simulate updatePillConfig failure on note-2 -> should roll back
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(DesktopApi, 'updatePillConfig').mockRejectedValueOnce(new Error('Network error'));

    const note2Btn = screen.getByRole('button', { name: /project ideas/i });
    fireEvent.contextMenu(note2Btn);

    await waitFor(() => {
      expect(consoleErrorSpy).toHaveBeenCalled();
      expect(screen.getByRole('button', { name: /project ideas/i })).toBeInTheDocument();
    });
  });

  it('refreshes notes when pill-config-updated SSE arrives so newly created, renamed, or recolored notes appear', async () => {
    let sseCallback: ((event: any) => void) | null = null;
    vi.spyOn(DesktopApi, 'subscribeDesktopEvents').mockImplementation((cb) => {
      sseCallback = cb;
      return () => {};
    });

    const getNotesSpy = vi.spyOn(ApiClient, 'getNotes').mockResolvedValue(sampleNotes);

    render(<FloatingPillView />);

    await screen.findByRole('button', { name: /grocery list/i });
    expect(getNotesSpy).toHaveBeenCalledTimes(1);

    const updatedNotes: NoteDto[] = [
      {
        ...sampleNotes[0],
        title: 'Renamed Grocery List',
        color: '#fca5a5',
      },
      {
        id: 'note-3',
        title: 'Brand New Sticky',
        color: '#bbf7d0',
        position: 2,
        isPinned: false,
        isArchived: false,
        createdAt: '2026-12-11T08:00:00.000Z',
        updatedAt: '2026-12-11T08:00:00.000Z',
        blocks: [],
      },
    ];
    getNotesSpy.mockResolvedValueOnce(updatedNotes);

    act(() => {
      sseCallback?.({
        type: 'pill-config-updated',
        config: {
          ...defaultConfig,
          pinnedNoteIds: ['note-1', 'note-3'],
        },
      });
    });

    const renamedBtn = await screen.findByRole('button', { name: /renamed grocery list/i });
    const newBtn = await screen.findByRole('button', { name: /brand new sticky/i });

    expect(getNotesSpy).toHaveBeenCalledTimes(2);
    expect(renamedBtn.querySelector('[data-testid="sticky-note-body"]')).toHaveAttribute(
      'fill',
      '#fca5a5',
    );
    expect(newBtn.querySelector('[data-testid="sticky-note-body"]')).toHaveAttribute(
      'fill',
      '#bbf7d0',
    );
  });
});
