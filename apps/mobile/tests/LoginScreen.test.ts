import { beforeEach, describe, expect, it, vi } from 'vitest';

let stateStore: unknown[] = [];
let stateIndex = 0;

const themeMock = vi.hoisted(() => ({
  isDark: false,
  colors: {
    background: '#e5f1f5',
    surface: '#ffffff',
    border: '#d3e2e8',
    text: '#17252d',
    textSecondary: '#60737c',
    textMuted: '#60737c',
    inputBg: '#e5f1f5',
    buttonBg: '#176f8a',
    buttonText: '#ffffff',
  },
}));

vi.mock('react', async () => {
  const actual: any = await vi.importActual('react');
  const useState = (initialValue: unknown) => {
    const index = stateIndex++;
    if (stateStore[index] === undefined) stateStore[index] = initialValue;
    return [stateStore[index], (value: unknown) => { stateStore[index] = value; }];
  };
  const useEffect = vi.fn();
  return {
    ...actual,
    default: { ...actual.default, useState, useEffect },
    useState,
    useEffect,
  };
});

vi.mock('react-native', () => ({
  View: 'View',
  Text: 'Text',
  TextInput: 'TextInput',
  TouchableOpacity: 'TouchableOpacity',
  ScrollView: 'ScrollView',
  Image: 'Image',
  ActivityIndicator: 'ActivityIndicator',
  Alert: { alert: vi.fn() },
  StyleSheet: { create: (styles: unknown) => styles },
}));

vi.mock('../src/context/ThemeContext', () => ({
  useTheme: () => ({ isDark: themeMock.isDark, colors: themeMock.colors }),
}));

vi.mock('../src/api/mobileClient', () => ({ MobileApiClient: {} }));
vi.mock('../src/storage/authStorage', () => ({
  saveToken: vi.fn(),
  saveServerUrl: vi.fn(),
  saveUsername: vi.fn(),
  getServerUrl: vi.fn(),
}));
vi.mock('../assets/logo.png', () => ({ default: 'logo' }));

import { LoginScreen } from '../src/screens/LoginScreen';

function findElements(element: any, predicate: (node: any) => boolean): any[] {
  if (!element) return [];
  if (Array.isArray(element)) return element.flatMap((item) => findElements(item, predicate));
  if (typeof element !== 'object') return [];
  const matches = predicate(element) ? [element] : [];
  return matches.concat(findElements(element.props?.children, predicate));
}

function flattenStyle(style: any): Record<string, unknown> {
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flattenStyle));
  return style && typeof style === 'object' ? style : {};
}

function assertLoginPalette(expected: Record<string, string>) {
  stateIndex = 0;
  const tree = LoginScreen({ onLoginSuccess: vi.fn() });
  const scrollView = findElements(tree, (node) => node.type === 'ScrollView')[0];
  const card = findElements(tree, (node) => node.type === 'View')[0];
  const title = findElements(tree, (node) => node.type === 'Text' && node.props.children === 'NoteBook')[0];
  const subtitle = findElements(tree, (node) => node.type === 'Text' && node.props.children === 'Connect to your MonsterASP host')[0];
  const label = findElements(tree, (node) => node.type === 'Text' && node.props.children === 'Server URL')[0];
  const input = findElements(tree, (node) => node.type === 'TextInput')[0];
  const signInButton = findElements(tree, (node) => (
    node.type === 'TouchableOpacity' &&
    findElements(node.props.children, (child) => child.props?.children === 'Sign In').length > 0
  ))[0];
  const buttonText = findElements(signInButton, (node) => node.type === 'Text' && node.props.children === 'Sign In')[0];

  expect(flattenStyle(scrollView.props.contentContainerStyle).backgroundColor).toBe(expected.background);
  expect(flattenStyle(card.props.style)).toMatchObject({ backgroundColor: expected.surface, borderColor: expected.border });
  expect(flattenStyle(title.props.style).color).toBe(expected.text);
  expect(flattenStyle(subtitle.props.style).color).toBe(expected.textMuted);
  expect(flattenStyle(label.props.style).color).toBe(expected.textSecondary);
  expect(flattenStyle(input.props.style)).toMatchObject({
    backgroundColor: expected.inputBg,
    borderColor: expected.border,
    color: expected.text,
  });
  expect(flattenStyle(signInButton.props.style).backgroundColor).toBe(expected.buttonBg);
  expect(flattenStyle(buttonText.props.style).color).toBe(expected.buttonText);
}

describe('LoginScreen theme appearance', () => {
  beforeEach(() => {
    stateStore = [];
    stateIndex = 0;
  });

  it('preserves the original light login palette', () => {
    themeMock.isDark = false;
    assertLoginPalette({
      background: '#fafaf9',
      surface: '#ffffff',
      border: '#e7e5e4',
      text: '#1c1917',
      textSecondary: '#44403c',
      textMuted: '#78716c',
      inputBg: '#f5f5f4',
      buttonBg: '#1c1917',
      buttonText: '#ffffff',
    });
  });

  it('preserves the original dark login palette', () => {
    themeMock.isDark = true;
    assertLoginPalette({
      background: '#0c0a09',
      surface: '#1c1917',
      border: '#292524',
      text: '#f5f5f4',
      textSecondary: '#d6d3d1',
      textMuted: '#a8a29e',
      inputBg: '#292524',
      buttonBg: '#f5f5f4',
      buttonText: '#1c1917',
    });
  });
});
