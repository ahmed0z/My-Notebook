import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ANCHOR_ACCENTS, ANCHOR_DARK_COLORS, ANCHOR_LIGHT_COLORS, resolveNotePalette } from '@notebook/shared';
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

function getStyle(style: any): Record<string, any> {
  if (Array.isArray(style)) {
    return style.reduce((acc, item) => Object.assign(acc, getStyle(item)), {});
  }
  return style && typeof style === 'object' ? style : {};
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

const makeTheme = (isDark: boolean) => {
  const base = isDark ? ANCHOR_DARK_COLORS : ANCHOR_LIGHT_COLORS;
  const accentPair = isDark ? ANCHOR_ACCENTS.coral.dark : ANCHOR_ACCENTS.coral.light;
  return {
    isDark,
    colors: {
      text: base.text,
      textSecondary: base.muted,
      textMuted: base.muted,
      border: base.border,
      surface: base.surface,
      accent: accentPair.strong,
      accentInk: accentPair.ink,
      accentText: base.checkMark,
      checkMark: base.checkMark,
      danger: base.danger,
    },
    getNotePalette: (color: string, dark: boolean) => resolveNotePalette(color, dark),
    getNoteCardColor: (color: string, dark: boolean) => resolveNotePalette(color, dark).bg,
  };
};

describe('MobileNoteCard Anchor styling and contrast', () => {
  beforeEach(() => {
    mocks.state = [];
    mocks.stateIndex = 0;
  });

  it.each([
    ['light', false],
    ['dark', true],
  ])('applies Anchor palette bg, border, surface chip, accent checkboxes, and meets contrast on default pastels in %s mode', (_mode, isDark) => {
    mocks.theme = makeTheme(isDark);
    const { colors } = mocks.theme;

    for (const color of DEFAULT_NOTE_COLORS) {
      mocks.stateIndex = 0;
      const palette = resolveNotePalette(color, isDark);
      const note: any = {
        id: `note-${color}`,
        title: 'Contrast check',
        color,
        spaceId: 'space-1',
        updatedAt: '2026-12-06T00:00:00.000Z',
        blocks: [
          {
            id: 'preview',
            type: 'text',
            contentJson: JSON.stringify({ text: 'Preview text' }),
          },
          {
            id: 'checks',
            type: 'checklist',
            contentJson: JSON.stringify({
              items: [
                { id: 'c1', text: 'Done task', checked: true },
                { id: 'c2', text: 'Open task', checked: false },
              ],
            }),
          },
        ],
      };
      const card: any = MobileNoteCard({
        note,
        spaces: [{ id: 'space-1', name: 'Work', parentSpaceId: null, position: 0, createdAt: '' }],
        onPress: vi.fn(),
      });
      const cardStyle = getStyle(card.props.style);
      expect(cardStyle).toMatchObject({
        borderRadius: 18,
        borderWidth: 1,
        borderColor: palette.border,
        backgroundColor: palette.bg,
      });

      const preview = findElements(
        card,
        (node) => node.type === 'Text' && node.props.children === 'Preview text',
      )[0];
      const timestamp = findElements(
        card,
        (node) => node.type === 'Text' && node.props.children ===
          new Date(note.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      )[0];
      const chipText = findElements(
        card,
        (node) => node.type === 'Text' && node.props.children === 'Work',
      )[0];
      const chipView = findElements(
        card,
        (node) => node.type === 'View' && getStyle(node.props.style).backgroundColor === palette.surface,
      )[0];
      const checkmarks = findElements(
        card,
        (node) => node.type === 'Text' && node.props.children === '✓',
      );
      const checkedBox = findElements(
        card,
        (node) => node.type === 'View' && getStyle(node.props.style).width === 14 && getStyle(node.props.style).backgroundColor === colors.accent,
      )[0];

      expect(preview).toBeDefined();
      expect(timestamp).toBeDefined();
      expect(chipText).toBeDefined();
      expect(chipView).toBeDefined();
      expect(checkmarks).toHaveLength(1);
      expect(checkedBox).toBeDefined();
      expect(getStyle(checkedBox.props.style)).toMatchObject({
        width: 14,
        height: 14,
        borderRadius: 6,
        backgroundColor: colors.accent,
      });
      expect(getStyle(checkmarks[0].props.style).color).toBe(colors.checkMark);

      expect(getStyle(preview.props.style).color).toBe(colors.text);
      expect(getStyle(timestamp.props.style).color).toBe(palette.muted);
      expect(getStyle(chipText.props.style).color).toBe(palette.muted);
      expect(getContrastRatio(colors.text, palette.bg)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(palette.muted, palette.bg)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(palette.muted, palette.surface)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('renders Charcoal (#2c2c2e) as readable light paper (#eef0f3) in light mode and dark paper (#282c30) in dark mode', () => {
    for (const [isDark, expectedBg] of [[false, '#eef0f3'], [true, '#282c30']] as const) {
      mocks.stateIndex = 0;
      mocks.theme = makeTheme(isDark);
      const palette = resolveNotePalette('#2c2c2e', isDark);
      expect(palette.bg).toBe(expectedBg);

      const card: any = MobileNoteCard({
        note: {
          id: `charcoal-${isDark}`,
          title: 'Charcoal note',
          color: '#2c2c2e',
          isPinned: false,
          isArchived: false,
          position: 0,
          updatedAt: '2026-12-06T00:00:00.000Z',
          blocks: [{
            id: 'b1',
            noteId: `charcoal-${isDark}`,
            type: 'text',
            contentJson: JSON.stringify({ text: 'Readable charcoal body' }),
            position: 0,
            createdAt: '',
            updatedAt: '',
          }],
        } as any,
        onPress: vi.fn(),
      });

      expect(getStyle(card.props.style).backgroundColor).toBe(expectedBg);
      expect(getStyle(card.props.style).borderColor).toBe(palette.border);
      const body = findElements(card, (n) => n.type === 'Text' && n.props.children === 'Readable charcoal body')[0];
      expect(getContrastRatio(getStyle(body.props.style).color, expectedBg)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
