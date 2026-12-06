import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ColorPicker } from '../src/components/ColorPicker';
import { ThemeProvider, THEME_STORAGE_KEY, DARK_NOTE_COLORS } from '../src/context/ThemeContext';

describe('ColorPicker', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('renders pastel swatches (Lilac, Peach, Mint, Butter) and White in light mode and emits canonical hex on click', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    const onSelectColor = vi.fn();

    render(
      <ThemeProvider>
        <ColorPicker currentColor="#FFFFFF" onSelectColor={onSelectColor} />
      </ThemeProvider>
    );

    const lilacBtn = screen.getByRole('button', { name: 'Lilac' });
    const peachBtn = screen.getByRole('button', { name: 'Peach' });
    const mintBtn = screen.getByRole('button', { name: 'Mint' });
    const butterBtn = screen.getByRole('button', { name: 'Butter' });
    const whiteBtn = screen.getByRole('button', { name: 'White' });

    expect(lilacBtn).toHaveStyle({ backgroundColor: '#EFEAFF' });
    expect(peachBtn).toHaveStyle({ backgroundColor: '#FFEBE3' });
    expect(mintBtn).toHaveStyle({ backgroundColor: '#E2FAF1' });
    expect(butterBtn).toHaveStyle({ backgroundColor: '#FFF6D9' });
    expect(whiteBtn).toHaveStyle({ backgroundColor: '#FFFFFF' });

    fireEvent.click(lilacBtn);
    expect(onSelectColor).toHaveBeenCalledWith('#EFEAFF');
  });

  it('renders dark-mode swatch colors in dark mode while still emitting canonical hex', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    const onSelectColor = vi.fn();

    render(
      <ThemeProvider>
        <ColorPicker currentColor="#FFFFFF" onSelectColor={onSelectColor} />
      </ThemeProvider>
    );

    const whiteBtn = screen.getByRole('button', { name: 'White' });
    const lilacBtn = screen.getByRole('button', { name: 'Lilac' });

    expect(whiteBtn).toHaveStyle({ backgroundColor: DARK_NOTE_COLORS['#ffffff'] });
    expect(whiteBtn).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(lilacBtn);
    expect(onSelectColor).toHaveBeenCalledWith('#EFEAFF');
  });
});
