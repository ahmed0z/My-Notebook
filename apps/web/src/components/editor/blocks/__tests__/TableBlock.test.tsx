import '@testing-library/jest-dom';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { TableBlockContent } from '@notebook/shared';
import { ThemeProvider } from '../../../../context/ThemeContext';
import { FormattingProvider } from '../../formatting/formattingContext';
import { TableBlock } from '../TableBlock';

function renderWithTheme(ui: React.ReactElement) {
  return render(
    <ThemeProvider>
      <FormattingProvider>{ui}</FormattingProvider>
    </ThemeProvider>,
  );
}

function makeTableContent(overrides: Partial<TableBlockContent> = {}): TableBlockContent {
  return {
    columns: ['Name', 'Notes'],
    rows: [['Alpha', 'Beta']],
    hasHeaderRow: true,
    ...overrides,
  };
}

describe('TableBlock', () => {
  it('renders Table options button inside the first header th (ci === 0) at left-1 top-1 and opens menu cleanly', () => {
    const { container } = renderWithTheme(
      <TableBlock content={makeTableContent()} onChange={vi.fn()} />,
    );

    const headers = screen.getAllByRole('columnheader');
    expect(headers).toHaveLength(2);
    const firstHeader = headers[0];
    const lastHeader = headers[1];

    const optionsBtn = within(firstHeader).getByRole('button', { name: 'Options' });
    expect(optionsBtn).toHaveAttribute('title', 'Table options');
    expect(optionsBtn.parentElement?.className).toContain('left-1');
    expect(optionsBtn.parentElement?.className).toContain('top-1');
    expect(optionsBtn.parentElement?.className).not.toContain('right-1');
    expect(within(lastHeader).queryByRole('button', { name: 'Options' })).not.toBeInTheDocument();

    // Mock rects to verify anchor positions menu from left corner without -176 clipping offset
    const rootContainer = container.firstElementChild as HTMLElement;
    vi.spyOn(rootContainer, 'getBoundingClientRect').mockReturnValue({
      top: 100,
      left: 50,
      right: 550,
      bottom: 300,
      width: 500,
      height: 200,
      x: 50,
      y: 100,
      toJSON: () => ({}),
    });
    vi.spyOn(optionsBtn, 'getBoundingClientRect').mockReturnValue({
      top: 110,
      left: 70,
      right: 90,
      bottom: 130,
      width: 20,
      height: 20,
      x: 70,
      y: 110,
      toJSON: () => ({}),
    });

    fireEvent.click(optionsBtn);
    const menu = screen.getByRole('menu', { name: 'Table options' });
    const menuWrapper = menu.parentElement as HTMLElement;
    expect(menuWrapper.style.left).toBe('20px');
  });
});
