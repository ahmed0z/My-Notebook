import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { NotesGridScreen } from '../src/screens/NotesGridScreen';
import { MobileApiClient } from '../src/api/mobileClient';
import { SpaceDto } from '@notebook/shared';

let stateStore: any[] = [];
let stateIndex = 0;
let effectCallbacks: (() => void)[] = [];

function resetReactMock() {
  stateStore = [];
  stateIndex = 0;
  effectCallbacks = [];
}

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

  const mockUseEffect = (cb: () => void) => {
    effectCallbacks.push(cb);
  };

  const mockUseCallback = (cb: any) => cb;

  return {
    ...actual,
    default: {
      ...actual.default,
      useState: mockUseState,
      useEffect: mockUseEffect,
      useCallback: mockUseCallback,
    },
    useState: mockUseState,
    useEffect: mockUseEffect,
    useCallback: mockUseCallback,
  };
});

vi.mock('../src/context/ThemeContext', () => ({
  useTheme: () => ({
    isDark: false,
    colors: {
      background: '#fafaf9',
      surface: '#ffffff',
      card: '#ffffff',
      text: '#1c1917',
      textSecondary: '#44403c',
      textMuted: '#78716c',
      border: '#e7e5e4',
      buttonBg: '#1c1917',
      buttonText: '#ffffff',
      inputBg: '#f5f5f4',
      accent: '#176f8a',
      accentText: '#ffffff',
    },
    getNoteCardColor: () => '#ffffff',
  }),
}));

vi.mock('react-native', () => {
  const React = require('react');
  return {
    View: (props: any) => React.createElement('View', props, props.children),
    Text: (props: any) => React.createElement('Text', props, props.children),
    Image: (props: any) => React.createElement('Image', props),
    FlatList: (props: any) => React.createElement('FlatList', props, null),
    TouchableOpacity: (props: any) => React.createElement('TouchableOpacity', props, props.children),
    ActivityIndicator: (props: any) => React.createElement('ActivityIndicator', props, props.children),
    RefreshControl: (props: any) => React.createElement('RefreshControl', props, props.children),
    Modal: (props: any) => React.createElement('Modal', props, props.children),
    ScrollView: (props: any) => React.createElement('ScrollView', props, props.children),
    StyleSheet: {
      create: (styles: any) => styles,
      absoluteFillObject: {},
    },
  };
});

vi.mock('../src/api/mobileClient', () => ({
  MobileApiClient: {
    getNotes: vi.fn().mockResolvedValue([]),
    createNote: vi.fn().mockResolvedValue({ id: 'new-1', title: 'New Note' }),
    searchNotes: vi.fn().mockResolvedValue([]),
    moveNote: vi.fn().mockResolvedValue({}),
  },
}));

vi.mock('../src/storage/authStorage', () => ({
  clearToken: vi.fn(),
  clearUsername: vi.fn(),
}));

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
  if (typeof element.type === 'function') {
    try {
      const rendered = element.type(element.props);
      results.push(...findElements(rendered, predicate));
    } catch {
      // ignore
    }
  }
  const children = element.props?.children;
  if (children) {
    results.push(...findElements(children, predicate));
  }
  return results;
}

function renderNotesGridScreen(props: any) {
  stateIndex = 0;
  return NotesGridScreen(props);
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

describe('NotesGridScreen (Mobile)', () => {
  const mockSpaces: SpaceDto[] = [
    {
      id: 'space-1',
      name: 'Personal Space',
      parentSpaceId: null,
      position: 0,
      createdAt: '',
    },
  ];

  beforeEach(() => {
    resetReactMock();
    vi.clearAllMocks();
  });

  it('renders default NoteBook title when no space is active', () => {
    const element = renderNotesGridScreen({
      onSelectNote: vi.fn(),
      onLogout: vi.fn(),
      spaces: mockSpaces,
      activeSpaceId: null,
    });

    const titleEl = findElements(element, (el) => el.type === 'Text' && el.props?.children === 'NoteBook')[0];
    expect(titleEl).toBeDefined();

    const backBtn = findElements(
      element,
      (el) => el.props?.accessibilityLabel === 'Back to All Notes'
    )[0];
    expect(backBtn).toBeUndefined();
  });

  it('renders active space name and Back to All Notes button in header when space is active', () => {
    const onSelectSpace = vi.fn();
    const element = renderNotesGridScreen({
      onSelectNote: vi.fn(),
      onLogout: vi.fn(),
      spaces: mockSpaces,
      activeSpaceId: 'space-1',
      onSelectSpace,
    });

    const titleEl = findElements(
      element,
      (el) => el.type === 'Text' && el.props?.children === '📁 Personal Space'
    )[0];
    expect(titleEl).toBeDefined();

    const backBtn = findElements(
      element,
      (el) => el.props?.accessibilityLabel === 'Back to All Notes'
    )[0];
    expect(backBtn).toBeDefined();

    backBtn.props.onPress();
    expect(onSelectSpace).toHaveBeenCalledWith(null);

    const activeSpaceChip = findElements(
      element,
      (el) => el.props?.accessibilityLabel === 'Open Personal Space'
    )[0];
    expect(activeSpaceChip).toBeDefined();
    activeSpaceChip.props.onPress();
    expect(onSelectSpace).toHaveBeenCalledWith('space-1');
  });

  it('creates a note and selects it for editing', async () => {
    const onSelectNote = vi.fn();
    const element = renderNotesGridScreen({
      onSelectNote,
      onLogout: vi.fn(),
      spaces: mockSpaces,
    });

    const createButton = findElements(
      element,
      (el) => el.props?.accessibilityLabel === 'Create note'
    )[0];

    await createButton.props.onPress();

    expect(MobileApiClient.createNote).toHaveBeenCalledWith('New Note', undefined, null);
    expect(onSelectNote).toHaveBeenCalledWith({ id: 'new-1', title: 'New Note' });
  });

  it('searches notes and shows the empty-results message', async () => {
    const props = {
      onSelectNote: vi.fn(),
      onLogout: vi.fn(),
      spaces: mockSpaces,
    };
    const element = renderNotesGridScreen(props);
    effectCallbacks[0]?.();
    await Promise.resolve();

    const searchBar = findElements(
      element,
      (el) => el.type?.name === 'MobileSearchBar'
    )[0];
    await searchBar.props.onSearch('missing note');

    const rerendered = renderNotesGridScreen(props);
    const list = findElements(rerendered, (el) => el.type === 'FlatList')[0];

    expect(MobileApiClient.searchNotes).toHaveBeenCalledWith('missing note');
    expect(list.props.data).toEqual([]);
    expect(findElements(list.props.ListEmptyComponent, (el) =>
      el.type === 'Text' && el.props?.children === 'No matching notes found'
    )[0]).toBeDefined();
  });

  it('shows a visible focus treatment on header actions', () => {
    const props = {
      onSelectNote: vi.fn(),
      onLogout: vi.fn(),
      onToggleSideMenu: vi.fn(),
      spaces: mockSpaces,
    };
    const initial = renderNotesGridScreen(props);
    const menuButton = findElements(
      initial,
      (el) => el.props?.accessibilityLabel === 'Open menu'
    )[0];

    expect(menuButton.props.onFocus).toEqual(expect.any(Function));
    menuButton.props.onFocus();

    const focusedButton = findElements(
      renderNotesGridScreen(props),
      (el) => el.props?.accessibilityLabel === 'Open menu'
    )[0];

    expect(getElementStyle(focusedButton)).toMatchObject({
      borderWidth: 3,
      borderColor: '#176f8a',
    });

    focusedButton.props.onBlur();
    const blurredButton = findElements(
      renderNotesGridScreen(props),
      (el) => el.props?.accessibilityLabel === 'Open menu'
    )[0];
    expect(getElementStyle(blurredButton).borderWidth).toBeUndefined();
  });

  it('shows a visible focus treatment on folder chips', () => {
    const props = {
      onSelectNote: vi.fn(),
      onLogout: vi.fn(),
      spaces: mockSpaces,
      onSelectSpace: vi.fn(),
    };
    const initial = renderNotesGridScreen(props);
    const folderChip = findElements(
      initial,
      (el) => el.props?.accessibilityLabel === 'Open Personal Space'
    )[0];

    expect(folderChip.props.onFocus).toEqual(expect.any(Function));
    folderChip.props.onFocus();

    const focusedChip = findElements(
      renderNotesGridScreen(props),
      (el) => el.props?.accessibilityLabel === 'Open Personal Space'
    )[0];
    expect(focusedChip.props.accessibilityState.selected).toBe(false);
    expect(getElementStyle(focusedChip)).toMatchObject({
      borderWidth: 3,
      borderColor: '#176f8a',
    });
    focusedChip.props.onBlur();
    const blurredChip = findElements(
      renderNotesGridScreen(props),
      (el) => el.props?.accessibilityLabel === 'Open Personal Space'
    )[0];
    expect(getElementStyle(blurredChip).borderWidth).toBe(1);
  });

  it('shows and clears visible focus on the create-note button', () => {
    const props = {
      onSelectNote: vi.fn(),
      onLogout: vi.fn(),
      spaces: mockSpaces,
    };
    const initial = renderNotesGridScreen(props);
    const createButton = findElements(
      initial,
      (el) => el.props?.accessibilityLabel === 'Create note'
    )[0];

    expect(createButton.props.onFocus).toEqual(expect.any(Function));
    createButton.props.onFocus();

    const focusedButton = findElements(
      renderNotesGridScreen(props),
      (el) => el.props?.accessibilityLabel === 'Create note'
    )[0];
    expect(getElementStyle(focusedButton)).toMatchObject({
      borderWidth: 3,
      borderColor: '#176f8a',
    });

    focusedButton.props.onBlur();
    const blurredButton = findElements(
      renderNotesGridScreen(props),
      (el) => el.props?.accessibilityLabel === 'Create note'
    )[0];
    expect(getElementStyle(blurredButton).borderWidth).toBeUndefined();
  });

  it('shows and clears visible focus on move-space and cancel buttons', async () => {
    const props = {
      onSelectNote: vi.fn(),
      onLogout: vi.fn(),
      spaces: mockSpaces,
    };
    const note: any = { id: 'note-to-move', title: 'Move me', spaceId: null };
    renderNotesGridScreen(props);
    effectCallbacks[0]?.();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const list = findElements(
      renderNotesGridScreen(props),
      (el) => el.type === 'FlatList'
    )[0];
    const renderedNote = list.props.renderItem({ item: note });
    const moveButton = findElements(
      renderedNote,
      (el) => el.props?.accessibilityLabel === 'Move note to space'
    )[0];
    expect(moveButton).toBeDefined();
    moveButton.props.onPress();

    const modal = findElements(
      renderNotesGridScreen(props),
      (el) => el.type === 'Modal'
    )[0];
    const backdrop = findElements(
      modal,
      (el) => el.props?.accessibilityLabel === 'Close move note dialog'
    )[0];
    expect(backdrop.props.onFocus).toEqual(expect.any(Function));
    backdrop.props.onFocus();
    const focusedBackdrop = findElements(
      renderNotesGridScreen(props),
      (el) => el.props?.accessibilityLabel === 'Close move note dialog'
    )[0];
    expect(getElementStyle(focusedBackdrop)).toMatchObject({
      borderWidth: 3,
      borderColor: '#176f8a',
    });
    focusedBackdrop.props.onBlur();

    const generalTarget = findElements(
      modal,
      (el) => el.props?.accessibilityLabel === 'Move to No Space (General)'
    )[0];
    expect(generalTarget.props.accessibilityState.selected).toBe(true);
    generalTarget.props.onFocus();
    const focusedGeneralTarget = findElements(
      renderNotesGridScreen(props),
      (el) => el.props?.accessibilityLabel === 'Move to No Space (General)'
    )[0];
    expect(focusedGeneralTarget.props.accessibilityState.selected).toBe(true);
    expect(getElementStyle(focusedGeneralTarget)).toMatchObject({
      borderWidth: 3,
      borderColor: '#ffffff',
    });
    focusedGeneralTarget.props.onBlur();

    const targetButton = findElements(
      modal,
      (el) => el.props?.accessibilityLabel === 'Move to Personal Space'
    )[0];
    expect(targetButton.props.onFocus).toEqual(expect.any(Function));
    targetButton.props.onFocus();

    const focusedTarget = findElements(
      renderNotesGridScreen(props),
      (el) => el.props?.accessibilityLabel === 'Move to Personal Space'
    )[0];
    expect(focusedTarget.props.accessibilityState.selected).toBe(false);
    expect(getElementStyle(focusedTarget)).toMatchObject({
      borderWidth: 3,
      borderColor: '#176f8a',
    });

    focusedTarget.props.onBlur();
    const blurredTarget = findElements(
      renderNotesGridScreen(props),
      (el) => el.props?.accessibilityLabel === 'Move to Personal Space'
    )[0];
    expect(getElementStyle(blurredTarget).borderWidth).toBeUndefined();

    const cancelButton = findElements(
      renderNotesGridScreen(props),
      (el) => el.props?.accessibilityLabel === 'Cancel move'
    )[0];
    expect(cancelButton.props.onFocus).toEqual(expect.any(Function));
    cancelButton.props.onFocus();

    const focusedCancel = findElements(
      renderNotesGridScreen(props),
      (el) => el.props?.accessibilityLabel === 'Cancel move'
    )[0];
    expect(getElementStyle(focusedCancel)).toMatchObject({
      borderWidth: 3,
      borderColor: '#176f8a',
    });
    focusedCancel.props.onBlur();
    const blurredCancel = findElements(
      renderNotesGridScreen(props),
      (el) => el.props?.accessibilityLabel === 'Cancel move'
    )[0];
    expect(getElementStyle(blurredCancel).borderWidth).toBeUndefined();
  });
});
