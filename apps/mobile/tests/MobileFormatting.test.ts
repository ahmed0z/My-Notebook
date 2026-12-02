import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import {
  TEXT_COLOR_OPTIONS,
  BG_COLOR_OPTIONS,
  resolveTextColorHex,
  resolveBgColorHex,
  TableBlockContent,
  TextBlockContent,
  ChecklistBlockContent,
  ToggleBlockContent,
  ColumnsBlockContent,
  NoteDto,
  BlockDto,
  validateBlockContent,
} from '@notebook/shared';
import { blockReducer } from '../src/components/editor/blockReducer';
import {
  mapInlineStyleToTextStyle,
  MobileFormattingProvider,
  useMobileFormatting,
  updateMobileTableCellRuns,
  updateMobileTableCellBg,
  clearMobileTableCellFormatting,
  remapMobileTableOnAddCol,
  remapMobileTableOnDeleteCol,
  remapMobileTableOnAddRow,
  remapMobileTableOnDeleteRow,
} from '../src/components/editor/formattingUtils';
import { MobileFormattingBar } from '../src/components/editor/MobileFormattingBar';
import { NoteDetailScreen } from '../src/screens/NoteDetailScreen';
import {
  MobileBlockEditor,
  normalizeMobileBlockContent,
} from '../src/components/editor/MobileBlockEditor';
import { MobileTextBlock } from '../src/components/editor/MobileTextBlock';
import { MobileChecklistBlock } from '../src/components/editor/MobileChecklistBlock';
import { MobileTableBlock } from '../src/components/editor/MobileTableBlock';
import { MobileToggleBlock } from '../src/components/editor/MobileToggleBlock';
import { MobileColumnsBlock } from '../src/components/editor/MobileColumnsBlock';

// ---------------------------------------------------------------------------
// Simulated React Hooks + Context + Tree Renderer for Node Vitest
// ---------------------------------------------------------------------------
interface HookBucket {
  states: any[];
  refs: any[];
  effects: Array<{ deps: any[] | undefined; cleanup?: () => void }>;
}

const hookBuckets = new Map<string, HookBucket>();
const contextStacks = new Map<any, any[]>();
let activePath = 'direct';
let stateIdx = 0;
let refIdx = 0;
let effectIdx = 0;
let pendingEffects: Array<{ path: string; idx: number; cb: () => void | (() => void); deps: any[] | undefined }> = [];

function getBucket(path: string): HookBucket {
  let bucket = hookBuckets.get(path);
  if (!bucket) {
    bucket = { states: [], refs: [], effects: [] };
    hookBuckets.set(path, bucket);
  }
  return bucket;
}

function resetReactSim() {
  for (const bucket of hookBuckets.values()) {
    for (const eff of bucket.effects) {
      if (typeof eff.cleanup === 'function') {
        try {
          eff.cleanup();
        } catch {
          // ignore cleanup errors on reset
        }
      }
    }
  }
  hookBuckets.clear();
  contextStacks.clear();
  activePath = 'direct';
  stateIdx = 0;
  refIdx = 0;
  effectIdx = 0;
  pendingEffects = [];
}

function depsChanged(prev: any[] | undefined, next: any[] | undefined): boolean {
  if (prev === undefined || next === undefined) return true;
  if (prev.length !== next.length) return true;
  for (let i = 0; i < prev.length; i++) {
    if (!Object.is(prev[i], next[i])) return true;
  }
  return false;
}

vi.mock('react', async () => {
  const actual: any = await vi.importActual('react');

  const createContextMock = (defaultValue: any) => {
    const ctx: any = { _defaultValue: defaultValue };
    const Provider = ({ children }: any) => children;
    Provider._context = ctx;
    ctx.Provider = Provider;
    return ctx;
  };

  const useContextMock = (ctx: any) => {
    const stack = contextStacks.get(ctx);
    if (stack && stack.length > 0) {
      return stack[stack.length - 1];
    }
    return ctx?._defaultValue;
  };

  const useStateMock = (init: any) => {
    const bucket = getBucket(activePath);
    const idx = stateIdx++;
    if (!(idx in bucket.states)) {
      bucket.states[idx] = typeof init === 'function' ? init() : init;
    }
    const set = (val: any) => {
      bucket.states[idx] = typeof val === 'function' ? val(bucket.states[idx]) : val;
    };
    return [bucket.states[idx], set];
  };

  const useRefMock = (init: any) => {
    const bucket = getBucket(activePath);
    const idx = refIdx++;
    if (!(idx in bucket.refs)) {
      bucket.refs[idx] = { current: init };
    }
    return bucket.refs[idx];
  };

  const useReducerMock = (reducer: any, init: any) => {
    const bucket = getBucket(activePath);
    const idx = stateIdx++;
    if (!(idx in bucket.states)) {
      bucket.states[idx] = init;
    }
    const dispatch = (action: any) => {
      bucket.states[idx] = reducer(bucket.states[idx], action);
    };
    return [bucket.states[idx], dispatch];
  };

  const useEffectMock = (cb: () => void | (() => void), deps?: any[]) => {
    const idx = effectIdx++;
    pendingEffects.push({ path: activePath, idx, cb, deps });
  };

  const useIdMock = () => `id-${activePath}`;
  const useMemoMock = (fn: () => any) => fn();
  const useCallbackMock = (fn: any) => fn;

  return {
    ...actual,
    default: {
      ...actual.default,
      createContext: createContextMock,
      useContext: useContextMock,
      useState: useStateMock,
      useRef: useRefMock,
      useReducer: useReducerMock,
      useEffect: useEffectMock,
      useMemo: useMemoMock,
      useCallback: useCallbackMock,
      useId: useIdMock,
    },
    createContext: createContextMock,
    useContext: useContextMock,
    useState: useStateMock,
    useRef: useRefMock,
    useReducer: useReducerMock,
    useEffect: useEffectMock,
    useMemo: useMemoMock,
    useCallback: useCallbackMock,
    useId: useIdMock,
  };
});

let mockIsDark = false;

vi.mock('../src/context/ThemeContext', () => ({
  useTheme: () => ({
    isDark: mockIsDark,
    colors: {
      background: mockIsDark ? '#0c0a09' : '#fafaf9',
      surface: mockIsDark ? '#1c1917' : '#ffffff',
      card: mockIsDark ? '#1c1917' : '#ffffff',
      text: mockIsDark ? '#f5f5f4' : '#1c1917',
      textSecondary: mockIsDark ? '#d6d3d1' : '#44403c',
      textMuted: mockIsDark ? '#a8a29e' : '#78716c',
      border: mockIsDark ? '#292524' : '#e7e5e4',
      inputBg: mockIsDark ? '#292524' : '#f5f5f4',
      accent: mockIsDark ? '#f5f5f4' : '#1c1917',
      accentText: mockIsDark ? '#1c1917' : '#ffffff',
      buttonBg: mockIsDark ? '#f5f5f4' : '#1c1917',
      buttonText: mockIsDark ? '#1c1917' : '#ffffff',
    },
    getNoteCardColor: () => (mockIsDark ? '#1c1917' : '#ffffff'),
  }),
}));

vi.mock('../src/context/SettingsContext', () => ({
  useSettings: () => ({
    defaultView: 'compact',
    setDefaultView: vi.fn(),
  }),
}));

vi.mock('../src/storage/authStorage', () => ({
  getServerUrl: vi.fn().mockResolvedValue('http://localhost:5000'),
  getToken: vi.fn().mockResolvedValue('test-token'),
}));

const mockNote: NoteDto = {
  id: 'note-1',
  title: 'Test Note',
  color: '#ffffff',
  position: 0,
  isPinned: false,
  isArchived: false,
  createdAt: '',
  updatedAt: '',
  blocks: [
    {
      id: 'b-text-1',
      noteId: 'note-1',
      type: 'text',
      content: {
        text: 'Hello World',
        level: 'paragraph',
        runs: [{ start: 0, end: 5, bold: true }],
      },
      position: 0,
      createdAt: '',
      updatedAt: '',
    },
  ],
};

vi.mock('../src/api/mobileClient', () => ({
  MobileApiClient: {
    getNote: vi.fn().mockImplementation(async () => mockNote),
    getSpaces: vi.fn().mockResolvedValue([]),
    getNotes: vi.fn().mockResolvedValue([]),
    updateNote: vi.fn().mockResolvedValue({}),
    deleteNote: vi.fn().mockResolvedValue({}),
    moveNote: vi.fn().mockResolvedValue({}),
    addBlock: vi.fn().mockResolvedValue({}),
    patchBlock: vi.fn().mockResolvedValue({}),
    deleteBlock: vi.fn().mockResolvedValue({}),
    reorderBlocks: vi.fn().mockResolvedValue({}),
    getBacklinks: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('react-native', () => {
  const ReactLib = require('react');
  return {
    View: (props: any) => ReactLib.createElement('View', props, props.children),
    Text: (props: any) => ReactLib.createElement('Text', props, props.children),
    TextInput: (props: any) => ReactLib.createElement('TextInput', props, props.children),
    TouchableOpacity: (props: any) =>
      ReactLib.createElement('TouchableOpacity', props, props.children),
    ScrollView: (props: any) => ReactLib.createElement('ScrollView', props, props.children),
    KeyboardAvoidingView: (props: any) =>
      ReactLib.createElement('KeyboardAvoidingView', props, props.children),
    ActivityIndicator: (props: any) =>
      ReactLib.createElement('ActivityIndicator', props, props.children),
    Modal: (props: any) => ReactLib.createElement('Modal', props, props.children),
    Platform: { OS: 'ios' },
    PanResponder: {
      create: () => ({ panHandlers: {} }),
    },
    StyleSheet: {
      create: (styles: any) => styles,
      absoluteFillObject: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
    },
  };
});

function expandElement(node: any, path: string): any {
  if (node === null || node === undefined || typeof node === 'boolean') return node;
  if (typeof node === 'string' || typeof node === 'number') return node;
  if (Array.isArray(node)) {
    return node.map((child, idx) => {
      const seg = child && typeof child === 'object' && child.key != null ? String(child.key) : String(idx);
      return expandElement(child, `${path}.${seg}`);
    });
  }
  if (typeof node !== 'object') return node;

  // Context Provider
  if (typeof node.type === 'function' && node.type._context) {
    const ctx = node.type._context;
    let stack = contextStacks.get(ctx);
    if (!stack) {
      stack = [];
      contextStacks.set(ctx, stack);
    }
    stack.push(node.props?.value);
    try {
      const renderedChildren = expandElement(node.props?.children, `${path}.provider`);
      return { ...node, props: { ...node.props, children: renderedChildren } };
    } finally {
      stack.pop();
    }
  }

  // Function component (custom or host mock)
  if (typeof node.type === 'function') {
    const prevPath = activePath;
    const prevS = stateIdx;
    const prevR = refIdx;
    const prevE = effectIdx;
    activePath = path;
    stateIdx = 0;
    refIdx = 0;
    effectIdx = 0;
    let rendered: any;
    try {
      rendered = node.type(node.props);
    } finally {
      activePath = prevPath;
      stateIdx = prevS;
      refIdx = prevR;
      effectIdx = prevE;
    }
    return expandElement(rendered, `${path}.0`);
  }

  // Host element (string type like 'View', 'Text', etc.)
  if (node.props && node.props.children !== undefined) {
    return {
      ...node,
      props: {
        ...node.props,
        children: expandElement(node.props.children, path),
      },
    };
  }
  return node;
}

function flushEffects() {
  const queue = [...pendingEffects];
  pendingEffects = [];
  for (const item of queue) {
    const bucket = getBucket(item.path);
    const prevEntry = bucket.effects[item.idx];
    if (!prevEntry || depsChanged(prevEntry.deps, item.deps)) {
      if (prevEntry && typeof prevEntry.cleanup === 'function') {
        prevEntry.cleanup();
      }
      const cleanup = item.cb();
      bucket.effects[item.idx] = {
        deps: item.deps,
        cleanup: typeof cleanup === 'function' ? cleanup : undefined,
      };
    }
  }
}

function renderTree(element: React.ReactElement, passes = 2): any {
  let tree: any = null;
  for (let i = 0; i < passes; i++) {
    pendingEffects = [];
    tree = expandElement(element, 'root');
    flushEffects();
  }
  return tree;
}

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
  if (children !== undefined) {
    results.push(...findElements(children, predicate));
  }
  return results;
}

function flattenStyle(style: any): Record<string, any> {
  if (!style) return {};
  if (Array.isArray(style)) {
    return Object.assign({}, ...style.filter(Boolean).map(flattenStyle));
  }
  return style;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('formattingUtils: mapInlineStyleToTextStyle', () => {
  beforeEach(() => {
    mockIsDark = false;
  });

  it('maps bold, italic, underline, sizes, and theme-aware colors', () => {
    const lightStyled = mapInlineStyleToTextStyle(
      { bold: true, italic: true, underline: true, size: 'lg', color: 'red', bg: 'yellow' },
      16,
      false,
    );
    expect(lightStyled.fontWeight).toBe('bold');
    expect(lightStyled.fontStyle).toBe('italic');
    expect(lightStyled.textDecorationLine).toBe('underline');
    expect(lightStyled.fontSize).toBe(20); // Math.round(16 * 1.25)
    expect(lightStyled.color).toBe(resolveTextColorHex('red', false));
    expect(lightStyled.backgroundColor).toBe(resolveBgColorHex('yellow', false));

    const smallDarkStyled = mapInlineStyleToTextStyle(
      { size: 'sm', color: 'blue', bg: 'purple' },
      15,
      true,
    );
    expect(smallDarkStyled.fontSize).toBe(13); // Math.round(15 * 0.85)
    expect(smallDarkStyled.color).toBe(resolveTextColorHex('blue', true));
    expect(smallDarkStyled.backgroundColor).toBe(resolveBgColorHex('purple', true));

    const defaults = mapInlineStyleToTextStyle(
      { size: 'md', color: 'default', bg: 'none' },
      15,
      false,
    );
    expect(defaults).toEqual({});
  });
});

describe('formattingUtils: mobile table structural & formatting helpers', () => {
  const baseTable: TableBlockContent = {
    columns: ['A', 'B', 'C'],
    rows: [
      ['1', '2', '3'],
      ['4', '5', '6'],
    ],
    columnRuns: [[{ start: 0, end: 1, bold: true }], undefined, undefined],
    cellRuns: [
      [undefined, [{ start: 0, end: 1, italic: true }], undefined],
      [undefined, undefined, [{ start: 0, end: 1, underline: true }]],
    ],
    cellBackgrounds: {
      '-1,2': 'blue',
      '0,0': 'red',
      '0,2': 'yellow',
      '1,1': 'green',
    },
  };

  it('updates and clears cell runs and cell backgrounds', () => {
    const withRuns = updateMobileTableCellRuns(baseTable, 0, 0, [{ start: 0, end: 1, color: 'red' }]);
    expect(withRuns.cellRuns?.[0]?.[0]).toEqual([{ start: 0, end: 1, color: 'red' }]);

    const withBg = updateMobileTableCellBg(withRuns, 1, 0, 'purple');
    expect(withBg.cellBackgrounds?.['1,0']).toBe('purple');

    const clearedBg = updateMobileTableCellBg(withBg, 1, 0, 'none');
    expect(clearedBg.cellBackgrounds?.['1,0']).toBeUndefined();

    const clearedCell = clearMobileTableCellFormatting(withBg, 0, 2);
    expect(clearedCell.cellBackgrounds?.['0,2']).toBeUndefined();
    expect(clearedCell.cellBackgrounds?.['0,0']).toBe('red');

    const clearedHeader = clearMobileTableCellFormatting(withBg, -1, 0);
    expect(clearedHeader.columnRuns).toBeUndefined();
  });

  it('keeps columnRuns, cellRuns, and cellBackgrounds aligned on add/delete col and row', () => {
    const addedCol = remapMobileTableOnAddCol(baseTable);
    expect(addedCol.columns).toHaveLength(4);
    expect(addedCol.columnRuns).toHaveLength(4);
    expect(addedCol.cellRuns?.[0]).toHaveLength(4);
    expect(addedCol.cellBackgrounds).toEqual(baseTable.cellBackgrounds);

    const deletedCol = remapMobileTableOnDeleteCol(baseTable, 1);
    expect(deletedCol.columns).toEqual(['A', 'C']);
    expect(deletedCol.columnRuns).toEqual([[{ start: 0, end: 1, bold: true }], undefined]);
    expect(deletedCol.cellRuns?.[1]).toEqual([undefined, [{ start: 0, end: 1, underline: true }]]);
    // '-1,2' -> '-1,1', '0,0' -> '0,0', '0,2' -> '0,1', '1,1' dropped
    expect(deletedCol.cellBackgrounds).toEqual({
      '-1,1': 'blue',
      '0,0': 'red',
      '0,1': 'yellow',
    });

    const addedRow = remapMobileTableOnAddRow(baseTable);
    expect(addedRow.rows).toHaveLength(3);
    expect(addedRow.cellRuns).toHaveLength(3);
    expect(addedRow.cellBackgrounds).toEqual(baseTable.cellBackgrounds);

    const deletedRow = remapMobileTableOnDeleteRow(baseTable, 0);
    expect(deletedRow.rows).toEqual([['4', '5', '6']]);
    expect(deletedRow.cellRuns).toEqual([
      [undefined, undefined, [{ start: 0, end: 1, underline: true }]],
    ]);
    // Header '-1,2' preserved; row 0 dropped; row 1 -> row 0
    expect(deletedRow.cellBackgrounds).toEqual({
      '-1,2': 'blue',
      '0,1': 'green',
    });
  });
});

describe('MobileFormattingBar', () => {
  beforeEach(() => {
    resetReactSim();
    mockIsDark = false;
  });

  it('renders null when collapsed (isOpen=false)', () => {
    const el = renderTree(
      React.createElement(MobileFormattingBar, {
        isOpen: false,
        activeState: { hasTarget: false, style: {}, mixed: {} },
        onApplyStyle: vi.fn(),
        onApplyBgColor: vi.fn(),
        onClearFormatting: vi.fn(),
      }),
    );
    expect(el).toBeNull();
  });

  it('renders Bold, Italic, Underline, S/M/L, 7 text colors, 7 bg colors, Clear formatting and dispatches actions', () => {
    const onApplyStyle = vi.fn();
    const onApplyBgColor = vi.fn();
    const onClearFormatting = vi.fn();

    const tree = renderTree(
      React.createElement(MobileFormattingBar, {
        isOpen: true,
        activeState: {
          hasTarget: true,
          style: { bold: true, size: 'lg', color: 'blue', bg: 'yellow' },
          mixed: {},
        },
        onApplyStyle,
        onApplyBgColor,
        onClearFormatting,
      }),
    );

    const scrollViews = findElements(tree, (el) => el.type === 'ScrollView');
    expect(scrollViews.length).toBe(1);
    expect(scrollViews[0].props.horizontal).toBe(true);

    const boldBtn = findElements(tree, (el) => el.props?.accessibilityLabel === 'Bold')[0];
    const italicBtn = findElements(tree, (el) => el.props?.accessibilityLabel === 'Italic')[0];
    const underlineBtn = findElements(tree, (el) => el.props?.accessibilityLabel === 'Underline')[0];
    expect(boldBtn.props.accessibilityState?.selected).toBe(true);
    expect(italicBtn.props.accessibilityState?.selected).toBe(false);

    boldBtn.props.onPress();
    expect(onApplyStyle).toHaveBeenCalledWith({ bold: false });
    italicBtn.props.onPress();
    expect(onApplyStyle).toHaveBeenCalledWith({ italic: true });
    underlineBtn.props.onPress();
    expect(onApplyStyle).toHaveBeenCalledWith({ underline: true });

    const smBtn = findElements(tree, (el) => el.props?.accessibilityLabel === 'Small text')[0];
    const mdBtn = findElements(tree, (el) => el.props?.accessibilityLabel === 'Normal text')[0];
    const lgBtn = findElements(tree, (el) => el.props?.accessibilityLabel === 'Large text')[0];
    expect(lgBtn.props.accessibilityState?.selected).toBe(true);
    smBtn.props.onPress();
    expect(onApplyStyle).toHaveBeenCalledWith({ size: 'sm' });
    mdBtn.props.onPress();
    expect(onApplyStyle).toHaveBeenCalledWith({ size: 'md' });

    for (const opt of TEXT_COLOR_OPTIONS) {
      const btn = findElements(tree, (el) => el.props?.accessibilityLabel === `Text color: ${opt.label}`)[0];
      expect(btn).toBeDefined();
      if (opt.token === 'red') {
        btn.props.onPress();
        expect(onApplyStyle).toHaveBeenCalledWith({ color: 'red' });
      }
    }

    for (const opt of BG_COLOR_OPTIONS) {
      const btn = findElements(tree, (el) => el.props?.accessibilityLabel === `Background color: ${opt.label}`)[0];
      expect(btn).toBeDefined();
      if (opt.token === 'green') {
        btn.props.onPress();
        expect(onApplyBgColor).toHaveBeenCalledWith('green');
      }
    }

    const clearBtn = findElements(tree, (el) => el.props?.accessibilityLabel === 'Clear formatting')[0];
    expect(clearBtn).toBeDefined();
    clearBtn.props.onPress();
    expect(onClearFormatting).toHaveBeenCalledTimes(1);
  });

  it('handles mixed flags, cellBg selection state, and dark mode colors', () => {
    mockIsDark = true;
    const onApplyBgColor = vi.fn();
    const tree = renderTree(
      React.createElement(MobileFormattingBar, {
        isOpen: true,
        activeState: {
          hasTarget: true,
          isCellSelected: true,
          style: { bold: true, size: 'lg', color: 'blue', bg: 'yellow' },
          mixed: { bold: true, size: true, color: true },
          cellBg: 'purple',
        },
        onApplyStyle: vi.fn(),
        onApplyBgColor,
        onClearFormatting: vi.fn(),
      }),
    );

    const boldBtn = findElements(tree, (el) => el.props?.accessibilityLabel === 'Bold')[0];
    expect(boldBtn.props.accessibilityState?.selected).toBe(false);

    const lgBtn = findElements(tree, (el) => el.props?.accessibilityLabel === 'Large text')[0];
    expect(lgBtn.props.accessibilityState?.selected).toBe(false);

    const purpleBgBtn = findElements(
      tree,
      (el) => el.props?.accessibilityLabel === 'Background color: Purple',
    )[0];
    expect(purpleBgBtn.props.accessibilityState?.selected).toBe(true);
    expect(flattenStyle(purpleBgBtn.props.style).backgroundColor).toBe(
      resolveBgColorHex('purple', true),
    );
  });
});

describe('MobileFormattingProvider & standalone fallback', () => {
  beforeEach(() => {
    resetReactSim();
  });

  it('returns safe no-op fallback when useMobileFormatting is called outside provider', () => {
    const ctx = useMobileFormatting();
    expect(ctx.activeState.hasTarget).toBe(false);
    expect(() => ctx.applyStyle({ bold: true })).not.toThrow();
    expect(() => ctx.applyBgColor('yellow')).not.toThrow();
    expect(() => ctx.clearFormatting()).not.toThrow();
    expect(() => ctx.setActiveTarget('id')).not.toThrow();
  });
});

describe('NoteDetailScreen collapsible formatting bar', () => {
  beforeEach(() => {
    resetReactSim();
    mockIsDark = false;
  });

  it('starts collapsed by default and toggles open/closed via header Text formatting button', async () => {
    const el = React.createElement(NoteDetailScreen, { noteId: 'note-1', onBack: vi.fn() });
    // First render triggers fetchNote effect; wait microtask for MobileApiClient.getNote
    let tree = renderTree(el, 2);
    await new Promise((r) => setTimeout(r, 0));
    tree = renderTree(el, 2);

    const toggleBtn = findElements(
      tree,
      (node) => node.props?.accessibilityLabel === 'Text formatting',
    )[0];
    expect(toggleBtn).toBeDefined();
    expect(toggleBtn.props.accessibilityState?.expanded).toBe(false);
    expect(findElements(tree, (node) => node.props?.testID === 'mobile-formatting-bar')).toHaveLength(0);

    // Toggle open
    toggleBtn.props.onPress();
    tree = renderTree(el, 2);

    const toggleBtnOpen = findElements(
      tree,
      (node) => node.props?.accessibilityLabel === 'Text formatting',
    )[0];
    expect(toggleBtnOpen.props.accessibilityState?.expanded).toBe(true);
    expect(findElements(tree, (node) => node.props?.testID === 'mobile-formatting-bar')).toHaveLength(1);

    // End-to-end: tap text block, select "World" [6, 11], press Italic in MobileFormattingBar, blur to view spans
    const textDisplay = findElements(
      tree,
      (node) => node.type === 'TouchableOpacity' && node.props?.testID === 'mobile-text-display',
    )[0];
    expect(textDisplay).toBeDefined();
    textDisplay.props.onPress();
    tree = renderTree(el, 2);

    const textInput = findElements(tree, (node) => node.type === 'TextInput' && node.props?.value === 'Hello World')[0];
    expect(textInput).toBeDefined();
    textInput.props.onFocus?.();
    textInput.props.onSelectionChange({ nativeEvent: { selection: { start: 6, end: 11 } } });

    const italicBtn = findElements(tree, (node) => node.props?.accessibilityLabel === 'Italic')[0];
    italicBtn.props.onPress();
    tree = renderTree(el, 2);

    const textInputAfterFormat = findElements(
      tree,
      (node) => node.type === 'TextInput' && node.props?.value === 'Hello World',
    )[0];
    textInputAfterFormat.props.onBlur?.();
    tree = renderTree(el, 2);

    const worldSpan = findElements(
      tree,
      (node) => node.type === 'Text' && node.props?.children === 'World',
    )[0];
    expect(worldSpan).toBeDefined();
    expect(flattenStyle(worldSpan.props.style).fontStyle).toBe('italic');

    // Toggle closed again
    const toggleBtnToClose = findElements(
      tree,
      (node) => node.props?.accessibilityLabel === 'Text formatting',
    )[0];
    toggleBtnToClose.props.onPress();
    tree = renderTree(el, 2);
    expect(
      findElements(tree, (node) => node.props?.accessibilityLabel === 'Text formatting')[0].props
        .accessibilityState?.expanded,
    ).toBe(false);
    expect(findElements(tree, (node) => node.props?.testID === 'mobile-formatting-bar')).toHaveLength(0);
  });
});

describe('MobileBlockEditor content normalization', () => {
  it('preserves runs, checklist item runs, columnRuns, cellRuns, and cellBackgrounds', () => {
    const textNorm = normalizeMobileBlockContent('text', {
      text: 'Hi',
      level: 'h2',
      runs: [{ start: 0, end: 2, bold: true }],
    });
    expect(textNorm.runs).toEqual([{ start: 0, end: 2, bold: true }]);

    const checklistNorm = normalizeMobileBlockContent('checklist', {
      items: [{ id: '1', text: 'Do it', checked: false, runs: [{ start: 0, end: 2, italic: true }] }],
    });
    expect(checklistNorm.items[0].runs).toEqual([{ start: 0, end: 2, italic: true }]);

    const tableNorm = normalizeMobileBlockContent('table', {
      columns: ['H1'],
      rows: [['C1']],
      columnRuns: [[{ start: 0, end: 2, bold: true }]],
      cellRuns: [[[{ start: 0, end: 2, color: 'red' }]]],
      cellBackgrounds: { '0,0': 'yellow' },
    });
    expect(tableNorm.columnRuns).toEqual([[{ start: 0, end: 2, bold: true }]]);
    expect(tableNorm.cellRuns).toEqual([[[{ start: 0, end: 2, color: 'red' }]]]);
    expect(tableNorm.cellBackgrounds).toEqual({ '0,0': 'yellow' });

    const toggleNorm = normalizeMobileBlockContent('toggle', {
      title: 'T',
      isOpen: true,
      children: [
        {
          id: 'nested-1',
          type: 'text',
          content: { text: 'Inner', level: 'paragraph', runs: [{ start: 0, end: 5, underline: true }] },
        },
      ],
    });
    expect(toggleNorm.children[0].content.runs).toEqual([{ start: 0, end: 5, underline: true }]);

    const colsNorm = normalizeMobileBlockContent('columns', {
      leftRatio: 0.4,
      left: [
        {
          id: 'col-table',
          type: 'table',
          content: {
            columns: ['A'],
            rows: [['B']],
            cellBackgrounds: { '0,0': 'blue' },
          },
        },
      ],
      right: [],
    });
    expect(colsNorm.left[0].content.cellBackgrounds).toEqual({ '0,0': 'blue' });
  });

  it('prefers fresh nested content over stale contentJson', () => {
    const toggleNorm = normalizeMobileBlockContent('toggle', {
      title: 'T',
      isOpen: true,
      children: [
        {
          id: 'nested-1',
          type: 'text',
          content: { text: 'Fresh nested', level: 'paragraph', runs: [{ start: 0, end: 5, bold: true }] },
          contentJson: JSON.stringify({ text: 'Stale nested', level: 'paragraph' }),
        },
      ],
    });
    expect(toggleNorm.children[0].content).toEqual({
      text: 'Fresh nested',
      level: 'paragraph',
      runs: [{ start: 0, end: 5, bold: true }],
    });
  });

  it('keeps content and contentJson synchronized on UPDATE_BLOCK_CONTENT and persists edits/formatting on contentJson-only API payloads', () => {
    const apiBlocks = [
      {
        id: 'api-text-1',
        noteId: 'note-api',
        type: 'text',
        contentJson: JSON.stringify({ text: 'Initial API text', level: 'paragraph' }),
        position: 0,
        createdAt: '',
        updatedAt: '',
      },
    ] as unknown as BlockDto[];

    const updatedContent: TextBlockContent = {
      text: 'Edited API text',
      level: 'paragraph',
      runs: [{ start: 0, end: 6, bold: true }],
    };

    const reduced = blockReducer(apiBlocks, {
      type: 'UPDATE_BLOCK_CONTENT',
      payload: { id: 'api-text-1', content: updatedContent },
    });
    expect(reduced[0].content).toEqual(updatedContent);
    expect((reduced[0] as any).contentJson).toBe(JSON.stringify(updatedContent));

    resetReactSim();
    mockIsDark = false;

    let capturedCtx: any = null;
    const EditorHarness = () => {
      capturedCtx = useMobileFormatting();
      return React.createElement(MobileBlockEditor, {
        noteId: 'note-api',
        initialBlocks: apiBlocks,
      });
    };
    const Root = () =>
      React.createElement(MobileFormattingProvider, null, React.createElement(EditorHarness));

    let tree = renderTree(React.createElement(Root));
    expect(
      findElements(tree, (el) => el.type === 'Text' && el.props?.children === 'Initial API text'),
    ).toHaveLength(1);

    const displayTouch = findElements(
      tree,
      (el) => el.type === 'TouchableOpacity' && el.props?.testID === 'mobile-text-display',
    )[0];
    displayTouch.props.onPress();
    tree = renderTree(React.createElement(Root));

    const input = findElements(
      tree,
      (el) => el.type === 'TextInput' && el.props?.value === 'Initial API text',
    )[0];
    expect(input).toBeDefined();
    input.props.onFocus?.();
    input.props.onChangeText('Updated API text');
    tree = renderTree(React.createElement(Root));

    const inputAfterEdit = findElements(tree, (el) => el.type === 'TextInput')[0];
    expect(inputAfterEdit.props.value).toBe('Updated API text');
    inputAfterEdit.props.onSelectionChange({ nativeEvent: { selection: { start: 0, end: 7 } } });
    capturedCtx.applyStyle({ bold: true });
    tree = renderTree(React.createElement(Root));

    const inputAfterFormat = findElements(tree, (el) => el.type === 'TextInput')[0];
    expect(inputAfterFormat.props.value).toBe('Updated API text');
    inputAfterFormat.props.onBlur();
    tree = renderTree(React.createElement(Root));

    const boldSpan = findElements(
      tree,
      (el) => el.type === 'Text' && el.props?.children === 'Updated',
    )[0];
    expect(boldSpan).toBeDefined();
    expect(flattenStyle(boldSpan.props.style).fontWeight).toBe('bold');
    expect(
      findElements(tree, (el) => el.type === 'Text' && el.props?.children === ' API text'),
    ).toHaveLength(1);
  });
});

describe('MobileTextBlock rich formatting & MobileFormattingProvider', () => {
  beforeEach(() => {
    resetReactSim();
    mockIsDark = false;
  });

  it('renders formatted <Text> spans when idle, enters TextInput on tap, and applies selection + pendingStyle', () => {
    let content: TextBlockContent = {
      text: 'Hello World',
      level: 'paragraph',
      runs: [{ start: 0, end: 5, bold: true, color: 'red' }],
    };
    const onChange = vi.fn((updated: TextBlockContent) => {
      content = updated;
    });

    let capturedCtx: any = null;
    const ContextSpy = () => {
      capturedCtx = useMobileFormatting();
      return React.createElement(MobileTextBlock, { content, onChange });
    };
    const Harness = () =>
      React.createElement(MobileFormattingProvider, null, React.createElement(ContextSpy));

    let tree = renderTree(React.createElement(Harness));

    // Idle mode: no TextInput yet, displays formatted Text spans
    expect(findElements(tree, (el) => el.type === 'TextInput')).toHaveLength(0);
    const boldSpan = findElements(
      tree,
      (el) => el.type === 'Text' && el.props?.children === 'Hello',
    )[0];
    expect(boldSpan).toBeDefined();
    expect(flattenStyle(boldSpan.props.style).fontWeight).toBe('bold');
    expect(flattenStyle(boldSpan.props.style).color).toBe(resolveTextColorHex('red', false));

    // Tap to enter edit mode
    const displayTouch = findElements(
      tree,
      (el) => el.type === 'TouchableOpacity' && el.props?.testID === 'mobile-text-display',
    )[0];
    expect(displayTouch).toBeDefined();
    displayTouch.props.onPress();
    tree = renderTree(React.createElement(Harness));

    const input = findElements(tree, (el) => el.type === 'TextInput')[0];
    expect(input).toBeDefined();
    expect(input.props.autoFocus).toBe(true);

    // Select "World" [6, 11] and apply italic
    input.props.onFocus?.();
    input.props.onSelectionChange({ nativeEvent: { selection: { start: 6, end: 11 } } });
    capturedCtx.applyStyle({ italic: true });
    expect(content.runs).toEqual([
      { start: 0, end: 5, bold: true, color: 'red' },
      { start: 6, end: 11, italic: true },
    ]);

    tree = renderTree(React.createElement(Harness));
    const input2 = findElements(tree, (el) => el.type === 'TextInput')[0];

    // Collapsed caret at 11 -> arm pendingStyle (underline, clearing italic) and type "!"
    input2.props.onSelectionChange({ nativeEvent: { selection: { start: 11, end: 11 } } });
    capturedCtx.applyStyle({ italic: false, underline: true });
    input2.props.onChangeText('Hello World!');
    expect(content.runs).toEqual([
      { start: 0, end: 5, bold: true, color: 'red' },
      { start: 6, end: 11, italic: true },
      { start: 11, end: 12, underline: true },
    ]);

    // Caret move clears pendingStyle
    tree = renderTree(React.createElement(Harness));
    const input3 = findElements(tree, (el) => el.type === 'TextInput')[0];
    input3.props.onSelectionChange({ nativeEvent: { selection: { start: 0, end: 0 } } });
    capturedCtx.applyStyle({ bold: true });
    // Now move caret before typing -> should clear pendingStyle
    input3.props.onSelectionChange({ nativeEvent: { selection: { start: 12, end: 12 } } });
    input3.props.onChangeText('Hello World!?');
    // '?' at 12 inherits preceding char (underline at 11), NOT bold from cleared pendingStyle
    expect(content.runs?.[content.runs.length - 1]).toEqual({
      start: 11,
      end: 13,
      underline: true,
    });

    // Blur clears pendingStyle and returns to span display mode
    tree = renderTree(React.createElement(Harness));
    const input4 = findElements(tree, (el) => el.type === 'TextInput')[0];
    input4.props.onSelectionChange({ nativeEvent: { selection: { start: 0, end: 0 } } });
    capturedCtx.applyStyle({ bold: true });
    input4.props.onBlur();
    tree = renderTree(React.createElement(Harness));
    expect(findElements(tree, (el) => el.type === 'TextInput')).toHaveLength(0);
    expect(
      findElements(tree, (el) => el.type === 'TouchableOpacity' && el.props?.testID === 'mobile-text-display'),
    ).toHaveLength(1);
  });

  it('scales large/small run fontSize relative to heading level base size', () => {
    const content: TextBlockContent = {
      text: 'Big',
      level: 'h1',
      runs: [{ start: 0, end: 3, size: 'lg' }],
    };
    const tree = renderTree(
      React.createElement(MobileTextBlock, { content, onChange: vi.fn() }),
    );
    const span = findElements(tree, (el) => el.type === 'Text' && el.props?.children === 'Big')[0];
    expect(flattenStyle(span.props.style).fontSize).toBe(28); // Math.round(22 * 1.25)
  });
});

describe('MobileChecklistBlock rich formatting & provider integration', () => {
  beforeEach(() => {
    resetReactSim();
    mockIsDark = false;
  });

  it('renders formatted item spans when idle and formats selected range in edit mode', () => {
    let content: ChecklistBlockContent = {
      items: [
        { id: 'i1', text: 'Buy milk', checked: false, runs: [{ start: 0, end: 3, bold: true }] },
        { id: 'i2', text: 'Done task', checked: true, runs: [{ start: 0, end: 4, underline: true }] },
      ],
    };
    const onChange = vi.fn((updated: ChecklistBlockContent) => {
      content = updated;
    });

    let capturedCtx: any = null;
    const ContextSpy = () => {
      capturedCtx = useMobileFormatting();
      return React.createElement(MobileChecklistBlock, { content, onChange });
    };
    const Harness = () =>
      React.createElement(MobileFormattingProvider, null, React.createElement(ContextSpy));

    let tree = renderTree(React.createElement(Harness));

    const boldSpan = findElements(tree, (el) => el.type === 'Text' && el.props?.children === 'Buy')[0];
    expect(boldSpan).toBeDefined();
    expect(flattenStyle(boldSpan.props.style).fontWeight).toBe('bold');

    const checkedUnderlineSpan = findElements(
      tree,
      (el) => el.type === 'Text' && el.props?.children === 'Done',
    )[0];
    expect(flattenStyle(checkedUnderlineSpan.props.style).textDecorationLine).toBe(
      'underline line-through',
    );

    // Tap first item to enter edit mode
    const itemTouches = findElements(
      tree,
      (el) => el.type === 'TouchableOpacity' && el.props?.testID === 'checklist-item-text-i1',
    );
    expect(itemTouches).toHaveLength(1);
    itemTouches[0].props.onPress();
    tree = renderTree(React.createElement(Harness));

    const input = findElements(tree, (el) => el.type === 'TextInput')[0];
    expect(input).toBeDefined();
    input.props.onFocus?.();
    input.props.onSelectionChange({ nativeEvent: { selection: { start: 4, end: 8 } } });
    capturedCtx.applyBgColor('yellow');
    expect(content.items[0].runs).toEqual([
      { start: 0, end: 3, bold: true },
      { start: 4, end: 8, bg: 'yellow' },
    ]);

    tree = renderTree(React.createElement(Harness));
    capturedCtx.clearFormatting();
    expect(content.items[0].runs).toEqual([{ start: 0, end: 3, bold: true }]);
  });

  it('clears editing state and formatting target when the active item is removed externally and re-added later', () => {
    let content: ChecklistBlockContent = {
      items: [
        { id: 'i1', text: 'First', checked: false },
        { id: 'i2', text: 'Second', checked: false },
      ],
    };
    const onChange = vi.fn((updated: ChecklistBlockContent) => {
      content = updated;
    });

    let capturedCtx: any = null;
    const ContextSpy = () => {
      capturedCtx = useMobileFormatting();
      return React.createElement(MobileChecklistBlock, { content, onChange });
    };
    const Harness = () =>
      React.createElement(MobileFormattingProvider, null, React.createElement(ContextSpy));

    let tree = renderTree(React.createElement(Harness));

    // Tap second item to enter edit mode
    const item2Touch = findElements(
      tree,
      (el) => el.type === 'TouchableOpacity' && el.props?.testID === 'checklist-item-text-i2',
    )[0];
    expect(item2Touch).toBeDefined();
    item2Touch.props.onPress();
    tree = renderTree(React.createElement(Harness));

    const input = findElements(tree, (el) => el.type === 'TextInput' && el.props?.value === 'Second')[0];
    expect(input).toBeDefined();
    input.props.onFocus?.();
    expect(capturedCtx.activeState.hasTarget).toBe(true);
    expect(capturedCtx.activeTargetId).not.toBeNull();

    // External prop update removes item i2
    content = {
      items: [{ id: 'i1', text: 'First', checked: false }],
    };
    tree = renderTree(React.createElement(Harness));
    expect(findElements(tree, (el) => el.type === 'TextInput')).toHaveLength(0);
    expect(capturedCtx.activeState.hasTarget).toBe(false);
    expect(capturedCtx.activeTargetId).toBeNull();

    // External prop update re-adds item i2 with the same id
    content = {
      items: [
        { id: 'i1', text: 'First', checked: false },
        { id: 'i2', text: 'Second again', checked: false },
      ],
    };
    tree = renderTree(React.createElement(Harness));
    expect(findElements(tree, (el) => el.type === 'TextInput')).toHaveLength(0);

    // Explicitly tapping i2 again enters edit mode and commits keystrokes cleanly
    const readdedTouch = findElements(
      tree,
      (el) => el.type === 'TouchableOpacity' && el.props?.testID === 'checklist-item-text-i2',
    )[0];
    expect(readdedTouch).toBeDefined();
    readdedTouch.props.onPress();
    tree = renderTree(React.createElement(Harness));

    const readdedInput = findElements(
      tree,
      (el) => el.type === 'TextInput' && el.props?.value === 'Second again',
    )[0];
    expect(readdedInput).toBeDefined();
    readdedInput.props.onChangeText('Second edited');
    expect(content.items[1].text).toBe('Second edited');
  });
});

describe('MobileTableBlock rich formatting, cellBackgrounds, and alignment', () => {
  beforeEach(() => {
    resetReactSim();
    mockIsDark = false;
  });

  it('renders cellBackgrounds and handles collapsed bg vs selection bg and clear formatting', () => {
    let content: TableBlockContent = {
      columns: ['Name', 'Score'],
      rows: [['Alice', '10']],
      columnRuns: [[{ start: 0, end: 4, bold: true }], undefined],
      cellBackgrounds: { '0,0': 'blue' },
    };
    const onChange = vi.fn((updated: TableBlockContent) => {
      content = updated;
    });

    let capturedCtx: any = null;
    const ContextSpy = () => {
      capturedCtx = useMobileFormatting();
      return React.createElement(MobileTableBlock, { content, onChange });
    };
    const Harness = () =>
      React.createElement(MobileFormattingProvider, null, React.createElement(ContextSpy));

    let tree = renderTree(React.createElement(Harness));

    // Body cell (0,0) View should have resolved blue background
    const bodyCell00 = findElements(tree, (el) => el.props?.testID === 'mobile-table-cell-0-0')[0];
    expect(bodyCell00).toBeDefined();
    expect(flattenStyle(bodyCell00.props.style).backgroundColor).toBe(
      resolveBgColorHex('blue', false),
    );

    // Header cell (-1,0) should display bold span "Name"
    const nameSpan = findElements(tree, (el) => el.type === 'Text' && el.props?.children === 'Name')[0];
    expect(flattenStyle(nameSpan.props.style).fontWeight).toBe('bold');

    // Tap body cell (0,0) to edit
    const cellTouch = findElements(
      tree,
      (el) => el.type === 'TouchableOpacity' && el.props?.testID === 'mobile-table-cell-touch-0-0',
    )[0];
    cellTouch.props.onPress();
    tree = renderTree(React.createElement(Harness));

    const input = findElements(tree, (el) => el.type === 'TextInput')[0];
    input.props.onFocus?.();
    // Collapsed caret at end (5, 5): BgColor sets cellBackgrounds['0,0']
    input.props.onSelectionChange({ nativeEvent: { selection: { start: 5, end: 5 } } });
    capturedCtx.applyBgColor('green');
    expect(content.cellBackgrounds?.['0,0']).toBe('green');
    expect(content.cellRuns).toBeUndefined();

    // Collapsed caret: Bold arms pendingStyle and applies on typing
    capturedCtx.applyStyle({ bold: true });
    input.props.onChangeText('Alice!');
    expect(content.cellRuns?.[0]?.[0]).toEqual([{ start: 5, end: 6, bold: true }]);

    tree = renderTree(React.createElement(Harness));
    const input2 = findElements(tree, (el) => el.type === 'TextInput')[0];
    // Selected text [0, 5]: BgColor highlights selected text run (NOT cellBackgrounds)
    input2.props.onSelectionChange({ nativeEvent: { selection: { start: 0, end: 5 } } });
    capturedCtx.applyBgColor('yellow');
    expect(content.cellRuns?.[0]?.[0]).toEqual([
      { start: 0, end: 5, bg: 'yellow' },
      { start: 5, end: 6, bold: true },
    ]);
    expect(content.cellBackgrounds?.['0,0']).toBe('green');

    // Clear formatting clears both cell runs and cellBackgrounds['0,0']
    tree = renderTree(React.createElement(Harness));
    const input3 = findElements(tree, (el) => el.type === 'TextInput')[0];
    input3.props.onSelectionChange({ nativeEvent: { selection: { start: 0, end: 0 } } });
    capturedCtx.clearFormatting();
    expect(content.cellRuns).toBeUndefined();
    expect(content.cellBackgrounds?.['0,0']).toBeUndefined();
  });

  it('clears only selected runs when start < end and clears both runs and cellBackgrounds when start === end', () => {
    let content: TableBlockContent = {
      columns: ['Name'],
      rows: [['Hello!']],
      cellRuns: [
        [
          [
            { start: 0, end: 5, bold: true, bg: 'yellow' },
            { start: 5, end: 6, italic: true },
          ],
        ],
      ],
      cellBackgrounds: { '0,0': 'green' },
    };
    const onChange = vi.fn((updated: TableBlockContent) => {
      content = updated;
    });

    let capturedCtx: any = null;
    const ContextSpy = () => {
      capturedCtx = useMobileFormatting();
      return React.createElement(MobileTableBlock, { content, onChange });
    };
    const Harness = () =>
      React.createElement(MobileFormattingProvider, null, React.createElement(ContextSpy));

    let tree = renderTree(React.createElement(Harness));
    const cellTouch = findElements(
      tree,
      (el) => el.type === 'TouchableOpacity' && el.props?.testID === 'mobile-table-cell-touch-0-0',
    )[0];
    cellTouch.props.onPress();
    tree = renderTree(React.createElement(Harness));

    const input = findElements(tree, (el) => el.type === 'TextInput')[0];
    input.props.onFocus?.();
    input.props.onSelectionChange({ nativeEvent: { selection: { start: 0, end: 5 } } });
    capturedCtx.clearFormatting();

    expect(content.cellRuns?.[0]?.[0]).toEqual([{ start: 5, end: 6, italic: true }]);
    expect(content.cellBackgrounds?.['0,0']).toBe('green');

    tree = renderTree(React.createElement(Harness));
    const inputAfterPartialClear = findElements(tree, (el) => el.type === 'TextInput')[0];
    inputAfterPartialClear.props.onSelectionChange({
      nativeEvent: { selection: { start: 0, end: 0 } },
    });
    capturedCtx.clearFormatting();

    expect(content.cellRuns).toBeUndefined();
    expect(content.cellBackgrounds).toBeUndefined();
  });

  it('keeps formatting aligned when deleting a column via UI button', () => {
    let content: TableBlockContent = {
      columns: ['C1', 'C2'],
      rows: [['A', 'B']],
      cellBackgrounds: { '0,1': 'red' },
      columnRuns: [undefined, [{ start: 0, end: 2, italic: true }]],
    };
    const onChange = vi.fn((updated: TableBlockContent) => {
      content = updated;
    });

    const tree = renderTree(React.createElement(MobileTableBlock, { content, onChange }));
    const deleteCol0 = findElements(
      tree,
      (el) => el.props?.accessibilityLabel === 'Delete column C1',
    )[0];
    deleteCol0.props.onPress();
    expect(content.columns).toEqual(['C2']);
    expect(content.columnRuns).toEqual([[{ start: 0, end: 2, italic: true }]]);
    expect(content.cellBackgrounds).toEqual({ '0,0': 'red' });
  });

  it('renders header cellBackgrounds, edits header runs, and aligns formatting on add/delete row', () => {
    let content: TableBlockContent = {
      columns: ['Hdr1', 'Hdr2'],
      rows: [
        ['R0C0', 'R0C1'],
        ['R1C0', 'R1C1'],
      ],
      cellBackgrounds: { '-1,0': 'purple', '1,1': 'blue' },
      cellRuns: [
        [undefined, undefined],
        [undefined, [{ start: 0, end: 4, bold: true }]],
      ],
    };
    const onChange = vi.fn((updated: TableBlockContent) => {
      content = updated;
    });

    let capturedCtx: any = null;
    const ContextSpy = () => {
      capturedCtx = useMobileFormatting();
      return React.createElement(MobileTableBlock, { content, onChange });
    };
    const Harness = () =>
      React.createElement(MobileFormattingProvider, null, React.createElement(ContextSpy));

    let tree = renderTree(React.createElement(Harness));
    const hdrCell0 = findElements(
      tree,
      (el) => el.props?.testID === 'mobile-table-header-cell-0',
    )[0];
    expect(flattenStyle(hdrCell0.props.style).backgroundColor).toBe(
      resolveBgColorHex('purple', false),
    );

    const hdrTouch0 = findElements(
      tree,
      (el) => el.props?.testID === 'mobile-table-header-touch-0',
    )[0];
    hdrTouch0.props.onPress();
    tree = renderTree(React.createElement(Harness));
    const hdrInput = findElements(tree, (el) => el.type === 'TextInput')[0];
    hdrInput.props.onSelectionChange({ nativeEvent: { selection: { start: 0, end: 4 } } });
    capturedCtx.applyStyle({ underline: true });
    expect(content.columnRuns?.[0]).toEqual([{ start: 0, end: 4, underline: true }]);

    tree = renderTree(React.createElement(Harness));
    const deleteRow0 = findElements(
      tree,
      (el) => el.props?.accessibilityLabel === 'Delete row 1',
    )[0];
    deleteRow0.props.onPress();
    expect(content.rows).toEqual([['R1C0', 'R1C1']]);
    expect(content.cellRuns).toEqual([[undefined, [{ start: 0, end: 4, bold: true }]]]);
    expect(content.cellBackgrounds).toEqual({ '-1,0': 'purple', '0,1': 'blue' });
  });

  it('clears editing cell and formatting target when rows or columns shrink externally and expand again', () => {
    let content: TableBlockContent = {
      columns: ['C1', 'C2'],
      rows: [
        ['R0C0', 'R0C1'],
        ['R1C0', 'R1C1'],
      ],
    };
    const onChange = vi.fn((updated: TableBlockContent) => {
      content = updated;
    });

    let capturedCtx: any = null;
    const ContextSpy = () => {
      capturedCtx = useMobileFormatting();
      return React.createElement(MobileTableBlock, { content, onChange });
    };
    const Harness = () =>
      React.createElement(MobileFormattingProvider, null, React.createElement(ContextSpy));

    let tree = renderTree(React.createElement(Harness));

    // Edit body cell (1, 1)
    const cell11Touch = findElements(
      tree,
      (el) => el.type === 'TouchableOpacity' && el.props?.testID === 'mobile-table-cell-touch-1-1',
    )[0];
    expect(cell11Touch).toBeDefined();
    cell11Touch.props.onPress();
    tree = renderTree(React.createElement(Harness));

    const cellInput = findElements(tree, (el) => el.type === 'TextInput' && el.props?.value === 'R1C1')[0];
    expect(cellInput).toBeDefined();
    cellInput.props.onFocus?.();
    expect(capturedCtx.activeState.hasTarget).toBe(true);
    expect(capturedCtx.activeTargetId).not.toBeNull();

    // External update shrinks rows so (1, 1) is invalid
    content = {
      columns: ['C1', 'C2'],
      rows: [['R0C0', 'R0C1']],
    };
    tree = renderTree(React.createElement(Harness));
    expect(findElements(tree, (el) => el.type === 'TextInput')).toHaveLength(0);
    expect(capturedCtx.activeState.hasTarget).toBe(false);
    expect(capturedCtx.activeTargetId).toBeNull();

    // External update adds row 1 back
    content = {
      columns: ['C1', 'C2'],
      rows: [
        ['R0C0', 'R0C1'],
        ['R1C0', 'R1C1-new'],
      ],
    };
    tree = renderTree(React.createElement(Harness));
    expect(findElements(tree, (el) => el.type === 'TextInput')).toHaveLength(0);

    // Tapping (1, 1) again enters edit mode and applies keystrokes cleanly
    const readdedCellTouch = findElements(
      tree,
      (el) => el.type === 'TouchableOpacity' && el.props?.testID === 'mobile-table-cell-touch-1-1',
    )[0];
    expect(readdedCellTouch).toBeDefined();
    readdedCellTouch.props.onPress();
    tree = renderTree(React.createElement(Harness));

    const readdedCellInput = findElements(
      tree,
      (el) => el.type === 'TextInput' && el.props?.value === 'R1C1-new',
    )[0];
    expect(readdedCellInput).toBeDefined();
    readdedCellInput.props.onChangeText('R1C1-edited');
    expect(content.rows[1][1]).toBe('R1C1-edited');

    tree = renderTree(React.createElement(Harness));
    const activeCellInput = findElements(tree, (el) => el.type === 'TextInput')[0];
    activeCellInput.props.onBlur?.();
    tree = renderTree(React.createElement(Harness));

    // Now edit header cell (-1, 1), shrink columns externally, then re-add column 1
    const hdr1Touch = findElements(
      tree,
      (el) => el.type === 'TouchableOpacity' && el.props?.testID === 'mobile-table-header-touch-1',
    )[0];
    expect(hdr1Touch).toBeDefined();
    hdr1Touch.props.onPress();
    tree = renderTree(React.createElement(Harness));

    const hdrInput = findElements(tree, (el) => el.type === 'TextInput' && el.props?.value === 'C2')[0];
    expect(hdrInput).toBeDefined();
    hdrInput.props.onFocus?.();
    expect(capturedCtx.activeState.hasTarget).toBe(true);
    expect(capturedCtx.activeTargetId).not.toBeNull();

    // External update shrinks columns
    content = {
      columns: ['C1'],
      rows: [['R0C0'], ['R1C0']],
    };
    tree = renderTree(React.createElement(Harness));
    expect(findElements(tree, (el) => el.type === 'TextInput')).toHaveLength(0);
    expect(capturedCtx.activeState.hasTarget).toBe(false);
    expect(capturedCtx.activeTargetId).toBeNull();

    // External update adds column 1 back
    content = {
      columns: ['C1', 'C2-new'],
      rows: [
        ['R0C0', ''],
        ['R1C0', ''],
      ],
    };
    tree = renderTree(React.createElement(Harness));
    expect(findElements(tree, (el) => el.type === 'TextInput')).toHaveLength(0);

    const readdedHdrTouch = findElements(
      tree,
      (el) => el.type === 'TouchableOpacity' && el.props?.testID === 'mobile-table-header-touch-1',
    )[0];
    expect(readdedHdrTouch).toBeDefined();
    readdedHdrTouch.props.onPress();
    tree = renderTree(React.createElement(Harness));

    const readdedHdrInput = findElements(
      tree,
      (el) => el.type === 'TextInput' && el.props?.value === 'C2-new',
    )[0];
    expect(readdedHdrInput).toBeDefined();
    readdedHdrInput.props.onChangeText('C2-edited');
    expect(content.columns[1]).toBe('C2-edited');
  });

  it('matches column width for 1-row tables (rows: []) and materializes rows on body cellBackgrounds so BlockValidator accepts it', () => {
    // 1) 1-column 1-row table: fallback body row must have 1 cell (not 2)
    let oneColTable: TableBlockContent = {
      columns: ['Only'],
      rows: [],
    };
    const oneColTree = renderTree(
      React.createElement(MobileTableBlock, {
        content: oneColTable,
        onChange: (u) => {
          oneColTable = u;
        },
      }),
    );
    expect(
      findElements(oneColTree, (el) => el.props?.testID === 'mobile-table-cell-0-0'),
    ).toHaveLength(1);
    expect(
      findElements(oneColTree, (el) => el.props?.testID === 'mobile-table-cell-0-1'),
    ).toHaveLength(0);

    // 2) 3-column 1-row table: fallback body row renders all 3 columns and materializes rows on cellBg
    resetReactSim();
    let threeColTable: TableBlockContent = {
      columns: ['A', 'B', 'C'],
      rows: [],
    };
    const onChange = vi.fn((updated: TableBlockContent) => {
      threeColTable = updated;
    });

    let capturedCtx: any = null;
    const ContextSpy = () => {
      capturedCtx = useMobileFormatting();
      return React.createElement(MobileTableBlock, { content: threeColTable, onChange });
    };
    const Harness = () =>
      React.createElement(MobileFormattingProvider, null, React.createElement(ContextSpy));

    let tree = renderTree(React.createElement(Harness));
    const cell02Touch = findElements(
      tree,
      (el) => el.type === 'TouchableOpacity' && el.props?.testID === 'mobile-table-cell-touch-0-2',
    )[0];
    expect(cell02Touch).toBeDefined();

    cell02Touch.props.onPress();
    tree = renderTree(React.createElement(Harness));
    const cellInput = findElements(tree, (el) => el.type === 'TextInput')[0];
    expect(cellInput).toBeDefined();
    cellInput.props.onFocus?.();
    cellInput.props.onSelectionChange({ nativeEvent: { selection: { start: 0, end: 0 } } });

    capturedCtx.applyBgColor('yellow');

    expect(threeColTable.rows).toEqual([['', '', '']]);
    expect(threeColTable.cellBackgrounds).toEqual({ '0,2': 'yellow' });
    expect(validateBlockContent('table', threeColTable)).toEqual({ valid: true });
  });
});

describe('Nested MobileToggleBlock & MobileColumnsBlock with MobileFormattingProvider', () => {
  beforeEach(() => {
    resetReactSim();
    mockIsDark = false;
  });

  it('connects nested MobileTextBlock inside Toggle and Columns to ancestor MobileFormattingProvider', () => {
    let toggleContent: ToggleBlockContent = {
      title: 'Section',
      isOpen: true,
      children: [{ id: 'nt1', type: 'text', content: { text: 'Nested', level: 'paragraph' } }],
    };
    let colContent: ColumnsBlockContent = {
      leftRatio: 0.5,
      left: [{ id: 'cl1', type: 'text', content: { text: 'ColText', level: 'paragraph' } }],
      right: [],
    };

    let capturedCtx: any = null;
    const Harness = () => {
      capturedCtx = useMobileFormatting();
      return React.createElement(
        'View',
        null,
        React.createElement(MobileToggleBlock, {
          content: toggleContent,
          onChange: (u) => {
            toggleContent = u;
          },
        }),
        React.createElement(MobileColumnsBlock, {
          content: colContent,
          onChange: (u) => {
            colContent = u;
          },
        }),
      );
    };
    const Root = () =>
      React.createElement(MobileFormattingProvider, null, React.createElement(Harness));

    let tree = renderTree(React.createElement(Root));
    const displays = findElements(
      tree,
      (el) => el.type === 'TouchableOpacity' && el.props?.testID === 'mobile-text-display',
    );
    expect(displays).toHaveLength(2);

    // Tap first nested text block (inside Toggle)
    displays[0].props.onPress();
    tree = renderTree(React.createElement(Root));
    const input = findElements(
      tree,
      (el) => el.type === 'TextInput' && el.props?.value === 'Nested',
    )[0];
    expect(input).toBeDefined();
    input.props.onFocus?.();
    input.props.onSelectionChange({ nativeEvent: { selection: { start: 0, end: 6 } } });
    capturedCtx.applyStyle({ bold: true });
    expect((toggleContent.children[0].content as TextBlockContent).runs).toEqual([
      { start: 0, end: 6, bold: true },
    ]);

    // Tap second nested text block (inside Columns)
    tree = renderTree(React.createElement(Root));
    const colDisplay = findElements(
      tree,
      (el) => el.type === 'TouchableOpacity' && el.props?.testID === 'mobile-text-display',
    )[0];
    colDisplay.props.onPress();
    tree = renderTree(React.createElement(Root));
    const colInput = findElements(
      tree,
      (el) => el.type === 'TextInput' && el.props?.value === 'ColText',
    )[0];
    expect(colInput).toBeDefined();
    colInput.props.onFocus?.();
    colInput.props.onSelectionChange({ nativeEvent: { selection: { start: 0, end: 3 } } });
    capturedCtx.applyStyle({ color: 'blue' });
    expect((colContent.left[0].content as TextBlockContent).runs).toEqual([
      { start: 0, end: 3, color: 'blue' },
    ]);
  });
});
