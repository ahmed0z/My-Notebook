import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_NOTE_COLORS, MobileNoteCard } from '../src/components/MobileNoteCard';

const mocks = vi.hoisted(() => ({ theme: null as any, state: [] as any[], stateIndex: 0 }));

vi.mock('react', async () => {
  const actual: any = await vi.importActual('react');
  const useState = (initial: any) => {
    const index = mocks.stateIndex++;
    if (!(index in mocks.state)) mocks.state[index] = initial;
    return [mocks.state[index], (value: any) => {
      mocks.state[index] = typeof value === 'function' ? value(mocks.state[index]) : value;
    }];
  };
  return {
    ...actual,
    default: { ...actual.default, useState },
    useState,
  };
});

vi.mock('react-native', async () => {
  const ReactActual: any = await vi.importActual('react');
  const host = (name: string) => (props: any) =>
    ReactActual.createElement(name, props, props.children);
  return {
    View: host('View'),
    Text: host('Text'),
    TouchableOpacity: host('TouchableOpacity'),
    StyleSheet: { create: (styles: any) => styles },
  };
});

vi.mock('../src/context/ThemeContext', async () => {
  return { useTheme: () => mocks.theme };
});

function findElements(element: any, predicate: (node: any) => boolean): any[] {
  if (!element) return [];
  if (Array.isArray(element)) return element.flatMap((item) => findElements(item, predicate));
  if (typeof element !== 'object') return [];
  const found = predicate(element) ? [element] : [];
  if (typeof element.type === 'function') {
    return [...found, ...findElements(element.type(element.props), predicate)];
  }
  return [...found, ...findElements(element.props?.children, predicate)];
}

function getColor(style: any): string | undefined {
  if (Array.isArray(style)) {
    for (const item of style) {
      const color = getColor(item);
      if (color) return color;
    }
  }
  return style?.color;
}

function getContrastRatio(foreground: string, background: string): number {
  const luminance = (color: string) => {
    const channels = color.match(/[a-f\d]{2}/gi)!.map((channel) => parseInt(channel, 16) / 255);
    const [red, green, blue] = channels.map((channel) => (
      channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    ));
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

const lightColors = { text: '#17252d', textMuted: '#596d76' };
const darkColors = { text: '#edf4f6', textMuted: '#a7b9c0' };
const darkCardColors: Record<string, string> = {
  '#d4e4ed': '#1c3644',
  '#e2f6d3': '#233f16',
  '#f6e2dd': '#451f2b',
  '#fff8b8': '#423d0e',
  '#d3bfdb': '#341f48',
};

describe('MobileNoteCard muted-text contrast', () => {
  beforeEach(() => {
    mocks.state = [];
    mocks.stateIndex = 0;
  });

  it.each([
    ['light', lightColors, false],
    ['dark', darkColors, true],
  ])('meets ordinary-text contrast on every default pastel in %s mode', (_mode, colors, isDark) => {
    mocks.theme = {
      isDark,
      colors,
      getNoteCardColor: (color: string, dark: boolean) => dark ? darkCardColors[color] : color,
    };

    for (const color of DEFAULT_NOTE_COLORS) {
      mocks.stateIndex = 0;
      const note: any = {
        id: `note-${color}`,
        title: 'Contrast check',
        color,
        updatedAt: '2026-12-06T00:00:00.000Z',
        blocks: [{
          id: 'preview',
          type: 'text',
          contentJson: JSON.stringify({ text: 'Preview text' }),
        }],
      };
      const card = MobileNoteCard({ note, onPress: vi.fn() });
      const preview = findElements(
        card,
        (node) => node.type === 'Text' && node.props.children === 'Preview text',
      )[0];
      const timestamp = findElements(
        card,
        (node) => node.type === 'Text' && node.props.children ===
          new Date(note.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      )[0];
      const foregrounds = [getColor(preview?.props.style), getColor(timestamp?.props.style)];
      const cardBackground = mocks.theme.getNoteCardColor(color, isDark);

      expect(preview).toBeDefined();
      expect(timestamp).toBeDefined();
      expect(foregrounds[0]).toBe(colors.text);
      expect(foregrounds[1]).toBe(colors.text);
      for (const foreground of foregrounds) {
        expect(getContrastRatio(foreground!, cardBackground)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
