import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi } from 'vitest';
import { BlockActionsMenu } from '../src/components/editor/BlockActionsMenu';

describe('BlockActionsMenu', () => {
  it('renders with animate-menu-enter class and positions cleanly from anchorEl without flashing at (8, 8)', () => {
    const anchor = document.createElement('button');
    vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue({
      top: 140,
      left: 100,
      right: 124,
      bottom: 164,
      width: 24,
      height: 24,
      x: 100,
      y: 140,
      toJSON: () => {},
    });
    document.body.appendChild(anchor);

    try {
      render(
        <BlockActionsMenu
          anchorEl={anchor}
          onTurnInto={vi.fn()}
          onDuplicate={vi.fn()}
          onCopyContent={vi.fn()}
          onDelete={vi.fn()}
          onClose={vi.fn()}
        />
      );

      const menu = screen.getByTestId('block-options-menu');
      expect(menu).toHaveClass('animate-menu-enter');
      expect(menu).not.toHaveClass('animate-in');
      expect(menu).toHaveStyle({ top: '140px', left: '128px', visibility: 'visible' });
    } finally {
      anchor.remove();
    }
  });

  it('closes when pressing Escape', () => {
    const onClose = vi.fn();
    render(
      <BlockActionsMenu
        onTurnInto={vi.fn()}
        onDuplicate={vi.fn()}
        onCopyContent={vi.fn()}
        onDelete={vi.fn()}
        onClose={onClose}
      />
    );

    const menu = screen.getByTestId('block-options-menu');
    expect(menu).toHaveClass('animate-menu-enter');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
