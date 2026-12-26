import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { resolveNotePalette } from '@notebook/shared';
import { ColorPicker } from '../src/components/ColorPicker';
import { ThemeProvider, THEME_STORAGE_KEY, DARK_NOTE_COLORS } from '../src/context/ThemeContext';

describe('ColorPicker', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('renders Anchor light-mode swatch colors without .glass blur and emits canonical hex on click', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    const onSelectColor = vi.fn();

    const { container } = render(
      <ThemeProvider>
        <ColorPicker currentColor="#ffffff" onSelectColor={onSelectColor} />
      </ThemeProvider>
    );

    const picker = container.firstElementChild as HTMLElement;
    expect(picker).not.toHaveClass('glass');
    expect(picker.className).toContain('bg-[var(--surface)]');
    expect(picker.className).toContain('border-[var(--border)]');
    expect(picker.className).toContain('shadow-[var(--shadow-menu)]');

    const coralPalette = resolveNotePalette('#faafa8', false);
    const coralBtn = screen.getByRole('button', { name: 'Coral' });
    expect(coralBtn).toHaveStyle({
      backgroundColor: coralPalette.bg,
      border: `1px solid ${coralPalette.border}`,
    });

    const charcoalPalette = resolveNotePalette('#2c2c2e', false);
    const charcoalBtn = screen.getByRole('button', { name: 'Charcoal' });
    expect(charcoalBtn).toHaveStyle({
      backgroundColor: charcoalPalette.bg,
      border: `1px solid ${charcoalPalette.border}`,
    });

    const defaultBtn = screen.getByRole('button', { name: 'Default' });
    expect(defaultBtn).toHaveAttribute('aria-pressed', 'true');
    expect(defaultBtn.className).toContain('ring-[var(--accent)]');

    fireEvent.click(coralBtn);
    expect(onSelectColor).toHaveBeenCalledWith('#faafa8');
  });

  it('renders dark-mode swatch colors matching DARK_NOTE_COLORS in dark mode while still emitting canonical hex', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    const onSelectColor = vi.fn();

    render(
      <ThemeProvider>
        <ColorPicker currentColor="#ffffff" onSelectColor={onSelectColor} />
      </ThemeProvider>
    );

    const defaultBtn = screen.getByRole('button', { name: 'Default' });
    const coralBtn = screen.getByRole('button', { name: 'Coral' });
    const coralDarkPalette = resolveNotePalette('#faafa8', true);

    expect(defaultBtn).toHaveStyle({ backgroundColor: DARK_NOTE_COLORS['#ffffff'] });
    expect(coralBtn).toHaveStyle({
      backgroundColor: DARK_NOTE_COLORS['#faafa8'],
      border: `1px solid ${coralDarkPalette.border}`,
    });
    expect(defaultBtn).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(coralBtn);
    expect(onSelectColor).toHaveBeenCalledWith('#faafa8');
  });
});
