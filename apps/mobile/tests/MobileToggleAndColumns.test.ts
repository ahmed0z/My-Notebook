import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import {
  ToggleBlockContent,
  ColumnsBlockContent,
  NoteDto,
  BlockDto,
  MAX_BLOCK_DEPTH,
} from '@notebook/shared';
import { MobileToggleBlock } from '../src/components/editor/MobileToggleBlock';
import { MobileColumnsBlock, clampMobileColumnRatio } from '../src/components/editor/MobileColumnsBlock';
import { MobileNestedBlockList } from '../src/components/editor/MobileNestedBlockList';
import { BlockToolbar } from '../src/components/editor/BlockToolbar';
import { MobileBlockEditor } from '../src/components/editor/MobileBlockEditor';
import { MobileNoteCard } from '../src/components/MobileNoteCard';

// Simulated React Hooks state for Node Vitest environment
let stateStore: any[] = [];
let stateIndex = 0;
let refStore: any[] = [];
let refIndex = 0;
let effectCallbacks: (() => void)[] = [];

function resetReactMock() {
  stateStore = [];
  stateIndex = 0;
  refStore = [];
  refIndex = 0;
  effectCallbacks = [];
}

vi.mock('react', async () => {
  const actual: any = await vi.importActual('react');
  const useStateMock = (init: any) => {
    const idx = stateIndex++;
    if (stateStore[idx] === undefined) {
      stateStore[idx] = typeof init === 'function' ? init() : init;
    }
    const set = (val: any) => {
      stateStore[idx] = typeof val === 'function' ? val(stateStore[idx]) : val;
    };
    return [stateStore[idx], set];
  };
  const useRefMock = (init: any) => {
    const idx = refIndex++;
    if (refStore[idx] === undefined) {
      refStore[idx] = { current: init };
    }
    return refStore[idx];
  };
  const useReducerMock = (reducer: any, init: any) => {
    const idx = stateIndex++;
    if (stateStore[idx] === undefined) {
      stateStore[idx] = init;
    }
    const dispatch = (action: any) => {
      stateStore[idx] = reducer(stateStore[idx], action);
    };
    return [stateStore[idx], dispatch];
  };
  const useEffectMock = (cb: () => void) => {
    effectCallbacks.push(cb);
  };
  return {
    ...actual,
    default: {
      ...actual.default,
      useState: useStateMock,
      useRef: useRefMock,
      useReducer: useReducerMock,
      useEffect: useEffectMock,
      useMemo: (fn: () => any) => fn(),
      useCallback: (fn: any) => fn,
    },
    useState: useStateMock,
    useRef: useRefMock,
    useReducer: useReducerMock,
    useEffect: useEffectMock,
    useMemo: (fn: () => any) => fn(),
    useCallback: (fn: any) => fn,
  };
});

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
      inputBg: '#f5f5f4',
      accent: '#1c1917',
      accentText: '#ffffff',
      buttonBg: '#1c1917',
      buttonText: '#ffffff',
    },
    getNoteCardColor: () => '#ffffff',
  }),
}));

vi.mock('../src/storage/authStorage', () => ({
  getServerUrl: vi.fn().mockResolvedValue('http://localhost:5000'),
  getToken: vi.fn().mockResolvedValue('test-token'),
}));

vi.mock('../src/api/mobileClient', () => ({
  MobileApiClient: {
    addBlock: vi.fn().mockResolvedValue({
      id: 'new-block-1',
      noteId: 'n1',
      type: 'toggle',
      content: { title: '', isOpen: true, children: [] },
      position: 0,
      createdAt: '',
      updatedAt: '',
    }),
    patchBlock: vi.fn().mockResolvedValue({}),
    deleteBlock: vi.fn().mockResolvedValue({}),
    reorderBlocks: vi.fn().mockResolvedValue({}),
  },
}));

// Track PanResponder configs created during render
let lastPanResponderConfig: any = null;

vi.mock('react-native', () => {
  const React = require('react');
  return {
    View: (props: any) => React.createElement('View', props, props.children),
    Text: (props: any) => React.createElement('Text', props, props.children),
    Image: (props: any) => React.createElement('Image', props, props.children),
    TextInput: (props: any) => React.createElement('TextInput', props, props.children),
    ScrollView: (props: any) => React.createElement('ScrollView', props, props.children),
    TouchableOpacity: (props: any) => React.createElement('TouchableOpacity', props, props.children),
    Modal: (props: any) => React.createElement('Modal', props, props.children),
    FlatList: (props: any) => React.createElement('FlatList', props, props.children),
    PanResponder: {
      create: (config: any) => {
        lastPanResponderConfig = config;
        return {
          panHandlers: {
            'data-pan-responder': true,
            onStartShouldSetResponder: config.onStartShouldSetPanResponder,
            onMoveShouldSetResponder: config.onMoveShouldSetPanResponder,
            onResponderGrant: config.onPanResponderGrant,
            onResponderMove: config.onPanResponderMove,
            onResponderRelease: config.onPanResponderRelease,
          },
        };
      },
    },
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

function getAllText(element: any): string {
  if (element === null || element === undefined || typeof element === 'boolean') return '';
  if (typeof element === 'string' || typeof element === 'number') return String(element);
  if (Array.isArray(element)) return element.map(getAllText).join(' ');
  if (typeof element === 'object' && element.props?.children !== undefined) {
    return getAllText(element.props.children);
  }
  return '';
}

function flattenStyle(style: any): Record<string, any> {
  if (!style) return {};
  if (Array.isArray(style)) {
    return Object.assign({}, ...style.filter(Boolean).map(flattenStyle));
  }
  return style;
}

describe('MobileToggleBlock', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetReactMock();
  });

  it('toggles isOpen on arrow press', () => {
    const content: ToggleBlockContent = {
      title: 'My Section',
      isOpen: false,
      children: [],
    };
    const onChange = vi.fn();

    const el = MobileToggleBlock({ content, onChange });
    const toggleBtn = findElements(
      el,
      (node) => node.props?.accessibilityLabel === 'Expand toggle'
    )[0];

    expect(toggleBtn).toBeDefined();
    expect(toggleBtn.props.accessibilityState).toEqual({ expanded: false });

    toggleBtn.props.onPress();
    expect(onChange).toHaveBeenCalledWith({
      title: 'My Section',
      isOpen: true,
      children: [],
    });
  });

  it('edits title via TextInput', () => {
    const content: ToggleBlockContent = {
      title: 'Old Title',
      isOpen: false,
      children: [],
    };
    const onChange = vi.fn();

    const el = MobileToggleBlock({ content, onChange });
    const titleInput = findElements(
      el,
      (node) => typeof node.props?.onChangeText === 'function' && node.props?.value === 'Old Title'
    )[0];

    expect(titleInput).toBeDefined();
    titleInput.props.onChangeText('New Title');
    expect(onChange).toHaveBeenCalledWith({
      title: 'New Title',
      isOpen: false,
      children: [],
    });
  });

  it('hides nested children when isOpen is false and renders them when isOpen is true', () => {
    const content: ToggleBlockContent = {
      title: 'Details',
      isOpen: false,
      children: [
        { id: 'c1', type: 'text', content: { text: 'Hidden child', level: 'paragraph' } },
      ],
    };
    const onChange = vi.fn();

    const closedEl = MobileToggleBlock({ content, onChange });
    const closedInputs = findElements(
      closedEl,
      (node) => typeof node.props?.onChangeText === 'function' && node.props?.value === 'Hidden child'
    );
    expect(closedInputs.length).toBe(0);

    resetReactMock();
    const openEl = MobileToggleBlock({ content: { ...content, isOpen: true }, onChange });
    const nestedLists = findElements(openEl, (node) => node.type === MobileNestedBlockList);
    expect(nestedLists.length).toBe(1);
    expect(nestedLists[0].props.blocks).toHaveLength(1);
    expect(nestedLists[0].props.depth).toBe(1);
  });

  it('renders mobile-nested-empty-click-area with no add-block buttons and appends a text block on press', () => {
    const onChange = vi.fn();

    const elEmpty = MobileNestedBlockList({
      blocks: [],
      onChange,
      depth: 0,
    });
    const addBtns = findElements(
      elEmpty,
      (node) =>
        typeof node.props?.onPress === 'function' &&
        (getAllText(node).includes('+ Text') ||
          getAllText(node).includes('+ Toggle') ||
          getAllText(node).includes('2-Col'))
    );
    expect(addBtns.length).toBe(0);

    const emptyClickArea = findElements(
      elEmpty,
      (node) => node.props?.testID === 'mobile-nested-empty-click-area'
    )[0];
    expect(emptyClickArea).toBeDefined();
    emptyClickArea.props.onPress();
    expect(onChange).toHaveBeenCalledTimes(1);
    const addedBlocks = onChange.mock.calls[0][0];
    expect(addedBlocks).toHaveLength(1);
    expect(addedBlocks[0].type).toBe('text');
    expect(addedBlocks[0].content).toEqual({ text: '', level: 'paragraph' });
  });
});

describe('MobileColumnsBlock', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetReactMock();
    lastPanResponderConfig = null;
  });

  it('clamps ratio to [0.25, 0.75] with default 0.5', () => {
    expect(clampMobileColumnRatio(undefined)).toBe(0.5);
    expect(clampMobileColumnRatio(NaN)).toBe(0.5);
    expect(clampMobileColumnRatio(0.1)).toBe(0.25);
    expect(clampMobileColumnRatio(0.9)).toBe(0.75);
    expect(clampMobileColumnRatio(0.4)).toBe(0.4);
  });

  it('renders left and right columns side-by-side according to leftRatio', () => {
    const content: ColumnsBlockContent = {
      leftRatio: 0.35,
      left: [{ id: 'l1', type: 'text', content: { text: 'Left', level: 'paragraph' } }],
      right: [{ id: 'r1', type: 'text', content: { text: 'Right', level: 'paragraph' } }],
    };
    const onChange = vi.fn();

    const el = MobileColumnsBlock({ content, onChange });
    const leftPane = findElements(el, (node) => node.props?.testID === 'columns-left-pane')[0];
    const rightPane = findElements(el, (node) => node.props?.testID === 'columns-right-pane')[0];

    expect(leftPane).toBeDefined();
    expect(rightPane).toBeDefined();
    expect(flattenStyle(leftPane.props.style).flex).toBeCloseTo(0.35, 3);
    expect(flattenStyle(rightPane.props.style).flex).toBeCloseTo(0.65, 3);

    const nestedLists = findElements(el, (node) => node.type === MobileNestedBlockList);
    expect(nestedLists).toHaveLength(2);
    expect(nestedLists[0].props.depth).toBe(1);
    expect(nestedLists[1].props.depth).toBe(1);
  });

  it('resizes leftRatio via PanResponder on center barrier and clamps to [0.25, 0.75]', () => {
    const content: ColumnsBlockContent = {
      leftRatio: 0.5,
      left: [],
      right: [],
    };
    const onChange = vi.fn();

    const el = MobileColumnsBlock({ content, onChange });
    const container = findElements(el, (node) => node.props?.testID === 'columns-container')[0];
    expect(container).toBeDefined();
    // Simulate container layout measurement (width = 400)
    container.props.onLayout({ nativeEvent: { layout: { width: 400, height: 100, x: 0, y: 0 } } });

    const barrier = findElements(
      el,
      (node) => node.props?.accessibilityLabel === 'Resize columns'
    )[0];
    expect(barrier).toBeDefined();
    expect(lastPanResponderConfig).toBeTruthy();

    // Drag right by +150px out of 400px => +0.375 => 0.875 => clamped to 0.75
    lastPanResponderConfig.onPanResponderGrant();
    lastPanResponderConfig.onPanResponderMove({}, { dx: 150 });
    lastPanResponderConfig.onPanResponderRelease({}, { dx: 150 });

    expect(onChange).toHaveBeenCalledWith({
      leftRatio: 0.75,
      left: [],
      right: [],
    });

    // Drag left by -180px out of 400px from 0.5 => 0.05 => clamped to 0.25
    onChange.mockClear();
    lastPanResponderConfig.onPanResponderGrant();
    lastPanResponderConfig.onPanResponderMove({}, { dx: -180 });
    lastPanResponderConfig.onPanResponderRelease({}, { dx: -180 });

    expect(onChange).toHaveBeenCalledWith({
      leftRatio: 0.25,
      left: [],
      right: [],
    });

    // Termination request should decline, and terminate should commit/reset dragRatio
    expect(lastPanResponderConfig.onPanResponderTerminationRequest()).toBe(false);
    onChange.mockClear();
    lastPanResponderConfig.onPanResponderGrant();
    lastPanResponderConfig.onPanResponderMove({}, { dx: 40 });
    lastPanResponderConfig.onPanResponderTerminate();
    expect(onChange).toHaveBeenCalledWith({
      leftRatio: 0.6,
      left: [],
      right: [],
    });
  });
});

describe('BlockToolbar & MobileBlockEditor integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetReactMock();
  });

  it('BlockToolbar renders + Toggle and + 2-Col buttons and calls onAddBlock', () => {
    const onAddBlock = vi.fn();
    const el = BlockToolbar({ onAddBlock, isSaving: false });

    const toggleBtn = findElements(
      el,
      (node) => typeof node.props?.onPress === 'function' && getAllText(node).includes('+ Toggle')
    )[0];
    const colBtn = findElements(
      el,
      (node) => typeof node.props?.onPress === 'function' && getAllText(node).includes('+ 2-Col')
    )[0];

    expect(toggleBtn).toBeDefined();
    expect(colBtn).toBeDefined();

    toggleBtn.props.onPress();
    expect(onAddBlock).toHaveBeenCalledWith('toggle');

    colBtn.props.onPress();
    expect(onAddBlock).toHaveBeenCalledWith('columns');
  });

  it('MobileBlockEditor renders toggle and columns blocks', () => {
    const initialBlocks: BlockDto[] = [
      {
        id: 'b1',
        noteId: 'n1',
        type: 'toggle',
        content: { title: 'T1', isOpen: true, children: [] },
        position: 0,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'b2',
        noteId: 'n1',
        type: 'columns',
        content: { leftRatio: 0.5, left: [], right: [] },
        position: 1,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const el = MobileBlockEditor({ noteId: 'n1', initialBlocks });
    const toggles = findElements(el, (node) => node.type === MobileToggleBlock);
    const cols = findElements(el, (node) => node.type === MobileColumnsBlock);

    expect(toggles).toHaveLength(1);
    expect(cols).toHaveLength(1);
  });
});

describe('MobileNoteCard previews for toggle and columns', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetReactMock();
  });

  it('renders preview for toggle block', () => {
    const note: NoteDto = {
      id: 'n1',
      title: 'Note with Toggle',
      color: 'default',
      isPinned: false,
      isArchived: false,
      position: 0,
      spaceId: null,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b1',
          noteId: 'n1',
          type: 'toggle',
          content: { title: 'FAQ Section', isOpen: false, children: [] },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    const el = MobileNoteCard({ note, onPress: vi.fn() });
    const text = getAllText(el);
    expect(text).toContain('FAQ Section');
  });

  it('renders preview for columns block', () => {
    const note: NoteDto = {
      id: 'n2',
      title: 'Note with Columns',
      color: 'default',
      isPinned: false,
      isArchived: false,
      position: 0,
      spaceId: null,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b2',
          noteId: 'n2',
          type: 'columns',
          content: {
            leftRatio: 0.5,
            left: [{ id: 'l1', type: 'text', content: { text: 'Left Col Text', level: 'paragraph' } }],
            right: [],
          },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    const el = MobileNoteCard({ note, onPress: vi.fn() });
    const text = getAllText(el);
    expect(text).toContain('Left Col Text');
    expect(text).toContain('Empty');
  });
});
