import React, { useState } from 'react';
import { act, render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NoteDto, TextBlockContent } from '@notebook/shared';
import { TextBlock } from '../src/components/editor/blocks/TextBlock';
import { FormattingBar } from '../src/components/editor/FormattingBar';
import {
  FormattingProvider,
  getEditableSelectionOffsets,
  setEditableSelectionOffsets,
  useFormatting,
} from '../src/components/editor/formatting/formattingContext';
import { ThemeProvider, THEME_STORAGE_KEY } from '../src/context/ThemeContext';

const FormattingBarHost: React.FC = () => {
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

interface StatefulTextHarnessProps {
  initial: TextBlockContent;
  onChangeSpy?: (next: TextBlockContent) => void;
  notes?: NoteDto[];
  onOpenNote?: (idOrTitle: string) => void;
  onSlashCommand?: (opt: any) => void;
  autoFocus?: boolean;
}

const StatefulTextHarness: React.FC<StatefulTextHarnessProps> = ({
  initial,
  onChangeSpy,
  notes,
  onOpenNote,
  onSlashCommand,
  autoFocus,
}) => {
  const [content, setContent] = useState<TextBlockContent>(initial);
  return (
    <TextBlock
      content={content}
      onChange={(next) => {
        setContent(next);
        onChangeSpy?.(next);
      }}
      notes={notes}
      onOpenNote={onOpenNote}
      onSlashCommand={onSlashCommand}
      autoFocus={autoFocus}
    />
  );
};

describe('TextBlock (Web Rich ContentEditable)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
    window.getSelection()?.removeAllRanges();
  });

  it('renders a contentEditable textbox with placeholder, data-value, level classes, and autoFocus', () => {
    const { rerender } = render(
      <TextBlock
        content={{ text: '', level: 'paragraph' }}
        onChange={vi.fn()}
        autoFocus={true}
      />,
    );

    const editable = screen.getByPlaceholderText('Type something or type "/" for commands...');
    expect(editable.tagName).toBe('DIV');
    expect(editable).toHaveAttribute('contenteditable');
    expect(editable).toHaveAttribute('role', 'textbox');
    expect(editable).toHaveAttribute('aria-label', 'Text block content');
    expect(editable).toHaveAttribute('data-value', '');
    expect(editable.className).toContain('text-[16.5px]');
    expect(document.activeElement).toBe(editable);

    rerender(
      <TextBlock
        content={{ text: 'Section Title', level: 'h1' }}
        onChange={vi.fn()}
      />,
    );
    const heading = screen.getByPlaceholderText('Heading...');
    expect(heading).toHaveAttribute('data-value', 'Section Title');
    expect(heading.className).toContain('text-2xl');
    expect(heading.className).toContain('font-bold');
  });

  it('renders styled runs with light and dark theme-aware colors, sizes, and decorations', () => {
    const content: TextBlockContent = {
      text: 'Hello big world',
      level: 'paragraph',
      runs: [
        { start: 0, end: 5, bold: true, italic: true, underline: true, color: 'red', bg: 'yellow' },
        { start: 6, end: 9, size: 'lg' },
        { start: 10, end: 15, size: 'sm', color: 'blue' },
      ],
    };

    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    const { unmount } = render(
      <ThemeProvider>
        <TextBlock content={content} onChange={vi.fn()} />
      </ThemeProvider>,
    );

    const editable = screen.getByRole('textbox', { name: 'Text block content' });
    const spans = Array.from(editable.querySelectorAll('span'));
    expect(spans.map((s) => s.textContent)).toEqual(['Hello', ' ', 'big', ' ', 'world']);

    expect(spans[0].style.fontWeight).toBe('700');
    expect(spans[0].style.fontStyle).toBe('italic');
    expect(spans[0].style.textDecoration).toContain('underline');
    expect(spans[0].style.color).toBe('rgb(220, 38, 38)');
    expect(spans[0].style.backgroundColor).toBe('rgb(254, 243, 199)');

    expect(spans[2].style.fontSize).toBe('20px');
    expect(spans[4].style.fontSize).toBe('14px');
    expect(spans[4].style.color).toBe('rgb(37, 99, 235)');
    unmount();

    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    render(
      <ThemeProvider>
        <TextBlock content={content} onChange={vi.fn()} />
      </ThemeProvider>,
    );

    const darkEditable = screen.getByRole('textbox', { name: 'Text block content' });
    const darkFirst = darkEditable.querySelectorAll('span')[0] as HTMLElement;
    expect(darkFirst.style.color).toBe('rgb(248, 113, 113)');
    expect(darkFirst.style.backgroundColor).toBe('rgb(113, 63, 18)');
  });

  it('applies formatting to a selected range via FormattingProvider and reflects mixed state', () => {
    const onChangeSpy = vi.fn();

    render(
      <FormattingProvider>
        <FormattingBarHost />
        <StatefulTextHarness
          initial={{
            text: 'Hello world',
            level: 'paragraph',
            runs: [{ start: 0, end: 5, bold: true }],
          }}
          onChangeSpy={onChangeSpy}
        />
      </FormattingProvider>,
    );

    const editable = screen.getByRole('textbox', { name: 'Text block content' });
    fireEvent.focus(editable);

    // Select across bold "lo" and unstyled " wo" -> mixed bold
    setEditableSelectionOffsets(editable, 3, 8);
    fireEvent.mouseUp(editable);
    expect(screen.getByLabelText('Bold')).toHaveAttribute('aria-pressed', 'mixed');

    // Select "world" [6, 11] and apply italic, large text, purple color, green highlight
    setEditableSelectionOffsets(editable, 6, 11);
    fireEvent.mouseUp(editable);

    fireEvent.click(screen.getByLabelText('Italic'));
    fireEvent.click(screen.getByLabelText('Large text'));
    fireEvent.click(screen.getByLabelText('Text color'));
    fireEvent.click(screen.getByLabelText('Text color: Purple'));
    fireEvent.click(screen.getByLabelText('Background color'));
    fireEvent.click(screen.getByLabelText('Background color: Green'));

    const latest = onChangeSpy.mock.calls[onChangeSpy.mock.calls.length - 1][0] as TextBlockContent;
    expect(latest.text).toBe('Hello world');
    expect(latest.runs).toEqual([
      { start: 0, end: 5, bold: true },
      { start: 6, end: 11, italic: true, size: 'lg', color: 'purple', bg: 'green' },
    ]);
    expect(getEditableSelectionOffsets(editable)).toEqual({ start: 6, end: 11 });
  });

  it('arms pendingStyle at collapsed caret, applies to next typed char, and overrides preceding inheritance', () => {
    const onChangeSpy = vi.fn();

    render(
      <FormattingProvider>
        <FormattingBarHost />
        <StatefulTextHarness
          initial={{
            text: 'Hello',
            level: 'paragraph',
            runs: [{ start: 0, end: 5, bold: true }],
          }}
          onChangeSpy={onChangeSpy}
        />
      </FormattingProvider>,
    );

    const editable = screen.getByRole('textbox', { name: 'Text block content' });
    fireEvent.focus(editable);
    setEditableSelectionOffsets(editable, 5, 5);
    fireEvent.mouseUp(editable);

    // Inherited state at caret 5 is bold
    expect(screen.getByLabelText('Bold')).toHaveAttribute('aria-pressed', 'true');

    // Toggle Bold OFF and Italic ON at collapsed caret 5
    fireEvent.click(screen.getByLabelText('Bold'));
    expect(screen.getByLabelText('Bold')).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByLabelText('Italic'));
    expect(screen.getByLabelText('Italic')).toHaveAttribute('aria-pressed', 'true');

    // Type "!" -> should be italic ONLY (NOT bold!)
    editable.textContent = 'Hello!';
    setEditableSelectionOffsets(editable, 6, 6);
    fireEvent.input(editable);

    let latest = onChangeSpy.mock.calls[onChangeSpy.mock.calls.length - 1][0] as TextBlockContent;
    expect(latest.text).toBe('Hello!');
    expect(latest.runs).toEqual([
      { start: 0, end: 5, bold: true },
      { start: 5, end: 6, italic: true },
    ]);

    // Typing "?" immediately after inherits italic (pendingStyle was consumed)
    editable.textContent = 'Hello!?';
    setEditableSelectionOffsets(editable, 7, 7);
    fireEvent.input(editable);

    latest = onChangeSpy.mock.calls[onChangeSpy.mock.calls.length - 1][0] as TextBlockContent;
    expect(latest.runs).toEqual([
      { start: 0, end: 5, bold: true },
      { start: 5, end: 7, italic: true },
    ]);
  });

  it('clears pendingStyle on caret movement, blur, and focus change', () => {
    const onChangeSpy = vi.fn();

    render(
      <FormattingProvider>
        <FormattingBarHost />
        <StatefulTextHarness
          initial={{ text: 'abcd', level: 'paragraph' }}
          onChangeSpy={onChangeSpy}
        />
        <StatefulTextHarness
          initial={{ text: 'second', level: 'paragraph' }}
        />
      </FormattingProvider>,
    );

    const [first, second] = screen.getAllByRole('textbox', { name: 'Text block content' });

    // 1. Caret movement clears pendingStyle
    fireEvent.focus(first);
    setEditableSelectionOffsets(first, 4, 4);
    fireEvent.mouseUp(first);

    fireEvent.click(screen.getByLabelText('Underline'));
    expect(screen.getByLabelText('Underline')).toHaveAttribute('aria-pressed', 'true');

    setEditableSelectionOffsets(first, 2, 2);
    fireEvent.keyUp(first, { key: 'ArrowLeft' });
    expect(screen.getByLabelText('Underline')).toHaveAttribute('aria-pressed', 'false');

    // 2. Blur clears pendingStyle
    fireEvent.click(screen.getByLabelText('Bold'));
    expect(screen.getByLabelText('Bold')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.blur(first);

    fireEvent.focus(first);
    setEditableSelectionOffsets(first, 2, 2);
    fireEvent.mouseUp(first);
    expect(screen.getByLabelText('Bold')).toHaveAttribute('aria-pressed', 'false');

    // Type after blur -> no bold run created
    first.textContent = 'abXcd';
    setEditableSelectionOffsets(first, 3, 3);
    fireEvent.input(first);
    const afterBlurEdit = onChangeSpy.mock.calls[onChangeSpy.mock.calls.length - 1][0] as TextBlockContent;
    expect(afterBlurEdit.runs).toBeUndefined();

    // 3. Focus change to another block clears pendingStyle
    fireEvent.click(screen.getByLabelText('Italic'));
    expect(screen.getByLabelText('Italic')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.blur(first);
    fireEvent.focus(second);
    expect(screen.getByLabelText('Italic')).toHaveAttribute('aria-pressed', 'false');
  });

  it('clear formatting strips runs on selection or collapsed caret and resets pendingStyle', () => {
    const onChangeSpy = vi.fn();

    render(
      <FormattingProvider>
        <FormattingBarHost />
        <StatefulTextHarness
          initial={{
            text: 'Hello world',
            level: 'paragraph',
            runs: [{ start: 0, end: 11, bold: true, color: 'red' }],
          }}
          onChangeSpy={onChangeSpy}
        />
      </FormattingProvider>,
    );

    const editable = screen.getByRole('textbox', { name: 'Text block content' });
    fireEvent.focus(editable);
    setEditableSelectionOffsets(editable, 0, 5);
    fireEvent.mouseUp(editable);

    fireEvent.click(screen.getByLabelText('Clear formatting'));
    let latest = onChangeSpy.mock.calls[onChangeSpy.mock.calls.length - 1][0] as TextBlockContent;
    expect(latest.runs).toEqual([{ start: 5, end: 11, bold: true, color: 'red' }]);

    // Collapsed caret with armed pendingStyle + remaining runs: clear formatting strips runs and resets pendingStyle
    setEditableSelectionOffsets(editable, 8, 8);
    fireEvent.mouseUp(editable);
    fireEvent.click(screen.getByLabelText('Italic'));
    expect(screen.getByLabelText('Italic')).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByLabelText('Clear formatting'));
    latest = onChangeSpy.mock.calls[onChangeSpy.mock.calls.length - 1][0] as TextBlockContent;
    expect(latest.runs).toBeUndefined();
    expect(screen.getByLabelText('Bold')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByLabelText('Italic')).toHaveAttribute('aria-pressed', 'false');
  });

  it('pastes plain text only (stripping HTML) and preserves slash commands and [[Note]] links', () => {
    const onChangeSpy = vi.fn();
    const onOpenNote = vi.fn();
    const onSlashCommand = vi.fn();
    const notes: NoteDto[] = [
      {
        id: 'note-1',
        title: 'Project Alpha',
        color: '#ffffff',
        position: 0,
        isPinned: false,
        isArchived: false,
        createdAt: '',
        updatedAt: '',
      },
    ];

    render(
      <StatefulTextHarness
        initial={{ text: 'Hi ', level: 'paragraph' }}
        onChangeSpy={onChangeSpy}
        notes={notes}
        onOpenNote={onOpenNote}
        onSlashCommand={onSlashCommand}
      />,
    );

    const editable = screen.getByRole('textbox', { name: 'Text block content' });
    fireEvent.focus(editable);
    setEditableSelectionOffsets(editable, 3, 3);
    fireEvent.mouseUp(editable);

    // Paste rich HTML -> only plain text inserted
    fireEvent.paste(editable, {
      clipboardData: {
        getData: (type: string) =>
          type === 'text/plain' ? 'there' : '<b>there</b><script>bad</script>',
      },
    });

    let latest = onChangeSpy.mock.calls[onChangeSpy.mock.calls.length - 1][0] as TextBlockContent;
    expect(latest.text).toBe('Hi there');
    expect(editable.innerHTML).not.toContain('<b>');

    // Type [[Pro -> opens NoteAutocomplete -> select inserts [[Project Alpha]] and renders pill
    editable.textContent = 'Hi there [[Pro';
    setEditableSelectionOffsets(editable, 14, 14);
    fireEvent.input(editable);

    const autocompleteBtn = screen.getByText('Project Alpha');
    fireEvent.click(autocompleteBtn);

    latest = onChangeSpy.mock.calls[onChangeSpy.mock.calls.length - 1][0] as TextBlockContent;
    expect(latest.text).toBe('Hi there [[Project Alpha]]');

    const pill = screen.getByTestId('note-link-Project Alpha');
    fireEvent.click(pill);
    expect(onOpenNote).toHaveBeenCalledWith('note-1');

    // Type "/h2" on a fresh line -> opens SlashCommandMenu -> converts to h2
    editable.textContent = '/h2';
    setEditableSelectionOffsets(editable, 3, 3);
    fireEvent.input(editable);

    fireEvent.click(screen.getByText('Heading 2'));
    latest = onChangeSpy.mock.calls[onChangeSpy.mock.calls.length - 1][0] as TextBlockContent;
    expect(latest.level).toBe('h2');
    expect(latest.text).toBe('');
  });

  it('lets tabular paste bubble un-prevented when TextBlock is empty', () => {
    const parentPaste = vi.fn();

    render(
      <div onPaste={parentPaste}>
        <TextBlock content={{ text: '', level: 'paragraph' }} onChange={vi.fn()} />
      </div>,
    );

    const editable = screen.getByRole('textbox', { name: 'Text block content' });
    fireEvent.paste(editable, {
      clipboardData: {
        getData: (type: string) =>
          type === 'text/plain' ? 'Col1\tCol2\nVal1\tVal2' : '',
      },
    });

    expect(parentPaste).toHaveBeenCalledTimes(1);
    expect(parentPaste.mock.calls[0][0].defaultPrevented).toBe(false);
  });

  it('preserves trailing text when selecting NoteAutocomplete mid-paragraph and prevents focus steal on menu mousedown', () => {
    const onChangeSpy = vi.fn();
    const notes: NoteDto[] = [
      {
        id: 'note-1',
        title: 'Design System',
        color: '#ffffff',
        position: 0,
        isPinned: false,
        isArchived: false,
        createdAt: '',
        updatedAt: '',
      },
    ];

    render(
      <StatefulTextHarness
        initial={{ text: 'Check [[Des for details', level: 'paragraph' }}
        onChangeSpy={onChangeSpy}
        notes={notes}
      />,
    );

    const editable = screen.getByRole('textbox', { name: 'Text block content' });
    act(() => {
      editable.focus();
    });
    setEditableSelectionOffsets(editable, 11, 11);
    fireEvent.mouseUp(editable);

    const option = screen.getByText('Design System');
    expect(fireEvent.mouseDown(option)).toBe(false);

    // Even if blur happens before click, mid-paragraph trigger cursor is preserved
    fireEvent.blur(editable);
    fireEvent.click(option);

    const latest = onChangeSpy.mock.calls[onChangeSpy.mock.calls.length - 1][0] as TextBlockContent;
    expect(latest.text).toBe('Check [[Design System]] for details');
  });

  it('keeps NoteAutocomplete and SlashCommandMenu closed after Escape keydown and keyup', () => {
    const notes: NoteDto[] = [
      {
        id: 'note-1',
        title: 'Design System',
        color: '#ffffff',
        position: 0,
        isPinned: false,
        isArchived: false,
        createdAt: '',
        updatedAt: '',
      },
    ];

    render(
      <StatefulTextHarness
        initial={{ text: '', level: 'paragraph' }}
        notes={notes}
      />,
    );

    const editable = screen.getByRole('textbox', { name: 'Text block content' });
    act(() => {
      editable.focus();
    });

    // Open NoteAutocomplete via [[Des and dismiss with Escape
    editable.textContent = '[[Des';
    setEditableSelectionOffsets(editable, 5, 5);
    fireEvent.input(editable);
    expect(screen.getByTestId('note-autocomplete-popup')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyUp(editable, { key: 'Escape' });
    expect(screen.queryByTestId('note-autocomplete-popup')).not.toBeInTheDocument();

    // Open SlashCommandMenu via /h2, verify mousedown does not steal focus, and dismiss with Escape
    editable.textContent = '/h2';
    setEditableSelectionOffsets(editable, 3, 3);
    fireEvent.input(editable);
    const h2Option = screen.getByText('Heading 2');
    expect(h2Option).toBeInTheDocument();
    expect(fireEvent.mouseDown(h2Option)).toBe(false);

    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyUp(editable, { key: 'Escape' });
    expect(screen.queryByText('Heading 2')).not.toBeInTheDocument();
  });

  it('preserves pendingStyle if selectionchange fires after DOM edit before onInput, and syncs FormattingBar on autoFocus', () => {
    const onChangeSpy = vi.fn();

    render(
      <FormattingProvider>
        <FormattingBarHost />
        <StatefulTextHarness
          initial={{
            text: 'Hello',
            level: 'paragraph',
            runs: [{ start: 0, end: 5, bold: true }],
          }}
          onChangeSpy={onChangeSpy}
          autoFocus={true}
        />
      </FormattingProvider>,
    );

    // autoFocus places caret at end (5) of bold "Hello" and notifies FormattingBar immediately
    expect(screen.getByLabelText('Bold')).toHaveAttribute('aria-pressed', 'true');

    const editable = screen.getByRole('textbox', { name: 'Text block content' });

    // Arm Bold OFF + Italic ON at caret 5
    fireEvent.click(screen.getByLabelText('Bold'));
    fireEvent.click(screen.getByLabelText('Italic'));

    // Simulate browser mutating DOM + firing selectionchange BEFORE onInput
    editable.textContent = 'Hello!';
    setEditableSelectionOffsets(editable, 6, 6);
    fireEvent(document, new Event('selectionchange'));

    // Now onInput runs and must still consume the armed pendingStyle
    fireEvent.input(editable);

    const latest = onChangeSpy.mock.calls[onChangeSpy.mock.calls.length - 1][0] as TextBlockContent;
    expect(latest.runs).toEqual([
      { start: 0, end: 5, bold: true },
      { start: 5, end: 6, italic: true },
    ]);
  });

  it('clears pendingStyle on external content prop update (Undo/Redo) without breaking normal pendingStyle typing', () => {
    const onChangeSpy = vi.fn();
    let setExternalContent: React.Dispatch<React.SetStateAction<TextBlockContent>> | null = null;

    const ExternalSyncHarness: React.FC = () => {
      const [content, setContent] = useState<TextBlockContent>({
        text: 'Hello',
        level: 'paragraph',
      });
      setExternalContent = setContent;
      return (
        <TextBlock
          content={content}
          onChange={(next) => {
            setContent(next);
            onChangeSpy(next);
          }}
        />
      );
    };

    render(
      <FormattingProvider>
        <FormattingBarHost />
        <ExternalSyncHarness />
      </FormattingProvider>,
    );

    const editable = screen.getByRole('textbox', { name: 'Text block content' });
    act(() => {
      editable.focus();
    });
    setEditableSelectionOffsets(editable, 5, 5);
    fireEvent.mouseUp(editable);

    // Arm Bold pendingStyle at collapsed caret
    fireEvent.click(screen.getByLabelText('Bold'));
    expect(screen.getByLabelText('Bold')).toHaveAttribute('aria-pressed', 'true');

    // External Undo/Redo replaces content prop
    act(() => {
      setExternalContent!({
        text: 'Hi',
        level: 'paragraph',
        runs: [{ start: 0, end: 2, italic: true }],
      });
    });

    // DOM updates cleanly and FormattingBar reflects restored runs, not stale Bold pendingStyle
    expect(editable.textContent).toBe('Hi');
    const spans = Array.from(editable.querySelectorAll('span'));
    expect(spans[0].style.fontStyle).toBe('italic');
    expect(screen.getByLabelText('Bold')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByLabelText('Italic')).toHaveAttribute('aria-pressed', 'true');

    // Subsequent typing at caret 2 inherits restored italic run and does NOT apply stale Bold pendingStyle
    editable.textContent = 'Hi!';
    setEditableSelectionOffsets(editable, 3, 3);
    fireEvent.input(editable);

    const latest = onChangeSpy.mock.calls[onChangeSpy.mock.calls.length - 1][0] as TextBlockContent;
    expect(latest.text).toBe('Hi!');
    expect(latest.runs).toEqual([{ start: 0, end: 3, italic: true }]);
  });
});
