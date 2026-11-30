import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { MobileAvatar, GEOMETRIC_AVATAR_PRESETS } from '../src/components/MobileAvatar';

let stateStore: any[] = [];
let stateIndex = 0;
let effectCallbacks: (() => void | (() => void))[] = [];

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
  const mockUseEffect = (cb: () => void | (() => void)) => {
    effectCallbacks.push(cb);
  };
  return {
    ...actual,
    default: {
      ...actual.default,
      useState: mockUseState,
      useEffect: mockUseEffect,
    },
    useState: mockUseState,
    useEffect: mockUseEffect,
  };
});

vi.mock('../src/storage/authStorage', () => ({
  getServerUrl: vi.fn().mockResolvedValue('https://notes.example.com/'),
}));

vi.mock('react-native', () => {
  const React = require('react');
  return {
    View: (props: any) => React.createElement('View', props, props.children),
    Text: (props: any) => React.createElement('Text', props, props.children),
    Image: (props: any) => React.createElement('Image', props, props.children),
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

describe('MobileAvatar', () => {
  beforeEach(() => {
    resetReactMock();
    vi.clearAllMocks();
  });

  it('exports 12 geometric avatar presets matching web shape IDs', () => {
    expect(GEOMETRIC_AVATAR_PRESETS).toHaveLength(12);
    expect(GEOMETRIC_AVATAR_PRESETS.map((p) => p.id)).toEqual([
      'orb',
      'prism',
      'wave',
      'hex',
      'arch',
      'grid',
      'ring',
      'kite',
      'aurora',
      'cube',
      'bloom',
      'crest',
    ]);
  });

  it('renders geometric shape view for shape:orb and all 12 presets', () => {
    for (const preset of GEOMETRIC_AVATAR_PRESETS) {
      resetReactMock();
      const element = MobileAvatar({
        avatarUrl: preset.value,
        username: 'alice',
        size: 40,
      });

      const shapeEl = findElements(
        element,
        (el) => el.props?.testID === `mobile-avatar-shape-${preset.id}`
      )[0];
      expect(shapeEl).toBeDefined();
    }
  });

  it('renders Image component when avatarUrl is an image URL', () => {
    const element = MobileAvatar({
      avatarUrl: 'https://example.com/avatar.png',
      username: 'alice',
      size: 48,
    });

    const img = findElements(
      element,
      (el) => el.props?.source?.uri === 'https://example.com/avatar.png'
    )[0];
    expect(img).toBeDefined();
    expect(img.props.source).toEqual({ uri: 'https://example.com/avatar.png' });
  });

  it('resolves relative /api/... avatar URLs against getServerUrl()', async () => {
    stateIndex = 0;
    effectCallbacks = [];
    MobileAvatar({
      avatarUrl: '/api/uploads/avatar.png',
      username: 'alice',
      size: 48,
    });

    for (const cb of effectCallbacks) {
      cb();
    }
    await new Promise((resolve) => setTimeout(resolve, 0));

    stateIndex = 0;
    const updatedElement = MobileAvatar({
      avatarUrl: '/api/uploads/avatar.png',
      username: 'alice',
      size: 48,
    });

    const img = findElements(
      updatedElement,
      (el) => el.props?.source?.uri === 'https://notes.example.com/api/uploads/avatar.png'
    )[0];
    expect(img).toBeDefined();
  });

  it('renders uppercase initial fallback when avatarUrl is null or legacy emoji', () => {
    const elNull = MobileAvatar({ avatarUrl: null, username: 'alice', size: 36 });
    const textsNull = findElements(elNull, (el) => typeof el.props?.children === 'string').map(
      (el) => el.props.children
    );
    expect(textsNull).toContain('A');

    const elEmoji = MobileAvatar({ avatarUrl: '🦊', username: 'bob', size: 36 });
    const textsEmoji = findElements(elEmoji, (el) => typeof el.props?.children === 'string').map(
      (el) => el.props.children
    );
    expect(textsEmoji).toContain('B');

    const elEmpty = MobileAvatar({ avatarUrl: undefined, username: null });
    const textsEmpty = findElements(elEmpty, (el) => typeof el.props?.children === 'string').map(
      (el) => el.props.children
    );
    expect(textsEmpty).toContain('U');
  });
});
