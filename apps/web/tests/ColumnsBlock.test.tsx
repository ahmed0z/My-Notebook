import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ColumnsBlock } from '../src/components/editor/blocks/ColumnsBlock';
import { ColumnsBlockContent } from '@notebook/shared';

vi.mock('../src/api/client', () => ({
  ApiClient: {
    uploadImage: vi.fn(),
  },
}));

describe('ColumnsBlock (Web)', () => {
  const mockOnChange = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('renders left and right columns sized by leftRatio and a center resize barrier with role="separator"', () => {
    const content: ColumnsBlockContent = {
      leftRatio: 0.4,
      left: [{ id: 'l1', type: 'text', content: { text: 'Left column text', level: 'paragraph' } }],
      right: [{ id: 'r1', type: 'text', content: { text: 'Right column text', level: 'paragraph' } }],
    };

    render(<ColumnsBlock content={content} onChange={mockOnChange} noteId="note-1" />);

    expect(screen.getByDisplayValue('Left column text')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Right column text')).toBeInTheDocument();

    const leftCol = screen.getByTestId('columns-left-pane');
    const rightCol = screen.getByTestId('columns-right-pane');
    const separator = screen.getByRole('separator');

    expect(leftCol).toHaveStyle({ width: '40%' });
    expect(rightCol).toHaveStyle({ width: '60%' });
    expect(separator).toBeInTheDocument();
  });

  it('defaults leftRatio to 0.5 when missing or invalid and clamps out-of-range ratios to [0.2, 0.8]', () => {
    const content = {
      leftRatio: undefined as any,
      left: [{ id: 'l1', type: 'text', content: { text: 'L', level: 'paragraph' } }],
      right: [{ id: 'r1', type: 'text', content: { text: 'R', level: 'paragraph' } }],
    } as ColumnsBlockContent;

    const { rerender } = render(<ColumnsBlock content={content} onChange={mockOnChange} noteId="note-1" />);
    expect(screen.getByTestId('columns-left-pane')).toHaveStyle({ width: '50%' });
    expect(screen.getByTestId('columns-right-pane')).toHaveStyle({ width: '50%' });

    rerender(
      <ColumnsBlock
        content={{ ...content, leftRatio: 0.05 }}
        onChange={mockOnChange}
        noteId="note-1"
      />
    );
    expect(screen.getByTestId('columns-left-pane')).toHaveStyle({ width: '20%' });
    expect(screen.getByTestId('columns-right-pane')).toHaveStyle({ width: '80%' });
  });

  it('dragging the resize barrier updates leftRatio clamped within [0.2, 0.8] and calls onChange', () => {
    const content: ColumnsBlockContent = {
      leftRatio: 0.5,
      left: [{ id: 'l1', type: 'text', content: { text: 'Left', level: 'paragraph' } }],
      right: [{ id: 'r1', type: 'text', content: { text: 'Right', level: 'paragraph' } }],
    };

    render(<ColumnsBlock content={content} onChange={mockOnChange} noteId="note-1" />);

    const container = screen.getByTestId('columns-block-container');
    vi.spyOn(container, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      right: 1000,
      width: 1000,
      top: 0,
      bottom: 100,
      height: 100,
      x: 0,
      y: 0,
      toJSON: () => {},
    });

    const separator = screen.getByRole('separator');

    // Drag to 35% (350px)
    fireEvent.mouseDown(separator, { clientX: 500 });
    fireEvent.mouseMove(window, { clientX: 350 });
    fireEvent.mouseUp(window, { clientX: 350 });

    expect(mockOnChange).toHaveBeenLastCalledWith({
      ...content,
      leftRatio: 0.35,
    });

    // Drag below minimum -> clamped to 0.2
    fireEvent.mouseDown(separator, { clientX: 350 });
    fireEvent.mouseMove(window, { clientX: 50 });
    fireEvent.mouseUp(window, { clientX: 50 });

    expect(mockOnChange).toHaveBeenLastCalledWith({
      ...content,
      leftRatio: 0.2,
    });

    // Drag above maximum -> clamped to 0.8
    fireEvent.mouseDown(separator, { clientX: 200 });
    fireEvent.mouseMove(window, { clientX: 950 });
    fireEvent.mouseUp(window, { clientX: 950 });

    expect(mockOnChange).toHaveBeenLastCalledWith({
      ...content,
      leftRatio: 0.8,
    });
  });

  it('calls onUnwrap with remaining blocks when one column becomes empty', () => {
    const mockOnUnwrap = vi.fn();
    const content: ColumnsBlockContent = {
      leftRatio: 0.5,
      left: [{ id: 'l1', type: 'image', content: { url: 'https://example.com/a.png', caption: '' } }],
      right: [{ id: 'r1', type: 'text', content: { text: 'Remaining right', level: 'paragraph' } }],
    };

    render(
      <ColumnsBlock
        content={content}
        onChange={mockOnChange}
        onUnwrap={mockOnUnwrap}
        noteId="note-1"
      />
    );

    const leftPane = screen.getByTestId('columns-left-pane');
    const deleteButtons = leftPane.querySelectorAll('button[aria-label="Delete image block"]');
    expect(deleteButtons.length).toBeGreaterThan(0);
    fireEvent.click(deleteButtons[0]);

    expect(mockOnUnwrap).toHaveBeenCalledWith(content.right);
  });
});
