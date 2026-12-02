import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  BgColorToken,
  InlineStyle,
  StyleRun,
  resolveBgColorHex,
  resolveTextColorHex,
  splitTextByRuns,
} from '@notebook/shared';

export interface FormattingActiveState {
  hasTarget: boolean;
  isTableSelection?: boolean;
  isCellSelected?: boolean;
  style: InlineStyle;
  mixed: Partial<Record<keyof InlineStyle, boolean>>;
  cellBg?: BgColorToken;
  cellBgMixed?: boolean;
}

export interface FormattingTargetActions {
  id: string;
  getActiveState: () => FormattingActiveState;
  applyStyle: (patch: Partial<InlineStyle>) => void;
  applyBgColor?: (bg: BgColorToken) => void;
  clearFormatting: () => void;
}

export interface FormattingContextValue {
  activeTargetId: string | null;
  activeState: FormattingActiveState;
  registerTarget: (actions: FormattingTargetActions) => () => void;
  setActiveTarget: (id: string | null) => void;
  notifySelectionChange: (id?: string) => void;
  applyStyle: (patch: Partial<InlineStyle>) => void;
  applyBgColor: (bg: BgColorToken) => void;
  clearFormatting: () => void;
}

export const DEFAULT_FORMATTING_STATE: FormattingActiveState = {
  hasTarget: false,
  style: {},
  mixed: {},
};

const NOOP_FORMATTING_CONTEXT: FormattingContextValue = {
  activeTargetId: null,
  activeState: DEFAULT_FORMATTING_STATE,
  registerTarget: () => () => {},
  setActiveTarget: () => {},
  notifySelectionChange: () => {},
  applyStyle: () => {},
  applyBgColor: () => {},
  clearFormatting: () => {},
};

export const FormattingContext = createContext<FormattingContextValue | null>(null);

function areFormattingStatesEqual(a: FormattingActiveState, b: FormattingActiveState): boolean {
  if (
    a.hasTarget !== b.hasTarget ||
    Boolean(a.isTableSelection) !== Boolean(b.isTableSelection) ||
    Boolean(a.isCellSelected) !== Boolean(b.isCellSelected) ||
    a.cellBg !== b.cellBg ||
    Boolean(a.cellBgMixed) !== Boolean(b.cellBgMixed)
  ) {
    return false;
  }

  return (
    Boolean(a.style.bold) === Boolean(b.style.bold) &&
    Boolean(a.style.italic) === Boolean(b.style.italic) &&
    Boolean(a.style.underline) === Boolean(b.style.underline) &&
    a.style.size === b.style.size &&
    a.style.color === b.style.color &&
    a.style.bg === b.style.bg &&
    Boolean(a.mixed.bold) === Boolean(b.mixed.bold) &&
    Boolean(a.mixed.italic) === Boolean(b.mixed.italic) &&
    Boolean(a.mixed.underline) === Boolean(b.mixed.underline) &&
    Boolean(a.mixed.size) === Boolean(b.mixed.size) &&
    Boolean(a.mixed.color) === Boolean(b.mixed.color) &&
    Boolean(a.mixed.bg) === Boolean(b.mixed.bg)
  );
}

/** Provides formatting target registration and active style coordination across editor blocks. */
export const FormattingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const targetsRef = useRef<Map<string, FormattingTargetActions>>(new Map());
  const activeTargetIdRef = useRef<string | null>(null);

  const [activeTargetId, setActiveTargetIdState] = useState<string | null>(null);
  const [activeState, setActiveState] = useState<FormattingActiveState>(DEFAULT_FORMATTING_STATE);

  const syncActiveState = useCallback((next: FormattingActiveState) => {
    setActiveState((prev) => (areFormattingStatesEqual(prev, next) ? prev : next));
  }, []);

  const refreshFromTarget = useCallback(
    (targetId: string | null) => {
      if (!targetId) {
        syncActiveState(DEFAULT_FORMATTING_STATE);
        return;
      }
      const target = targetsRef.current.get(targetId);
      if (!target) {
        syncActiveState(DEFAULT_FORMATTING_STATE);
        return;
      }
      syncActiveState(target.getActiveState());
    },
    [syncActiveState],
  );

  const registerTarget = useCallback(
    (actions: FormattingTargetActions) => {
      targetsRef.current.set(actions.id, actions);
      if (activeTargetIdRef.current === actions.id) {
        syncActiveState(actions.getActiveState());
      }
      return () => {
        const current = targetsRef.current.get(actions.id);
        if (current === actions) {
          targetsRef.current.delete(actions.id);
          if (activeTargetIdRef.current === actions.id) {
            activeTargetIdRef.current = null;
            setActiveTargetIdState(null);
            syncActiveState(DEFAULT_FORMATTING_STATE);
          }
        }
      };
    },
    [syncActiveState],
  );

  const setActiveTarget = useCallback(
    (id: string | null) => {
      activeTargetIdRef.current = id;
      setActiveTargetIdState(id);
      refreshFromTarget(id);
    },
    [refreshFromTarget],
  );

  const notifySelectionChange = useCallback(
    (id?: string) => {
      if (id !== undefined && id !== activeTargetIdRef.current) {
        return;
      }
      refreshFromTarget(activeTargetIdRef.current);
    },
    [refreshFromTarget],
  );

  const applyStyle = useCallback(
    (patch: Partial<InlineStyle>) => {
      const targetId = activeTargetIdRef.current;
      if (!targetId) return;
      const target = targetsRef.current.get(targetId);
      if (!target) return;
      target.applyStyle(patch);
      syncActiveState(target.getActiveState());
    },
    [syncActiveState],
  );

  const applyBgColor = useCallback(
    (bg: BgColorToken) => {
      const targetId = activeTargetIdRef.current;
      if (!targetId) return;
      const target = targetsRef.current.get(targetId);
      if (!target) return;
      if (target.applyBgColor) {
        target.applyBgColor(bg);
      } else {
        target.applyStyle({ bg });
      }
      syncActiveState(target.getActiveState());
    },
    [syncActiveState],
  );

  const clearFormatting = useCallback(() => {
    const targetId = activeTargetIdRef.current;
    if (!targetId) return;
    const target = targetsRef.current.get(targetId);
    if (!target) return;
    target.clearFormatting();
    syncActiveState(target.getActiveState());
  }, [syncActiveState]);

  const value = useMemo<FormattingContextValue>(
    () => ({
      activeTargetId,
      activeState,
      registerTarget,
      setActiveTarget,
      notifySelectionChange,
      applyStyle,
      applyBgColor,
      clearFormatting,
    }),
    [
      activeTargetId,
      activeState,
      registerTarget,
      setActiveTarget,
      notifySelectionChange,
      applyStyle,
      applyBgColor,
      clearFormatting,
    ],
  );

  return React.createElement(FormattingContext.Provider, { value }, children);
};

/** Returns the formatting context if mounted inside a provider, or `null` otherwise. */
export function useOptionalFormatting(): FormattingContextValue | null {
  try {
    return useContext(FormattingContext);
  } catch {
    return null;
  }
}

/** Returns the active formatting context, falling back to a safe no-op context when standalone. */
export function useFormatting(): FormattingContextValue {
  return useOptionalFormatting() ?? NOOP_FORMATTING_CONTEXT;
}

const BLOCK_TAGS = new Set(['DIV', 'P', 'LI']);

function isSoleEmptySentinelBr(root: HTMLElement): boolean {
  return (
    (root.textContent || '') === '' &&
    root.querySelectorAll('br').length <= 1 &&
    root.querySelectorAll('div, p, li').length === 0
  );
}

function isSentinelBr(root: HTMLElement, br: HTMLElement): boolean {
  const parent = br.parentElement;
  if (!parent) return false;
  if (parent === root) {
    return isSoleEmptySentinelBr(root);
  }
  if (BLOCK_TAGS.has(parent.tagName)) {
    return (
      (parent.textContent || '') === '' &&
      parent.querySelectorAll('br').length <= 1 &&
      parent.querySelectorAll('div, p, li').length === 0
    );
  }
  return false;
}

function collectFallbackPlainText(root: HTMLElement, node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.nodeValue || '').replace(/\r\n/g, '\n');
  }
  if (!(node instanceof HTMLElement)) {
    return '';
  }
  if (node.tagName === 'BR') {
    return isSentinelBr(root, node) ? '' : '\n';
  }
  let text = '';
  if (node !== root && BLOCK_TAGS.has(node.tagName) && node.previousSibling) {
    text += '\n';
  }
  for (let i = 0; i < node.childNodes.length; i++) {
    text += collectFallbackPlainText(root, node.childNodes[i]);
  }
  return text;
}

/** Reads plain editable text from a contentEditable element, normalizing line breaks cleanly. */
export function readPlainEditableText(el: HTMLElement): string {
  if (el.innerText !== undefined) {
    const raw = el.innerText.replace(/\r\n/g, '\n');
    if (raw === '\n' && isSoleEmptySentinelBr(el)) {
      return '';
    }
    return raw;
  }

  if (el.querySelectorAll('br, div, p, li').length === 0) {
    return (el.textContent || '').replace(/\r\n/g, '\n');
  }

  return collectFallbackPlainText(el, el);
}

function measureOffsetToPoint(
  root: HTMLElement,
  node: Node,
  targetNode: Node,
  targetOffset: number,
  state: { count: number },
): boolean {
  if (
    node instanceof HTMLElement &&
    node !== root &&
    BLOCK_TAGS.has(node.tagName) &&
    node.previousSibling
  ) {
    state.count += 1;
  }

  if (node === targetNode) {
    if (node.nodeType === Node.TEXT_NODE) {
      const textLen = (node.nodeValue || '').length;
      state.count += Math.max(0, Math.min(targetOffset, textLen));
      return true;
    }
    const limit = Math.max(0, Math.min(targetOffset, node.childNodes.length));
    for (let i = 0; i < limit; i++) {
      if (measureOffsetToPoint(root, node.childNodes[i], targetNode, targetOffset, state)) {
        return true;
      }
    }
    return true;
  }

  if (node.nodeType === Node.TEXT_NODE) {
    state.count += (node.nodeValue || '').length;
    return false;
  }

  if (node instanceof HTMLElement && node.tagName === 'BR') {
    if (!isSentinelBr(root, node)) {
      state.count += 1;
    }
    return false;
  }

  for (let i = 0; i < node.childNodes.length; i++) {
    if (measureOffsetToPoint(root, node.childNodes[i], targetNode, targetOffset, state)) {
      return true;
    }
  }
  return false;
}

/** Returns character offsets `{ start, end }` for the current selection within `root`, or `null`. */
export function getEditableSelectionOffsets(
  root: HTMLElement,
): { start: number; end: number } | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) {
    return null;
  }

  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) {
    return null;
  }

  const startState = { count: 0 };
  measureOffsetToPoint(root, root, range.startContainer, range.startOffset, startState);

  const endState = { count: 0 };
  measureOffsetToPoint(root, root, range.endContainer, range.endOffset, endState);

  const start = Math.min(startState.count, endState.count);
  const end = Math.max(startState.count, endState.count);
  return { start, end };
}

interface DomPoint {
  node: Node;
  offset: number;
}

function collectEditableTextPositions(
  root: HTMLElement,
  node: Node,
  entries: Array<{ node: Node; len: number; isBr?: boolean; isBlockBreak?: boolean }>,
): void {
  if (node.nodeType === Node.TEXT_NODE) {
    entries.push({ node, len: (node.nodeValue || '').length });
    return;
  }
  if (node instanceof HTMLElement) {
    if (node.tagName === 'BR') {
      if (!isSentinelBr(root, node)) {
        entries.push({ node, len: 1, isBr: true });
      }
      return;
    }
    if (node !== root && BLOCK_TAGS.has(node.tagName) && node.previousSibling) {
      entries.push({ node, len: 1, isBlockBreak: true });
    }
  }
  for (let i = 0; i < node.childNodes.length; i++) {
    collectEditableTextPositions(root, node.childNodes[i], entries);
  }
}

function resolveDomPoint(
  root: HTMLElement,
  entries: Array<{ node: Node; len: number; isBr?: boolean; isBlockBreak?: boolean }>,
  charOffset: number,
): DomPoint {
  if (entries.length === 0) {
    return { node: root, offset: 0 };
  }

  let cursor = 0;
  for (const entry of entries) {
    if (charOffset <= cursor + entry.len) {
      if (entry.isBlockBreak) {
        if (charOffset <= cursor && entry.node.parentNode) {
          const parent = entry.node.parentNode;
          const idx = Array.prototype.indexOf.call(parent.childNodes, entry.node);
          return { node: parent, offset: idx };
        }
        return { node: entry.node, offset: 0 };
      }
      if (entry.isBr && entry.node.parentNode) {
        const parent = entry.node.parentNode;
        const idx = Array.prototype.indexOf.call(parent.childNodes, entry.node);
        return { node: parent, offset: charOffset <= cursor ? idx : idx + 1 };
      }
      return { node: entry.node, offset: Math.max(0, charOffset - cursor) };
    }
    cursor += entry.len;
  }

  const last = entries[entries.length - 1];
  if (last.isBlockBreak) {
    return { node: last.node, offset: 0 };
  }
  if (last.isBr && last.node.parentNode) {
    const parent = last.node.parentNode;
    const idx = Array.prototype.indexOf.call(parent.childNodes, last.node);
    return { node: parent, offset: idx + 1 };
  }
  return { node: last.node, offset: last.len };
}

/** Restores a character-offset selection range inside `root`. */
export function setEditableSelectionOffsets(
  root: HTMLElement,
  start: number,
  end: number,
): void {
  const selection = window.getSelection();
  if (!selection) return;

  const entries: Array<{ node: Node; len: number; isBr?: boolean }> = [];
  collectEditableTextPositions(root, root, entries);

  const totalLen = entries.reduce((sum, entry) => sum + entry.len, 0);
  const clampedStart = Math.max(0, Math.min(totalLen, Math.min(start, end)));
  const clampedEnd = Math.max(0, Math.min(totalLen, Math.max(start, end)));

  const startPoint = resolveDomPoint(root, entries, clampedStart);
  const endPoint = resolveDomPoint(root, entries, clampedEnd);

  const range = document.createRange();
  range.setStart(startPoint.node, startPoint.offset);
  range.setEnd(endPoint.node, endPoint.offset);

  selection.removeAllRanges();
  selection.addRange(range);
}

/** Renders text and style runs into clean `<span>` children inside a contentEditable root. */
export function renderEditableRuns(
  root: HTMLElement,
  text: string,
  runs: StyleRun[] | undefined,
  isDark: boolean,
  baseFontPx?: number,
): void {
  if (!text) {
    root.replaceChildren();
    return;
  }

  const segments = splitTextByRuns(text, runs);
  const spans = segments.map((seg) => {
    const span = document.createElement('span');
    span.textContent = seg.text;

    if (seg.style.bold) {
      span.style.fontWeight = '700';
    }
    if (seg.style.italic) {
      span.style.fontStyle = 'italic';
    }
    if (seg.style.underline) {
      span.style.textDecoration = 'underline';
    }
    if (seg.style.size === 'sm') {
      span.style.fontSize =
        baseFontPx && baseFontPx > 0 ? `${Math.round(baseFontPx * 0.85)}px` : '0.85em';
    } else if (seg.style.size === 'lg') {
      span.style.fontSize =
        baseFontPx && baseFontPx > 0 ? `${Math.round(baseFontPx * 1.25)}px` : '1.25em';
    }

    const colorHex = resolveTextColorHex(seg.style.color, isDark);
    if (colorHex) {
      span.style.color = colorHex;
    }

    const bgHex = resolveBgColorHex(seg.style.bg, isDark);
    if (bgHex) {
      span.style.backgroundColor = bgHex;
      span.style.borderRadius = '2px';
    }

    return span;
  });

  root.replaceChildren(...spans);
}
