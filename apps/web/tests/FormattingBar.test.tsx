import React, { useEffect } from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  BG_COLOR_OPTIONS,
  TEXT_COLOR_OPTIONS,
  resolveBgColorHex,
  resolveTextColorHex,
  StyleRun,
} from '@notebook/shared';
import { FormattingBar } from '../src/components/editor/FormattingBar';
import { EditorToolbar } from '../src/components/editor/EditorToolbar';
import {
  FormattingActiveState,
  FormattingProvider,
  FormattingTargetActions,
  getEditableSelectionOffsets,
  readPlainEditableText,
  renderEditableRuns,
  setEditableSelectionOffsets,
  useFormatting,
  useOptionalFormatting,
} from '../src/components/editor/formatting/formattingContext';
import { ThemeProvider, THEME_STORAGE_KEY } from '../src/context/ThemeContext';

const emptyState: FormattingActiveState = {
  hasTarget: true,
  style: {},
  mixed: {},
};

function renderBar(
  overrides: Partial<React.ComponentProps<typeof FormattingBar>> = {},
  { theme }: { theme?: 'light' | 'dark' } = {},
) {
  const props: React.ComponentProps<typeof FormattingBar> = {
    isOpen: true,
    activeState: emptyState,
    onApplyStyle: vi.fn(),
    onApplyBgColor: vi.fn(),
    onClearFormatting: vi.fn(),
    ...overrides,
  };

  if (theme) {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
    return {
      ...render(
        <ThemeProvider>
          <FormattingBar {...props} />
        </ThemeProvider>,
      ),
      props,
    };
  }

  return {
    ...render(<FormattingBar {...props} />),
    props,
  };
}

describe('FormattingBar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    window.getSelection()?.removeAllRanges();
  });

  it('renders null when collapsed (isOpen=false) and renders toolbar when open (isOpen=true)', () => {
    const { container, rerender } = render(
      <FormattingBar
        isOpen={false}
        activeState={emptyState}
        onApplyStyle={vi.fn()}
        onApplyBgColor={vi.fn()}
        onClearFormatting={vi.fn()}
      />,
    );

    expect(container.firstChild).toBeNull();
    expect(screen.queryByTestId('formatting-bar')).not.toBeInTheDocument();

    rerender(
      <FormattingBar
        isOpen={true}
        activeState={emptyState}
        onApplyStyle={vi.fn()}
        onApplyBgColor={vi.fn()}
        onClearFormatting={vi.fn()}
      />,
    );

    expect(screen.getByTestId('formatting-bar')).toBeInTheDocument();
  });

  it('toggles Bold, Italic, and Underline with accurate aria-pressed and mixed states', () => {
    const onApplyStyle = vi.fn();
    const { rerender } = render(
      <FormattingBar
        isOpen={true}
        activeState={{ hasTarget: true, style: {}, mixed: {} }}
        onApplyStyle={onApplyStyle}
        onApplyBgColor={vi.fn()}
        onClearFormatting={vi.fn()}
      />,
    );

    const boldBtn = screen.getByLabelText('Bold');
    const italicBtn = screen.getByLabelText('Italic');
    const underlineBtn = screen.getByLabelText('Underline');

    expect(boldBtn).toHaveAttribute('aria-pressed', 'false');
    expect(italicBtn).toHaveAttribute('aria-pressed', 'false');
    expect(underlineBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(boldBtn);
    expect(onApplyStyle).toHaveBeenCalledWith({ bold: true });
    fireEvent.click(italicBtn);
    expect(onApplyStyle).toHaveBeenCalledWith({ italic: true });
    fireEvent.click(underlineBtn);
    expect(onApplyStyle).toHaveBeenCalledWith({ underline: true });

    onApplyStyle.mockClear();
    rerender(
      <FormattingBar
        isOpen={true}
        activeState={{
          hasTarget: true,
          style: { bold: true, italic: true, underline: true },
          mixed: {},
        }}
        onApplyStyle={onApplyStyle}
        onApplyBgColor={vi.fn()}
        onClearFormatting={vi.fn()}
      />,
    );

    expect(boldBtn).toHaveAttribute('aria-pressed', 'true');
    expect(italicBtn).toHaveAttribute('aria-pressed', 'true');
    expect(underlineBtn).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(boldBtn);
    expect(onApplyStyle).toHaveBeenCalledWith({ bold: false });
    fireEvent.click(italicBtn);
    expect(onApplyStyle).toHaveBeenCalledWith({ italic: false });
    fireEvent.click(underlineBtn);
    expect(onApplyStyle).toHaveBeenCalledWith({ underline: false });

    onApplyStyle.mockClear();
    rerender(
      <FormattingBar
        isOpen={true}
        activeState={{
          hasTarget: true,
          style: {},
          mixed: { bold: true, italic: true, underline: true },
        }}
        onApplyStyle={onApplyStyle}
        onApplyBgColor={vi.fn()}
        onClearFormatting={vi.fn()}
      />,
    );

    expect(boldBtn).toHaveAttribute('aria-pressed', 'mixed');
    expect(italicBtn).toHaveAttribute('aria-pressed', 'mixed');
    expect(underlineBtn).toHaveAttribute('aria-pressed', 'mixed');

    fireEvent.click(boldBtn);
    expect(onApplyStyle).toHaveBeenCalledWith({ bold: true });
  });

  it('renders S, M, L text size controls with aria-pressed and mixed handling', () => {
    const onApplyStyle = vi.fn();
    const { rerender } = render(
      <FormattingBar
        isOpen={true}
        activeState={{ hasTarget: true, style: {}, mixed: {} }}
        onApplyStyle={onApplyStyle}
        onApplyBgColor={vi.fn()}
        onClearFormatting={vi.fn()}
      />,
    );

    const smBtn = screen.getByLabelText('Small text');
    const mdBtn = screen.getByLabelText('Normal text');
    const lgBtn = screen.getByLabelText('Large text');

    expect(smBtn).toHaveAttribute('aria-pressed', 'false');
    expect(mdBtn).toHaveAttribute('aria-pressed', 'true');
    expect(lgBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(smBtn);
    expect(onApplyStyle).toHaveBeenCalledWith({ size: 'sm' });
    fireEvent.click(mdBtn);
    expect(onApplyStyle).toHaveBeenCalledWith({ size: 'md' });
    fireEvent.click(lgBtn);
    expect(onApplyStyle).toHaveBeenCalledWith({ size: 'lg' });

    rerender(
      <FormattingBar
        isOpen={true}
        activeState={{ hasTarget: true, style: { size: 'lg' }, mixed: {} }}
        onApplyStyle={onApplyStyle}
        onApplyBgColor={vi.fn()}
        onClearFormatting={vi.fn()}
      />,
    );
    expect(lgBtn).toHaveAttribute('aria-pressed', 'true');
    expect(mdBtn).toHaveAttribute('aria-pressed', 'false');

    rerender(
      <FormattingBar
        isOpen={true}
        activeState={{ hasTarget: true, style: {}, mixed: { size: true } }}
        onApplyStyle={onApplyStyle}
        onApplyBgColor={vi.fn()}
        onClearFormatting={vi.fn()}
      />,
    );
    expect(smBtn).toHaveAttribute('aria-pressed', 'false');
    expect(mdBtn).toHaveAttribute('aria-pressed', 'false');
    expect(lgBtn).toHaveAttribute('aria-pressed', 'false');
  });

  it('opens 7 text color swatches, reflects active color, and calls onApplyStyle', () => {
    const { props } = renderBar({
      activeState: { hasTarget: true, style: { color: 'red' }, mixed: {} },
    });

    const trigger = screen.getByLabelText('Text color');
    fireEvent.click(trigger);

    for (const opt of TEXT_COLOR_OPTIONS) {
      const swatch = screen.getByLabelText(`Text color: ${opt.label}`);
      expect(swatch).toBeInTheDocument();
      expect(swatch).toHaveAttribute('aria-pressed', opt.token === 'red' ? 'true' : 'false');
    }

    fireEvent.click(screen.getByLabelText('Text color: Blue'));
    expect(props.onApplyStyle).toHaveBeenCalledWith({ color: 'blue' });
    expect(screen.queryByLabelText('Text color: Default')).not.toBeInTheDocument();
  });

  it('opens 7 background color swatches, reflects inline or cellBg state, and calls onApplyBgColor', () => {
    const { props, rerender } = renderBar({
      activeState: { hasTarget: true, style: { bg: 'yellow' }, mixed: {} },
    });

    fireEvent.click(screen.getByLabelText('Background color'));

    for (const opt of BG_COLOR_OPTIONS) {
      const swatch = screen.getByLabelText(`Background color: ${opt.label}`);
      expect(swatch).toBeInTheDocument();
      expect(swatch).toHaveAttribute('aria-pressed', opt.token === 'yellow' ? 'true' : 'false');
    }

    fireEvent.click(screen.getByLabelText('Background color: Green'));
    expect(props.onApplyBgColor).toHaveBeenCalledWith('green');
    expect(screen.queryByLabelText('Background color: None')).not.toBeInTheDocument();

    rerender(
      <FormattingBar
        isOpen={true}
        activeState={{
          hasTarget: true,
          isCellSelected: true,
          cellBg: 'purple',
          style: {},
          mixed: {},
        }}
        onApplyStyle={props.onApplyStyle}
        onApplyBgColor={props.onApplyBgColor}
        onClearFormatting={props.onClearFormatting}
      />,
    );

    fireEvent.click(screen.getByLabelText('Background color'));
    expect(screen.getByLabelText('Background color: Purple')).toHaveAttribute('aria-pressed', 'true');
  });

  it('calls onClearFormatting when Clear formatting is clicked', () => {
    const { props } = renderBar();
    fireEvent.click(screen.getByLabelText('Clear formatting'));
    expect(props.onClearFormatting).toHaveBeenCalledTimes(1);
  });

  it('calls preventDefault on mouseDown for every formatting button and swatch', () => {
    renderBar();

    const alwaysVisibleLabels = [
      'Bold',
      'Italic',
      'Underline',
      'Small text',
      'Normal text',
      'Large text',
      'Text color',
      'Background color',
      'Clear formatting',
    ];

    for (const label of alwaysVisibleLabels) {
      const btn = screen.getByLabelText(label);
      const notCancelled = fireEvent.mouseDown(btn);
      expect(notCancelled).toBe(false);
    }

    fireEvent.click(screen.getByLabelText('Text color'));
    for (const opt of TEXT_COLOR_OPTIONS) {
      const notCancelled = fireEvent.mouseDown(screen.getByLabelText(`Text color: ${opt.label}`));
      expect(notCancelled).toBe(false);
    }

    fireEvent.click(screen.getByLabelText('Background color'));
    for (const opt of BG_COLOR_OPTIONS) {
      const notCancelled = fireEvent.mouseDown(
        screen.getByLabelText(`Background color: ${opt.label}`),
      );
      expect(notCancelled).toBe(false);
    }
  });

  it('calls preventDefault on mouseDown on root formatting-bar container, dividers, and both color popover containers', () => {
    renderBar();

    const bar = screen.getByTestId('formatting-bar');
    expect(fireEvent.mouseDown(bar)).toBe(false);

    const divider = bar.querySelector('div[aria-hidden="true"]');
    expect(divider).not.toBeNull();
    expect(fireEvent.mouseDown(divider!)).toBe(false);

    fireEvent.click(screen.getByLabelText('Text color'));
    const textPopover = screen.getByRole('group', { name: 'Text color options' });
    expect(fireEvent.mouseDown(textPopover)).toBe(false);

    fireEvent.click(screen.getByLabelText('Background color'));
    const bgPopover = screen.getByRole('group', { name: 'Background color options' });
    expect(fireEvent.mouseDown(bgPopover)).toBe(false);
  });

  it('renders theme-aware color swatch previews in light and dark modes', () => {
    const { unmount } = renderBar({}, { theme: 'light' });
    fireEvent.click(screen.getByLabelText('Text color'));
    const lightRed = screen.getByLabelText('Text color: Red');
    expect(lightRed.innerHTML).toContain('rgb(220, 38, 38)');
    unmount();

    renderBar({}, { theme: 'dark' });
    fireEvent.click(screen.getByLabelText('Text color'));
    const darkRed = screen.getByLabelText('Text color: Red');
    expect(darkRed.innerHTML).toContain('rgb(248, 113, 113)');
  });

  it('closes open color popovers on Escape without propagating', () => {
    const parentKeyDown = vi.fn();
    const docBubbleKeyDown = vi.fn();
    document.addEventListener('keydown', docBubbleKeyDown);

    try {
      render(
        <div onKeyDown={parentKeyDown}>
          <FormattingBar
            isOpen={true}
            activeState={emptyState}
            onApplyStyle={vi.fn()}
            onApplyBgColor={vi.fn()}
            onClearFormatting={vi.fn()}
          />
        </div>,
      );

      const trigger = screen.getByLabelText('Text color');
      fireEvent.click(trigger);
      expect(screen.getByLabelText('Text color: Default')).toBeInTheDocument();

      const notCancelled = fireEvent.keyDown(trigger, { key: 'Escape' });
      expect(notCancelled).toBe(false);
      expect(parentKeyDown).not.toHaveBeenCalled();
      expect(docBubbleKeyDown).not.toHaveBeenCalled();
      expect(screen.queryByLabelText('Text color: Default')).not.toBeInTheDocument();
    } finally {
      document.removeEventListener('keydown', docBubbleKeyDown);
    }
  });

  it('renders Undo and Redo controls inside formatting-bar, honors disabled states, prevents focus steal, and invokes callbacks', () => {
    const onUndo = vi.fn();
    const onRedo = vi.fn();
    const { rerender } = render(
      <FormattingBar
        isOpen={true}
        activeState={emptyState}
        onApplyStyle={vi.fn()}
        onApplyBgColor={vi.fn()}
        onClearFormatting={vi.fn()}
        canUndo={false}
        canRedo={false}
        onUndo={onUndo}
        onRedo={onRedo}
      />,
    );

    const bar = screen.getByTestId('formatting-bar');
    const undoBtn = screen.getByTestId('formatting-undo-btn');
    const redoBtn = screen.getByTestId('formatting-redo-btn');

    expect(bar).toContainElement(undoBtn);
    expect(bar).toContainElement(redoBtn);
    expect(undoBtn).toHaveAttribute('aria-label', 'Undo');
    expect(redoBtn).toHaveAttribute('aria-label', 'Redo');
    expect(undoBtn).toBeDisabled();
    expect(redoBtn).toBeDisabled();

    expect(fireEvent.mouseDown(undoBtn)).toBe(false);
    expect(fireEvent.mouseDown(redoBtn)).toBe(false);
    fireEvent.click(undoBtn);
    fireEvent.click(redoBtn);
    expect(onUndo).not.toHaveBeenCalled();
    expect(onRedo).not.toHaveBeenCalled();

    rerender(
      <FormattingBar
        isOpen={true}
        activeState={emptyState}
        onApplyStyle={vi.fn()}
        onApplyBgColor={vi.fn()}
        onClearFormatting={vi.fn()}
        canUndo={true}
        canRedo={true}
        onUndo={onUndo}
        onRedo={onRedo}
      />,
    );

    expect(undoBtn).toBeEnabled();
    expect(redoBtn).toBeEnabled();
    expect(fireEvent.mouseDown(undoBtn)).toBe(false);
    expect(fireEvent.mouseDown(redoBtn)).toBe(false);

    fireEvent.click(undoBtn);
    fireEvent.click(redoBtn);
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(onRedo).toHaveBeenCalledTimes(1);
  });
});

describe('EditorToolbar', () => {
  it('renders retry-sync-btn when syncError is true and preserves fixed-width status layout otherwise', () => {
    const onRetrySync = vi.fn();
    const { rerender } = render(
      <EditorToolbar
        onAddBlock={vi.fn()}
        isSaving={false}
        lastSaved={null}
        syncError={false}
        onRetrySync={onRetrySync}
      />,
    );

    const indicator = screen.getByTestId('save-status-indicator');
    expect(indicator).toHaveClass('w-[72px]', 'shrink-0', 'whitespace-nowrap');
    expect(indicator).toHaveTextContent('Ready');
    expect(screen.queryByTestId('retry-sync-btn')).not.toBeInTheDocument();

    rerender(
      <EditorToolbar
        onAddBlock={vi.fn()}
        isSaving={false}
        lastSaved={new Date('2026-01-01T00:00:00Z')}
        syncError={false}
        onRetrySync={onRetrySync}
      />,
    );
    expect(indicator).toHaveTextContent('Saved');
    expect(screen.queryByTestId('retry-sync-btn')).not.toBeInTheDocument();

    rerender(
      <EditorToolbar
        onAddBlock={vi.fn()}
        isSaving={true}
        lastSaved={null}
        syncError={true}
        onRetrySync={onRetrySync}
      />,
    );
    expect(indicator).toHaveTextContent('Saving...');
    expect(screen.queryByTestId('retry-sync-btn')).not.toBeInTheDocument();

    rerender(
      <EditorToolbar
        onAddBlock={vi.fn()}
        isSaving={false}
        lastSaved={null}
        syncError={true}
        onRetrySync={onRetrySync}
      />,
    );
    const retryBtn = screen.getByTestId('retry-sync-btn');
    expect(indicator).toContainElement(retryBtn);
    expect(indicator).toHaveClass('w-[72px]', 'shrink-0', 'whitespace-nowrap');
    expect(retryBtn).toHaveAttribute('aria-label', 'Sync failed, retry');
    fireEvent.click(retryBtn);
    expect(onRetrySync).toHaveBeenCalledTimes(1);
  });
});

describe('FormattingContext', () => {
  it('provides a safe no-op fallback from useFormatting and null from useOptionalFormatting when unmounted outside provider', () => {
    let optionalVal: ReturnType<typeof useOptionalFormatting> = null;
    let formattingVal: ReturnType<typeof useFormatting> | null = null;

    const Probe: React.FC = () => {
      optionalVal = useOptionalFormatting();
      formattingVal = useFormatting();
      return null;
    };

    render(<Probe />);
    expect(optionalVal).toBeNull();
    expect(formattingVal).not.toBeNull();
    expect(formattingVal!.activeState.hasTarget).toBe(false);
    expect(() => {
      formattingVal!.applyStyle({ bold: true });
      formattingVal!.applyBgColor('yellow');
      formattingVal!.clearFormatting();
      const unsub = formattingVal!.registerTarget({
        id: 't1',
        getActiveState: () => emptyState,
        applyStyle: vi.fn(),
        clearFormatting: vi.fn(),
      });
      unsub();
    }).not.toThrow();
  });

  it('registers targets, tracks active state, and delegates applyBgColor with fallback to applyStyle({ bg })', () => {
    const applyStyle = vi.fn();
    const clearFormatting = vi.fn();
    let currentState: FormattingActiveState = {
      hasTarget: true,
      style: { bold: true },
      mixed: {},
    };

    const Target: React.FC = () => {
      const { registerTarget, setActiveTarget } = useFormatting();
      useEffect(() => {
        const target: FormattingTargetActions = {
          id: 'block-1',
          getActiveState: () => currentState,
          applyStyle,
          clearFormatting,
        };
        const unregister = registerTarget(target);
        setActiveTarget('block-1');
        return unregister;
      }, [registerTarget, setActiveTarget]);
      return null;
    };

    const ToolbarHost: React.FC = () => {
      const ctx = useFormatting();
      return (
        <FormattingBar
          isOpen={true}
          activeState={ctx.activeState}
          onApplyStyle={ctx.applyStyle}
          onApplyBgColor={ctx.applyBgColor}
          onClearFormatting={ctx.clearFormatting}
        />
      );
    };

    let notifyFn: (() => void) | null = null;
    const Notifier: React.FC = () => {
      const ctx = useFormatting();
      notifyFn = () => ctx.notifySelectionChange('block-1');
      return null;
    };

    render(
      <FormattingProvider>
        <Target />
        <ToolbarHost />
        <Notifier />
      </FormattingProvider>,
    );

    expect(screen.getByLabelText('Bold')).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByLabelText('Background color'));
    fireEvent.click(screen.getByLabelText('Background color: Yellow'));
    expect(applyStyle).toHaveBeenCalledWith({ bg: 'yellow' });

    fireEvent.click(screen.getByLabelText('Clear formatting'));
    expect(clearFormatting).toHaveBeenCalledTimes(1);

    currentState = { hasTarget: true, style: { italic: true }, mixed: {} };
    act(() => {
      notifyFn?.();
    });
    expect(screen.getByLabelText('Italic')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Bold')).toHaveAttribute('aria-pressed', 'false');
  });

  it('uses custom applyBgColor handler when provided by a target such as TableBlock', () => {
    const applyStyle = vi.fn();
    const applyBgColor = vi.fn();

    const CustomTarget: React.FC = () => {
      const { registerTarget, setActiveTarget } = useFormatting();
      useEffect(() => {
        const unregister = registerTarget({
          id: 'table-1',
          getActiveState: () => ({
            hasTarget: true,
            isCellSelected: true,
            cellBg: 'blue',
            style: {},
            mixed: {},
          }),
          applyStyle,
          applyBgColor,
          clearFormatting: vi.fn(),
        });
        setActiveTarget('table-1');
        return unregister;
      }, [registerTarget, setActiveTarget]);
      return null;
    };

    const Host: React.FC = () => {
      const ctx = useFormatting();
      return (
        <FormattingBar
          isOpen={true}
          activeState={ctx.activeState}
          onApplyStyle={ctx.applyStyle}
          onApplyBgColor={ctx.applyBgColor}
          onClearFormatting={ctx.clearFormatting}
        />
      );
    };

    render(
      <FormattingProvider>
        <CustomTarget />
        <Host />
      </FormattingProvider>,
    );

    fireEvent.click(screen.getByLabelText('Background color'));
    fireEvent.click(screen.getByLabelText('Background color: Red'));
    expect(applyBgColor).toHaveBeenCalledWith('red');
    expect(applyStyle).not.toHaveBeenCalled();
  });
});

describe('Editable DOM helpers', () => {
  beforeEach(() => {
    window.getSelection()?.removeAllRanges();
  });

  it('renderEditableRuns handles empty string and applies inline styles in light and dark modes', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);

    const runs: StyleRun[] = [
      { start: 0, end: 5, bold: true, italic: true, underline: true, size: 'lg', color: 'red', bg: 'yellow' },
      { start: 6, end: 11, size: 'sm', color: 'blue' },
    ];

    renderEditableRuns(el, 'Hello world', runs, false, 14);
    expect(el.children).toHaveLength(3);
    const first = el.children[0] as HTMLElement;
    const middle = el.children[1] as HTMLElement;
    const last = el.children[2] as HTMLElement;

    expect(first.textContent).toBe('Hello');
    expect(first.style.fontWeight).toBe('700');
    expect(first.style.fontStyle).toBe('italic');
    expect(first.style.textDecoration).toContain('underline');
    expect(first.style.fontSize).toBe('18px');
    expect(first.style.color).toBe('rgb(220, 38, 38)');
    expect(first.style.backgroundColor).toBe('rgb(254, 243, 199)');

    expect(middle.textContent).toBe(' ');
    expect(middle.style.fontWeight).toBe('');

    expect(last.textContent).toBe('world');
    expect(last.style.fontSize).toBe('12px');
    expect(last.style.color).toBe('rgb(37, 99, 235)');

    // Dark mode without baseFontPx uses relative em sizes and dark palette hexes
    renderEditableRuns(el, 'Hello world', runs, true);
    const darkFirst = el.children[0] as HTMLElement;
    expect(darkFirst.style.fontSize).toBe('1.25em');
    expect(darkFirst.style.color).toBe('rgb(248, 113, 113)');
    expect(darkFirst.style.backgroundColor).toBe('rgb(113, 63, 18)');
    expect((el.children[2] as HTMLElement).style.fontSize).toBe('0.85em');

    // Empty string clears DOM cleanly
    renderEditableRuns(el, '', runs, false);
    expect(el.childNodes).toHaveLength(0);
    expect(readPlainEditableText(el)).toBe('');

    el.remove();
  });

  it('setEditableSelectionOffsets and getEditableSelectionOffsets round-trip across multiple spans and clamp bounds', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);

    renderEditableRuns(
      el,
      'Hello world',
      [
        { start: 0, end: 5, bold: true },
        { start: 6, end: 11, italic: true },
      ],
      false,
    );

    expect(getEditableSelectionOffsets(el)).toBeNull();

    setEditableSelectionOffsets(el, 2, 9);
    expect(getEditableSelectionOffsets(el)).toEqual({ start: 2, end: 9 });

    setEditableSelectionOffsets(el, 5, 5);
    expect(getEditableSelectionOffsets(el)).toEqual({ start: 5, end: 5 });

    setEditableSelectionOffsets(el, -10, 999);
    expect(getEditableSelectionOffsets(el)).toEqual({ start: 0, end: 11 });

    // Selection outside root returns null
    const other = document.createElement('div');
    other.textContent = 'Outside';
    document.body.appendChild(other);
    setEditableSelectionOffsets(other, 1, 3);
    expect(getEditableSelectionOffsets(el)).toBeNull();

    // Empty element round-trips (0, 0)
    renderEditableRuns(el, '', [], false);
    setEditableSelectionOffsets(el, 0, 0);
    expect(getEditableSelectionOffsets(el)).toEqual({ start: 0, end: 0 });

    el.remove();
    other.remove();
  });

  it('readPlainEditableText normalizes CRLF and handles trailing sentinel br and block lines cleanly', () => {
    const el = document.createElement('div');
    el.innerHTML = '<span>Hello\r\nworld</span>';
    expect(readPlainEditableText(el)).toBe('Hello\nworld');

    const emptyWithBr = document.createElement('div');
    emptyWithBr.innerHTML = '<br>';
    expect(readPlainEditableText(emptyWithBr)).toBe('');

    const blockLines = document.createElement('div');
    blockLines.innerHTML = '<div>ab</div><div>cd</div>';
    document.body.appendChild(blockLines);
    expect(readPlainEditableText(blockLines)).toBe('ab\ncd');
    setEditableSelectionOffsets(blockLines, 3, 5);
    expect(getEditableSelectionOffsets(blockLines)).toEqual({ start: 3, end: 5 });
    blockLines.remove();

    const emptyMiddleLine = document.createElement('div');
    emptyMiddleLine.innerHTML = '<div>ab</div><div><br></div><div>cd</div>';
    document.body.appendChild(emptyMiddleLine);
    expect(readPlainEditableText(emptyMiddleLine)).toBe('ab\n\ncd');
    setEditableSelectionOffsets(emptyMiddleLine, 3, 3);
    expect(getEditableSelectionOffsets(emptyMiddleLine)).toEqual({ start: 3, end: 3 });
    setEditableSelectionOffsets(emptyMiddleLine, 4, 6);
    expect(getEditableSelectionOffsets(emptyMiddleLine)).toEqual({ start: 4, end: 6 });
    emptyMiddleLine.remove();
  });

  it('resolves light/dark hexes consistently with shared helpers', () => {
    expect(resolveTextColorHex('red', false)).toBe('#DC2626');
    expect(resolveTextColorHex('red', true)).toBe('#F87171');
    expect(resolveBgColorHex('yellow', false)).toBe('#FEF3C7');
    expect(resolveBgColorHex('yellow', true)).toBe('#713F12');
  });

  it('elevates the toolbar stacking context with z-30 so color and highlight popovers render above sibling editor content', () => {
    renderBar();
    const toolbar = screen.getByTestId('formatting-bar');
    expect(toolbar.className).toContain('z-30');
  });
});
