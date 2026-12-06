import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { MobileSideMenu } from '../src/components/MobileSideMenu';

let stateStore: any[] = [];
let stateIndex = 0;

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
    colors: {
      background: '#fafaf9',
      surface: '#ffffff',
      card: '#ffffff',
      text: '#1c1917',
      textSecondary: '#44403c',
      textMuted: '#78716c',
      border: '#e7e5e4',
      accent: '#176f8a',
      accentText: '#ffffff',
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

  it('shows visible focus on the close and navigation controls', () => {
    const props = {
      isOpen: true,
      onClose: vi.fn(),
      onNavigate: vi.fn(),
      currentScreen: 'notes' as const,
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
      borderColor: '#176f8a',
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
      borderColor: '#ffffff',
    });
    focusedNotes.props.onBlur();
    const blurredNotes = findElements(
      renderSideMenu(props),
      (el) => el.props?.accessibilityLabel === 'Notes'
    )[0];
    expect(blurredNotes.props.accessibilityState.selected).toBe(true);
    expect(getElementStyle(blurredNotes).borderWidth).toBeUndefined();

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
      borderColor: '#176f8a',
    });
  });
});
