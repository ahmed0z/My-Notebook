import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import {
  BlockDto,
  ChecklistBlockContent,
  NoteDto,
  NoteSnapshot,
  TableBlockContent,
  TextBlockContent,
  toNoteSnapshot,
} from '@notebook/shared';
import { MobileApiClient } from '../src/api/mobileClient';
import { MobileFormattingBar } from '../src/components/editor/MobileFormattingBar';
import { BlockToolbar } from '../src/components/editor/BlockToolbar';
import { blockReducer } from '../src/components/editor/blockReducer';
import { MobileBlockEditor } from '../src/components/editor/MobileBlockEditor';
import { useMobileFormatting } from '../src/components/editor/formattingUtils';
import { useMobileNoteHistory } from '../src/components/editor/history/useMobileNoteHistory';
import { NoteDetailScreen } from '../src/screens/NoteDetailScreen';

// ---------------------------------------------------------------------------
// Simulated React Hooks + Context + Tree Renderer for Node Vitest
// (Matches apps/mobile/tests/MobileFormatting.test.ts harness conventions)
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
let pendingEffects: Array<{
  path: string;
  idx: number;
  cb: () => void | (() => void);
  deps: any[] | undefined;
}> = [];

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

vi.mock('../src/api/mobileClient', () => ({
  MobileApiClient: {
    getNote: vi.fn(),
    getSpaces: vi.fn().mockResolvedValue([]),
    getNotes: vi.fn().mockResolvedValue([]),
    updateNote: vi.fn().mockResolvedValue({}),
    deleteNote: vi.fn().mockResolvedValue({}),
    moveNote: vi.fn().mockResolvedValue({}),
    addBlock: vi.fn(),
    patchBlock: vi.fn().mockResolvedValue({}),
    deleteBlock: vi.fn().mockResolvedValue(undefined),
    reorderBlocks: vi.fn().mockResolvedValue(undefined),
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
      const seg =
        child && typeof child === 'object' && child.key != null ? String(child.key) : String(idx);
      return expandElement(child, `${path}.${seg}`);
    });
  }
  if (typeof node !== 'object') return node;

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

function renderTree(element: React.ReactElement, passes = 3): any {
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

function getAllText(element: any): string {
  if (element === null || element === undefined || typeof element === 'boolean') return '';
  if (typeof element === 'string' || typeof element === 'number') return String(element);
  if (Array.isArray(element)) return element.map(getAllText).join(' ');
  if (typeof element === 'object' && element.props?.children !== undefined) {
    return getAllText(element.props.children);
  }
  return '';
}

function getFormattingCtx(tree: any) {
  return findElements(tree, (n) => n.props?.value?.activeState !== undefined)[0]?.props.value;
}

function flattenStyle(style: any): Record<string, any> {
  if (!style) return {};
  if (Array.isArray(style)) {
    return Object.assign({}, ...style.filter(Boolean).map(flattenStyle));
  }
  return style;
}

function renderMobileHook<TProps, TResult>(
  hook: (props: TProps) => TResult,
  initialProps: TProps,
) {
  let currentProps = initialProps;
  const result = { current: undefined as unknown as TResult };

  const Host: React.FC<{ props: TProps }> = ({ props }) => {
    result.current = hook(props);
    return null;
  };

  renderTree(React.createElement(Host, { props: currentProps }), 2);

  return {
    result,
    rerender: (nextProps: TProps = currentProps) => {
      currentProps = nextProps;
      renderTree(React.createElement(Host, { props: currentProps }), 2);
    },
    unmount: () => {
      resetReactSim();
    },
  };
}

function makeSnapshot(
  title: string,
  entries: Array<{ id: string; text: string; level?: 'paragraph' | 'h1' | 'h2' | 'h3' }>,
): NoteSnapshot {
  return {
    title,
    blocks: entries.map((entry, index) => ({
      id: entry.id,
      type: 'text',
      content: {
        text: entry.text,
        level: entry.level ?? 'paragraph',
      } satisfies TextBlockContent,
      position: index,
    })),
  };
}

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function flushMicrotasks(rounds = 24) {
  for (let i = 0; i < rounds; i++) {
    await Promise.resolve();
  }
}

function resetApiMocks() {
  vi.clearAllMocks();
  vi.mocked(MobileApiClient.getSpaces).mockResolvedValue([]);
  vi.mocked(MobileApiClient.getNotes).mockResolvedValue([]);
  vi.mocked(MobileApiClient.updateNote).mockResolvedValue({} as never);
  vi.mocked(MobileApiClient.deleteNote).mockResolvedValue(undefined);
  vi.mocked(MobileApiClient.moveNote).mockResolvedValue({} as never);
  vi.mocked(MobileApiClient.patchBlock).mockResolvedValue({} as never);
  vi.mocked(MobileApiClient.deleteBlock).mockResolvedValue(undefined);
  vi.mocked(MobileApiClient.reorderBlocks).mockResolvedValue(undefined);
  vi.mocked(MobileApiClient.getBacklinks).mockResolvedValue([]);
  vi.mocked(MobileApiClient.addBlock).mockResolvedValue({
    id: 'srv-default',
    noteId: 'note-1',
    type: 'text',
    content: { text: '', level: 'paragraph' },
    position: 0,
    createdAt: '',
    updatedAt: '',
  } as never);
}

// ---------------------------------------------------------------------------
// 1. MobileFormattingBar Undo / Redo controls
// ---------------------------------------------------------------------------
describe('MobileFormattingBar Undo/Redo controls', () => {
  beforeEach(() => {
    resetReactSim();
    resetApiMocks();
  });

  it('renders mobile-formatting-undo and mobile-formatting-redo, honors disabled state & opacity, and invokes callbacks when enabled', () => {
    const onUndo = vi.fn();
    const onRedo = vi.fn();

    const disabledTree = renderTree(
      React.createElement(MobileFormattingBar, {
        isOpen: true,
        activeState: { hasTarget: true, style: {}, mixed: {} },
        onApplyStyle: vi.fn(),
        onApplyBgColor: vi.fn(),
        onClearFormatting: vi.fn(),
        canUndo: false,
        canRedo: false,
        onUndo,
        onRedo,
      }),
    );

    const undoDisabled = findElements(
      disabledTree,
      (el) => el.props?.testID === 'mobile-formatting-undo',
    )[0];
    const redoDisabled = findElements(
      disabledTree,
      (el) => el.props?.testID === 'mobile-formatting-redo',
    )[0];

    expect(undoDisabled).toBeDefined();
    expect(redoDisabled).toBeDefined();
    expect(undoDisabled.props.accessibilityLabel).toBe('Undo');
    expect(redoDisabled.props.accessibilityLabel).toBe('Redo');
    expect(undoDisabled.props.accessibilityState).toEqual({ disabled: true });
    expect(redoDisabled.props.accessibilityState).toEqual({ disabled: true });
    expect(undoDisabled.props.disabled).toBe(true);
    expect(redoDisabled.props.disabled).toBe(true);
    expect(flattenStyle(undoDisabled.props.style).opacity).toBe(0.35);
    expect(flattenStyle(redoDisabled.props.style).opacity).toBe(0.35);
    expect(getAllText(undoDisabled)).toContain('↶');
    expect(getAllText(redoDisabled)).toContain('↷');

    undoDisabled.props.onPress?.();
    redoDisabled.props.onPress?.();
    expect(onUndo).not.toHaveBeenCalled();
    expect(onRedo).not.toHaveBeenCalled();

    resetReactSim();
    const enabledTree = renderTree(
      React.createElement(MobileFormattingBar, {
        isOpen: true,
        activeState: { hasTarget: true, style: {}, mixed: {} },
        onApplyStyle: vi.fn(),
        onApplyBgColor: vi.fn(),
        onClearFormatting: vi.fn(),
        canUndo: true,
        canRedo: true,
        onUndo,
        onRedo,
      }),
    );

    const undoEnabled = findElements(
      enabledTree,
      (el) => el.props?.testID === 'mobile-formatting-undo',
    )[0];
    const redoEnabled = findElements(
      enabledTree,
      (el) => el.props?.testID === 'mobile-formatting-redo',
    )[0];

    expect(undoEnabled.props.accessibilityState).toEqual({ disabled: false });
    expect(redoEnabled.props.accessibilityState).toEqual({ disabled: false });
    expect(undoEnabled.props.disabled).toBe(false);
    expect(redoEnabled.props.disabled).toBe(false);
    expect(flattenStyle(undoEnabled.props.style).opacity).toBeUndefined();
    expect(flattenStyle(redoEnabled.props.style).opacity).toBeUndefined();

    undoEnabled.props.onPress();
    redoEnabled.props.onPress();
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(onRedo).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
// 2. BlockToolbar Retry Sync indicator
// ---------------------------------------------------------------------------
describe('BlockToolbar sync error retry state', () => {
  beforeEach(() => {
    resetReactSim();
    resetApiMocks();
  });

  it('renders mobile-retry-sync-btn when syncError=true and !isSaving, and invokes onRetrySync on press', () => {
    const onRetrySync = vi.fn();

    const savedTree = renderTree(
      React.createElement(BlockToolbar, {
        onAddBlock: vi.fn(),
        isSaving: false,
        syncError: false,
        onRetrySync,
      }),
    );
    expect(getAllText(savedTree)).toContain('Saved');
    expect(
      findElements(savedTree, (el) => el.props?.testID === 'mobile-retry-sync-btn'),
    ).toHaveLength(0);

    const savingTree = renderTree(
      React.createElement(BlockToolbar, {
        onAddBlock: vi.fn(),
        isSaving: true,
        syncError: true,
        onRetrySync,
      }),
    );
    expect(getAllText(savingTree)).toContain('Saving...');
    expect(
      findElements(savingTree, (el) => el.props?.testID === 'mobile-retry-sync-btn'),
    ).toHaveLength(0);

    const errorTree = renderTree(
      React.createElement(BlockToolbar, {
        onAddBlock: vi.fn(),
        isSaving: false,
        syncError: true,
        onRetrySync,
      }),
    );
    const retryBtn = findElements(
      errorTree,
      (el) => el.type === 'TouchableOpacity' && el.props?.testID === 'mobile-retry-sync-btn',
    )[0];
    expect(retryBtn).toBeDefined();
    expect(retryBtn.props.accessibilityLabel).toBe('Sync failed, retry');
    expect(getAllText(retryBtn)).toContain('Sync failed · Retry');
    expect(getAllText(errorTree)).not.toContain('Saved');

    retryBtn.props.onPress();
    expect(onRetrySync).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
// 3. useMobileNoteHistory engine & reconciliation tests
// ---------------------------------------------------------------------------
describe('useMobileNoteHistory', () => {
  beforeEach(() => {
    resetReactSim();
    resetApiMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('coordinates title and blocks atomically, cancels timers via onBeforeReconcile, caps at 100, and isolates noteId switches', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-02T12:00:00.000Z'));

    const events: string[] = [];
    const onBeforeReconcile = vi.fn(() => {
      events.push('onBeforeReconcile');
    });
    const onBlocksRemapped = vi.fn();
    const onSyncSettled = vi.fn();

    const hook = renderMobileHook(
      (props: { noteId: string }) =>
        useMobileNoteHistory({
          noteId: props.noteId,
          onBeforeReconcile,
          onBlocksRemapped,
          onSyncSettled,
          retryDelaysMs: [10, 20],
        }),
      { noteId: 'note-1' },
    );

    const s0 = makeSnapshot('Initial Title', [{ id: 'b1', text: 'a' }]);
    const sTitle1 = makeSnapshot('Edited', [{ id: 'b1', text: 'a' }]);
    const sTitle2 = makeSnapshot('Edited Title', [{ id: 'b1', text: 'a' }]);
    const sBlock1 = makeSnapshot('Edited Title', [{ id: 'b1', text: 'ab' }]);

    hook.result.current.initialize(s0);
    hook.rerender();

    expect(hook.result.current.canUndo).toBe(false);
    expect(hook.result.current.canRedo).toBe(false);

    // Coalesce title edits within 700ms
    hook.result.current.recordSnapshot(sTitle1, 'coalesce', 'title');
    vi.advanceTimersByTime(300);
    hook.result.current.recordSnapshot(sTitle2, 'coalesce', 'title');
    // Different coalesceKey ('block:b1:text') pushes separate step
    hook.result.current.recordSnapshot(sBlock1, 'coalesce', 'block:b1:text');
    hook.rerender();

    expect(hook.result.current.canUndo).toBe(true);

    const deferredPatch = createDeferred<Record<string, unknown>>();
    vi.mocked(MobileApiClient.patchBlock).mockImplementationOnce(() => {
      events.push('MobileApiClient.patchBlock');
      return deferredPatch.promise as never;
    });
    hook.result.current.markConfirmedStep({ type: 'title', title: 'Edited Title' });
    hook.result.current.markConfirmedStep({ type: 'patch', block: sBlock1.blocks[0] });

    const restored1 = hook.result.current.undo();
    events.push('undo:returned');
    await flushMicrotasks();

    expect(restored1).toEqual(sTitle2);
    expect(events).toEqual([
      'onBeforeReconcile',
      'undo:returned',
      'MobileApiClient.patchBlock',
    ]);

    deferredPatch.resolve({});
    await flushMicrotasks();

    const restored0 = hook.result.current.undo();
    await flushMicrotasks();
    expect(restored0).toEqual(s0);
    expect(vi.mocked(MobileApiClient.updateNote)).toHaveBeenCalledWith('note-1', {
      title: 'Initial Title',
    });

    // Verify 100 entry cap
    hook.result.current.initialize(s0);
    for (let i = 1; i <= 105; i++) {
      hook.result.current.recordSnapshot(
        makeSnapshot('Initial Title', [{ id: 'b1', text: `v${i}` }]),
        'discrete',
      );
    }
    let undoCount = 0;
    let earliest: NoteSnapshot | null = null;
    let step = hook.result.current.undo();
    while (step !== null) {
      earliest = step;
      undoCount += 1;
      step = hook.result.current.undo();
    }
    await flushMicrotasks();
    expect(undoCount).toBe(100);
    expect(earliest).toEqual(makeSnapshot('Initial Title', [{ id: 'b1', text: 'v5' }]));

    // Switch noteId while an addBlock is in-flight and later fails
    onBlocksRemapped.mockClear();
    onSyncSettled.mockClear();
    const sWithTwo = makeSnapshot('Note 1', [
      { id: 'b1', text: 'keep' },
      { id: 'b2', text: 'restore' },
    ]);
    const sDeleted = makeSnapshot('Note 1', [{ id: 'b1', text: 'keep' }]);
    hook.result.current.initialize(sWithTwo);
    hook.result.current.recordSnapshot(sDeleted, 'discrete');
    hook.result.current.markConfirmedStep({ type: 'delete', id: 'b2' });

    const staleAdd = createDeferred<BlockDto>();
    vi.mocked(MobileApiClient.addBlock).mockReturnValueOnce(staleAdd.promise as never);

    hook.result.current.undo();
    await flushMicrotasks();
    expect(vi.mocked(MobileApiClient.addBlock)).toHaveBeenCalledTimes(1);

    // Switch to note-2 before staleAdd settles
    hook.rerender({ noteId: 'note-2' });
    expect(hook.result.current.canUndo).toBe(false);
    expect(hook.result.current.canRedo).toBe(false);
    expect(hook.result.current.isSyncing).toBe(false);
    expect(hook.result.current.syncError).toBe(false);

    staleAdd.reject(new Error('Stale network failure'));
    await flushMicrotasks();
    await vi.advanceTimersByTimeAsync(50);

    expect(hook.result.current.syncError).toBe(false);
    expect(hook.result.current.isSyncing).toBe(false);
    expect(onBlocksRemapped).not.toHaveBeenCalled();
    expect(onSyncSettled).not.toHaveBeenCalled();
    expect(vi.mocked(MobileApiClient.addBlock)).toHaveBeenCalledTimes(1);
  });

  it('remaps recreated block IDs on undo(delete) and serializes rapid undo/redo/structural ops cleanly', async () => {
    const log: string[] = [];
    const addDeferred = createDeferred<BlockDto>();

    vi.mocked(MobileApiClient.addBlock).mockImplementationOnce(() => {
      log.push('addBlock:start');
      return addDeferred.promise as never;
    });
    vi.mocked(MobileApiClient.deleteBlock).mockImplementation(async (id: string) => {
      log.push(`deleteBlock:${id}`);
    });

    const onBlocksRemapped = vi.fn((oldId: string, newId: string) => {
      log.push(`remap:${oldId}->${newId}`);
    });
    const onSyncSettled = vi.fn(() => {
      log.push('settled');
    });

    const hook = renderMobileHook(
      (props: { noteId: string }) =>
        useMobileNoteHistory({
          noteId: props.noteId,
          onBlocksRemapped,
          onSyncSettled,
        }),
      { noteId: 'note-1' },
    );

    const s0 = makeSnapshot('Title', [
      { id: 'b1', text: 'First' },
      { id: 'b2', text: 'Second' },
    ]);
    const s1 = makeSnapshot('Title', [{ id: 'b1', text: 'First' }]);

    hook.result.current.initialize(s0);
    hook.result.current.recordSnapshot(s1, 'discrete');
    hook.result.current.markConfirmedStep({ type: 'delete', id: 'b2' });

    hook.result.current.undo();
    hook.result.current.redo();
    const structuralPromise = hook.result.current.enqueueStructuralOp(async () => {
      log.push('structuralOp');
    });
    await flushMicrotasks();

    expect(log).toEqual(['addBlock:start']);
    expect(vi.mocked(MobileApiClient.deleteBlock)).not.toHaveBeenCalled();

    addDeferred.resolve({
      id: 'srv-2',
      noteId: 'note-1',
      type: 'text',
      content: { text: 'Second', level: 'paragraph' },
      position: 1,
      createdAt: '',
      updatedAt: '',
    });
    await structuralPromise;
    await flushMicrotasks();
    hook.rerender();

    expect(log).toEqual([
      'addBlock:start',
      'remap:b2->srv-2',
      'deleteBlock:srv-2',
      'settled',
      'structuralOp',
    ]);
    expect(hook.result.current.isSyncing).toBe(false);
    expect(hook.result.current.syncError).toBe(false);
  });

  it('preserves completed deleteBlock on partial failure, retries addBlock with backoff + manual retrySync, and respects markConfirmedStep', async () => {
    vi.useFakeTimers();

    const onBlocksRemapped = vi.fn();
    const onSyncSettled = vi.fn();

    let addAttempts = 0;
    vi.mocked(MobileApiClient.addBlock).mockImplementation(async () => {
      addAttempts += 1;
      if (addAttempts <= 3) {
        throw new Error(`Add failed #${addAttempts}`);
      }
      return {
        id: 'srv-2',
        noteId: 'note-1',
        type: 'text',
        content: { text: 'Restored top block', level: 'paragraph' },
        position: 0,
        createdAt: '',
        updatedAt: '',
      };
    });

    const hook = renderMobileHook(
      (props: { noteId: string }) =>
        useMobileNoteHistory({
          noteId: props.noteId,
          onBlocksRemapped,
          onSyncSettled,
          retryDelaysMs: [10, 20],
        }),
      { noteId: 'note-1' },
    );

    const s0 = makeSnapshot('Title', [
      { id: 'b2', text: 'Restored top block' },
      { id: 'b1', text: 'Base block' },
    ]);
    const s1 = makeSnapshot('Title', [
      { id: 'b1', text: 'Base block' },
      { id: 'b3', text: 'Replaced block' },
    ]);

    hook.result.current.initialize(s0);
    hook.result.current.recordSnapshot(s1, 'discrete');
    hook.result.current.markConfirmedStep({ type: 'delete', id: 'b2' });
    hook.result.current.markConfirmedStep({
      type: 'add',
      block: s1.blocks[1],
      targetIndex: 1,
    });
    hook.result.current.markConfirmedStep({
      type: 'reorder',
      finalOrderIds: ['b1', 'b3'],
    });

    hook.result.current.undo();
    await flushMicrotasks();
    hook.rerender();

    expect(vi.mocked(MobileApiClient.deleteBlock)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(MobileApiClient.deleteBlock)).toHaveBeenCalledWith('b3');
    expect(vi.mocked(MobileApiClient.addBlock)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(MobileApiClient.reorderBlocks)).not.toHaveBeenCalled();
    expect(hook.result.current.syncError).toBe(true);
    expect(hook.result.current.isSyncing).toBe(false);

    // Backoff attempt #1 at 10ms (does not repeat deleteBlock)
    await vi.advanceTimersByTimeAsync(10);
    await flushMicrotasks();
    expect(vi.mocked(MobileApiClient.deleteBlock)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(MobileApiClient.addBlock)).toHaveBeenCalledTimes(2);

    // Backoff attempt #2 at 20ms
    await vi.advanceTimersByTimeAsync(20);
    await flushMicrotasks();
    expect(vi.mocked(MobileApiClient.addBlock)).toHaveBeenCalledTimes(3);

    // Manual retrySync completes remaining addBlock + reorderBlocks cleanly
    await hook.result.current.retrySync();
    await flushMicrotasks();
    hook.rerender();

    expect(vi.mocked(MobileApiClient.deleteBlock)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(MobileApiClient.addBlock)).toHaveBeenCalledTimes(4);
    expect(onBlocksRemapped).toHaveBeenCalledWith('b2', 'srv-2');
    expect(vi.mocked(MobileApiClient.reorderBlocks)).toHaveBeenCalledWith('note-1', [
      'srv-2',
      'b1',
    ]);
    expect(hook.result.current.syncError).toBe(false);
    expect(onSyncSettled).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
// 4. NoteDetailScreen + MobileBlockEditor + blockReducer Integration
// ---------------------------------------------------------------------------
describe('NoteDetailScreen + MobileBlockEditor Undo/Redo integration', () => {
  beforeEach(() => {
    resetReactSim();
    resetApiMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps blockReducer SET_BLOCKS synchronized with content and contentJson', () => {
    const jsonOnlyBlocks = [
      {
        id: 'b1',
        noteId: 'n1',
        type: 'text',
        contentJson: JSON.stringify({ text: 'From JSON', level: 'h2' }),
        position: 1,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'b0',
        noteId: 'n1',
        type: 'text',
        content: { text: 'From Content', level: 'paragraph' },
        position: 0,
        createdAt: '',
        updatedAt: '',
      },
    ] as unknown as BlockDto[];

    const reduced = blockReducer([], { type: 'SET_BLOCKS', payload: jsonOnlyBlocks });
    expect(reduced.map((b) => b.id)).toEqual(['b0', 'b1']);
    expect((reduced[0] as any).contentJson).toBe(
      JSON.stringify({ text: 'From Content', level: 'paragraph' }),
    );
    expect(reduced[1].content).toEqual({ text: 'From JSON', level: 'h2' });
    expect((reduced[1] as any).contentJson).toBe(
      JSON.stringify({ text: 'From JSON', level: 'h2' }),
    );
  });

  it('does not record undo steps for handlePinToggle, handleMoveNote, or handleDelete', async () => {
    const onBack = vi.fn();
    const note: NoteDto = {
      id: 'note-meta',
      title: 'Meta Test',
      color: '#ffffff',
      spaceId: null,
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b1',
          noteId: 'note-meta',
          type: 'text',
          content: { text: 'Body', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };
    vi.mocked(MobileApiClient.getNote).mockResolvedValueOnce(note);
    vi.mocked(MobileApiClient.getSpaces).mockResolvedValueOnce([
      { id: 's1', name: 'Work', parentSpaceId: null, position: 0, createdAt: '' },
    ]);
    vi.mocked(MobileApiClient.moveNote).mockResolvedValueOnce({ ...note, spaceId: 's1' });

    const el = React.createElement(NoteDetailScreen, { noteId: 'note-meta', onBack });
    let tree = renderTree(el, 2);
    await flushMicrotasks();
    tree = renderTree(el, 2);

    // Open formatting bar
    const fmtBtn = findElements(
      tree,
      (n) => n.props?.testID === 'toggle-formatting-bar-btn',
    )[0];
    fmtBtn.props.onPress();
    tree = renderTree(el, 2);

    expect(
      findElements(tree, (n) => n.props?.testID === 'mobile-formatting-undo')[0].props.disabled,
    ).toBe(true);

    // 1. Pin note
    const pinBtn = findElements(tree, (n) => n.props?.accessibilityLabel === 'Pin note')[0];
    await pinBtn.props.onPress();
    tree = renderTree(el, 2);

    // 2. Move note to space
    const moveBtn = findElements(
      tree,
      (n) => n.props?.accessibilityLabel === 'Move note to space',
    )[0];
    moveBtn.props.onPress();
    tree = renderTree(el, 2);
    const workOption = findElements(
      tree,
      (n) => n.type === 'TouchableOpacity' && getAllText(n).includes('Work'),
    )[0];
    await workOption.props.onPress();
    tree = renderTree(el, 2);

    expect(
      findElements(tree, (n) => n.props?.testID === 'mobile-formatting-undo')[0].props.disabled,
    ).toBe(true);
    expect(
      findElements(tree, (n) => n.props?.testID === 'mobile-formatting-redo')[0].props.disabled,
    ).toBe(true);

    // 3. Delete note
    const deleteNoteBtn = findElements(
      tree,
      (n) => n.props?.accessibilityLabel === 'Delete note',
    )[0];
    await deleteNoteBtn.props.onPress();
    expect(vi.mocked(MobileApiClient.deleteNote)).toHaveBeenCalledWith('note-meta');
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('restores title & synchronized blocks on Undo/Redo, clears active formatting target when block/cell disappears, and cancels/re-reconciles debounce/in-flight writes', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-02T12:00:00.000Z'));

    const note: NoteDto = {
      id: 'note-int',
      title: 'Original Title',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-text-1',
          noteId: 'note-int',
          type: 'text',
          content: { text: 'Original Body', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-check-1',
          noteId: 'note-int',
          type: 'checklist',
          content: {
            items: [
              { id: 'c1', text: 'First item', checked: false },
              { id: 'c2', text: 'Second item', checked: false },
            ],
          } satisfies ChecklistBlockContent,
          position: 1,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-table-1',
          noteId: 'note-int',
          type: 'table',
          content: {
            columns: ['A', 'B'],
            rows: [
              ['r0c0', 'r0c1'],
              ['r1c0', 'r1c1'],
            ],
          } satisfies TableBlockContent,
          position: 2,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    vi.mocked(MobileApiClient.getNote).mockResolvedValueOnce(note);

    let capturedFmt: ReturnType<typeof useMobileFormatting> | null = null;
    const FormattingProbe: React.FC = () => {
      // Render NoteDetailScreen inside its own provider? No, NoteDetailScreen wraps its own MobileFormattingProvider!
      return null;
    };
    void FormattingProbe;

    const el = React.createElement(NoteDetailScreen, { noteId: 'note-int', onBack: vi.fn() });
    let tree = renderTree(el, 2);
    await flushMicrotasks();
    tree = renderTree(el, 2);

    // Open MobileFormattingBar
    findElements(tree, (n) => n.props?.testID === 'toggle-formatting-bar-btn')[0].props.onPress();
    tree = renderTree(el, 2);

    // 1. Edit title (debounced 1200ms) -> undo before 1200ms cancels titleSaveTimerRef
    const titleInput = findElements(
      tree,
      (n) => n.type === 'TextInput' && n.props?.accessibilityLabel === 'Note title',
    )[0];
    titleInput.props.onChangeText('Transient Title');
    tree = renderTree(el, 2);
    expect(
      findElements(
        tree,
        (n) => n.type === 'TextInput' && n.props?.accessibilityLabel === 'Note title',
      )[0].props.value,
    ).toBe('Transient Title');

    findElements(tree, (n) => n.props?.testID === 'mobile-formatting-undo')[0].props.onPress();
    tree = renderTree(el, 2);
    expect(
      findElements(
        tree,
        (n) => n.type === 'TextInput' && n.props?.accessibilityLabel === 'Note title',
      )[0].props.value,
    ).toBe('Original Title');

    await vi.advanceTimersByTimeAsync(1500);
    await flushMicrotasks();
    expect(vi.mocked(MobileApiClient.updateNote)).not.toHaveBeenCalled();

    // 2. Edit block text -> wait 1200ms so patchBlock is IN-FLIGHT, then Undo BEFORE it resolves!
    const textDisplay = findElements(
      tree,
      (n) => n.type === 'TouchableOpacity' && n.props?.testID === 'mobile-text-display',
    )[0];
    textDisplay.props.onPress();
    tree = renderTree(el, 2);

    const textInput = findElements(
      tree,
      (n) => n.type === 'TextInput' && n.props?.value === 'Original Body',
    )[0];
    textInput.props.onFocus?.();

    const deferredPatch = createDeferred<Record<string, unknown>>();
    vi.mocked(MobileApiClient.patchBlock).mockImplementationOnce(() => deferredPatch.promise as never);

    textInput.props.onChangeText('Stale In-Flight Body');
    tree = renderTree(el, 2);

    // Fire 1200ms autosave
    await vi.advanceTimersByTimeAsync(1250);
    await flushMicrotasks();
    expect(vi.mocked(MobileApiClient.patchBlock)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(MobileApiClient.patchBlock)).toHaveBeenCalledWith('b-text-1', {
      contentJson: JSON.stringify({ level: 'paragraph', text: 'Stale In-Flight Body' }),
    });

    // Undo while patchBlock is still in flight
    findElements(tree, (n) => n.props?.testID === 'mobile-formatting-undo')[0].props.onPress();
    tree = renderTree(el, 2);
    expect(
      findElements(
        tree,
        (n) => n.type === 'TextInput' && n.props?.value === 'Original Body',
      ),
    ).toHaveLength(1);

    // Resolve stale in-flight patchBlock -> historyEpochRef mismatch triggers retrySync -> server converges back to Original Body!
    deferredPatch.resolve({});
    await flushMicrotasks();
    expect(vi.mocked(MobileApiClient.patchBlock)).toHaveBeenCalledTimes(2);
    expect(vi.mocked(MobileApiClient.patchBlock)).toHaveBeenLastCalledWith('b-text-1', {
      contentJson: JSON.stringify({ text: 'Original Body', level: 'paragraph' }),
    });

    // Blur b-text-1 so it exits edit mode before adding another text block
    tree = renderTree(el, 2);
    findElements(
      tree,
      (n) => n.type === 'TextInput' && n.props?.value === 'Original Body',
    )[0].props.onBlur?.();
    tree = renderTree(el, 2);

    // 3. Edit title, let 1200ms fire so updateNote is IN-FLIGHT, Undo while in-flight, then resolve -> converges back to Original Title!
    const deferredTitle = createDeferred<NoteDto>();
    vi.mocked(MobileApiClient.updateNote).mockImplementationOnce(() => deferredTitle.promise as never);

    findElements(
      tree,
      (n) => n.type === 'TextInput' && n.props?.accessibilityLabel === 'Note title',
    )[0].props.onChangeText('Stale In-Flight Title');
    tree = renderTree(el, 2);

    await vi.advanceTimersByTimeAsync(1250);
    await flushMicrotasks();
    expect(vi.mocked(MobileApiClient.updateNote)).toHaveBeenCalledTimes(1);

    findElements(tree, (n) => n.props?.testID === 'mobile-formatting-undo')[0].props.onPress();
    tree = renderTree(el, 2);
    expect(
      findElements(
        tree,
        (n) => n.type === 'TextInput' && n.props?.accessibilityLabel === 'Note title',
      )[0].props.value,
    ).toBe('Original Title');

    deferredTitle.resolve({ ...note, title: 'Stale In-Flight Title' });
    await flushMicrotasks();
    tree = renderTree(el, 2);

    expect(
      findElements(
        tree,
        (n) => n.type === 'TextInput' && n.props?.accessibilityLabel === 'Note title',
      )[0].props.value,
    ).toBe('Original Title');
    expect(vi.mocked(MobileApiClient.updateNote)).toHaveBeenCalledTimes(2);
    expect(vi.mocked(MobileApiClient.updateNote)).toHaveBeenLastCalledWith('note-int', {
      title: 'Original Title',
    });

    // 4. Add a new text block, tap it so it holds the active formatting target, then Undo -> block disappears and active formatting target clears!
    vi.mocked(MobileApiClient.addBlock).mockResolvedValueOnce({
      id: 'srv-added-text',
      noteId: 'note-int',
      type: 'text',
      contentJson: JSON.stringify({ text: '', level: 'paragraph' }),
      position: 3,
      createdAt: '',
      updatedAt: '',
    } as never);

    const addTextBtn = findElements(
      tree,
      (n) => n.type === 'TouchableOpacity' && getAllText(n).includes('+ Text'),
    )[0];
    await addTextBtn.props.onPress();
    await flushMicrotasks();
    tree = renderTree(el, 2);

    // Focus the newly added 4th text block (now 2nd mobile-text-display)
    const displays = findElements(
      tree,
      (n) => n.type === 'TouchableOpacity' && n.props?.testID === 'mobile-text-display',
    );
    expect(displays.length).toBeGreaterThanOrEqual(2);
    displays[1].props.onPress();
    tree = renderTree(el, 2);

    // Verify formatting bar reflects active target before Undo
    expect(getFormattingCtx(tree).activeState.hasTarget).toBe(true);
    expect(getFormattingCtx(tree).activeTargetId).not.toBeNull();

    // Undo adding 'srv-added-text' -> block disappears AND activeState.hasTarget clears to false!
    findElements(tree, (n) => n.props?.testID === 'mobile-formatting-undo')[0].props.onPress();
    await flushMicrotasks();
    tree = renderTree(el, 2);

    expect(getFormattingCtx(tree).activeState.hasTarget).toBe(false);
    expect(getFormattingCtx(tree).activeTargetId).toBeNull();

    // Verify MobileBlockEditor keeps content & contentJson synchronized on restored blocks
    expect(getAllText(tree)).toContain('Original Body');

    // 5. Verify Undo/Redo shrinking checklist items or table rows clears active formatting target
    // Delete checklist item c2, Undo to restore c2, tap c2 so it is active, then Redo so c2 disappears via SET_BLOCKS
    const deleteChecklistBtns = findElements(
      tree,
      (n) => n.props?.accessibilityLabel === 'Delete to-do item',
    );
    deleteChecklistBtns[1].props.onPress();
    await flushMicrotasks();
    tree = renderTree(el, 2);

    findElements(tree, (n) => n.props?.testID === 'mobile-formatting-undo')[0].props.onPress();
    await flushMicrotasks();
    tree = renderTree(el, 2);

    const c2Touch = findElements(
      tree,
      (n) => n.type === 'TouchableOpacity' && n.props?.testID === 'checklist-item-text-c2',
    )[0];
    expect(c2Touch).toBeDefined();
    c2Touch.props.onPress();
    tree = renderTree(el, 2);
    expect(getFormattingCtx(tree).activeState.hasTarget).toBe(true);

    findElements(tree, (n) => n.props?.testID === 'mobile-formatting-redo')[0].props.onPress();
    await flushMicrotasks();
    tree = renderTree(el);
    expect(getFormattingCtx(tree).activeState.hasTarget).toBe(false);
    expect(getFormattingCtx(tree).activeTargetId).toBeNull();

    // Table cell (1,1): delete row 2, Undo to bring row 2 back, tap (1,1), then Redo removes row 2 and clears activeTarget
    const deleteRow2Btn = findElements(
      tree,
      (n) => n.props?.accessibilityLabel === 'Delete row 2',
    )[0];
    deleteRow2Btn.props.onPress();
    await flushMicrotasks();
    tree = renderTree(el);

    // Undo brings row 2 back, tap (1,1) again, then Redo removes row 2 again -> clears activeTarget!
    findElements(tree, (n) => n.props?.testID === 'mobile-formatting-undo')[0].props.onPress();
    await flushMicrotasks();
    tree = renderTree(el);
    findElements(
      tree,
      (n) => n.type === 'TouchableOpacity' && n.props?.testID === 'mobile-table-cell-touch-1-1',
    )[0].props.onPress();
    tree = renderTree(el);
    expect(getFormattingCtx(tree).activeState.hasTarget).toBe(true);

    findElements(tree, (n) => n.props?.testID === 'mobile-formatting-redo')[0].props.onPress();
    await flushMicrotasks();
    tree = renderTree(el);
    expect(getFormattingCtx(tree).activeState.hasTarget).toBe(false);
    expect(getFormattingCtx(tree).activeTargetId).toBeNull();
    void capturedFmt;
  });

  it('re-seeds history cleanly on internal handleOpenNote without onOpenNote prop and cancels pending note-1 timers', async () => {
    vi.useFakeTimers();

    const note1: NoteDto = {
      id: 'note-source',
      title: 'Source Note',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-src',
          noteId: 'note-source',
          type: 'text',
          content: { text: 'Go to [[Linked Note]]', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };
    const note2: NoteDto = {
      id: 'note-linked',
      title: 'Linked Note',
      color: '#ffffff',
      position: 1,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-lnk',
          noteId: 'note-linked',
          type: 'text',
          content: { text: 'Linked initial', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    vi.mocked(MobileApiClient.getNote).mockImplementation(async (id: string) =>
      id === 'note-linked' ? note2 : note1,
    );
    vi.mocked(MobileApiClient.getNotes).mockResolvedValue([note1, note2]);

    const el = React.createElement(NoteDetailScreen, { noteId: 'note-source', onBack: vi.fn() });
    let tree = renderTree(el, 2);
    await flushMicrotasks();
    tree = renderTree(el, 2);

    // Edit source title (starts 1200ms timer) without waiting for it to fire
    findElements(
      tree,
      (n) => n.type === 'TextInput' && n.props?.accessibilityLabel === 'Note title',
    )[0].props.onChangeText('Source Edited');
    tree = renderTree(el, 2);

    // Open formatting bar so we can inspect Undo/Redo state after navigation
    findElements(tree, (n) => n.props?.testID === 'toggle-formatting-bar-btn')[0].props.onPress();
    tree = renderTree(el, 2);
    expect(
      findElements(tree, (n) => n.props?.testID === 'mobile-formatting-undo')[0].props.disabled,
    ).toBe(false);

    // Navigate internally via [[Linked Note]] pill (no onOpenNote prop!)
    const linkPill = findElements(
      tree,
      (n) => n.type === 'TouchableOpacity' && getAllText(n).trim() === '[[Linked Note]]',
    )[0];
    expect(linkPill).toBeDefined();
    linkPill.props.onPress();
    await flushMicrotasks();
    tree = renderTree(el, 2);
    await flushMicrotasks();
    tree = renderTree(el, 2);

    // Source note's pending 1200ms title timer must NOT fire after switching!
    await vi.advanceTimersByTimeAsync(1500);
    await flushMicrotasks();
    expect(vi.mocked(MobileApiClient.updateNote)).not.toHaveBeenCalled();

    // Linked Note loaded with clean history baseline
    expect(
      findElements(
        tree,
        (n) => n.type === 'TextInput' && n.props?.accessibilityLabel === 'Note title',
      )[0].props.value,
    ).toBe('Linked Note');
    expect(
      findElements(tree, (n) => n.props?.testID === 'mobile-formatting-undo')[0].props.disabled,
    ).toBe(true);

    // Edit linked note once -> Undo restores Linked Note's loaded baseline (NOT Source Note)
    findElements(
      tree,
      (n) => n.type === 'TextInput' && n.props?.accessibilityLabel === 'Note title',
    )[0].props.onChangeText('Linked Edited');
    tree = renderTree(el, 2);
    expect(
      findElements(tree, (n) => n.props?.testID === 'mobile-formatting-undo')[0].props.disabled,
    ).toBe(false);

    findElements(tree, (n) => n.props?.testID === 'mobile-formatting-undo')[0].props.onPress();
    await flushMicrotasks();
    tree = renderTree(el, 2);

    expect(
      findElements(
        tree,
        (n) => n.type === 'TextInput' && n.props?.accessibilityLabel === 'Note title',
      )[0].props.value,
    ).toBe('Linked Note');
    expect(getAllText(tree)).toContain('Linked initial');
    expect(getAllText(tree)).not.toContain('Source Note');
  });

  it('surfaces mobile-retry-sync-btn inside NoteDetailScreen BlockToolbar on reconciliation failure and recovers on press', async () => {
    const note: NoteDto = {
      id: 'note-retry',
      title: 'Retry Integration',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'b-keep',
          noteId: 'note-retry',
          type: 'text',
          content: { text: 'Keep', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b-del',
          noteId: 'note-retry',
          type: 'text',
          content: { text: 'Restore me', level: 'paragraph' },
          position: 1,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    vi.mocked(MobileApiClient.getNote).mockResolvedValueOnce(note);

    const el = React.createElement(NoteDetailScreen, { noteId: 'note-retry', onBack: vi.fn() });
    let tree = renderTree(el, 2);
    await flushMicrotasks();
    tree = renderTree(el, 2);

    // Open formatting bar
    findElements(tree, (n) => n.props?.testID === 'toggle-formatting-bar-btn')[0].props.onPress();
    tree = renderTree(el, 2);

    // Delete second block
    const deleteBtns = findElements(
      tree,
      (n) => n.props?.accessibilityLabel === 'Delete block',
    );
    await deleteBtns[1].props.onPress();
    await flushMicrotasks();
    tree = renderTree(el, 2);
    expect(getAllText(tree)).not.toContain('Restore me');

    // Fail addBlock on Undo
    vi.mocked(MobileApiClient.addBlock).mockRejectedValueOnce(new Error('Offline'));
    findElements(tree, (n) => n.props?.testID === 'mobile-formatting-undo')[0].props.onPress();
    await flushMicrotasks();
    tree = renderTree(el, 2);

    // Restored UI stays intact & BlockToolbar shows mobile-retry-sync-btn
    expect(getAllText(tree)).toContain('Restore me');
    const retryBtn = findElements(
      tree,
      (n) => n.type === 'TouchableOpacity' && n.props?.testID === 'mobile-retry-sync-btn',
    )[0];
    expect(retryBtn).toBeDefined();

    // Press Retry -> addBlock succeeds and clears mobile-retry-sync-btn
    vi.mocked(MobileApiClient.addBlock).mockResolvedValueOnce({
      id: 'srv-restored-2',
      noteId: 'note-retry',
      type: 'text',
      contentJson: JSON.stringify({ text: 'Restore me', level: 'paragraph' }),
      position: 1,
      createdAt: '',
      updatedAt: '',
    } as never);

    await retryBtn.props.onPress();
    await flushMicrotasks();
    tree = renderTree(el, 2);

    expect(
      findElements(tree, (n) => n.props?.testID === 'mobile-retry-sync-btn'),
    ).toHaveLength(0);
    expect(getAllText(tree)).toContain('Restore me');
  });

  it('pushes discrete undo steps for inline formatting and clears active target when noteId prop switches', async () => {
    vi.useFakeTimers();

    const noteA: NoteDto = {
      id: 'note-prop-a',
      title: 'Prop Note A',
      color: '#ffffff',
      position: 0,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'ba-1',
          noteId: 'note-prop-a',
          type: 'text',
          content: { text: 'Hello World', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };
    const noteB: NoteDto = {
      id: 'note-prop-b',
      title: 'Prop Note B',
      color: '#ffffff',
      position: 1,
      isPinned: false,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
      blocks: [
        {
          id: 'bb-1',
          noteId: 'note-prop-b',
          type: 'text',
          content: { text: 'Note B body', level: 'paragraph' },
          position: 0,
          createdAt: '',
          updatedAt: '',
        },
      ],
    };

    vi.mocked(MobileApiClient.getNote).mockImplementation(async (id: string) =>
      id === 'note-prop-b' ? noteB : noteA,
    );

    let tree = renderTree(
      React.createElement(NoteDetailScreen, { noteId: 'note-prop-a', onBack: vi.fn() }),
      2,
    );
    await flushMicrotasks();
    tree = renderTree(
      React.createElement(NoteDetailScreen, { noteId: 'note-prop-a', onBack: vi.fn() }),
      2,
    );

    // Open formatting bar, focus text block, select "Hello", apply Bold
    findElements(tree, (n) => n.props?.testID === 'toggle-formatting-bar-btn')[0].props.onPress();
    tree = renderTree(
      React.createElement(NoteDetailScreen, { noteId: 'note-prop-a', onBack: vi.fn() }),
      2,
    );

    findElements(
      tree,
      (n) => n.type === 'TouchableOpacity' && n.props?.testID === 'mobile-text-display',
    )[0].props.onPress();
    tree = renderTree(
      React.createElement(NoteDetailScreen, { noteId: 'note-prop-a', onBack: vi.fn() }),
      2,
    );

    const input = findElements(
      tree,
      (n) => n.type === 'TextInput' && n.props?.value === 'Hello World',
    )[0];
    input.props.onFocus?.();
    input.props.onSelectionChange({ nativeEvent: { selection: { start: 0, end: 5 } } });

    findElements(tree, (n) => n.props?.accessibilityLabel === 'Bold')[0].props.onPress();
    tree = renderTree(
      React.createElement(NoteDetailScreen, { noteId: 'note-prop-a', onBack: vi.fn() }),
      2,
    );

    expect(
      findElements(tree, (n) => n.props?.testID === 'mobile-formatting-undo')[0].props.disabled,
    ).toBe(false);

    // Blur to verify Bold span rendered, then Undo formatting
    findElements(
      tree,
      (n) => n.type === 'TextInput' && n.props?.value === 'Hello World',
    )[0].props.onBlur?.();
    tree = renderTree(
      React.createElement(NoteDetailScreen, { noteId: 'note-prop-a', onBack: vi.fn() }),
      2,
    );
    const boldSpan = findElements(
      tree,
      (n) => n.type === 'Text' && n.props?.children === 'Hello',
    )[0];
    expect(flattenStyle(boldSpan.props.style).fontWeight).toBe('bold');

    findElements(tree, (n) => n.props?.testID === 'mobile-formatting-undo')[0].props.onPress();
    await flushMicrotasks();
    tree = renderTree(
      React.createElement(NoteDetailScreen, { noteId: 'note-prop-a', onBack: vi.fn() }),
      2,
    );
    const unformattedSpan = findElements(
      tree,
      (n) => n.type === 'Text' && n.props?.children === 'Hello World',
    )[0];
    expect(unformattedSpan).toBeDefined();

    // Switch noteId prop to note-prop-b while a title edit timer is pending on note-prop-a
    findElements(
      tree,
      (n) => n.type === 'TextInput' && n.props?.accessibilityLabel === 'Note title',
    )[0].props.onChangeText('Pending A Title');
    tree = renderTree(
      React.createElement(NoteDetailScreen, { noteId: 'note-prop-a', onBack: vi.fn() }),
      2,
    );

    vi.mocked(MobileApiClient.updateNote).mockClear();
    tree = renderTree(
      React.createElement(NoteDetailScreen, { noteId: 'note-prop-b', onBack: vi.fn() }),
      2,
    );
    await flushMicrotasks();
    tree = renderTree(
      React.createElement(NoteDetailScreen, { noteId: 'note-prop-b', onBack: vi.fn() }),
      2,
    );

    await vi.advanceTimersByTimeAsync(1500);
    await flushMicrotasks();
    expect(vi.mocked(MobileApiClient.updateNote)).not.toHaveBeenCalled();

    expect(
      findElements(
        tree,
        (n) => n.type === 'TextInput' && n.props?.accessibilityLabel === 'Note title',
      )[0].props.value,
    ).toBe('Prop Note B');
    expect(
      findElements(tree, (n) => n.props?.testID === 'mobile-formatting-undo')[0].props.disabled,
    ).toBe(true);
    expect(getFormattingCtx(tree).activeState.hasTarget).toBe(false);
    expect(getFormattingCtx(tree).activeTargetId).toBeNull();
  });
});
