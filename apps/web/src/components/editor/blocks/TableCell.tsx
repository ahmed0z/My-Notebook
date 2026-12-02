import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import {
  InlineStyle,
  StyleRun,
  adjustRunsForTextChange,
  applyStyleToRange,
  getActiveStyleAtRange,
  normalizeRuns,
} from '@notebook/shared';
import { useTheme } from '../../../context/ThemeContext';
import {
  getEditableSelectionOffsets,
  readPlainEditableText,
  renderEditableRuns,
  setEditableSelectionOffsets,
} from '../formatting/formattingContext';

export type CellNavDirection = 'next' | 'prev' | 'left' | 'right' | 'up' | 'down';

export interface SelectionOffsets {
  start: number;
  end: number;
}

export interface TableCellHandle {
  focus: (caret?: 'start' | 'end') => void;
  getElement: () => HTMLDivElement | null;
  getSelectionOffsets: () => SelectionOffsets;
  getActiveInlineState: () => {
    style: InlineStyle;
    mixed: Partial<Record<keyof InlineStyle, boolean>>;
    isCollapsed: boolean;
  };
  applyInlineStyle: (patch: Partial<InlineStyle>) => void;
  clearInlineFormatting: (forceFullCell?: boolean) => boolean;
  clearPendingStyle: () => void;
  resetLocalRuns: () => void;
}

export interface TableCellProps {
  value: string;
  runs?: StyleRun[];
  rowIndex: number; // -1 for top row, 0..n-1 for body
  colIndex: number;
  isHeaderCell?: boolean;
  isDark?: boolean;
  onChange: (val: string, runs?: StyleRun[]) => void;
  onNavigate: (direction: CellNavDirection, rowIndex: number, colIndex: number) => void;
  onEscapeToSelect: (rowIndex: number, colIndex: number) => void;
  onFocusCell?: (rowIndex: number, colIndex: number) => void;
  onBlurCell?: (rowIndex: number, colIndex: number, relatedTarget: EventTarget | null) => void;
  onSelectionStateChange?: () => void;
  className?: string;
}

const BLOCK_TAGS = new Set(['DIV', 'P', 'LI']);
const LINE_TOLERANCE_PX = 2;

const CLEAR_STYLE_PATCH: InlineStyle = {
  bold: false,
  italic: false,
  underline: false,
  size: 'md',
  color: 'default',
  bg: 'none',
};

function hasDomSelectionInside(el: HTMLElement): boolean {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return false;
  const range = selection.getRangeAt(0);
  return el.contains(range.startContainer) && el.contains(range.endContainer);
}

function inferCaretOffsetAfterDiff(prevText: string, nextText: string): number {
  let prefixLen = 0;
  const minLen = Math.min(prevText.length, nextText.length);
  while (prefixLen < minLen && prevText[prefixLen] === nextText[prefixLen]) {
    prefixLen++;
  }

  let prevSuffix = prevText.length;
  let nextSuffix = nextText.length;
  while (
    prevSuffix > prefixLen &&
    nextSuffix > prefixLen &&
    prevText[prevSuffix - 1] === nextText[nextSuffix - 1]
  ) {
    prevSuffix--;
    nextSuffix--;
  }

  return nextSuffix;
}

function isElementEffectivelyEmpty(el: HTMLElement): boolean {
  return (el.textContent || '') === '' && el.querySelectorAll('br, div, p').length <= 1;
}

function getCollapsedRangeInElement(el: HTMLElement): Range | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || !selection.isCollapsed) {
    return null;
  }
  const range = selection.getRangeAt(0);
  if (!el.contains(range.startContainer)) {
    return null;
  }
  return range;
}

function hasBlockSibling(
  root: HTMLElement,
  node: Node,
  direction: 'previous' | 'next'
): boolean {
  let current: Node | null = node;
  while (current && current !== root) {
    if (current instanceof HTMLElement && BLOCK_TAGS.has(current.tagName)) {
      const sibling = direction === 'previous' ? current.previousSibling : current.nextSibling;
      if (sibling) {
        return true;
      }
    }
    current = current.parentNode;
  }
  return false;
}

function createSideRange(el: HTMLElement, range: Range, side: 'before' | 'after'): Range {
  const sideRange = document.createRange();
  sideRange.selectNodeContents(el);
  if (side === 'before') {
    sideRange.setEnd(range.startContainer, range.startOffset);
  } else {
    sideRange.setStart(range.endContainer, range.endOffset);
  }
  return sideRange;
}

function hasBreakInSide(el: HTMLElement, range: Range, side: 'before' | 'after'): boolean {
  const sideRange = createSideRange(el, range, side);
  if (sideRange.toString().includes('\n')) {
    return true;
  }
  if (sideRange.cloneContents().querySelectorAll('br').length > 0) {
    return true;
  }
  return hasBlockSibling(
    el,
    side === 'before' ? range.startContainer : range.endContainer,
    side === 'before' ? 'previous' : 'next'
  );
}

function isCaretAtEdge(el: HTMLElement, edge: 'start' | 'end'): boolean {
  const range = getCollapsedRangeInElement(el);
  if (!range) {
    return document.activeElement === el && isElementEffectivelyEmpty(el) && (window.getSelection()?.rangeCount ?? 0) === 0;
  }
  if (isElementEffectivelyEmpty(el)) {
    return true;
  }
  const side = edge === 'start' ? 'before' : 'after';
  const sideRange = createSideRange(el, range, side);
  if (sideRange.toString().length > 0) {
    return false;
  }
  if (sideRange.cloneContents().querySelectorAll('br').length > 0) {
    return false;
  }
  return !hasBlockSibling(
    el,
    edge === 'start' ? range.startContainer : range.endContainer,
    edge === 'start' ? 'previous' : 'next'
  );
}

function findEdgeLeaf(el: HTMLElement, edge: 'start' | 'end'): Node | null {
  let node: Node | null = edge === 'start' ? el.firstChild : el.lastChild;
  while (node && node.hasChildNodes()) {
    node = edge === 'start' ? node.firstChild : node.lastChild;
  }
  return node;
}

function getRangeRect(range: Range): DOMRect | null {
  const rects = range.getClientRects?.();
  if (rects && rects.length > 0 && rects[0].height > 0) {
    return rects[0];
  }
  const bounding = range.getBoundingClientRect?.();
  if (bounding && bounding.height > 0) {
    return bounding;
  }
  return null;
}

function getBoundaryRect(el: HTMLElement, edge: 'start' | 'end'): DOMRect | null {
  const range = document.createRange();
  const leaf = findEdgeLeaf(el, edge);
  if (leaf && leaf.nodeType === Node.TEXT_NODE) {
    const offset = edge === 'start' ? 0 : (leaf.textContent || '').length;
    range.setStart(leaf, offset);
  } else if (leaf && leaf instanceof HTMLBRElement) {
    range.setStartBefore(leaf);
  } else {
    range.setStart(el, edge === 'start' ? 0 : el.childNodes.length);
  }
  range.collapse(true);
  return getRangeRect(range);
}

function isCaretAtLineBoundary(el: HTMLElement, edge: 'start' | 'end'): boolean {
  const range = getCollapsedRangeInElement(el);
  if (!range) {
    return document.activeElement === el && isElementEffectivelyEmpty(el) && (window.getSelection()?.rangeCount ?? 0) === 0;
  }
  if (isElementEffectivelyEmpty(el)) {
    return true;
  }

  const caretRect = getRangeRect(range);
  const boundaryRect = getBoundaryRect(el, edge);
  if (caretRect && boundaryRect) {
    return edge === 'start'
      ? caretRect.top <= boundaryRect.top + LINE_TOLERANCE_PX
      : caretRect.bottom >= boundaryRect.bottom - LINE_TOLERANCE_PX;
  }

  // Fallback for jsdom / unlaid-out environments where Range rects have zero height.
  return !hasBreakInSide(el, range, edge === 'start' ? 'before' : 'after');
}

export function isCaretAtStart(el: HTMLElement): boolean {
  return isCaretAtEdge(el, 'start');
}

export function isCaretAtEnd(el: HTMLElement): boolean {
  return isCaretAtEdge(el, 'end');
}

export function isCaretOnFirstLine(el: HTMLElement): boolean {
  return isCaretAtLineBoundary(el, 'start');
}

export function isCaretOnLastLine(el: HTMLElement): boolean {
  return isCaretAtLineBoundary(el, 'end');
}

/** Caret-safe rich-text contentEditable table cell with Notion-style keyboard navigation. */
export const TableCell = forwardRef<TableCellHandle, TableCellProps>(({
  value,
  runs,
  rowIndex,
  colIndex,
  isHeaderCell = false,
  isDark: isDarkProp,
  onChange,
  onNavigate,
  onEscapeToSelect,
  onFocusCell,
  onBlurCell,
  onSelectionStateChange,
  className,
}, ref) => {
  const { isDark: themeIsDark } = useTheme();
  const isDark = isDarkProp ?? themeIsDark;
  const baseFontPx = isHeaderCell ? 12 : 14;

  const editableRef = useRef<HTMLDivElement>(null);

  const normalizedPropRuns = useMemo(() => {
    const cleaned = normalizeRuns(runs, value.length);
    return cleaned.length > 0 ? cleaned : undefined;
  }, [runs, value.length]);

  const prevPropTextRef = useRef<string>(value);
  const prevPropRunsRef = useRef<StyleRun[] | undefined>(runs);
  const latestTextRef = useRef<string>(value);
  const latestRunsRef = useRef<StyleRun[] | undefined>(normalizedPropRuns);

  if (value !== prevPropTextRef.current || runs !== prevPropRunsRef.current) {
    prevPropTextRef.current = value;
    prevPropRunsRef.current = runs;
    latestTextRef.current = value;
    latestRunsRef.current = normalizedPropRuns;
  }

  const pendingStyleRef = useRef<InlineStyle | null>(null);
  const lastSelectionRef = useRef<SelectionOffsets | null>(null);
  const pendingRestoreSelectionRef = useRef<SelectionOffsets | null>(null);
  const isComposingRef = useRef(false);

  const isDarkRef = useRef(isDark);
  isDarkRef.current = isDark;
  const baseFontPxRef = useRef(baseFontPx);
  baseFontPxRef.current = baseFontPx;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onSelectionStateChangeRef = useRef(onSelectionStateChange);
  onSelectionStateChangeRef.current = onSelectionStateChange;

  const emitCellChange = useCallback(
    (prevRuns: StyleRun[] | undefined, nextText: string, nextRuns: StyleRun[] | undefined) => {
      const hadRuns = Boolean(prevRuns && prevRuns.length > 0);
      const hasNextRuns = Boolean(nextRuns && nextRuns.length > 0);
      if (!hadRuns && !hasNextRuns) {
        onChangeRef.current(nextText);
      } else {
        onChangeRef.current(nextText, hasNextRuns ? nextRuns : undefined);
      }
    },
    [],
  );

  const getSelectionOffsets = useCallback((): SelectionOffsets => {
    const el = editableRef.current;
    const live = el ? getEditableSelectionOffsets(el) : null;
    if (live) {
      lastSelectionRef.current = live;
      return live;
    }
    if (lastSelectionRef.current) {
      const len = latestTextRef.current.length;
      return {
        start: Math.max(0, Math.min(len, lastSelectionRef.current.start)),
        end: Math.max(0, Math.min(len, lastSelectionRef.current.end)),
      };
    }
    const len = latestTextRef.current.length;
    return { start: len, end: len };
  }, []);

  const syncDomFromLatest = useCallback((restoreOffsets: SelectionOffsets | null) => {
    const el = editableRef.current;
    if (!el || isComposingRef.current) return;

    const currentRuns = latestRunsRef.current;
    const currentText = latestTextRef.current;
    const isActiveInDom = document.activeElement === el || hasDomSelectionInside(el);

    if (currentRuns && currentRuns.length > 0) {
      renderEditableRuns(el, currentText, currentRuns, isDarkRef.current, baseFontPxRef.current);
      if (restoreOffsets !== null && isActiveInDom) {
        setEditableSelectionOffsets(el, restoreOffsets.start, restoreOffsets.end);
        lastSelectionRef.current = restoreOffsets;
      }
      return;
    }

    const hasSpans = el.querySelectorAll('span').length > 0;
    const domTextMatches = readPlainEditableText(el) === currentText;
    if (!hasSpans && domTextMatches) {
      return;
    }

    el.textContent = currentText;
    if (restoreOffsets !== null && isActiveInDom) {
      setEditableSelectionOffsets(el, restoreOffsets.start, restoreOffsets.end);
      lastSelectionRef.current = restoreOffsets;
    }
  }, []);

  useLayoutEffect(() => {
    const el = editableRef.current;
    if (!el || isComposingRef.current) return;

    const isActiveInDom = document.activeElement === el || hasDomSelectionInside(el);
    const liveOffsets = isActiveInDom ? getEditableSelectionOffsets(el) : null;
    const toRestore = isActiveInDom ? (pendingRestoreSelectionRef.current ?? liveOffsets) : null;
    pendingRestoreSelectionRef.current = null;

    syncDomFromLatest(toRestore);
  }, [value, normalizedPropRuns, isDark, baseFontPx, syncDomFromLatest]);

  const syncSelectionFromDom = useCallback(() => {
    const el = editableRef.current;
    if (!el) return;
    const offsets = getEditableSelectionOffsets(el);
    if (!offsets) return;

    const domMatchesLatest = readPlainEditableText(el) === latestTextRef.current;
    if (domMatchesLatest) {
      const prev = lastSelectionRef.current;
      const changed = !prev || prev.start !== offsets.start || prev.end !== offsets.end;
      if (changed) {
        lastSelectionRef.current = offsets;
        if (pendingStyleRef.current !== null) {
          pendingStyleRef.current = null;
        }
        onSelectionStateChangeRef.current?.();
      }
    }
  }, []);

  useEffect(() => {
    const handleDocumentSelectionChange = () => {
      const el = editableRef.current;
      if (!el) return;
      if (document.activeElement !== el && !hasDomSelectionInside(el)) return;
      syncSelectionFromDom();
    };
    document.addEventListener('selectionchange', handleDocumentSelectionChange);
    return () => document.removeEventListener('selectionchange', handleDocumentSelectionChange);
  }, [syncSelectionFromDom]);

  const commitTextChange = useCallback(
    (nextText: string, explicitOffsets?: SelectionOffsets | null) => {
      const prevText = latestTextRef.current;
      if (nextText === prevText) {
        return;
      }

      const prevRuns = latestRunsRef.current;
      const nextRuns = adjustRunsForTextChange(
        prevRuns,
        prevText,
        nextText,
        pendingStyleRef.current,
      );
      const normalizedOutput = nextRuns.length > 0 ? nextRuns : undefined;

      pendingStyleRef.current = null;
      latestTextRef.current = nextText;
      latestRunsRef.current = normalizedOutput;

      const el = editableRef.current;
      const liveOffsets = explicitOffsets ?? (el ? getEditableSelectionOffsets(el) : null);
      const nextCaret =
        liveOffsets ?? (() => {
          const offset = inferCaretOffsetAfterDiff(prevText, nextText);
          return { start: offset, end: offset };
        })();

      lastSelectionRef.current = nextCaret;
      pendingRestoreSelectionRef.current = nextCaret;

      if (Boolean(prevRuns && prevRuns.length > 0) || Boolean(normalizedOutput)) {
        syncDomFromLatest(nextCaret);
      }

      emitCellChange(prevRuns, nextText, normalizedOutput);
      onSelectionStateChangeRef.current?.();
    },
    [emitCellChange, syncDomFromLatest],
  );

  useImperativeHandle(
    ref,
    (): TableCellHandle => ({
      focus: (caret = 'end') => {
        const el = editableRef.current;
        if (!el) return;
        el.focus();
        const len = latestTextRef.current.length;
        const offset = caret === 'start' ? 0 : len;
        setEditableSelectionOffsets(el, offset, offset);
        const range = { start: offset, end: offset };
        lastSelectionRef.current = range;
        pendingRestoreSelectionRef.current = range;
      },
      getElement: () => editableRef.current,
      getSelectionOffsets,
      getActiveInlineState: () => {
        const { start, end } = getSelectionOffsets();
        const active = getActiveStyleAtRange(
          latestRunsRef.current,
          start,
          end,
          pendingStyleRef.current,
        );
        return {
          style: active.style,
          mixed: active.mixed,
          isCollapsed: start === end,
        };
      },
      applyInlineStyle: (patch: Partial<InlineStyle>) => {
        const textVal = latestTextRef.current;
        const prevRuns = latestRunsRef.current;
        const { start, end } = getSelectionOffsets();
        const clampedStart = Math.max(0, Math.min(textVal.length, start));
        const clampedEnd = Math.max(0, Math.min(textVal.length, end));

        if (clampedStart < clampedEnd) {
          pendingStyleRef.current = null;
          const nextRuns = applyStyleToRange(
            prevRuns,
            clampedStart,
            clampedEnd,
            patch,
            textVal.length,
          );
          const normalizedOutput = nextRuns.length > 0 ? nextRuns : undefined;
          latestRunsRef.current = normalizedOutput;
          const range = { start: clampedStart, end: clampedEnd };
          pendingRestoreSelectionRef.current = range;
          syncDomFromLatest(range);
          emitCellChange(prevRuns, textVal, normalizedOutput);
          onSelectionStateChangeRef.current?.();
          return;
        }

        const currentResolved = getActiveStyleAtRange(
          prevRuns,
          clampedStart,
          clampedStart,
          pendingStyleRef.current,
        ).style;
        pendingStyleRef.current = {
          ...(pendingStyleRef.current ?? currentResolved),
          ...patch,
        };
        onSelectionStateChangeRef.current?.();
      },
      clearInlineFormatting: (forceFullCell = false) => {
        const textVal = latestTextRef.current;
        const prevRuns = latestRunsRef.current;
        const { start, end } = getSelectionOffsets();
        const clampedStart = Math.max(0, Math.min(textVal.length, start));
        const clampedEnd = Math.max(0, Math.min(textVal.length, end));

        pendingStyleRef.current = null;

        if (clampedStart < clampedEnd && !forceFullCell) {
          const nextRuns = applyStyleToRange(
            prevRuns,
            clampedStart,
            clampedEnd,
            CLEAR_STYLE_PATCH,
            textVal.length,
          );
          const normalizedOutput = nextRuns.length > 0 ? nextRuns : undefined;
          latestRunsRef.current = normalizedOutput;
          const range = { start: clampedStart, end: clampedEnd };
          pendingRestoreSelectionRef.current = range;
          syncDomFromLatest(range);
          emitCellChange(prevRuns, textVal, normalizedOutput);
          onSelectionStateChangeRef.current?.();
          return Boolean(prevRuns && prevRuns.length > 0);
        }

        if (prevRuns && prevRuns.length > 0) {
          latestRunsRef.current = undefined;
          const caret = { start: clampedStart, end: clampedStart };
          pendingRestoreSelectionRef.current = caret;
          syncDomFromLatest(caret);
          emitCellChange(prevRuns, textVal, undefined);
          onSelectionStateChangeRef.current?.();
          return true;
        }

        onSelectionStateChangeRef.current?.();
        return false;
      },
      clearPendingStyle: () => {
        if (pendingStyleRef.current !== null) {
          pendingStyleRef.current = null;
          onSelectionStateChangeRef.current?.();
        }
      },
      resetLocalRuns: () => {
        pendingStyleRef.current = null;
        if (latestRunsRef.current && latestRunsRef.current.length > 0) {
          const { start, end } = getSelectionOffsets();
          const caret = { start, end };
          latestRunsRef.current = undefined;
          pendingRestoreSelectionRef.current = caret;
          syncDomFromLatest(caret);
        }
      },
    }),
    [emitCellChange, getSelectionOffsets, syncDomFromLatest],
  );

  const handleFocus = () => {
    const el = editableRef.current;
    const liveOffsets = el ? getEditableSelectionOffsets(el) : null;
    if (liveOffsets) {
      lastSelectionRef.current = liveOffsets;
    }
    onFocusCell?.(rowIndex, colIndex);
  };

  const handleInput = (e: React.FormEvent<HTMLDivElement>) => {
    if (isComposingRef.current) return;
    const text = readPlainEditableText(e.currentTarget);
    commitTextChange(text);
  };

  const handleBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    const text = readPlainEditableText(e.currentTarget);
    if (text !== latestTextRef.current) {
      commitTextChange(text);
    }
    pendingStyleRef.current = null;
    const related = e.relatedTarget as HTMLElement | null;
    const movingToToolbar = Boolean(related?.closest?.('[data-testid="formatting-bar"]'));
    if (!movingToToolbar) {
      lastSelectionRef.current = null;
    }
    onBlurCell?.(rowIndex, colIndex, e.relatedTarget);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const text = e.clipboardData?.getData('text/plain') || '';
    const html = e.clipboardData?.getData('text/html') || '';
    const isHtmlTable = Boolean(html && (html.includes('<table') || html.includes('<tr')));
    if (!html || text.includes('\t') || isHtmlTable) {
      return;
    }

    e.preventDefault();
    const sanitizedPaste = text.replace(/\r\n/g, '\n');
    const currentText = latestTextRef.current;
    const { start, end } = getSelectionOffsets();
    const clampedStart = Math.max(0, Math.min(currentText.length, start));
    const clampedEnd = Math.max(0, Math.min(currentText.length, end));
    const nextText =
      currentText.slice(0, clampedStart) + sanitizedPaste + currentText.slice(clampedEnd);
    const nextCaretOffset = clampedStart + sanitizedPaste.length;
    const nextCaret = { start: nextCaretOffset, end: nextCaretOffset };

    commitTextChange(nextText, nextCaret);
    syncDomFromLatest(nextCaret);
  };

  const handleCompositionStart = () => {
    isComposingRef.current = true;
  };

  const handleCompositionEnd = (e: React.CompositionEvent<HTMLDivElement>) => {
    isComposingRef.current = false;
    const text = readPlainEditableText(e.currentTarget);
    commitTextChange(text);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.nativeEvent.isComposing) {
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      onNavigate(e.shiftKey ? 'prev' : 'next', rowIndex, colIndex);
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      editableRef.current?.blur();
      onEscapeToSelect(rowIndex, colIndex);
      return;
    }

    if (e.key === 'Enter') {
      // Allow native newline insertion inside the cell (both Enter and Shift+Enter).
      return;
    }

    if (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) {
      return;
    }

    const el = e.currentTarget;
    const arrowDirectionMap: Record<string, { dir: CellNavDirection; check: (el: HTMLElement) => boolean }> = {
      ArrowLeft: { dir: 'left', check: isCaretAtStart },
      ArrowRight: { dir: 'right', check: isCaretAtEnd },
      ArrowUp: { dir: 'up', check: isCaretOnFirstLine },
      ArrowDown: { dir: 'down', check: isCaretOnLastLine },
    };

    const nav = arrowDirectionMap[e.key];
    if (nav && nav.check(el)) {
      e.preventDefault();
      onNavigate(nav.dir, rowIndex, colIndex);
    }
  };

  const baseClassName =
    'w-full outline-none focus:outline-none select-text cursor-text whitespace-pre-wrap break-words';
  const variantClassName = isHeaderCell
    ? 'font-semibold text-xs text-stone-700 dark:text-stone-200'
    : 'text-sm text-stone-800 dark:text-stone-100';
  const combinedClassName = className
    ? `${baseClassName} ${variantClassName} ${className}`
    : `${baseClassName} ${variantClassName} px-2.5 py-1.5 min-h-[1.75rem]`;

  return (
    <div
      ref={editableRef}
      contentEditable
      suppressContentEditableWarning
      onFocus={handleFocus}
      onInput={handleInput}
      onBlur={handleBlur}
      onPaste={handlePaste}
      onMouseUp={syncSelectionFromDom}
      onClick={syncSelectionFromDom}
      onKeyUp={(e) => {
        if (e.key !== 'Escape') {
          syncSelectionFromDom();
        }
      }}
      onSelect={syncSelectionFromDom}
      onCompositionStart={handleCompositionStart}
      onCompositionEnd={handleCompositionEnd}
      onKeyDown={handleKeyDown}
      className={combinedClassName}
    />
  );
});

TableCell.displayName = 'TableCell';
