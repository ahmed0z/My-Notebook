import { beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { KEEP_HEX_LIST, NoteDto, resolveNotePalette } from '@notebook/shared';
import { MobileApiClient } from '../src/api/mobileClient';
import { ArchiveScreen } from '../src/screens/ArchiveScreen';
import { NoteDetailScreen } from '../src/screens/NoteDetailScreen';
import { SettingsScreen } from '../src/screens/SettingsScreen';
import { saveToken } from '../src/storage/authStorage';

let mockStateStore: any[] = [];
let mockStateIndex = 0;
let mockRefStore: any[] = [];
let mockRefIndex = 0;

vi.mock('react', async () => {
  const actual: any = await vi.importActual('react');
  const useState = (initial: any) => {
    const index = mockStateIndex++;
    if (!(index in mockStateStore)) {
      mockStateStore[index] = typeof initial === 'function' ? initial() : initial;
    }
    return [
      mockStateStore[index],
      (value: any) => {
        mockStateStore[index] =
          typeof value === 'function' ? value(mockStateStore[index]) : value;
      },
    ];
  };
  const useRef = (initial: any) => {
    const index = mockRefIndex++;
    if (!(index in mockRefStore)) mockRefStore[index] = { current: initial };
    return mockRefStore[index];
  };
  const useEffect = () => {};
  const useCallback = (callback: any) => callback;

  return {
    ...actual,
    default: { ...actual.default, useState, useRef, useEffect, useCallback },
    useState,
    useRef,
    useEffect,
    useCallback,
  };
});

vi.mock('react-native', async () => {
  const ReactActual: any = await vi.importActual('react');
  const host = (name: string) => (props: any) =>
    ReactActual.createElement(name, props, props.children);
  return {
    View: host('View'),
    Text: host('Text'),
    TextInput: host('TextInput'),
    TouchableOpacity: host('TouchableOpacity'),
    ScrollView: host('ScrollView'),
    KeyboardAvoidingView: host('KeyboardAvoidingView'),
    FlatList: (props: any) =>
      ReactActual.createElement(
        'FlatList',
        props,
        (props.data || []).map((item: any, index: number) =>
          ReactActual.createElement(
            ReactActual.Fragment,
            { key: item.id },
            props.renderItem?.({ item, index }),
          ),
        ),
      ),
    ActivityIndicator: host('ActivityIndicator'),
    RefreshControl: host('RefreshControl'),
    Modal: host('Modal'),
    Platform: { OS: 'ios' },
    StyleSheet: {
      create: (styles: any) => styles,
      absoluteFillObject: {},
    },
  };
});

vi.mock('../src/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: 'light',
    isDark: false,
    accent: 'coral',
    setAccent: vi.fn(),
    colors: {
      background: '#f0f4f8',
      sidebar: '#e9eef3',
      surface: '#ffffff',
      card: '#ffffff',
      subtle: '#e8ecf1',
      text: '#2d3142',
      textSecondary: '#4f5d75',
      textMuted: '#4f5d75',
      border: '#d8dee6',
      divider: '#e6ebf1',
      fieldLine: '#788497',
      inputBg: '#ffffff',
      inverse: '#2d3142',
      onInverse: '#f5f6f8',
      overlay: 'rgba(28,31,42,0.36)',
      accent: '#cc5f2d',
      accentInk: '#a44004',
      accentText: '#ffffff',
      buttonBg: '#2d3142',
      buttonText: '#f5f6f8',
      danger: '#c0392b',
      onDanger: '#ffffff',
      warnFill: '#fdecc8',
      warnText: '#8a4b08',
      checkMark: '#ffffff',
    },
    toggleTheme: vi.fn(),
    setTheme: vi.fn(),
    getNoteCardColor: (color?: string | null) => resolveNotePalette(color, false).bg,
    getNotePalette: (color?: string | null) => resolveNotePalette(color, false),
  }),
}));

vi.mock('../src/context/SettingsContext', () => ({
  useSettings: () => ({ defaultView: 'compact', setDefaultView: vi.fn() }),
}));

vi.mock('../src/api/mobileClient', () => ({
  MobileApiClient: {
    getNotes: vi.fn().mockResolvedValue([]),
    getNote: vi.fn(),
    getSpaces: vi.fn().mockResolvedValue([]),
    updateNote: vi.fn().mockResolvedValue({}),
    deleteNote: vi.fn().mockResolvedValue({}),
    moveNote: vi.fn(),
    getProfile: vi.fn(),
    updateProfile: vi.fn().mockResolvedValue({
      token: 'updated-token',
      username: 'updated_user',
      email: 'updated@example.com',
      avatarUrl: 'shape:prism',
    }),
    changePassword: vi.fn(),
    createUser: vi.fn(),
  },
}));

vi.mock('../src/storage/authStorage', () => ({
  getUsername: vi.fn().mockResolvedValue(null),
  saveUsername: vi.fn().mockResolvedValue(undefined),
  clearUsername: vi.fn().mockResolvedValue(undefined),
  getAvatarUrl: vi.fn().mockResolvedValue(null),
  saveAvatarUrl: vi.fn().mockResolvedValue(undefined),
  getEmail: vi.fn().mockResolvedValue(null),
  saveEmail: vi.fn().mockResolvedValue(undefined),
  saveToken: vi.fn().mockResolvedValue(undefined),
  clearToken: vi.fn().mockResolvedValue(undefined),
  getServerUrl: vi.fn().mockResolvedValue('http://localhost:5000'),
  getToken: vi.fn().mockResolvedValue('test-token'),
}));

vi.mock('../src/components/MobileNoteCard', async () => {
  const ReactActual: any = await vi.importActual('react');
  return {
    MobileNoteCard: ({ note, onPress }: any) =>
      ReactActual.createElement(
        'TouchableOpacity',
        { testID: `archive-note-${note.id}`, onPress: () => onPress(note) },
        ReactActual.createElement('Text', null, note.title),
      ),
  };
});

vi.mock('../src/components/MobileAvatar', () => ({
  MobileAvatar: () => null,
  GEOMETRIC_AVATAR_PRESETS: [{ id: 'prism', value: 'shape:prism', label: 'Prism' }],
}));

vi.mock('../src/components/editor/formattingUtils', () => ({
  MobileFormattingProvider: ({ children }: any) => children,
  useMobileFormatting: () => ({
    activeState: {},
    applyStyle: vi.fn(),
    applyBgColor: vi.fn(),
    clearFormatting: vi.fn(),
    setActiveTarget: vi.fn(),
  }),
}));

vi.mock('../src/components/editor/history/useMobileNoteHistory', () => ({
  useMobileNoteHistory: () => ({
    initialize: vi.fn(),
    recordSnapshot: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
    canUndo: false,
    canRedo: false,
    markConfirmedStep: vi.fn(),
    retrySync: vi.fn(),
  }),
}));

vi.mock('../src/components/editor/MobileFormattingBar', () => ({
  MobileFormattingBar: () => null,
}));

vi.mock('../src/components/editor/MobileBlockEditor', async () => {
  const ReactActual: any = await vi.importActual('react');
  return {
    MobileBlockEditor: ({ onOpenNote }: any) =>
      ReactActual.createElement(
        'TouchableOpacity',
        { testID: 'open-linked-note', onPress: () => onOpenNote('linked-note') },
      ),
  };
});

function findElements(element: any, predicate: (element: any) => boolean): any[] {
  if (!element) return [];
  if (Array.isArray(element)) return element.flatMap((item) => findElements(item, predicate));
  if (typeof element !== 'object') return [];

  const found = predicate(element) ? [element] : [];
  if (typeof element.type === 'function') {
    return [...found, ...findElements(element.type(element.props), predicate)];
  }
  return [...found, ...findElements(element.props?.children, predicate)];
}

function findScreenElements(element: any, predicate: (element: any) => boolean): any[] {
  mockStateIndex = 0;
  mockRefIndex = 0;
  return findElements(element, predicate);
}

function hasFocusRing(style: any): boolean {
  if (Array.isArray(style)) return style.some(hasFocusRing);
  return style?.borderWidth === 3 && style?.elevation === 3;
}

function expectFocusRestoration(element: any, predicate: (node: any) => boolean) {
  const findControl = () => findScreenElements(
    element,
    (node) => ['TouchableOpacity', 'TextInput'].includes(node.type) && predicate(node),
  )[0];
  const control = findControl();
  expect(control).toBeDefined();
  expect(control.props.onFocus).toEqual(expect.any(Function));
  expect(control.props.onBlur).toEqual(expect.any(Function));

  control.props.onFocus();
  expect(hasFocusRing(findControl().props.style)).toBe(true);

  findControl().props.onBlur();
  expect(hasFocusRing(findControl().props.style)).toBe(false);
}

function resetHooks(state: any[] = []) {
  mockStateStore = state;
  mockStateIndex = 0;
  mockRefStore = [];
  mockRefIndex = 0;
}

const archivedNote: NoteDto = {
  id: 'archived-1',
  title: 'Archived note',
  color: '#ffffff',
  position: 0,
  isPinned: false,
  isArchived: true,
  createdAt: '',
  updatedAt: '',
  blocks: [],
};

const detailNote: NoteDto = {
  ...archivedNote,
  id: 'note-1',
  title: 'Current note',
  isArchived: false,
};

describe('Authenticated secondary screens', () => {
  beforeEach(() => {
    resetHooks();
    vi.clearAllMocks();
  });

  it('keeps archive back and note-selection callbacks connected', () => {
    const onBack = vi.fn();
    const onSelectNote = vi.fn();
    resetHooks([[archivedNote], false, false]);

    const element = ArchiveScreen({ onBack, onSelectNote });
    findScreenElements(element, (node) => node.props?.accessibilityLabel === 'Back to notes')[0]
      .props.onPress();
    findScreenElements(element, (node) => node.props?.testID === 'archive-note-archived-1')[0]
      .props.onPress();

    expect(onBack).toHaveBeenCalledOnce();
    expect(onSelectNote).toHaveBeenCalledWith(archivedNote);
  });

  it('notifies the profile update callback after a successful profile save', async () => {
    const onProfileUpdated = vi.fn();
    resetHooks([
      'stored_user',
      'new_username',
      'new@example.com',
      'shape:prism',
      false,
      null,
    ]);

    const element = SettingsScreen({ onBack: vi.fn(), onProfileUpdated });
    const saveButton = findScreenElements(
      element,
      (node) => node.props?.testID === 'save-profile-submit',
    )[0];
    await saveButton.props.onPress();

    expect(MobileApiClient.updateProfile).toHaveBeenCalledWith({
      username: 'new_username',
      email: 'new@example.com',
      avatarUrl: 'shape:prism',
    });
    expect(saveToken).toHaveBeenCalledWith('updated-token');
    expect(onProfileUpdated).toHaveBeenCalledWith({
      username: 'updated_user',
      email: 'updated@example.com',
      avatarUrl: 'shape:prism',
    });
  });

  it('uses semantic theme roles for settings actions and the note-detail frame', () => {
    resetHooks();
    const settings = SettingsScreen({ onBack: vi.fn() });
    const saveButton = findScreenElements(
      settings,
      (node) => node.props?.testID === 'save-profile-submit',
    )[0];
    expect(saveButton.props.style.at(-1)).toEqual({ backgroundColor: '#2d3142' });

    resetHooks(['note-1', detailNote, [], [], false, false, false, false]);
    const detail = NoteDetailScreen({ noteId: 'note-1', onBack: vi.fn() });
    const editorFrame = findScreenElements(
      detail,
      (node) => node.type === 'KeyboardAvoidingView',
    )[0];
    expect(editorFrame.props.style.at(-1)).toEqual({ borderColor: '#d8dfe6' });
  });

  it('keeps note-detail back and linked-note callbacks connected', async () => {
    const onBack = vi.fn();
    const onOpenNote = vi.fn();
    resetHooks(['note-1', detailNote, [], [], false, false, false, false]);

    const element = NoteDetailScreen({ noteId: 'note-1', onBack, onOpenNote });
    findScreenElements(element, (node) => node.props?.accessibilityLabel === 'Back to notes')[0]
      .props.onPress();
    const linkedNoteButton = findScreenElements(
      element,
      (node) => node.props?.testID === 'open-linked-note',
    )[0];
    expect(linkedNoteButton).toBeDefined();
    await linkedNoteButton.props.onPress();

    expect(onBack).toHaveBeenCalledOnce();
    expect(MobileApiClient.getNotes).toHaveBeenCalledOnce();
    expect(onOpenNote).toHaveBeenCalledWith('linked-note');
  });

  it('shows and restores keyboard focus on archive and settings controls', () => {
    resetHooks([[archivedNote], false, false]);
    const archive = ArchiveScreen({
      onBack: vi.fn(),
      onSelectNote: vi.fn(),
      onToggleSideMenu: vi.fn(),
    });
    expectFocusRestoration(
      archive,
      (node) => node.props?.accessibilityLabel === 'Back to notes',
    );
    expectFocusRestoration(
      archive,
      (node) => node.props?.accessibilityLabel === 'Open menu',
    );

    resetHooks();
    const settings = SettingsScreen({ onBack: vi.fn(), onToggleSideMenu: vi.fn() });
    expectFocusRestoration(
      settings,
      (node) => node.props?.accessibilityLabel === 'Back to notes',
    );
    expectFocusRestoration(
      settings,
      (node) => node.props?.accessibilityLabel === 'Open menu',
    );
    expectFocusRestoration(
      settings,
      (node) => node.props?.testID === 'theme-option-light',
    );
    expect(
      findScreenElements(
        settings,
        (node) => node.type === 'TouchableOpacity' && node.props?.testID === 'theme-option-light',
      )[0].props.accessibilityState.selected,
    ).toBe(true);
    expectFocusRestoration(
      settings,
      (node) => node.props?.testID === 'profile-username-input',
    );
  });

  it('shows and restores keyboard focus on note-detail header and title controls', () => {
    resetHooks(['note-1', detailNote, [], [], false, false, false, false]);
    const detail = NoteDetailScreen({ noteId: 'note-1', onBack: vi.fn() });
    expectFocusRestoration(
      detail,
      (node) => node.props?.accessibilityLabel === 'Back to notes',
    );
    expectFocusRestoration(
      detail,
      (node) => node.props?.testID === 'toggle-formatting-bar-btn',
    );
    expectFocusRestoration(
      detail,
      (node) => node.props?.accessibilityLabel === 'Note title',
    );
  });

  it('opens color picker with Anchor palette swatches and persists original Keep hex', async () => {
    resetHooks(['note-1', detailNote, [], [], false, false, false, false, false]);
    const detail = NoteDetailScreen({ noteId: 'note-1', onBack: vi.fn() });

    const colorBtn = findScreenElements(
      detail,
      (node) => node.props?.testID === 'note-color-btn',
    )[0];
    expect(colorBtn).toBeDefined();
    colorBtn.props.onPress();

    const swatches = findScreenElements(
      detail,
      (node) =>
        node.type === 'TouchableOpacity' &&
        typeof node.props?.testID === 'string' &&
        node.props.testID.startsWith('note-color-swatch-'),
    );
    expect(swatches).toHaveLength(KEEP_HEX_LIST.length);

    const yellowSwatch = swatches.find((s) => s.props.testID === 'note-color-swatch-#fff8b8');
    expect(yellowSwatch).toBeDefined();
    expect(yellowSwatch.props.accessibilityLabel).toBe('Set note color Yellow');
    const flatten = (style: any): Record<string, any> =>
      Array.isArray(style) ? Object.assign({}, ...style.filter(Boolean).map(flatten)) : style || {};
    const expectedYellow = resolveNotePalette('#fff8b8', false);
    expect(flatten(yellowSwatch.props.style)).toMatchObject({
      backgroundColor: expectedYellow.bg,
      borderColor: expectedYellow.border,
    });

    await yellowSwatch.props.onPress();
    expect(MobileApiClient.updateNote).toHaveBeenCalledWith('note-1', { color: '#fff8b8' });
  });

  it('toggles note archive state and ignores invalid updatedAt timestamps', async () => {
    resetHooks([
      'note-1',
      { ...detailNote, isArchived: false, updatedAt: 'not-a-date' },
      [],
      [],
      false,
      false,
      false,
      false,
      false,
    ]);
    const detail = NoteDetailScreen({ noteId: 'note-1', onBack: vi.fn() });

    const texts = findScreenElements(detail, (node) => typeof node.props?.children === 'string').map(
      (node) => node.props.children,
    );
    expect(texts.some((t) => String(t).includes('Invalid Date'))).toBe(false);

    const archiveBtn = findScreenElements(
      detail,
      (node) => node.props?.accessibilityLabel === 'Archive note',
    )[0];
    expect(archiveBtn).toBeDefined();
    await archiveBtn.props.onPress();
    expect(MobileApiClient.updateNote).toHaveBeenCalledWith('note-1', { isArchived: true });

    vi.mocked(MobileApiClient.updateNote).mockClear();
    resetHooks([
      'note-1',
      { ...detailNote, isArchived: true },
      [],
      [],
      false,
      false,
      false,
      false,
      false,
    ]);
    const archivedDetail = NoteDetailScreen({ noteId: 'note-1', onBack: vi.fn() });
    const unarchiveBtn = findScreenElements(
      archivedDetail,
      (node) => node.props?.accessibilityLabel === 'Unarchive note',
    )[0];
    expect(unarchiveBtn).toBeDefined();
    await unarchiveBtn.props.onPress();
    expect(MobileApiClient.updateNote).toHaveBeenCalledWith('note-1', { isArchived: false });
  });
});
