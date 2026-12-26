import { beforeEach, describe, expect, it, vi } from 'vitest';

let stateStore: unknown[] = [];
let stateIndex = 0;

const LIGHT_ANCHOR_COLORS = {
  background: '#f0f4f8',
  sidebar: '#e9eef3',
  surface: '#ffffff',
  card: '#ffffff',
  subtle: '#e8ecf1',
  border: '#d8dee6',
  divider: '#e6ebf1',
  fieldLine: '#788497',
  text: '#2d3142',
  textSecondary: '#4f5d75',
  textMuted: '#4f5d75',
  inputBg: '#ffffff',
  inverse: '#2d3142',
  onInverse: '#f5f6f8',
  accent: '#cc5f2d',
  accentInk: '#a44004',
  accentText: '#ffffff',
  buttonBg: '#2d3142',
  buttonText: '#f5f6f8',
  danger: '#c0392b',
  onDanger: '#ffffff',
};

const DARK_ANCHOR_COLORS = {
  background: '#111214',
  sidebar: '#0a0b0c',
  surface: '#1c1d21',
  card: '#1c1d21',
  subtle: '#26272c',
  border: '#34353a',
  divider: '#26272c',
  fieldLine: '#6b7482',
  text: '#eaeaea',
  textSecondary: '#9ca8b8',
  textMuted: '#9ca8b8',
  inputBg: '#1c1d21',
  inverse: '#e4e6eb',
  onInverse: '#111214',
  accent: '#ef8354',
  accentInk: '#fe976c',
  accentText: '#1c1d21',
  buttonBg: '#e4e6eb',
  buttonText: '#111214',
  danger: '#ff8a80',
  onDanger: '#111214',
};

const themeMock = vi.hoisted(() => ({
  isDark: false,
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
  useTheme: () => ({
    isDark: themeMock.isDark,
    colors: themeMock.isDark ? DARK_ANCHOR_COLORS : LIGHT_ANCHOR_COLORS,
  }),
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

  it('renders Anchor light login palette with inverse CTA and accentInk link', () => {
    themeMock.isDark = false;
    assertLoginPalette({
      background: '#f0f4f8',
      surface: '#ffffff',
      border: '#d8dee6',
      text: '#2d3142',
      textSecondary: '#4f5d75',
      textMuted: '#4f5d75',
      inputBg: '#ffffff',
      buttonBg: '#2d3142',
      buttonText: '#f5f6f8',
    });
    stateIndex = 0;
    const tree = LoginScreen({ onLoginSuccess: vi.fn() });
    const forgotText = findElements(tree, (node) => node.type === 'Text' && node.props.children === 'Forgot password?')[0];
    expect(flattenStyle(forgotText.props.style).color).toBe('#a44004');
  });

  it('renders Anchor dark login palette with inverse CTA and accentInk link', () => {
    themeMock.isDark = true;
    assertLoginPalette({
      background: '#111214',
      surface: '#1c1d21',
      border: '#34353a',
      text: '#eaeaea',
      textSecondary: '#9ca8b8',
      textMuted: '#9ca8b8',
      inputBg: '#1c1d21',
      buttonBg: '#e4e6eb',
      buttonText: '#111214',
    });
    stateIndex = 0;
    const tree = LoginScreen({ onLoginSuccess: vi.fn() });
    const forgotText = findElements(tree, (node) => node.type === 'Text' && node.props.children === 'Forgot password?')[0];
    expect(flattenStyle(forgotText.props.style).color).toBe('#fe976c');
  });
});
