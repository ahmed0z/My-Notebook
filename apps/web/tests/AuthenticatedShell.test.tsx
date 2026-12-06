import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Header } from '../src/components/Header';
import { SideMenu } from '../src/components/SideMenu';
import { THEME_STORAGE_KEY, ThemeProvider } from '../src/context/ThemeContext';

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
  document.documentElement.classList.remove('dark');
});

describe('Authenticated shell', () => {
  it('keeps sidebar navigation callbacks available', () => {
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

    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));

    expect(onNavigate).toHaveBeenCalledWith('archive');
    expect(onClose).toHaveBeenCalled();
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
});
