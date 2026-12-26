import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { NotesGridScreen } from '../src/screens/NotesGridScreen';
import { MobileApiClient } from '../src/api/mobileClient';
import { SpaceDto, ANCHOR_LIGHT_COLORS, ANCHOR_ACCENTS, resolveNotePalette } from '@notebook/shared';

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
      background: ANCHOR_LIGHT_COLORS.page,
      sidebar: ANCHOR_LIGHT_COLORS.sidebar,
      surface: ANCHOR_LIGHT_COLORS.surface,
      card: ANCHOR_LIGHT_COLORS.surface,
      subtle: ANCHOR_LIGHT_COLORS.subtle,
      text: ANCHOR_LIGHT_COLORS.text,
      textSecondary: ANCHOR_LIGHT_COLORS.muted,
      textMuted: ANCHOR_LIGHT_COLORS.muted,
      border: ANCHOR_LIGHT_COLORS.border,
      divider: ANCHOR_LIGHT_COLORS.divider,
      fieldLine: ANCHOR_LIGHT_COLORS.fieldLine,
      inputBg: ANCHOR_LIGHT_COLORS.surface,
      inverse: ANCHOR_LIGHT_COLORS.inverse,
      onInverse: ANCHOR_LIGHT_COLORS.onInverse,
      overlay: ANCHOR_LIGHT_COLORS.overlay,
      buttonBg: ANCHOR_LIGHT_COLORS.inverse,
      buttonText: ANCHOR_LIGHT_COLORS.onInverse,
      accent: ANCHOR_ACCENTS.coral.light.strong,
      accentInk: ANCHOR_ACCENTS.coral.light.ink,
      accentText: ANCHOR_LIGHT_COLORS.checkMark,
      checkMark: ANCHOR_LIGHT_COLORS.checkMark,
      danger: ANCHOR_LIGHT_COLORS.danger,
      onDanger: ANCHOR_LIGHT_COLORS.onDanger,
      added: ANCHOR_LIGHT_COLORS.added,
      removed: ANCHOR_LIGHT_COLORS.removed,
    },
    getNotePalette: (color?: string | null, dark?: boolean) => resolveNotePalette(color, Boolean(dark)),
    getNoteCardColor: (color?: string | null, dark?: boolean) => resolveNotePalette(color, Boolean(dark)).bg,
  }),
}));

vi.mock('react-native', () => {
  const React = require('react');
  return {
    View: (props: any) => React.createElement('View', props, props.children),
    KeyboardAvoidingView: (props: any) => React.createElement('KeyboardAvoidingView', props, props.children),
    Platform: { OS: 'ios' },
    Text: (props: any) => React.createElement('Text', props, props.children),
    TextInput: (props: any) => React.createElement('TextInput', props, props.children),
    Image: (props: any) => React.createElement('Image', props),
    FlatList: (props: any) => React.createElement('FlatList', props, props.ListHeaderComponent),
    TouchableOpacity: (props: any) => React.createElement('TouchableOpacity', props, props.children),
    ActivityIndicator: (props: any) => React.createElement('ActivityIndicator', props, props.children),
    RefreshControl: (props: any) => React.createElement('RefreshControl', props, props.children),
    Modal: (props: any) => React.createElement('Modal', props, props.children),
    ScrollView: (props: any) => React.createElement('ScrollView', props, props.children),
    Alert: { alert: vi.fn() },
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
    createSpace: vi.fn().mockResolvedValue({ id: 'space-2', name: 'New Space', parentSpaceId: null, position: 1, createdAt: '' }),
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

  it('renders Playfair Display Notes heading, space selector trigger, menu button, floating search bar, and inverse FAB without header Sign out / Theme / Sync buttons', () => {
    const element = renderNotesGridScreen({
      onSelectNote: vi.fn(),
      onLogout: vi.fn(),
      onToggleSideMenu: vi.fn(),
      spaces: mockSpaces,
      activeSpaceId: null,
      onSelectSpace: vi.fn(),
    });

    const titleEl = findElements(element, (el) => el.type === 'Text' && el.props?.children === 'Notes')[0];
    expect(titleEl).toBeDefined();
    expect(getElementStyle(titleEl).fontFamily).toBe('PlayfairDisplay_700Bold');

    const spaceTrigger = findElements(
      element,
      (el) => el.props?.accessibilityLabel === 'Select space'
    )[0];
    expect(spaceTrigger).toBeDefined();

    const menuButton = findElements(
      element,
      (el) => el.props?.accessibilityLabel === 'Open menu'
    )[0];
    expect(menuButton).toBeDefined();

    const searchBar = findElements(
      element,
      (el) => el.type?.name === 'MobileSearchBar'
    )[0];
    expect(searchBar).toBeDefined();
    expect(searchBar.props.placeholder).toBe('Search notes');

    const fab = findElements(
      element,
      (el) => el.props?.accessibilityLabel === 'Create note'
    )[0];
    expect(fab).toBeDefined();
    expect(getElementStyle(fab)).toMatchObject({
      borderRadius: 18,
      backgroundColor: ANCHOR_LIGHT_COLORS.inverse,
    });
    const fabText = findElements(fab, (el) => el.type === 'Text' && el.props?.children === '+')[0];
    expect(getElementStyle(fabText).color).toBe(ANCHOR_LIGHT_COLORS.onInverse);

    expect(
      findElements(element, (el) => el.props?.accessibilityLabel === 'Sign out')[0]
    ).toBeUndefined();
    expect(
      findElements(element, (el) => el.props?.accessibilityLabel === 'Sync notes')[0]
    ).toBeUndefined();
    expect(
      findElements(element, (el) => el.props?.accessibilityLabel === 'Toggle theme')[0]
    ).toBeUndefined();

    const backBtn = findElements(
      element,
      (el) => el.props?.accessibilityLabel === 'Back to All Notes'
    )[0];
    expect(backBtn).toBeUndefined();
  });

  it('opens MobileSpaceSelector modal from header dropdown trigger and selects active space', () => {
    const onSelectSpace = vi.fn();
    const props = {
      onSelectNote: vi.fn(),
      onLogout: vi.fn(),
      spaces: mockSpaces,
      activeSpaceId: 'space-1',
      onSelectSpace,
    };
    const element = renderNotesGridScreen(props);

    const titleEl = findElements(
      element,
      (el) => el.type === 'Text' && el.props?.children === 'Personal Space'
    )[0];
    expect(titleEl).toBeDefined();

    const backBtn = findElements(
      element,
      (el) => el.props?.accessibilityLabel === 'Back to All Notes'
    )[0];
    expect(backBtn).toBeDefined();
    backBtn.props.onPress();
    expect(onSelectSpace).toHaveBeenCalledWith(null);

    const spaceTrigger = findElements(
      element,
      (el) => el.props?.accessibilityLabel === 'Select space'
    )[0];
    spaceTrigger.props.onPress();

    const withModal = renderNotesGridScreen(props);
    const spaceSelector = findElements(
      withModal,
      (el) => el.type?.name === 'MobileSpaceSelector'
    )[0];
    expect(spaceSelector).toBeDefined();

    const spaceOption = findElements(
      withModal,
      (el) => el.props?.accessibilityLabel === 'Select space Personal Space'
    )[0];
    expect(spaceOption).toBeDefined();
    spaceOption.props.onPress();
    expect(onSelectSpace).toHaveBeenCalledWith('space-1');
  });

  it('renders PINNED and OTHERS section headers with counts in a 2-column FlatList with pull-to-refresh', async () => {
    (MobileApiClient.getNotes as any).mockResolvedValueOnce([
      { id: 'n-pin', title: 'Pinned Note', isPinned: true, isArchived: false, spaceId: null, blocks: [] },
      { id: 'n-1', title: 'Other One', isPinned: false, isArchived: false, spaceId: null, blocks: [] },
      { id: 'n-2', title: 'Other Two', isPinned: false, isArchived: false, spaceId: null, blocks: [] },
    ]);
    const props = {
      onSelectNote: vi.fn(),
      onLogout: vi.fn(),
      spaces: mockSpaces,
    };
    renderNotesGridScreen(props);
    effectCallbacks[0]?.();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const rendered: any = renderNotesGridScreen(props);
    const list = findElements(rendered, (el) => el.type === 'FlatList')[0];
    expect(list).toBeDefined();
    expect(rendered.type?.name).toBe('KeyboardAvoidingView');
    expect(rendered.props.behavior).toBe('padding');
    expect(list.props.numColumns).toBe(2);
    expect(list.props.refreshControl).toBeDefined();
    expect(list.props.refreshControl.props.tintColor).toBe(ANCHOR_ACCENTS.coral.light.strong);
    expect(list.props.refreshControl.props.colors).toEqual([ANCHOR_ACCENTS.coral.light.strong]);
    expect(list.props.data).toHaveLength(2);

    const textValues = findElements(rendered, (el) => el.type === 'Text').map((el) =>
      Array.isArray(el.props?.children) ? el.props.children.join('') : el.props?.children
    );
    expect(textValues).toContain('PINNED 1');
    expect(textValues).toContain('OTHERS 2');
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
      borderColor: ANCHOR_ACCENTS.coral.light.strong,
    });

    focusedButton.props.onBlur();
    const blurredButton = findElements(
      renderNotesGridScreen(props),
      (el) => el.props?.accessibilityLabel === 'Open menu'
    )[0];
    expect(getElementStyle(blurredButton).borderWidth).toBe(1);
  });

  it('shows a visible focus treatment on the space selector trigger', () => {
    const props = {
      onSelectNote: vi.fn(),
      onLogout: vi.fn(),
      spaces: mockSpaces,
      onSelectSpace: vi.fn(),
    };
    const initial = renderNotesGridScreen(props);
    const trigger = findElements(
      initial,
      (el) => el.props?.accessibilityLabel === 'Select space'
    )[0];

    expect(trigger.props.onFocus).toEqual(expect.any(Function));
    trigger.props.onFocus();

    const focusedTrigger = findElements(
      renderNotesGridScreen(props),
      (el) => el.props?.accessibilityLabel === 'Select space'
    )[0];
    expect(getElementStyle(focusedTrigger)).toMatchObject({
      borderWidth: 3,
      borderColor: ANCHOR_ACCENTS.coral.light.strong,
    });
    focusedTrigger.props.onBlur();
    const blurredTrigger = findElements(
      renderNotesGridScreen(props),
      (el) => el.props?.accessibilityLabel === 'Select space'
    )[0];
    expect(getElementStyle(blurredTrigger).borderWidth).toBeUndefined();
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
      borderColor: ANCHOR_ACCENTS.coral.light.strong,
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
      borderColor: ANCHOR_ACCENTS.coral.light.strong,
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
      borderColor: ANCHOR_ACCENTS.coral.light.ink,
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
      borderColor: ANCHOR_ACCENTS.coral.light.strong,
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
      borderColor: ANCHOR_ACCENTS.coral.light.strong,
    });
    focusedCancel.props.onBlur();
    const blurredCancel = findElements(
      renderNotesGridScreen(props),
      (el) => el.props?.accessibilityLabel === 'Cancel move'
    )[0];
    expect(getElementStyle(blurredCancel).borderWidth).toBeUndefined();
  });
});
