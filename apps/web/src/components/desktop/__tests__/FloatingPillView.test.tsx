import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NoteDto, DueTaskItemDto } from '@notebook/shared';
import { FloatingPillView } from '../FloatingPillView';
import { DesktopApi, DesktopPillConfig, DesktopEvent } from '../../../api/desktop';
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
  {
    id: 'note-3',
    title: 'Reading List',
    color: '#bbf7d0',
    position: 2,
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
  triggerOffsetYPx: 0,
  hoverSensitivityMs: 120,
  pinnedNoteIds: ['note-1', 'note-2', 'note-3'],
};

describe('FloatingPillView', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(DesktopApi, 'getStatus').mockResolvedValue({ isDesktop: true, nativeHover: false });
    vi.spyOn(DesktopApi, 'getPillConfig').mockResolvedValue(defaultConfig);
    vi.spyOn(DesktopApi, 'updatePillConfig').mockImplementation(async (patch) => ({
      ...defaultConfig,
      ...patch,
    }));
    vi.spyOn(DesktopApi, 'openPill').mockResolvedValue({ expanded: true });
    vi.spyOn(DesktopApi, 'closePill').mockResolvedValue({ expanded: false });
    vi.spyOn(DesktopApi, 'focusHome').mockResolvedValue(undefined);
    vi.spyOn(DesktopApi, 'openSettings').mockResolvedValue(undefined);
    vi.spyOn(DesktopApi, 'openNoteInMain').mockResolvedValue(undefined);
    vi.spyOn(DesktopApi, 'openStickyNote').mockResolvedValue({
      ok: true,
      noteId: 'note-1',
      alwaysOnTop: true,
      focused: false,
    });
    vi.spyOn(DesktopApi, 'subscribeDesktopEvents').mockImplementation(() => () => {});
    vi.spyOn(ApiClient, 'getNotes').mockResolvedValue(sampleNotes);
    vi.spyOn(ApiClient, 'getDueTasks').mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders collapsed state until pill-state SSE { expanded: true } arrives, and collapses on { expanded: false }', async () => {
    let sseCallback: ((event: DesktopEvent) => void) | null = null;
    vi.spyOn(DesktopApi, 'subscribeDesktopEvents').mockImplementation((cb) => {
      sseCallback = cb;
      return () => {};
    });

    await act(async () => {
      render(<FloatingPillView />);
      await new Promise((r) => setTimeout(r, 0));
    });

    await screen.findByRole('button', { name: 'Grocery List' });

    const pillPanel = screen.getByTestId('floating-pill-panel');
    expect(pillPanel.className).toContain('opacity-0');
    expect(pillPanel.className).toContain('pointer-events-none');

    act(() => {
      sseCallback?.({ type: 'pill-state', expanded: true });
    });

    expect(pillPanel.className).toContain('opacity-100');
    expect(pillPanel.className).toContain('pointer-events-auto');

    act(() => {
      sseCallback?.({ type: 'pill-state', expanded: false });
    });

    expect(pillPanel.className).toContain('opacity-0');
    expect(pillPanel.className).toContain('pointer-events-none');
  });

  it('renders compact 1-row Home and Settings buttons and pinned note rows with color-matched icon and single-line title', async () => {
    render(<FloatingPillView />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /home/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /settings/i })).toBeInTheDocument();
    });

    const note1Btn = await screen.findByRole('button', { name: 'Grocery List' });
    const note2Btn = await screen.findByRole('button', { name: 'Project Ideas' });

    expect(note1Btn).toHaveAttribute('title', 'Grocery List');
    expect(note2Btn).toHaveAttribute('title', 'Project Ideas');

    // Note title must be rendered visibly beside the icon inside the button
    expect(note1Btn).toHaveTextContent('Grocery List');
    expect(note2Btn).toHaveTextContent('Project Ideas');

    const titleEl1 = screen.getByText('Grocery List', { selector: 'span' });
    expect(titleEl1.className).toContain('truncate');

    const icon1 = note1Btn.querySelector('svg[data-testid="sticky-note-icon"]');
    const icon2 = note2Btn.querySelector('svg[data-testid="sticky-note-icon"]');
    expect(icon1).toBeInTheDocument();
    expect(icon2).toBeInTheDocument();

    const path1 = icon1?.querySelector('[data-testid="sticky-note-body"]');
    const path2 = icon2?.querySelector('[data-testid="sticky-note-body"]');
    expect(path1).toHaveAttribute('fill', '#fef08a');
    expect(path2).toHaveAttribute('fill', '#bae6fd');
  });

  it('applies dock-style cursor zoom magnification and shared highlight pill on hovered and adjacent note rows', async () => {
    render(<FloatingPillView />);

    const note1Row = await screen.findByTestId('dock-note-row-note-1');
    const note2Row = await screen.findByTestId('dock-note-row-note-2');
    const note3Row = await screen.findByTestId('dock-note-row-note-3');

    expect(note1Row).toHaveAttribute('data-scale', '1');
    expect(note2Row).toHaveAttribute('data-scale', '1');
    expect(note3Row).toHaveAttribute('data-scale', '1');
    expect(screen.queryByTestId('dropedge-active-pill')).not.toBeInTheDocument();

    // Hover the first note: index 0 -> 1.06, index 1 -> 1.02, index 2 -> 1
    fireEvent.mouseEnter(note1Row);
    expect(note1Row).toHaveAttribute('data-scale', '1.06');
    expect(note2Row).toHaveAttribute('data-scale', '1.02');
    expect(note3Row).toHaveAttribute('data-scale', '1');
    expect(note1Row.querySelector('[data-testid="dropedge-active-pill"]')).toBeInTheDocument();

    // Hover the middle note: index 0 -> 1.02, index 1 -> 1.06, index 2 -> 1.02
    fireEvent.mouseEnter(note2Row);
    expect(note1Row).toHaveAttribute('data-scale', '1.02');
    expect(note2Row).toHaveAttribute('data-scale', '1.06');
    expect(note3Row).toHaveAttribute('data-scale', '1.02');
    expect(note2Row.querySelector('[data-testid="dropedge-active-pill"]')).toBeInTheDocument();

    // Mouse leave resets all to 1 and hides active pill
    fireEvent.mouseLeave(note2Row);
    expect(note1Row).toHaveAttribute('data-scale', '1');
    expect(note2Row).toHaveAttribute('data-scale', '1');
    expect(note3Row).toHaveAttribute('data-scale', '1');
    expect(screen.queryByTestId('dropedge-active-pill')).not.toBeInTheDocument();
  });

  it('waits hoverSensitivityMs on edge trigger hover before calling openPill, and calls closePill on mouse leave', async () => {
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

    const triggerStrip = screen.getByTestId('floating-pill-trigger');
    expect(triggerStrip.style.width).toBe('10px');
    expect(triggerStrip.style.height).toBe('160px');

    fireEvent.mouseEnter(triggerStrip);
    expect(DesktopApi.openPill).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(119);
    });
    expect(DesktopApi.openPill).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(2);
    });
    expect(DesktopApi.openPill).toHaveBeenCalledTimes(1);

    const pillContainer = screen.getByTestId('floating-pill-container');
    fireEvent.mouseLeave(pillContainer);
    expect(DesktopApi.closePill).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    expect(DesktopApi.closePill).toHaveBeenCalledTimes(1);
  });

  it('calls DesktopApi.openStickyNote(note.id) when clicking a pinned note', async () => {
    render(<FloatingPillView />);

    const note1Btn = await screen.findByRole('button', { name: 'Grocery List' });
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

  it('opens a floating context menu on right-click, unpins on Unpin click with rollback on failure, and dismisses on Escape or outside pointerdown', async () => {
    let sseCallback: ((event: DesktopEvent) => void) | null = null;
    vi.spyOn(DesktopApi, 'subscribeDesktopEvents').mockImplementation((cb) => {
      sseCallback = cb;
      return () => {};
    });

    render(<FloatingPillView />);

    const note1Btn = await screen.findByRole('button', { name: 'Grocery List' });
    expect(screen.getByRole('button', { name: 'Project Ideas' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Unpin Grocery List' })).not.toBeInTheDocument();

    act(() => {
      sseCallback?.({ type: 'pill-state', expanded: true });
    });

    // Right-click opens context menu without unpinning or opening sticky note
    fireEvent.contextMenu(note1Btn, { clientX: 120, clientY: 140 });
    const menu = screen.getByTestId('edge-note-context-menu');
    expect(menu).toHaveAttribute('role', 'menu');
    expect(DesktopApi.updatePillConfig).not.toHaveBeenCalled();
    expect(DesktopApi.openStickyNote).not.toHaveBeenCalled();

    // Pressing Escape dismisses menu without unpinning and without closing pill
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('edge-note-context-menu')).not.toBeInTheDocument();
    expect(DesktopApi.updatePillConfig).not.toHaveBeenCalled();
    expect(DesktopApi.closePill).not.toHaveBeenCalled();

    // Re-open and dismiss by clicking outside (pointerdown)
    fireEvent.contextMenu(note1Btn, { clientX: 120, clientY: 140 });
    expect(screen.getByTestId('edge-note-context-menu')).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByTestId('edge-note-context-menu')).not.toBeInTheDocument();
    expect(DesktopApi.updatePillConfig).not.toHaveBeenCalled();

    // Re-open and click Open in main app menuitem
    fireEvent.contextMenu(note1Btn, { clientX: 120, clientY: 140 });
    const openInMainItem = screen.getByRole('menuitem', { name: /open in main app/i });
    fireEvent.click(openInMainItem);
    expect(DesktopApi.openNoteInMain).toHaveBeenCalledWith('note-1');
    expect(screen.queryByTestId('edge-note-context-menu')).not.toBeInTheDocument();

    // Re-open and click Unpin menuitem
    fireEvent.contextMenu(note1Btn, { clientX: 120, clientY: 140 });
    const unpinItem = screen.getByRole('menuitem', { name: /unpin/i });
    fireEvent.click(unpinItem);

    await waitFor(() => {
      expect(DesktopApi.updatePillConfig).toHaveBeenCalledWith({
        pinnedNoteIds: ['note-2', 'note-3'],
      });
      expect(screen.queryByRole('button', { name: 'Grocery List' })).not.toBeInTheDocument();
      expect(screen.queryByTestId('edge-note-context-menu')).not.toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Project Ideas' })).toBeInTheDocument();

    // Now simulate updatePillConfig failure on note-2 -> should roll back
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(DesktopApi, 'updatePillConfig').mockRejectedValueOnce(new Error('Network error'));

    const note2Btn = screen.getByRole('button', { name: 'Project Ideas' });
    fireEvent.contextMenu(note2Btn, { clientX: 120, clientY: 160 });
    fireEvent.click(screen.getByRole('menuitem', { name: /unpin/i }));

    await waitFor(() => {
      expect(consoleErrorSpy).toHaveBeenCalled();
      expect(screen.getByRole('button', { name: 'Project Ideas' })).toBeInTheDocument();
    });
  });

  it('refreshes notes when pill-config-updated SSE arrives so newly created, renamed, or recolored notes appear', async () => {
    let sseCallback: ((event: DesktopEvent) => void) | null = null;
    vi.spyOn(DesktopApi, 'subscribeDesktopEvents').mockImplementation((cb) => {
      sseCallback = cb;
      return () => {};
    });

    const getNotesSpy = vi.spyOn(ApiClient, 'getNotes').mockResolvedValue(sampleNotes);

    await act(async () => {
      render(<FloatingPillView />);
      await new Promise((r) => setTimeout(r, 0));
    });

    await screen.findByRole('button', { name: 'Grocery List' });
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

    const renamedBtn = await screen.findByRole('button', { name: 'Renamed Grocery List' });
    const newBtn = await screen.findByRole('button', { name: 'Brand New Sticky' });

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

  it('cancels pending openPill() expansion if mouseleave fires before openPill resolves', async () => {
    vi.useFakeTimers();

    let resolveOpenPill: ((val: { expanded: boolean }) => void) | null = null;
    vi.spyOn(DesktopApi, 'openPill').mockImplementation(
      () =>
        new Promise<{ expanded: boolean }>((resolve) => {
          resolveOpenPill = resolve;
        }),
    );

    await act(async () => {
      render(<FloatingPillView />);
      await Promise.resolve();
    });

    const triggerStrip = screen.getByTestId('floating-pill-trigger');
    const pillContainer = screen.getByTestId('floating-pill-container');
    const pillPanel = screen.getByTestId('floating-pill-panel');

    fireEvent.mouseEnter(triggerStrip);
    await act(async () => {
      vi.advanceTimersByTime(125);
    });
    expect(DesktopApi.openPill).toHaveBeenCalledTimes(1);

    // Leave before openPill() resolves
    fireEvent.mouseLeave(pillContainer);

    // Now openPill() resolves and rAF runs — should NOT expand
    await act(async () => {
      resolveOpenPill?.({ expanded: true });
      await Promise.resolve();
      vi.advanceTimersByTime(50);
    });

    expect(pillPanel.className).toContain('opacity-0');
  });

  it('cancels pending closePill() timer when pointer re-enters during the 200ms exit grace (DOM fallback)', async () => {
    vi.useFakeTimers();

    await act(async () => {
      render(<FloatingPillView />);
      await Promise.resolve();
    });

    const triggerStrip = screen.getByTestId('floating-pill-trigger');
    const pillContainer = screen.getByTestId('floating-pill-container');

    fireEvent.mouseEnter(triggerStrip);
    await act(async () => {
      vi.advanceTimersByTime(125);
      await Promise.resolve();
    });

    fireEvent.mouseLeave(pillContainer);
    await act(async () => {
      vi.advanceTimersByTime(100);
    });
    expect(DesktopApi.closePill).not.toHaveBeenCalled();

    // Re-enter container during 200ms exit grace -> cancels closePill()
    fireEvent.mouseEnter(pillContainer);
    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    expect(DesktopApi.closePill).not.toHaveBeenCalled();
  });

  it('does not collapse or call closePill() on DOM mouseleave when driven by native pill-state SSE', async () => {
    vi.useFakeTimers();

    let sseCallback: ((event: DesktopEvent) => void) | null = null;
    vi.spyOn(DesktopApi, 'subscribeDesktopEvents').mockImplementation((cb) => {
      sseCallback = cb;
      return () => {};
    });

    await act(async () => {
      render(<FloatingPillView />);
      await Promise.resolve();
    });

    act(() => {
      sseCallback?.({ type: 'pill-state', expanded: true });
    });

    const pillPanel = screen.getByTestId('floating-pill-panel');
    const pillContainer = screen.getByTestId('floating-pill-container');
    expect(pillPanel.className).toContain('opacity-100');

    // DOM mouseleave must be ignored once pill-state SSE drives state
    fireEvent.mouseLeave(pillContainer);
    await act(async () => {
      vi.advanceTimersByTime(300);
    });

    expect(pillPanel.className).toContain('opacity-100');
    expect(DesktopApi.closePill).not.toHaveBeenCalled();
  });

  it('renders Anchor matte 280px shelf expanding to fit magnified hovered rows without obsidian glass or heavy blur', async () => {
    render(<FloatingPillView />);

    await screen.findByRole('button', { name: 'Grocery List' });
    const pillPanel = screen.getByTestId('floating-pill-panel');
    expect(pillPanel.className).toContain('w-[280px]');
    expect(pillPanel).toHaveAttribute('data-magnified', 'false');

    fireEvent.mouseEnter(screen.getByTestId('dock-note-row-note-1'));
    expect(pillPanel).toHaveAttribute('data-magnified', 'true');

    fireEvent.mouseLeave(screen.getByTestId('dock-note-row-note-1'));
    expect(pillPanel).toHaveAttribute('data-magnified', 'false');

    const clip = pillPanel.querySelector('[data-testid="nova-glass-clip"]') as HTMLElement;
    expect(clip).toBeInTheDocument();
    expect(clip.style.backgroundColor).toBe('var(--sidebar)');
    expect(clip.style.boxShadow).toBe('var(--shadow-menu)');
    expect(clip.className).toContain('border-[var(--border)]');

    const html = pillPanel.innerHTML;
    expect(html).not.toContain('backdrop-blur-[44px]');
    expect(html).not.toContain('#121726');
    expect(html).not.toContain('#0e1322');
    expect(html).not.toContain('#060911');
    expect(html).not.toContain('#131827');
    expect(html).not.toContain('#1c243b');
    expect(html).not.toContain('#192036');
    expect(html).not.toContain('#38bdf8');
    expect(html).not.toContain('text-sky-400');
    expect(html).not.toContain('text-zinc-');
  });

  it('renders 3-zone top bar with side-by-side Home and Settings icon buttons, Pinned/Due segmented tabs, and live clock & date', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 14, 10, 24, 0));

    await act(async () => {
      render(<FloatingPillView />);
      await Promise.resolve();
    });

    const topActions = screen.getByTestId('edge-top-actions');
    const homeBtn = screen.getByRole('button', { name: 'Home' });
    const settingsBtn = screen.getByRole('button', { name: 'Settings' });
    expect(topActions).toContainElement(homeBtn);
    expect(topActions).toContainElement(settingsBtn);
    expect(homeBtn).not.toHaveTextContent('NoteBook');

    const pinnedTab = screen.getByRole('tab', { name: /pinned/i });
    const dueTab = screen.getByRole('tab', { name: /due/i });
    expect(pinnedTab).toHaveAttribute('aria-selected', 'true');
    expect(dueTab).toHaveAttribute('aria-selected', 'false');
    // Active tab shows label; inactive tab shows icon only
    expect(pinnedTab).toHaveTextContent('Pinned');
    expect(dueTab.textContent?.trim()).toBe('');

    expect(screen.getByTestId('nova-clock-time')).toHaveTextContent(/10:24\s*AM/i);
    expect(screen.getByTestId('nova-clock-date')).toHaveTextContent(/Mon,\s*Dec\s*14/i);

    // Advance 30s+ and verify clock updates
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByTestId('nova-clock-time')).toHaveTextContent(/10:25\s*AM/i);
  });

  it('shows Due badge dot when open tasks exist, switches to Due tab, opens sticky note on click, and handles empty/error states', async () => {
    const dueTasks: DueTaskItemDto[] = [
      {
        noteId: 'note-1',
        noteTitle: 'Grocery List',
        blockId: 'blk-1',
        rowId: 'row-1',
        checked: false,
        columns: ['Task', 'Due'],
        cells: ['Buy oat milk', '2026-12-14'],
        dueDate: '2026-12-14',
      },
      {
        noteId: 'note-2',
        noteTitle: 'Project Ideas',
        blockId: 'blk-2',
        rowId: 'row-2',
        checked: true,
        columns: ['Task', 'Due'],
        cells: [''],
        dueDate: '2026-12-14',
      },
    ];
    vi.spyOn(ApiClient, 'getDueTasks').mockResolvedValue(dueTasks);

    render(<FloatingPillView />);

    await screen.findByRole('button', { name: 'Grocery List' });

    // Accent notification dot on Due tab when open tasks exist
    const dueDot = screen.getByTestId('due-badge-dot');
    expect(dueDot).toBeInTheDocument();
    expect(dueDot.className).toContain('bg-[var(--accent)]');
    expect(dueDot.className).not.toContain('bg-sky-400');

    // Switch to Due tab
    const dueTab = screen.getByRole('tab', { name: /due/i });
    fireEvent.click(dueTab);

    expect(dueTab).toHaveAttribute('aria-selected', 'true');
    expect(dueTab).toHaveTextContent('Due');

    const taskBtn1 = await screen.findByRole('button', { name: /Buy oat milk/i });
    expect(taskBtn1).toHaveTextContent('Grocery List');

    const taskBtn2 = screen.getByRole('button', { name: /Untitled task/i });
    expect(taskBtn2).toHaveTextContent('Project Ideas');

    fireEvent.click(taskBtn1);
    expect(DesktopApi.openStickyNote).toHaveBeenCalledWith('note-1');
  });

  it('renders clean empty state on Due tab when 0 tasks are due and keeps Pinned notes working if getDueTasks fails', async () => {
    vi.spyOn(ApiClient, 'getDueTasks').mockRejectedValue(new Error('Tasks unavailable'));

    render(<FloatingPillView />);

    const note1Btn = await screen.findByRole('button', { name: 'Grocery List' });
    expect(note1Btn).toBeInTheDocument();
    expect(screen.queryByTestId('due-badge-dot')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /due/i }));
    expect(await screen.findByText(/no tasks due today/i)).toBeInTheDocument();
  });

  it('supports Dynamic Island keyboard navigation (1/2 tab switch, ArrowDown/Enter, Escape)', async () => {
    let sseCallback: ((event: DesktopEvent) => void) | null = null;
    vi.spyOn(DesktopApi, 'subscribeDesktopEvents').mockImplementation((cb) => {
      sseCallback = cb;
      return () => {};
    });

    await act(async () => {
      render(<FloatingPillView />);
      await new Promise((r) => setTimeout(r, 0));
    });

    await screen.findByRole('button', { name: 'Grocery List' });

    act(() => {
      sseCallback?.({ type: 'pill-state', expanded: true });
    });

    fireEvent.keyDown(window, { key: '2' });
    expect(screen.getByRole('tab', { name: /due/i })).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(window, { key: '1' });
    expect(screen.getByRole('tab', { name: /pinned/i })).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(window, { key: 'ArrowDown' });
    expect(screen.getByTestId('dock-note-row-note-1')).toHaveAttribute('data-scale', '1.06');

    fireEvent.keyDown(window, { key: 'Enter' });
    expect(DesktopApi.openStickyNote).toHaveBeenCalledWith('note-1');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(DesktopApi.closePill).toHaveBeenCalledTimes(1);
  });

  it('hides scrollbars on pinned and due list containers so hover magnification never shows a scrollbar', async () => {
    const dueTasks: DueTaskItemDto[] = [
      {
        noteId: 'note-1',
        noteTitle: 'Grocery List',
        blockId: 'blk-1',
        rowId: 'row-1',
        checked: false,
        columns: ['Task', 'Due'],
        cells: ['Buy oat milk', '2026-12-14'],
        dueDate: '2026-12-14',
      },
    ];
    vi.spyOn(ApiClient, 'getDueTasks').mockResolvedValue(dueTasks);

    render(<FloatingPillView />);

    const note1Row = await screen.findByTestId('dock-note-row-note-1');
    const pinnedList = note1Row.parentElement;
    expect(pinnedList?.className).toContain('[&::-webkit-scrollbar]:hidden');
    expect(pinnedList?.className).toContain('[scrollbar-width:none]');

    fireEvent.click(screen.getByRole('tab', { name: /due/i }));
    const taskBtn1 = await screen.findByRole('button', { name: /Buy oat milk/i });
    const dueList = taskBtn1.parentElement;
    expect(dueList?.className).toContain('[&::-webkit-scrollbar]:hidden');
    expect(dueList?.className).toContain('[scrollbar-width:none]');
  });

  it('tracks pill-preview SSE on floating-pill-trigger and positions it with triggerOffsetYPx', async () => {
    let sseCallback: ((event: DesktopEvent) => void) | null = null;
    vi.spyOn(DesktopApi, 'subscribeDesktopEvents').mockImplementation((cb) => {
      sseCallback = cb;
      return () => {};
    });
    vi.spyOn(DesktopApi, 'getPillConfig').mockResolvedValue({
      ...defaultConfig,
      triggerOffsetYPx: 42,
    });

    await act(async () => {
      render(<FloatingPillView />);
      await new Promise((r) => setTimeout(r, 0));
    });

    const expectedTop = Math.round(
      ((window.innerHeight || 900) - defaultConfig.triggerHeightPx) / 2 + 42,
    );
    const triggerStrip = screen.getByTestId('floating-pill-trigger');
    expect(triggerStrip).toHaveAttribute('data-preview', 'false');
    expect(triggerStrip.style.top).toBe(`${expectedTop}px`);

    act(() => {
      sseCallback?.({ type: 'pill-preview', active: true });
    });
    expect(triggerStrip).toHaveAttribute('data-preview', 'true');
    expect(triggerStrip.style.backgroundColor).not.toContain('56, 189, 248');
    expect(triggerStrip.style.boxShadow).not.toContain('56, 189, 248');

    act(() => {
      sseCallback?.({ type: 'pill-preview', active: false });
    });
    expect(triggerStrip).toHaveAttribute('data-preview', 'false');
  });
});
