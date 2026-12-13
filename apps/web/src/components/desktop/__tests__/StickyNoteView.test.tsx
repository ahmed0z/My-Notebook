import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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
    vi.spyOn(DesktopApi, 'setStickyAlwaysOnTop').mockResolvedValue({ alwaysOnTop: false });
    vi.spyOn(DesktopApi, 'closeStickyNote').mockResolvedValue(undefined);
  });

  it('renders note title, block editor body, and note options without SideMenu, Header, or MobileTabBar', async () => {
    renderWithProviders(<StickyNoteView noteId="sticky-note-1" />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Sticky Scratchpad')).toBeInTheDocument();
    });

    const textbox = await screen.findByRole('textbox', { name: /text block content/i });
    expect(textbox).toHaveAttribute('data-value', 'Remember to ship Task 3');
    expect(screen.getByRole('button', { name: /note options/i })).toBeInTheDocument();

    // Ensure main app chrome is absent
    expect(screen.queryByTestId('side-menu')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /mobile/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /all notes/i })).not.toBeInTheDocument();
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
});
