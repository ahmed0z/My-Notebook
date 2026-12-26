import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Header } from '../src/components/Header';
import { SideMenu } from '../src/components/SideMenu';
import { MobileTabBar } from '../src/components/MobileTabBar';
import { THEME_STORAGE_KEY, ThemeProvider } from '../src/context/ThemeContext';

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
  document.documentElement.classList.remove('dark');
  Object.defineProperty(window, 'innerWidth', {
    writable: true,
    configurable: true,
    value: 1024,
  });
});

describe('Authenticated shell', () => {
  it('keeps sidebar navigation callbacks available and closes drawer only on mobile', () => {
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 390,
    });
    const onNavigate = vi.fn();
    const onClose = vi.fn();

    render(
      <SideMenu
        isOpen
        onClose={onClose}
        onNavigate={onNavigate}
        currentPage="home"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /^archive/i }));

    expect(onNavigate).toHaveBeenCalledWith('archive');
    expect(onClose).toHaveBeenCalled();
  });

  it('keeps Settings and Sign out in the sidebar footer and omits duplicate Sign out in Header', () => {
    const onLogout = vi.fn();
    const onNavigate = vi.fn();

    render(
      <ThemeProvider>
        <SideMenu
          isOpen
          onClose={vi.fn()}
          onNavigate={onNavigate}
          onLogout={onLogout}
          currentPage="home"
        />
        <Header onSearch={vi.fn()} onLogout={onLogout} noteCount={4} />
      </ThemeProvider>
    );

    const footer = screen.getByTestId('side-menu-footer');
    expect(footer.querySelector('button[aria-label="Settings"]')).not.toBeNull();
    expect(footer.querySelector('button[aria-label="Sign out"]')).not.toBeNull();
    expect(screen.getAllByRole('button', { name: 'Sign out' })).toHaveLength(1);
    expect(screen.getByTestId('header-note-count')).toHaveTextContent('4');
  });

  it('reveals a space note action when it receives keyboard focus', () => {
    render(
      <SideMenu
        isOpen
        onClose={vi.fn()}
        onNavigate={vi.fn()}
        currentPage="home"
        spaces={[{ id: 'space-1', name: 'Projects', parentSpaceId: null, position: 0, createdAt: '' }]}
        onCreateNote={vi.fn()}
      />
    );

    const createNoteButton = screen.getByRole('button', { name: 'New note in Projects' });
    createNoteButton.focus();

    expect(createNoteButton).toHaveFocus();
    expect(createNoteButton).toHaveClass('focus-visible:opacity-100');
  });

  it('disables sidebar motion for reduced-motion preferences', () => {
    render(
      <SideMenu
        isOpen
        onClose={vi.fn()}
        onNavigate={vi.fn()}
        currentPage="home"
      />
    );

    expect(screen.getByTestId('side-menu')).toHaveClass('motion-reduce:transition-none');
  });

  it('keeps search accessible and reports entered queries', async () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();

    render(
      <ThemeProvider>
        <Header onSearch={onSearch} onLogout={vi.fn()} />
      </ThemeProvider>
    );

    const search = screen.getByRole('textbox', { name: 'Search notes' });
    fireEvent.change(search, { target: { value: 'project notes' } });
    await vi.advanceTimersByTimeAsync(300);

    expect(onSearch).toHaveBeenCalledWith('project notes');
  });

  it('keeps the theme control connected to persisted theme state', () => {
    render(
      <ThemeProvider>
        <Header onSearch={vi.fn()} onLogout={vi.fn()} />
      </ThemeProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }));

    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(document.documentElement).toHaveClass('dark');
  });

  it('renders MobileTabBar with Notes, New, and Archive actions', () => {
    const onNavigate = vi.fn();
    const onNewNote = vi.fn();

    render(
      <MobileTabBar
        currentPage="home"
        onNavigate={onNavigate}
        onNewNote={onNewNote}
      />
    );

    const notesBtn = screen.getByRole('button', { name: 'Notes' });
    const newBtn = screen.getByRole('button', { name: 'New' });
    const archiveBtn = screen.getByRole('button', { name: 'Archive' });

    expect(notesBtn).toHaveAttribute('aria-current', 'page');
    expect(archiveBtn).not.toHaveAttribute('aria-current', 'page');

    fireEvent.click(notesBtn);
    expect(onNavigate).toHaveBeenCalledWith('home');

    fireEvent.click(newBtn);
    expect(onNewNote).toHaveBeenCalledTimes(1);

    fireEvent.click(archiveBtn);
    expect(onNavigate).toHaveBeenCalledWith('archive');
  });
});
