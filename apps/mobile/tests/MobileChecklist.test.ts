import { beforeEach, describe, it, expect, vi } from 'vitest';
import React from 'react';
import { MobileChecklistBlock } from '../src/components/editor/MobileChecklistBlock';
import { MobileNoteCard } from '../src/components/MobileNoteCard';
import { ChecklistBlockContent, NoteDto } from '@notebook/shared';

let stateStore: any[] = [];
let stateIndex = 0;

// Simulated React Hooks state for Node Vitest environment
vi.mock('react', async () => {
  const actual: any = await vi.importActual('react');
  const mockUseState = (init: any) => {
    const idx = stateIndex++;
    if (stateStore[idx] === undefined) {
      stateStore[idx] = typeof init === 'function' ? init() : init;
    }
    const set = (val: any) => {
      stateStore[idx] = typeof val === 'function' ? val(stateStore[idx]) : val;
    };
    return [stateStore[idx], set];
  };
  return {
    ...actual,
    default: { ...actual.default, useState: mockUseState },
    useState: mockUseState,
  };
});

// Mock ThemeContext
vi.mock('../src/context/ThemeContext', () => ({
  useTheme: () => ({
    isDark: false,
    colors: {
      text: '#2d3142',
      textMuted: '#4f5d75',
      border: '#d8dee6',
      cardBg: '#ffffff',
      buttonBg: '#2d3142',
      buttonText: '#f5f6f8',
      accent: '#cc5f2d',
      accentInk: '#a44004',
      checkMark: '#ffffff',
      accentText: '#ffffff',
    },
    getNoteCardColor: () => '#ffffff',
    getNotePalette: () => ({
      key: 'none',
      bg: '#ffffff',
      border: '#d8dfe6',
      muted: '#4f5d75',
      surface: '#f0f4f7',
    }),
  }),
}));

// Mock react-native
vi.mock('react-native', () => {
  const React = require('react');
  return {
    View: (props: any) => React.createElement('View', props, props.children),
    Text: (props: any) => React.createElement('Text', props, props.children),
    TextInput: (props: any) => React.createElement('TextInput', props, props.children),
    TouchableOpacity: (props: any) => React.createElement('TouchableOpacity', props, props.children),
    StyleSheet: {
      create: (styles: any) => styles,
    },
  };
});

function findElements(element: any, predicate: (el: any) => boolean): any[] {
  const results: any[] = [];
  if (!element) return results;
  if (Array.isArray(element)) {
    for (const item of element) {
      results.push(...findElements(item, predicate));
    }
    return results;
  }
  if (typeof element !== 'object') return results;
  if (predicate(element)) {
    results.push(element);
  }
  const children = element.props?.children;
  if (children) {
    results.push(...findElements(children, predicate));
  }
  return results;
}

function getElementStyle(element: any) {
  const flatten = (style: any): Record<string, unknown> => {
    if (Array.isArray(style)) {
      return style.reduce((result, item) => Object.assign(result, flatten(item)), {});
    }
    return style && typeof style === 'object' ? style : {};
  };
  return flatten(element.props?.style);
}

function renderNoteCard(props: any) {
  stateIndex = 0;
  return MobileNoteCard(props);
}

beforeEach(() => {
  stateStore = [];
  stateIndex = 0;
});

describe('MobileChecklistBlock', () => {
  it('renders Anchor checkboxes with borderRadius: 6, borderWidth: 1.5, and accent fill when checked', () => {
    const content: ChecklistBlockContent = {
      items: [
        { id: '1', text: 'Task 1', checked: false },
        { id: '2', text: 'Task 2', checked: true },
      ],
    };
    const onChange = vi.fn();

    const element = MobileChecklistBlock({ content, onChange });
    const checkboxes = findElements(element, (el) => el.props?.accessibilityRole === 'checkbox');

    expect(checkboxes.length).toBe(2);

    // Style checks for checkbox 1 (unchecked)
    const cb1Style = Array.isArray(checkboxes[0].props.style)
      ? Object.assign({}, ...checkboxes[0].props.style.filter(Boolean))
      : checkboxes[0].props.style;

    expect(cb1Style.borderRadius).toBe(6);
    expect(cb1Style.borderWidth).toBe(1.5);
    expect(cb1Style.backgroundColor).toBe('transparent');

    // Style checks for checkbox 2 (checked) - Anchor accent fill
    const cb2Style = Array.isArray(checkboxes[1].props.style)
      ? Object.assign({}, ...checkboxes[1].props.style.filter(Boolean))
      : checkboxes[1].props.style;

    expect(cb2Style.borderRadius).toBe(6);
    expect(cb2Style.borderWidth).toBe(1.5);
    expect(cb2Style.backgroundColor).toBe('#cc5f2d');
    expect(cb2Style.borderColor).toBe('#cc5f2d');

    // Checkmark text should be colored with colors.checkMark
    const checkmarks = findElements(checkboxes[1], (el) => el.props?.children === '✓');
    expect(checkmarks.length).toBe(1);
    const checkmarkStyle = Array.isArray(checkmarks[0].props.style)
      ? Object.assign({}, ...checkmarks[0].props.style.filter(Boolean))
      : checkmarks[0].props.style;
    expect(checkmarkStyle.color).toBe('#ffffff');
  });

  it('toggles checked state when checkbox is pressed', () => {
    const content: ChecklistBlockContent = {
      items: [{ id: 'item-1', text: 'Task 1', checked: false }],
    };
    const onChange = vi.fn();

    const element = MobileChecklistBlock({ content, onChange });
    const checkbox = findElements(element, (el) => el.props?.accessibilityRole === 'checkbox')[0];

    checkbox.props.onPress();
    expect(onChange).toHaveBeenCalledWith({
      items: [{ id: 'item-1', text: 'Task 1', checked: true }],
    });
  });
});

describe('MobileNoteCard Checklist Preview', () => {
  it('previews checklist items with 14px rounded-6px Anchor checkboxes', () => {
    const note: NoteDto = {
      id: 'n1',
      title: 'Checklist Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b1',
          noteId: 'n1',
          type: 'checklist',
          content: {
            items: [
              { id: 'i1', text: 'Buy milk', checked: false },
              { id: 'i2', text: 'Walk dog', checked: true },
            ],
          },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    const element = renderNoteCard({ note, onPress: vi.fn() });

    // Find preview checkmark
    const checkmarks = findElements(element, (el) => el.props?.children === '✓');
    expect(checkmarks.length).toBe(1);

    // Find preview checkbox views
    const previewCheckboxes = findElements(element, (el) => {
      const style = Array.isArray(el.props?.style)
        ? Object.assign({}, ...el.props.style.filter(Boolean))
        : el.props?.style;
      return style?.width === 14 && style?.height === 14;
    });

    expect(previewCheckboxes.length).toBe(2);
    const uncheckedStyle = Array.isArray(previewCheckboxes[0].props.style)
      ? Object.assign({}, ...previewCheckboxes[0].props.style.filter(Boolean))
      : previewCheckboxes[0].props.style;
    const checkedStyle = Array.isArray(previewCheckboxes[1].props.style)
      ? Object.assign({}, ...previewCheckboxes[1].props.style.filter(Boolean))
      : previewCheckboxes[1].props.style;

    expect(uncheckedStyle.borderRadius).toBe(6);
    expect(uncheckedStyle.backgroundColor).toBe('transparent');
    expect(checkedStyle.borderRadius).toBe(6);
    expect(checkedStyle.backgroundColor).toBe('#cc5f2d');
  });

  it('shows and clears visible focus on the card and its actions', () => {
    const props = {
      note: {
        id: 'focus-note',
        title: 'Focusable note',
        color: '#ffffff',
        position: 0,
        isPinned: false,
        isArchived: false,
        createdAt: '',
        updatedAt: '',
        blocks: [],
      } as NoteDto,
      onPress: vi.fn(),
      onMovePress: vi.fn(),
      onUnarchive: vi.fn(),
      onDelete: vi.fn(),
    };
    const initial = renderNoteCard(props);
    const card = findElements(
      initial,
      (el) => el.props?.accessibilityLabel === 'Open note: Focusable note'
    )[0];

    expect(card.props.onFocus).toEqual(expect.any(Function));
    card.props.onFocus();
    const focusedCard = findElements(
      renderNoteCard(props),
      (el) => el.props?.accessibilityLabel === 'Open note: Focusable note'
    )[0];
    expect(getElementStyle(focusedCard)).toMatchObject({
      borderWidth: 3,
      borderColor: '#cc5f2d',
    });

    focusedCard.props.onBlur();
    for (const label of ['Move note to space', 'Unarchive note', 'Delete note']) {
      const action = findElements(
        renderNoteCard(props),
        (el) => el.props?.accessibilityLabel === label
      )[0];
      expect(action.props.onFocus).toEqual(expect.any(Function));
      action.props.onFocus();

      const focusedAction = findElements(
        renderNoteCard(props),
        (el) => el.props?.accessibilityLabel === label
      )[0];
      expect(getElementStyle(focusedAction)).toMatchObject({
        borderWidth: 3,
        borderColor: '#cc5f2d',
      });

      focusedAction.props.onBlur();
      const blurredAction = findElements(
        renderNoteCard(props),
        (el) => el.props?.accessibilityLabel === label
      )[0];
      expect(getElementStyle(blurredAction).borderWidth).toBeUndefined();
    }
  });
});
