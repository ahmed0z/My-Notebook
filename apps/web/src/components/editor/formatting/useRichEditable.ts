import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import {
  HistoryCommitMode,
  InlineStyle,
  StyleRun,
  adjustRunsForTextChange,
  applyStyleToRange,
  getActiveStyleAtRange,
} from '@notebook/shared';
import {
  FormattingActiveState,
  getEditableSelectionOffsets,
  readPlainEditableText,
  renderEditableRuns,
  setEditableSelectionOffsets,
  useFormatting,
} from './formattingContext';

const CLEAR_STYLE_PATCH: InlineStyle = {
  bold: false,
  italic: false,
  underline: false,
  size: 'md',
  color: 'default',
  bg: 'none',
};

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

function hasDomSelectionInside(el: HTMLElement): boolean {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return false;
  const range = selection.getRangeAt(0);
  return el.contains(range.startContainer) && el.contains(range.endContainer);
}

export interface SelectionOffsets {
  start: number;
  end: number;
}

export interface UseRichEditableOptions {
  targetId: string;
  text: string;
  runs?: StyleRun[];
  placeholder?: string;
  isDark: boolean;
  baseFontPx?: number;
  singleLine?: boolean;
  onTextAndRunsChange: (
    nextText: string,
    nextRuns: StyleRun[] | undefined,
    historyMode?: HistoryCommitMode,
  ) => void;
  onAfterTextChange?: (nextText: string, caretOffset: number) => void;
  onSelectionCheck?: (currentText: string, caretOffset: number) => void;
  shouldSkipPaste?: (e: React.ClipboardEvent<HTMLDivElement>, currentText: string) => boolean;
}

export interface UseRichEditableResult {
  editableRef: React.RefObject<HTMLDivElement>;
  getCurrentText: () => string;
  getCurrentRuns: () => StyleRun[] | undefined;
  getSelectionOffsets: () => SelectionOffsets;
  setPendingRestoreSelection: (offsets: SelectionOffsets | null) => void;
  focusAtOffset: (offset: number) => void;
  editableProps: React.HTMLAttributes<HTMLDivElement>;
}

/**
 * Coordinates caret-safe rich-run rendering, pending collapsed-caret styles,
 * plain-text paste, and FormattingContext target registration for contentEditable fields.
 */
export function useRichEditable({
  targetId,
  text,
  runs,
  placeholder,
  isDark,
  baseFontPx,
  singleLine = false,
  onTextAndRunsChange,
  onAfterTextChange,
  onSelectionCheck,
  shouldSkipPaste,
}: UseRichEditableOptions): UseRichEditableResult {
  const formatting = useFormatting();
  const editableRef = useRef<HTMLDivElement>(null);

  const prevPropTextRef = useRef<string>(text);
  const prevPropRunsRef = useRef<StyleRun[] | undefined>(runs);
  const latestTextRef = useRef<string>(text);
  const latestRunsRef = useRef<StyleRun[] | undefined>(runs);
  const pendingStyleRef = useRef<InlineStyle | null>(null);
  const lastSelectionRef = useRef<SelectionOffsets | null>(null);
  const pendingRestoreSelectionRef = useRef<SelectionOffsets | null>(null);
  const isComposingRef = useRef(false);

  if (text !== prevPropTextRef.current || runs !== prevPropRunsRef.current) {
    const isSameAsLatest =
      text === latestTextRef.current && runs === latestRunsRef.current;
    prevPropTextRef.current = text;
    prevPropRunsRef.current = runs;
    latestTextRef.current = text;
    latestRunsRef.current = runs;

    // External prop updates (e.g. Undo/Redo) must discard any armed collapsed-caret style
    // and stale selection restore targets without disrupting normal typing echoes.
    if (!isSameAsLatest) {
      pendingStyleRef.current = null;
      pendingRestoreSelectionRef.current = null;
      if (lastSelectionRef.current) {
        const len = text.length;
        lastSelectionRef.current = {
          start: Math.max(0, Math.min(len, lastSelectionRef.current.start)),
          end: Math.max(0, Math.min(len, lastSelectionRef.current.end)),
        };
      }
    }
  }

  const formattingRef = useRef(formatting);
  formattingRef.current = formatting;
  const isDarkRef = useRef(isDark);
  isDarkRef.current = isDark;
  const baseFontPxRef = useRef(baseFontPx);
  baseFontPxRef.current = baseFontPx;

  const onTextAndRunsChangeRef = useRef(onTextAndRunsChange);
  onTextAndRunsChangeRef.current = onTextAndRunsChange;
  const onAfterTextChangeRef = useRef(onAfterTextChange);
  onAfterTextChangeRef.current = onAfterTextChange;
  const onSelectionCheckRef = useRef(onSelectionCheck);
  onSelectionCheckRef.current = onSelectionCheck;
  const shouldSkipPasteRef = useRef(shouldSkipPaste);
  shouldSkipPasteRef.current = shouldSkipPaste;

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
    const shouldRestoreSelection =
      restoreOffsets !== null && (document.activeElement === el || hasDomSelectionInside(el));
    renderEditableRuns(
      el,
      latestTextRef.current,
      latestRunsRef.current,
      isDarkRef.current,
      baseFontPxRef.current,
    );
    if (shouldRestoreSelection && restoreOffsets) {
      setEditableSelectionOffsets(el, restoreOffsets.start, restoreOffsets.end);
      lastSelectionRef.current = restoreOffsets;
    }
  }, []);

  // Keep DOM spans synchronized whenever props or theme change
  useLayoutEffect(() => {
    const el = editableRef.current;
    if (!el || isComposingRef.current) return;

    const isActiveInDom = document.activeElement === el || hasDomSelectionInside(el);
    const liveOffsets = isActiveInDom ? getEditableSelectionOffsets(el) : null;

    renderEditableRuns(el, latestTextRef.current, latestRunsRef.current, isDark, baseFontPx);

    if (isActiveInDom) {
      const toRestore = pendingRestoreSelectionRef.current ?? liveOffsets;
      pendingRestoreSelectionRef.current = null;
      if (toRestore) {
        setEditableSelectionOffsets(el, toRestore.start, toRestore.end);
        lastSelectionRef.current = toRestore;
      }
    } else {
      pendingRestoreSelectionRef.current = null;
    }
  }, [text, runs, isDark, baseFontPx]);

  // Register this editable instance as a FormattingContext target
  useEffect(() => {
    const unregister = formattingRef.current.registerTarget({
      id: targetId,
      getActiveState: (): FormattingActiveState => {
        const { start, end } = getSelectionOffsets();
        const active = getActiveStyleAtRange(
          latestRunsRef.current,
          start,
          end,
          pendingStyleRef.current,
        );
        return {
          hasTarget: true,
          style: active.style,
          mixed: active.mixed,
        };
      },
      applyStyle: (patch: Partial<InlineStyle>) => {
        const textVal = latestTextRef.current;
        const currentRuns = latestRunsRef.current;
        const { start, end } = getSelectionOffsets();
        const clampedStart = Math.max(0, Math.min(textVal.length, start));
        const clampedEnd = Math.max(0, Math.min(textVal.length, end));

        if (clampedStart < clampedEnd) {
          pendingStyleRef.current = null;
          const nextRuns = applyStyleToRange(
            currentRuns,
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
          onTextAndRunsChangeRef.current(textVal, normalizedOutput);
          return;
        }

        const currentResolved = getActiveStyleAtRange(
          currentRuns,
          clampedStart,
          clampedStart,
          pendingStyleRef.current,
        ).style;
        pendingStyleRef.current = {
          ...(pendingStyleRef.current ?? currentResolved),
          ...patch,
        };
      },
      clearFormatting: () => {
        const textVal = latestTextRef.current;
        const currentRuns = latestRunsRef.current;
        const { start, end } = getSelectionOffsets();
        const clampedStart = Math.max(0, Math.min(textVal.length, start));
        const clampedEnd = Math.max(0, Math.min(textVal.length, end));

        pendingStyleRef.current = null;

        if (clampedStart < clampedEnd) {
          const nextRuns = applyStyleToRange(
            currentRuns,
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
          onTextAndRunsChangeRef.current(textVal, normalizedOutput);
          return;
        }

        if (currentRuns && currentRuns.length > 0) {
          latestRunsRef.current = undefined;
          const caret = { start: clampedStart, end: clampedStart };
          pendingRestoreSelectionRef.current = caret;
          syncDomFromLatest(caret);
          onTextAndRunsChangeRef.current(textVal, undefined);
        }
      },
    });
    return unregister;
  }, [formatting.registerTarget, targetId, getSelectionOffsets, syncDomFromLatest]);

  // Refresh FormattingBar when external props update while this target is active
  useEffect(() => {
    formattingRef.current.notifySelectionChange(targetId);
  }, [text, runs, targetId]);

  const syncSelectionFromDom = useCallback(
    (notifyTriggers = false) => {
      const el = editableRef.current;
      if (!el) return;
      const offsets = getEditableSelectionOffsets(el);
      if (offsets) {
        const domMatchesLatest = readPlainEditableText(el) === latestTextRef.current;
        if (domMatchesLatest) {
          const prev = lastSelectionRef.current;
          const changed = !prev || prev.start !== offsets.start || prev.end !== offsets.end;
          if (changed) {
            lastSelectionRef.current = offsets;
            if (pendingStyleRef.current !== null) {
              pendingStyleRef.current = null;
            }
            formattingRef.current.notifySelectionChange(targetId);
          }
        }
        if (notifyTriggers) {
          onSelectionCheckRef.current?.(readPlainEditableText(el), offsets.end);
        }
      } else if (notifyTriggers) {
        const fallbackPos = lastSelectionRef.current?.end ?? latestTextRef.current.length;
        onSelectionCheckRef.current?.(latestTextRef.current, fallbackPos);
      }
    },
    [targetId],
  );

  useEffect(() => {
    const handleDocumentSelectionChange = () => {
      const el = editableRef.current;
      if (!el) return;
      if (document.activeElement !== el && !hasDomSelectionInside(el)) return;
      syncSelectionFromDom(false);
    };
    document.addEventListener('selectionchange', handleDocumentSelectionChange);
    return () => document.removeEventListener('selectionchange', handleDocumentSelectionChange);
  }, [syncSelectionFromDom]);

  const commitTextChange = useCallback(
    (
      nextText: string,
      explicitOffsets?: SelectionOffsets | null,
      historyMode?: HistoryCommitMode,
    ) => {
      const prevText = latestTextRef.current;
      if (nextText === prevText) {
        return;
      }

      const nextRuns = adjustRunsForTextChange(
        latestRunsRef.current,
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

      if (historyMode) {
        onTextAndRunsChangeRef.current(nextText, normalizedOutput, historyMode);
      } else {
        onTextAndRunsChangeRef.current(nextText, normalizedOutput);
      }

      formattingRef.current.notifySelectionChange(targetId);

      onAfterTextChangeRef.current?.(nextText, nextCaret.end);
    },
    [targetId],
  );

  const handleFocus = useCallback(() => {
    const el = editableRef.current;
    const liveOffsets = el ? getEditableSelectionOffsets(el) : null;
    if (liveOffsets) {
      lastSelectionRef.current = liveOffsets;
    }
    formattingRef.current.setActiveTarget(targetId);
    const cursor = liveOffsets?.end ?? latestTextRef.current.length;
    onSelectionCheckRef.current?.(latestTextRef.current, cursor);
  }, [targetId]);

  const handleBlur = useCallback(
    (e: React.FocusEvent<HTMLDivElement>) => {
      pendingStyleRef.current = null;
      const related = e.relatedTarget as HTMLElement | null;
      const movingToToolbar = Boolean(related?.closest?.('[data-testid="formatting-bar"]'));
      if (!movingToToolbar) {
        lastSelectionRef.current = null;
        if (formattingRef.current.activeTargetId === targetId) {
          formattingRef.current.setActiveTarget(null);
        }
      } else {
        formattingRef.current.notifySelectionChange(targetId);
      }
    },
    [targetId],
  );

  const handleInput = useCallback(
    (e: React.FormEvent<HTMLDivElement>) => {
      if (isComposingRef.current) return;
      const raw = readPlainEditableText(e.currentTarget);
      const nextText = singleLine ? raw.replace(/[\r\n]+/g, '') : raw;
      commitTextChange(nextText);
    },
    [commitTextChange, singleLine],
  );

  const handlePaste = useCallback(
    (e: React.ClipboardEvent<HTMLDivElement>) => {
      const currentText = latestTextRef.current;
      if (shouldSkipPasteRef.current?.(e, currentText)) {
        return;
      }

      e.preventDefault();
      const rawPaste = (e.clipboardData?.getData('text/plain') || '').replace(/\r\n/g, '\n');
      const sanitizedPaste = singleLine ? rawPaste.replace(/[\r\n]+/g, ' ') : rawPaste;

      const { start, end } = getSelectionOffsets();
      const clampedStart = Math.max(0, Math.min(currentText.length, start));
      const clampedEnd = Math.max(0, Math.min(currentText.length, end));
      const nextText =
        currentText.slice(0, clampedStart) + sanitizedPaste + currentText.slice(clampedEnd);
      const nextCaretOffset = clampedStart + sanitizedPaste.length;
      const nextCaret = { start: nextCaretOffset, end: nextCaretOffset };

      commitTextChange(nextText, nextCaret, 'discrete');
      syncDomFromLatest(nextCaret);
    },
    [commitTextChange, getSelectionOffsets, singleLine, syncDomFromLatest],
  );

  const handleCompositionStart = useCallback(() => {
    isComposingRef.current = true;
  }, []);

  const handleCompositionEnd = useCallback(
    (e: React.CompositionEvent<HTMLDivElement>) => {
      isComposingRef.current = false;
      const raw = readPlainEditableText(e.currentTarget);
      const nextText = singleLine ? raw.replace(/[\r\n]+/g, '') : raw;
      commitTextChange(nextText);
    },
    [commitTextChange, singleLine],
  );

  const focusAtOffset = useCallback(
    (offset: number) => {
      const el = editableRef.current;
      if (!el) return;
      el.focus();
      const clamped = Math.max(0, Math.min(latestTextRef.current.length, offset));
      const range = { start: clamped, end: clamped };
      lastSelectionRef.current = range;
      pendingRestoreSelectionRef.current = range;
      setEditableSelectionOffsets(el, clamped, clamped);
      formattingRef.current.notifySelectionChange(targetId);
    },
    [targetId],
  );

  const setPendingRestoreSelection = useCallback((offsets: SelectionOffsets | null) => {
    pendingRestoreSelectionRef.current = offsets;
    if (offsets) {
      lastSelectionRef.current = offsets;
    }
  }, []);

  const placeholderAttr =
    placeholder !== undefined
      ? ({ placeholder } as React.HTMLAttributes<HTMLDivElement>)
      : {};

  return {
    editableRef,
    getCurrentText: () => latestTextRef.current,
    getCurrentRuns: () => latestRunsRef.current,
    getSelectionOffsets,
    setPendingRestoreSelection,
    focusAtOffset,
    editableProps: {
      ...placeholderAttr,
      contentEditable: true,
      suppressContentEditableWarning: true,
      onFocus: handleFocus,
      onBlur: handleBlur,
      onInput: handleInput,
      onPaste: handlePaste,
      onMouseUp: () => syncSelectionFromDom(true),
      onClick: () => syncSelectionFromDom(true),
      onKeyUp: (e: React.KeyboardEvent<HTMLDivElement>) =>
        syncSelectionFromDom(e.key !== 'Escape'),
      onSelect: () => syncSelectionFromDom(false),
      onCompositionStart: handleCompositionStart,
      onCompositionEnd: handleCompositionEnd,
    },
  };
}
