import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { ANCHOR_ACCENTS, ANCHOR_LIGHT_COLORS } from '@notebook/shared';
import { MobileSideMenu } from '../src/components/MobileSideMenu';
import { fontFamilies } from '../src/theme/fonts';

let stateStore: any[] = [];
let stateIndex = 0;

const mockToggleTheme = vi.fn();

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

// Mock expo-secure-store (transitive dependency via MobileAvatar -> authStorage)
vi.mock('expo-secure-store', () => ({
  setItemAsync: vi.fn(),
  getItemAsync: vi.fn().mockResolvedValue(null),
  deleteItemAsync: vi.fn(),
}));

// Mock ThemeContext
vi.mock('../src/context/ThemeContext', () => ({
  useTheme: () => ({
    isDark: false,
    toggleTheme: mockToggleTheme,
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
    },
  }),
}));

// Mock react-native
vi.mock('react-native', () => {
  const React = require('react');
  return {
    View: (props: any) => React.createElement('View', props, props.children),
    ScrollView: (props: any) => React.createElement('ScrollView', props, props.children),
    Text: (props: any) => React.createElement('Text', props, props.children),
    Image: (props: any) => React.createElement('Image', props),
    TouchableOpacity: (props: any) => React.createElement('TouchableOpacity', props, props.children),
    Modal: (props: any) => React.createElement('Modal', props, props.children),
    Dimensions: {
      get: () => ({ width: 375, height: 812 }),
    },
    StyleSheet: {
      create: (styles: any) => styles,
      absoluteFillObject: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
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

function renderSideMenu(props: any) {
  stateIndex = 0;
  return MobileSideMenu(props);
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

describe('MobileSideMenu', () => {
  beforeEach(() => {
    stateStore = [];
    stateIndex = 0;
    mockToggleTheme.mockClear();
  });

  it('returns null when isOpen is false', () => {
    const result = renderSideMenu({
      isOpen: false,
      onClose: vi.fn(),
      onNavigate: vi.fn(),
      currentScreen: 'notes',
    });
    expect(result).toBeNull();
  });

  it('uses Anchor colors.sidebar background on the drawer', () => {
    const element = renderSideMenu({
      isOpen: true,
      onClose: vi.fn(),
      onNavigate: vi.fn(),
      currentScreen: 'notes',
    });

    const drawer = findElements(
      element,
      (el) => getElementStyle(el).borderRightWidth === 1
    )[0];
    expect(drawer).toBeDefined();
    expect(getElementStyle(drawer)).toMatchObject({
      backgroundColor: ANCHOR_LIGHT_COLORS.sidebar,
      borderRightColor: ANCHOR_LIGHT_COLORS.divider,
    });
  });

  it('renders Modal with NoteBook brand and nav items when isOpen is true', () => {
    const element = renderSideMenu({
      isOpen: true,
      onClose: vi.fn(),
      onNavigate: vi.fn(),
      currentScreen: 'notes',
    });

    expect(element).not.toBeNull();
    const texts = findElements(element, (el) => typeof el.props?.children === 'string').map(
      (el) => el.props.children
    );
    expect(texts).toContain('NoteBook');
    expect(texts).toContain('Notes');
    expect(texts).toContain('Archive');
    expect(texts).toContain('Settings');
  });

  it('renders active nav item with high-contrast Anchor surface, border, and accentInk (no fontWeight with fontFamilies)', () => {
    const element = renderSideMenu({
      isOpen: true,
      onClose: vi.fn(),
      onNavigate: vi.fn(),
      currentScreen: 'notes',
    });

    const notesBtn = findElements(
      element,
      (el) => el.props?.accessibilityLabel === 'Notes'
    )[0];
    expect(notesBtn).toBeDefined();
    expect(getElementStyle(notesBtn)).toMatchObject({
      backgroundColor: ANCHOR_LIGHT_COLORS.surface,
      borderWidth: 1,
      borderColor: ANCHOR_LIGHT_COLORS.border,
    });

    const notesLabel = findElements(
      notesBtn,
      (el) => el.props?.children === 'Notes'
    )[0];
    expect(getElementStyle(notesLabel)).toMatchObject({
      color: ANCHOR_ACCENTS.coral.light.ink,
      fontFamily: fontFamilies.sansBold,
    });
    expect(getElementStyle(notesLabel).fontWeight).toBeUndefined();

    const archiveBtn = findElements(
      element,
      (el) => el.props?.accessibilityLabel === 'Archive'
    )[0];
    const archiveLabel = findElements(
      archiveBtn,
      (el) => el.props?.children === 'Archive'
    )[0];
    expect(getElementStyle(archiveLabel)).toMatchObject({
      color: ANCHOR_LIGHT_COLORS.muted,
      fontFamily: fontFamilies.sansMedium,
    });
    expect(getElementStyle(archiveLabel).fontWeight).toBeUndefined();
  });

  it('renders footer with username, quick Theme toggle button, and Sign out button', () => {
    const onClose = vi.fn();
    const onToggleTheme = vi.fn();
    const onLogout = vi.fn();

    const element = renderSideMenu({
      isOpen: true,
      onClose,
      onNavigate: vi.fn(),
      currentScreen: 'notes',
      username: 'alice',
      isDark: false,
      onToggleTheme,
      onLogout,
    });

    const texts = findElements(element, (el) => typeof el.props?.children === 'string').map(
      (el) => el.props.children
    );
    expect(texts).toContain('alice');

    const themeBtn = findElements(
      element,
      (el) => el.props?.accessibilityLabel === 'Theme toggle'
    )[0];
    expect(themeBtn).toBeDefined();
    themeBtn.props.onPress();
    expect(onToggleTheme).toHaveBeenCalledTimes(1);

    const signOutBtn = findElements(
      element,
      (el) => el.props?.accessibilityLabel === 'Sign out'
    )[0];
    expect(signOutBtn).toBeDefined();
    const signOutLabel = findElements(
      signOutBtn,
      (el) => el.props?.children === 'Sign out'
    )[0];
    expect(signOutLabel).toBeDefined();
    expect(getElementStyle(signOutLabel).color).toBe(ANCHOR_LIGHT_COLORS.danger);

    signOutBtn.props.onPress();
    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('falls back to useTheme toggleTheme when onToggleTheme prop is omitted', () => {
    const element = renderSideMenu({
      isOpen: true,
      onClose: vi.fn(),
      onNavigate: vi.fn(),
      currentScreen: 'notes',
    });

    const themeBtn = findElements(
      element,
      (el) => el.props?.accessibilityLabel === 'Theme toggle'
    )[0];
    expect(themeBtn).toBeDefined();
    themeBtn.props.onPress();
    expect(mockToggleTheme).toHaveBeenCalledTimes(1);
  });

  it('renders Light toggle label when isDark is true and wires spaces tree + count', () => {
    const onSelectSpace = vi.fn();
    const onNavigate = vi.fn();
    const onClose = vi.fn();
    const spaces = [
      { id: 's1', name: 'Work', parentSpaceId: null, position: 0, createdAt: '' },
      { id: 's2', name: 'Personal', parentSpaceId: null, position: 1, createdAt: '' },
    ];

    const element = renderSideMenu({
      isOpen: true,
      onClose,
      onNavigate,
      currentScreen: 'archive',
      isDark: true,
      spaces,
      activeSpaceId: 's1',
      onSelectSpace,
    });

    const texts = findElements(element, (el) => typeof el.props?.children === 'string').map(
      (el) => el.props.children
    );
    expect(texts).toContain('☀️ Light');

    const spaceSelector = findElements(
      element,
      (el) => el.props?.spaces === spaces && typeof el.props?.onSelectSpace === 'function'
    )[0];
    expect(spaceSelector).toBeDefined();

    spaceSelector.props.onSelectSpace('s2');
    expect(onSelectSpace).toHaveBeenCalledWith('s2');
    expect(onNavigate).toHaveBeenCalledWith('notes');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('triggers onClose when close button is pressed', () => {
    const onClose = vi.fn();
    const element = renderSideMenu({
      isOpen: true,
      onClose,
      onNavigate: vi.fn(),
      currentScreen: 'notes',
    });

    const closeBtn = findElements(
      element,
      (el) => el.props?.accessibilityLabel === 'Close menu'
    )[0];
    expect(closeBtn).toBeDefined();
    closeBtn.props.onPress();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('triggers onClose when backdrop is pressed', () => {
    const onClose = vi.fn();
    const element = renderSideMenu({
      isOpen: true,
      onClose,
      onNavigate: vi.fn(),
      currentScreen: 'notes',
    });

    const backdrop = findElements(
      element,
      (el) => el.props?.accessibilityLabel === 'Close menu backdrop'
    )[0];
    expect(backdrop).toBeDefined();
    backdrop.props.onPress();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('triggers onNavigate and onClose when Archive nav item is pressed', () => {
    const onClose = vi.fn();
    const onNavigate = vi.fn();
    const element = renderSideMenu({
      isOpen: true,
      onClose,
      onNavigate,
      currentScreen: 'notes',
    });

    const archiveItem = findElements(
      element,
      (el) => el.props?.accessibilityLabel === 'Archive'
    )[0];
    expect(archiveItem).toBeDefined();
    archiveItem.props.onPress();

    expect(onNavigate).toHaveBeenCalledWith('archive');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('triggers onNavigate and onClose when Settings nav item is pressed', () => {
    const onClose = vi.fn();
    const onNavigate = vi.fn();
    const element = renderSideMenu({
      isOpen: true,
      onClose,
      onNavigate,
      currentScreen: 'notes',
    });

    const settingsItem = findElements(
      element,
      (el) => el.props?.accessibilityLabel === 'Settings'
    )[0];
    expect(settingsItem).toBeDefined();
    settingsItem.props.onPress();

    expect(onNavigate).toHaveBeenCalledWith('settings');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows visible focus on the close, navigation, backdrop, and footer controls', () => {
    const props = {
      isOpen: true,
      onClose: vi.fn(),
      onNavigate: vi.fn(),
      currentScreen: 'notes' as const,
      onToggleTheme: vi.fn(),
      onLogout: vi.fn(),
    };
    const initial = renderSideMenu(props);
    const closeButton = findElements(
      initial,
      (el) => el.props?.accessibilityLabel === 'Close menu'
    )[0];

    expect(closeButton.props.onFocus).toEqual(expect.any(Function));
    closeButton.props.onFocus();

    const focusedClose = findElements(
      renderSideMenu(props),
      (el) => el.props?.accessibilityLabel === 'Close menu'
    )[0];
    expect(getElementStyle(focusedClose)).toMatchObject({
      borderWidth: 3,
      borderColor: ANCHOR_ACCENTS.coral.light.strong,
    });
    focusedClose.props.onBlur();
    const blurredClose = findElements(
      renderSideMenu(props),
      (el) => el.props?.accessibilityLabel === 'Close menu'
    )[0];
    expect(getElementStyle(blurredClose).borderWidth).toBeUndefined();

    const notesButton = findElements(
      renderSideMenu(props),
      (el) => el.props?.accessibilityLabel === 'Notes'
    )[0];
    expect(notesButton.props.onFocus).toEqual(expect.any(Function));
    notesButton.props.onFocus();

    const focusedNotes = findElements(
      renderSideMenu(props),
      (el) => el.props?.accessibilityLabel === 'Notes'
    )[0];
    expect(focusedNotes.props.accessibilityState.selected).toBe(true);
    expect(getElementStyle(focusedNotes)).toMatchObject({
      borderWidth: 3,
      borderColor: ANCHOR_ACCENTS.coral.light.ink,
    });
    focusedNotes.props.onBlur();
    const blurredNotes = findElements(
      renderSideMenu(props),
      (el) => el.props?.accessibilityLabel === 'Notes'
    )[0];
    expect(blurredNotes.props.accessibilityState.selected).toBe(true);
    expect(getElementStyle(blurredNotes).borderWidth).toBe(1);

    const backdrop = findElements(
      renderSideMenu(props),
      (el) => el.props?.accessibilityLabel === 'Close menu backdrop'
    )[0];
    backdrop.props.onFocus();
    const focusedBackdrop = findElements(
      renderSideMenu(props),
      (el) => el.props?.accessibilityLabel === 'Close menu backdrop'
    )[0];
    expect(getElementStyle(focusedBackdrop)).toMatchObject({
      borderWidth: 3,
      borderColor: ANCHOR_ACCENTS.coral.light.strong,
    });

    const themeToggle = findElements(
      renderSideMenu(props),
      (el) => el.props?.accessibilityLabel === 'Theme toggle'
    )[0];
    themeToggle.props.onFocus();
    const focusedThemeToggle = findElements(
      renderSideMenu(props),
      (el) => el.props?.accessibilityLabel === 'Theme toggle'
    )[0];
    expect(getElementStyle(focusedThemeToggle)).toMatchObject({
      borderWidth: 3,
      borderColor: ANCHOR_ACCENTS.coral.light.strong,
    });
  });
});
