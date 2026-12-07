import React, { useState } from 'react';
import { act, render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ChecklistBlock } from '../src/components/editor/blocks/ChecklistBlock';
import { ChecklistBlockContent } from '@notebook/shared';
import { FormattingBar } from '../src/components/editor/FormattingBar';
import {
  FormattingProvider,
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

const StatefulChecklistHarness: React.FC<{
  initial: ChecklistBlockContent;
  onChangeSpy?: (next: ChecklistBlockContent) => void;
}> = ({ initial, onChangeSpy }) => {
  const [content, setContent] = useState<ChecklistBlockContent>(initial);
  return (
    <ChecklistBlock
      content={content}
      onChange={(next) => {
        setContent(next);
        onChangeSpy?.(next);
      }}
    />
  );
};

describe('ChecklistBlock (Web)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    window.getSelection()?.removeAllRanges();
  });
  it('renders custom styled circular checkbox buttons and rounded checklist rows', () => {
    const content: ChecklistBlockContent = {
      items: [
        { id: 'item-1', text: 'Task 1', checked: false },
        { id: 'item-2', text: 'Task 2', checked: true },
      ],
    };
    const onChange = vi.fn();

    render(<ChecklistBlock content={content} onChange={onChange} />);

    // Custom checkbox buttons (role="checkbox")
    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes.length).toBe(2);

    // Should NOT be native input checkboxes
    expect(checkboxes[0].tagName).toBe('BUTTON');
    expect(checkboxes[0]).toHaveAttribute('type', 'button');

    // Checklist rows have rounded-[14px] card/row styling
    expect(checkboxes[0].parentElement?.className).toContain('rounded-[14px]');
    expect(checkboxes[1].parentElement?.className).toContain('rounded-[14px]');

    // Checkbox 1 (unchecked): has rounded-full, border, bg-transparent, aria-checked="false"
    expect(checkboxes[0]).toHaveAttribute('aria-checked', 'false');
    expect(checkboxes[0].className).toContain('rounded-full');
    expect(checkboxes[0].className).toContain('border');
    expect(checkboxes[0].className).toContain('bg-transparent');

    // Checkbox 2 (checked): aria-checked="true", circular, yellow accent background, contains checkmark
    expect(checkboxes[1]).toHaveAttribute('aria-checked', 'true');
    expect(checkboxes[1].className).toContain('rounded-full');
    expect(checkboxes[1].className).toContain('bg-[var(--yellow)]');
    expect(checkboxes[1].querySelector('svg')).toBeInTheDocument();
  });

  it('toggles item on click and triggers onChange', () => {
    const content: ChecklistBlockContent = {
      items: [{ id: 'item-1', text: 'Task 1', checked: false }],
    };
    const onChange = vi.fn();

    render(<ChecklistBlock content={content} onChange={onChange} />);

    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({
      items: [{ id: 'item-1', text: 'Task 1', checked: true }],
    });
  });

  it('toggles item with Space or Enter key on the checkbox button', () => {
    const content: ChecklistBlockContent = {
      items: [{ id: 'item-1', text: 'Task 1', checked: false }],
    };
    const onChange = vi.fn();

    render(<ChecklistBlock content={content} onChange={onChange} />);

    const checkbox = screen.getByRole('checkbox');
    fireEvent.keyDown(checkbox, { key: ' ' });

    expect(onChange).toHaveBeenCalledWith({
      items: [{ id: 'item-1', text: 'Task 1', checked: true }],
    });
  });

  it('updates item text on input change', () => {
    const content: ChecklistBlockContent = {
      items: [{ id: 'item-1', text: 'Initial', checked: false }],
    };
    const onChange = vi.fn();

    render(<ChecklistBlock content={content} onChange={onChange} />);

    const textInput = screen.getByPlaceholderText('To-do item...');
    textInput.textContent = 'Updated text';
    fireEvent.input(textInput);

    expect(onChange).toHaveBeenCalledWith({
      items: [{ id: 'item-1', text: 'Updated text', checked: false }],
    });
  });

  it('inserts a new row and moves focus when Enter is pressed in an item input', () => {
    const content: ChecklistBlockContent = {
      items: [
        { id: 'item-1', text: 'First task', checked: false },
        { id: 'item-2', text: 'Second task', checked: false },
      ],
    };
    const onChange = vi.fn();

    render(<ChecklistBlock content={content} onChange={onChange} />);

    const inputs = screen.getAllByPlaceholderText('To-do item...');
    fireEvent.keyDown(inputs[0], { key: 'Enter' });

    expect(onChange).toHaveBeenCalledTimes(1);
    const updatedItems = onChange.mock.calls[0][0].items;
    expect(updatedItems.length).toBe(3);
    expect(updatedItems[0].id).toBe('item-1');
    expect(updatedItems[1].text).toBe('');
    expect(updatedItems[2].id).toBe('item-2');
  });

  it('removes empty item and triggers onChange when Backspace is pressed on empty item', () => {
    const content: ChecklistBlockContent = {
      items: [
        { id: 'item-1', text: 'First task', checked: false },
        { id: 'item-2', text: '', checked: false },
      ],
    };
    const onChange = vi.fn();

    render(<ChecklistBlock content={content} onChange={onChange} />);

    const inputs = screen.getAllByPlaceholderText('To-do item...');
    fireEvent.keyDown(inputs[1], { key: 'Backspace' });

    expect(onChange).toHaveBeenCalledWith({
      items: [{ id: 'item-1', text: 'First task', checked: false }],
    });
  });

  it('renders styled runs on contentEditable checklist items and preserves checked strikethrough', () => {
    const content: ChecklistBlockContent = {
      items: [
        {
          id: 'item-1',
          text: 'Buy milk',
          checked: true,
          runs: [
            { start: 0, end: 3, bold: true, color: 'red', bg: 'yellow' },
            { start: 4, end: 8, italic: true, size: 'lg' },
          ],
        },
      ],
    };

    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    render(
      <ThemeProvider>
        <ChecklistBlock content={content} onChange={vi.fn()} />
      </ThemeProvider>,
    );

    const itemEditable = screen.getByPlaceholderText('To-do item...');
    expect(itemEditable.tagName).toBe('DIV');
    expect(itemEditable).toHaveAttribute('contenteditable');
    expect(itemEditable).toHaveAttribute('role', 'textbox');
    expect(itemEditable).toHaveAttribute('data-value', 'Buy milk');
    expect(itemEditable.className).toContain('line-through');

    const spans = Array.from(itemEditable.querySelectorAll('span'));
    expect(spans.map((s) => s.textContent)).toEqual(['Buy', ' ', 'milk']);
    expect(spans[0].style.fontWeight).toBe('700');
    expect(spans[0].style.color).toBe('rgb(220, 38, 38)');
    expect(spans[0].style.backgroundColor).toBe('rgb(254, 243, 199)');
    expect(spans[2].style.fontStyle).toBe('italic');
    expect(spans[2].style.fontSize).toBe('18px');
  });

  it('applies range formatting to the focused checklist item without affecting sibling items', () => {
    const onChangeSpy = vi.fn();

    render(
      <FormattingProvider>
        <FormattingBarHost />
        <StatefulChecklistHarness
          initial={{
            items: [
              { id: 'item-1', text: 'First task', checked: false },
              { id: 'item-2', text: 'Second task', checked: false },
            ],
          }}
          onChangeSpy={onChangeSpy}
        />
      </FormattingProvider>,
    );

    const items = screen.getAllByPlaceholderText('To-do item...');
    fireEvent.focus(items[0]);
    setEditableSelectionOffsets(items[0], 0, 5);
    fireEvent.mouseUp(items[0]);

    fireEvent.click(screen.getByLabelText('Bold'));
    fireEvent.click(screen.getByLabelText('Text color'));
    fireEvent.click(screen.getByLabelText('Text color: Blue'));
    fireEvent.click(screen.getByLabelText('Background color'));
    fireEvent.click(screen.getByLabelText('Background color: Yellow'));

    const latest = onChangeSpy.mock.calls[onChangeSpy.mock.calls.length - 1][0] as ChecklistBlockContent;
    expect(latest.items[0].text).toBe('First task');
    expect(latest.items[0].runs).toEqual([
      { start: 0, end: 5, bold: true, color: 'blue', bg: 'yellow' },
    ]);
    expect(latest.items[1].runs).toBeUndefined();
  });

  it('supports collapsed-caret pendingStyle typing, clears on caret movement or focus change, and strips runs on clear formatting', () => {
    const onChangeSpy = vi.fn();

    render(
      <FormattingProvider>
        <FormattingBarHost />
        <StatefulChecklistHarness
          initial={{
            items: [
              {
                id: 'item-1',
                text: 'Done',
                checked: false,
                runs: [{ start: 0, end: 4, bold: true }],
              },
              { id: 'item-2', text: 'Next', checked: false },
            ],
          }}
          onChangeSpy={onChangeSpy}
        />
      </FormattingProvider>,
    );

    const items = screen.getAllByPlaceholderText('To-do item...');
    fireEvent.focus(items[0]);
    setEditableSelectionOffsets(items[0], 4, 4);
    fireEvent.mouseUp(items[0]);

    // Toggle Bold OFF and Underline ON at collapsed caret 4
    fireEvent.click(screen.getByLabelText('Bold'));
    fireEvent.click(screen.getByLabelText('Underline'));

    items[0].textContent = 'Done!';
    setEditableSelectionOffsets(items[0], 5, 5);
    fireEvent.input(items[0]);

    let latest = onChangeSpy.mock.calls[onChangeSpy.mock.calls.length - 1][0] as ChecklistBlockContent;
    expect(latest.items[0].runs).toEqual([
      { start: 0, end: 4, bold: true },
      { start: 4, end: 5, underline: true },
    ]);

    // Arm Italic, then move caret -> pendingStyle cleared
    fireEvent.click(screen.getByLabelText('Italic'));
    expect(screen.getByLabelText('Italic')).toHaveAttribute('aria-pressed', 'true');
    setEditableSelectionOffsets(items[0], 1, 1);
    fireEvent.keyUp(items[0], { key: 'ArrowLeft' });
    expect(screen.getByLabelText('Italic')).toHaveAttribute('aria-pressed', 'false');

    // Focus item 2 while pendingStyle is armed on item 1 -> cleared
    fireEvent.click(screen.getByLabelText('Italic'));
    fireEvent.blur(items[0]);
    fireEvent.focus(items[1]);
    expect(screen.getByLabelText('Italic')).toHaveAttribute('aria-pressed', 'false');

    // Focus item 1 and clear formatting -> strips runs
    fireEvent.blur(items[1]);
    fireEvent.focus(items[0]);
    setEditableSelectionOffsets(items[0], 0, 5);
    fireEvent.mouseUp(items[0]);
    fireEvent.click(screen.getByLabelText('Clear formatting'));

    latest = onChangeSpy.mock.calls[onChangeSpy.mock.calls.length - 1][0] as ChecklistBlockContent;
    expect(latest.items[0].runs).toBeUndefined();
  });

  it('preserves item runs when toggling checked state or inserting rows with Enter', () => {
    const onChangeSpy = vi.fn();

    render(
      <StatefulChecklistHarness
        initial={{
          items: [
            {
              id: 'item-1',
              text: 'Important task',
              checked: false,
              runs: [{ start: 0, end: 9, bold: true, color: 'red' }],
            },
          ],
        }}
        onChangeSpy={onChangeSpy}
      />,
    );

    fireEvent.click(screen.getByRole('checkbox'));
    let latest = onChangeSpy.mock.calls[onChangeSpy.mock.calls.length - 1][0] as ChecklistBlockContent;
    expect(latest.items[0].checked).toBe(true);
    expect(latest.items[0].runs).toEqual([{ start: 0, end: 9, bold: true, color: 'red' }]);

    const rowEditable = screen.getByPlaceholderText('To-do item...');
    fireEvent.keyDown(rowEditable, { key: 'Enter' });
    latest = onChangeSpy.mock.calls[onChangeSpy.mock.calls.length - 1][0] as ChecklistBlockContent;
    expect(latest.items).toHaveLength(2);
    expect(latest.items[0].runs).toEqual([{ start: 0, end: 9, bold: true, color: 'red' }]);
    expect(latest.items[1].text).toBe('');
  });

  it('notifies FormattingBar with previous styled item state after Backspace removes empty item', () => {
    render(
      <FormattingProvider>
        <FormattingBarHost />
        <StatefulChecklistHarness
          initial={{
            items: [
              {
                id: 'item-1',
                text: 'Task bold',
                checked: false,
                runs: [{ start: 5, end: 9, bold: true }],
              },
              { id: 'item-2', text: '', checked: false },
            ],
          }}
        />
      </FormattingProvider>,
    );

    const items = screen.getAllByPlaceholderText('To-do item...');
    act(() => {
      items[1].focus();
    });
    setEditableSelectionOffsets(items[1], 0, 0);
    fireEvent.keyDown(items[1], { key: 'Backspace' });

    expect(screen.getByLabelText('Bold')).toHaveAttribute('aria-pressed', 'true');
  });

  it('focuses the first item input when autoFocusFirstItem is true and does not steal focus by default', () => {
    const { unmount } = render(
      <ChecklistBlock
        content={{ items: [{ id: 'item-1', text: '', checked: false }] }}
        onChange={vi.fn()}
      />,
    );
    const defaultInput = screen.getByPlaceholderText('To-do item...');
    expect(document.activeElement).not.toBe(defaultInput);
    unmount();

    render(
      <ChecklistBlock
        content={{ items: [{ id: 'item-2', text: '', checked: false }] }}
        onChange={vi.fn()}
        autoFocusFirstItem
      />,
    );
    const focusedInput = screen.getByPlaceholderText('To-do item...');
    expect(document.activeElement).toBe(focusedInput);
  });
});
