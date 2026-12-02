import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { TextStyle } from 'react-native';
import {
  BgColorToken,
  InlineStyle,
  StyleRun,
  TableBlockContent,
  adjustRunsForTextChange,
  applyStyleToRange,
  getActiveStyleAtRange,
  normalizeRuns,
  resolveBgColorHex,
  resolveTextColorHex,
} from '@notebook/shared';

export interface SelectionRange {
  start: number;
  end: number;
}

export interface MobileFormattingActiveState {
  hasTarget: boolean;
  isCellSelected?: boolean;
  style: InlineStyle;
  mixed: Partial<Record<keyof InlineStyle, boolean>>;
  cellBg?: BgColorToken;
  cellBgMixed?: boolean;
}

export interface MobileFormattingTargetActions {
  id: string;
  getActiveState: () => MobileFormattingActiveState;
  applyStyle: (patch: Partial<InlineStyle>) => void;
  applyBgColor?: (bg: BgColorToken) => void;
  clearFormatting: () => void;
}

export interface MobileFormattingContextValue {
  activeTargetId: string | null;
  activeState: MobileFormattingActiveState;
  registerTarget: (actions: MobileFormattingTargetActions) => () => void;
  setActiveTarget: (id: string | null) => void;
  notifySelectionChange: (id?: string) => void;
  applyStyle: (patch: Partial<InlineStyle>) => void;
  applyBgColor: (bg: BgColorToken) => void;
  clearFormatting: () => void;
}

export const DEFAULT_MOBILE_FORMATTING_STATE: MobileFormattingActiveState = {
  hasTarget: false,
  style: {},
  mixed: {},
};

const NOOP_MOBILE_FORMATTING_CONTEXT: MobileFormattingContextValue = {
  activeTargetId: null,
  activeState: DEFAULT_MOBILE_FORMATTING_STATE,
  registerTarget: () => () => {},
  setActiveTarget: () => {},
  notifySelectionChange: () => {},
  applyStyle: () => {},
  applyBgColor: () => {},
  clearFormatting: () => {},
};

const CLEAR_STYLE_PATCH: InlineStyle = {
  bold: false,
  italic: false,
  underline: false,
  size: 'md',
  color: 'default',
  bg: 'none',
};

export const MobileFormattingContext = createContext<MobileFormattingContextValue | null>(null);

function areFormattingStatesEqual(
  a: MobileFormattingActiveState,
  b: MobileFormattingActiveState,
): boolean {
  if (
    a.hasTarget !== b.hasTarget ||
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

/** Provides active formatting state and action routing for mobile editor blocks. */
export const MobileFormattingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const targetsRef = useRef<Map<string, MobileFormattingTargetActions>>(new Map());
  const activeTargetIdRef = useRef<string | null>(null);

  const [activeTargetId, setActiveTargetIdState] = useState<string | null>(null);
  const [activeState, setActiveState] = useState<MobileFormattingActiveState>(
    DEFAULT_MOBILE_FORMATTING_STATE,
  );

  const setActiveTargetIdStateRef = useRef(setActiveTargetIdState);
  setActiveTargetIdStateRef.current = setActiveTargetIdState;
  const setActiveStateRef = useRef(setActiveState);
  setActiveStateRef.current = setActiveState;

  const actionsRef = useRef<{
    registerTarget: (actions: MobileFormattingTargetActions) => () => void;
    setActiveTarget: (id: string | null) => void;
    notifySelectionChange: (id?: string) => void;
    applyStyle: (patch: Partial<InlineStyle>) => void;
    applyBgColor: (bg: BgColorToken) => void;
    clearFormatting: () => void;
  } | null>(null);

  if (!actionsRef.current) {
    const syncActiveState = (next: MobileFormattingActiveState) => {
      setActiveStateRef.current((prev: MobileFormattingActiveState) =>
        areFormattingStatesEqual(prev, next) ? prev : next,
      );
    };

    const refreshFromTarget = (targetId: string | null) => {
      if (!targetId) {
        syncActiveState(DEFAULT_MOBILE_FORMATTING_STATE);
        return;
      }
      const target = targetsRef.current.get(targetId);
      if (!target) {
        syncActiveState(DEFAULT_MOBILE_FORMATTING_STATE);
        return;
      }
      syncActiveState(target.getActiveState());
    };

    actionsRef.current = {
      registerTarget: (actions: MobileFormattingTargetActions) => {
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
              setActiveTargetIdStateRef.current(null);
              syncActiveState(DEFAULT_MOBILE_FORMATTING_STATE);
            }
          }
        };
      },
      setActiveTarget: (id: string | null) => {
        activeTargetIdRef.current = id;
        setActiveTargetIdStateRef.current(id);
        refreshFromTarget(id);
      },
      notifySelectionChange: (id?: string) => {
        if (id !== undefined && id !== activeTargetIdRef.current) {
          return;
        }
        refreshFromTarget(activeTargetIdRef.current);
      },
      applyStyle: (patch: Partial<InlineStyle>) => {
        const targetId = activeTargetIdRef.current;
        if (!targetId) return;
        const target = targetsRef.current.get(targetId);
        if (!target) return;
        target.applyStyle(patch);
        syncActiveState(target.getActiveState());
      },
      applyBgColor: (bg: BgColorToken) => {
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
      clearFormatting: () => {
        const targetId = activeTargetIdRef.current;
        if (!targetId) return;
        const target = targetsRef.current.get(targetId);
        if (!target) return;
        target.clearFormatting();
        syncActiveState(target.getActiveState());
      },
    };
  }

  const actions = actionsRef.current;

  const value = useMemo<MobileFormattingContextValue>(
    () => ({
      activeTargetId,
      activeState,
      registerTarget: actions.registerTarget,
      setActiveTarget: actions.setActiveTarget,
      notifySelectionChange: actions.notifySelectionChange,
      applyStyle: actions.applyStyle,
      applyBgColor: actions.applyBgColor,
      clearFormatting: actions.clearFormatting,
    }),
    [activeTargetId, activeState, actions],
  );

  return React.createElement(MobileFormattingContext.Provider, { value }, children);
};

/** Returns the mobile formatting context if inside a provider, or `null` otherwise. */
export function useOptionalMobileFormatting(): MobileFormattingContextValue | null {
  try {
    return useContext(MobileFormattingContext);
  } catch {
    return null;
  }
}

/** Returns the active mobile formatting context, falling back to a safe no-op context when standalone. */
export function useMobileFormatting(): MobileFormattingContextValue {
  return useOptionalMobileFormatting() ?? NOOP_MOBILE_FORMATTING_CONTEXT;
}

/** Maps a shared `InlineStyle` token set to a React Native `TextStyle`. */
export function mapInlineStyleToTextStyle(
  style: InlineStyle,
  baseFontSize: number,
  isDark: boolean,
): TextStyle {
  const textStyle: TextStyle = {};
  if (style.bold) {
    textStyle.fontWeight = 'bold';
  }
  if (style.italic) {
    textStyle.fontStyle = 'italic';
  }
  if (style.underline) {
    textStyle.textDecorationLine = 'underline';
  }
  if (style.size === 'sm') {
    textStyle.fontSize = Math.round(baseFontSize * 0.85);
  } else if (style.size === 'lg') {
    textStyle.fontSize = Math.round(baseFontSize * 1.25);
  }

  const colorHex = resolveTextColorHex(style.color, isDark);
  if (colorHex) {
    textStyle.color = colorHex;
  }

  const bgHex = resolveBgColorHex(style.bg, isDark);
  if (bgHex) {
    textStyle.backgroundColor = bgHex;
  }

  return textStyle;
}

// ---------------------------------------------------------------------------
// Safe hook wrappers so standalone unit tests calling components directly
// without full React hook mocks continue working cleanly.
// ---------------------------------------------------------------------------

export function useSafeState<T>(
  initialValue: T | (() => T),
): [T, React.Dispatch<React.SetStateAction<T>>] {
  try {
    return useState<T>(initialValue);
  } catch {
    const resolved =
      typeof initialValue === 'function' ? (initialValue as () => T)() : initialValue;
    return [resolved, () => {}];
  }
}

export function useSafeRef<T>(initialValue: T): React.MutableRefObject<T> {
  try {
    return useRef<T>(initialValue);
  } catch {
    return { current: initialValue };
  }
}

export function useSafeEffect(effect: React.EffectCallback, deps?: React.DependencyList): void {
  try {
    useEffect(effect, deps);
  } catch {
    // no-op outside React render context
  }
}

export function useSafeCallback<T extends (...args: any[]) => any>(
  cb: T,
  deps: React.DependencyList,
): T {
  try {
    return useCallback(cb, deps);
  } catch {
    return cb;
  }
}

export function useSafeId(prefix: string): string {
  const fallbackRef = useSafeRef<string | null>(null);
  try {
    return `${prefix}-${useId()}`;
  } catch {
    if (!fallbackRef.current) {
      fallbackRef.current = `${prefix}-${Math.random().toString(36).substring(2, 9)}`;
    }
    return fallbackRef.current;
  }
}

// ---------------------------------------------------------------------------
// Shared mobile rich-text field hook (Text, Checklist, Table cells)
// ---------------------------------------------------------------------------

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

export interface UseMobileRichTextTargetOptions {
  targetId: string;
  fieldKey?: string;
  text: string;
  runs?: StyleRun[];
  onTextAndRunsChange: (nextText: string, nextRuns: StyleRun[] | undefined) => void;
  isCellTarget?: boolean;
  cellBg?: BgColorToken;
  onApplyCellBg?: (bg: BgColorToken) => void;
  onClearCellFormatting?: (nextRuns: StyleRun[] | undefined) => void;
}

export interface UseMobileRichTextTargetResult {
  activateField: (textLength: number) => void;
  handleFocus: () => void;
  handleBlur: () => void;
  handleSelectionChange: (selection: SelectionRange) => void;
  handleChangeText: (nextText: string) => void;
  clearPendingAndSelection: (textLength: number) => void;
}

/**
 * Coordinates selection tracking, pending collapsed-caret style overrides,
 * run adjustments on text edits, and `MobileFormattingContext` target registration.
 */
export function useMobileRichTextTarget({
  targetId,
  fieldKey = 'default',
  text,
  runs,
  onTextAndRunsChange,
  isCellTarget = false,
  cellBg,
  onApplyCellBg,
  onClearCellFormatting,
}: UseMobileRichTextTargetOptions): UseMobileRichTextTargetResult {
  const formatting = useMobileFormatting();
  const formattingRef = useSafeRef(formatting);
  formattingRef.current = formatting;

  const prevFieldKeyRef = useSafeRef<string>(fieldKey);
  const prevPropTextRef = useSafeRef<string>(text);
  const prevPropRunsRef = useSafeRef<StyleRun[] | undefined>(runs);
  const prevPropCellBgRef = useSafeRef<BgColorToken | undefined>(cellBg);

  const latestTextRef = useSafeRef<string>(text);
  const latestRunsRef = useSafeRef<StyleRun[] | undefined>(runs);
  const latestCellBgRef = useSafeRef<BgColorToken | undefined>(cellBg);
  const selectionRef = useSafeRef<SelectionRange>({ start: text.length, end: text.length });
  const pendingStyleRef = useSafeRef<InlineStyle | null>(null);

  if (fieldKey !== prevFieldKeyRef.current) {
    prevFieldKeyRef.current = fieldKey;
    prevPropTextRef.current = text;
    prevPropRunsRef.current = runs;
    prevPropCellBgRef.current = cellBg;
    latestTextRef.current = text;
    latestRunsRef.current = runs;
    latestCellBgRef.current = cellBg;
    selectionRef.current = { start: text.length, end: text.length };
    pendingStyleRef.current = null;
  } else if (
    text !== prevPropTextRef.current ||
    runs !== prevPropRunsRef.current ||
    cellBg !== prevPropCellBgRef.current
  ) {
    prevPropTextRef.current = text;
    prevPropRunsRef.current = runs;
    prevPropCellBgRef.current = cellBg;
    latestTextRef.current = text;
    latestRunsRef.current = runs;
    latestCellBgRef.current = cellBg;
  }

  const isCellTargetRef = useSafeRef(isCellTarget);
  isCellTargetRef.current = isCellTarget;
  const onTextAndRunsChangeRef = useSafeRef(onTextAndRunsChange);
  onTextAndRunsChangeRef.current = onTextAndRunsChange;
  const onApplyCellBgRef = useSafeRef(onApplyCellBg);
  onApplyCellBgRef.current = onApplyCellBg;
  const onClearCellFormattingRef = useSafeRef(onClearCellFormatting);
  onClearCellFormattingRef.current = onClearCellFormatting;

  const getClampedSelection = useSafeCallback((): SelectionRange => {
    const len = latestTextRef.current.length;
    const raw = selectionRef.current;
    const s = Math.max(0, Math.min(len, Math.min(raw.start, raw.end)));
    const e = Math.max(0, Math.min(len, Math.max(raw.start, raw.end)));
    return { start: s, end: e };
  }, []);
  const getClampedSelectionRef = useSafeRef(getClampedSelection);
  getClampedSelectionRef.current = getClampedSelection;

  const applyInlinePatch = useSafeCallback((patch: Partial<InlineStyle>) => {
    const textVal = latestTextRef.current;
    const currentRuns = latestRunsRef.current;
    const { start, end } = getClampedSelectionRef.current();

    if (start < end) {
      pendingStyleRef.current = null;
      const nextRuns = applyStyleToRange(currentRuns, start, end, patch, textVal.length);
      const normalizedOutput = nextRuns.length > 0 ? nextRuns : undefined;
      latestRunsRef.current = normalizedOutput;
      onTextAndRunsChangeRef.current(textVal, normalizedOutput);
      return;
    }

    const currentResolved = getActiveStyleAtRange(
      currentRuns,
      start,
      start,
      pendingStyleRef.current,
    ).style;
    pendingStyleRef.current = {
      ...(pendingStyleRef.current ?? currentResolved),
      ...patch,
    };
  }, []);
  const applyInlinePatchRef = useSafeRef(applyInlinePatch);
  applyInlinePatchRef.current = applyInlinePatch;

  useSafeEffect(() => {
    const unregister = formattingRef.current.registerTarget({
      id: targetId,
      getActiveState: (): MobileFormattingActiveState => {
        const { start, end } = getClampedSelectionRef.current();
        const active = getActiveStyleAtRange(
          latestRunsRef.current,
          start,
          end,
          pendingStyleRef.current,
        );
        if (isCellTargetRef.current) {
          const bg = latestCellBgRef.current;
          return {
            hasTarget: true,
            isCellSelected: start === end,
            style: active.style,
            mixed: active.mixed,
            ...(bg && bg !== 'none' ? { cellBg: bg } : {}),
          };
        }
        return {
          hasTarget: true,
          style: active.style,
          mixed: active.mixed,
        };
      },
      applyStyle: (patch: Partial<InlineStyle>) => applyInlinePatchRef.current(patch),
      applyBgColor: (bg: BgColorToken) => {
        const { start, end } = getClampedSelectionRef.current();
        if (isCellTargetRef.current && start === end && onApplyCellBgRef.current) {
          latestCellBgRef.current = bg === 'none' ? undefined : bg;
          onApplyCellBgRef.current(bg);
          return;
        }
        applyInlinePatchRef.current({ bg });
      },
      clearFormatting: () => {
        const textVal = latestTextRef.current;
        const currentRuns = latestRunsRef.current;
        const { start, end } = getClampedSelectionRef.current();

        pendingStyleRef.current = null;

        if (isCellTargetRef.current && start === end && onClearCellFormattingRef.current) {
          latestCellBgRef.current = undefined;
          latestRunsRef.current = undefined;
          onClearCellFormattingRef.current(undefined);
          return;
        }

        if (start < end) {
          const nextRuns = applyStyleToRange(
            currentRuns,
            start,
            end,
            CLEAR_STYLE_PATCH,
            textVal.length,
          );
          const normalizedOutput = nextRuns.length > 0 ? nextRuns : undefined;
          latestRunsRef.current = normalizedOutput;
          onTextAndRunsChangeRef.current(textVal, normalizedOutput);
          return;
        }

        if (currentRuns && currentRuns.length > 0) {
          latestRunsRef.current = undefined;
          onTextAndRunsChangeRef.current(textVal, undefined);
        }
      },
    });
    return unregister;
  }, [formatting.registerTarget, targetId]);

  useSafeEffect(() => {
    formattingRef.current.notifySelectionChange(targetId);
  }, [text, runs, cellBg, fieldKey, targetId]);

  const activateField = useSafeCallback(
    (textLength: number) => {
      pendingStyleRef.current = null;
      selectionRef.current = { start: textLength, end: textLength };
      formattingRef.current.setActiveTarget(targetId);
    },
    [targetId],
  );

  const clearPendingAndSelection = useSafeCallback((textLength: number) => {
    pendingStyleRef.current = null;
    selectionRef.current = { start: textLength, end: textLength };
  }, []);

  const handleFocus = useSafeCallback(() => {
    formattingRef.current.setActiveTarget(targetId);
  }, [targetId]);

  const handleBlur = useSafeCallback(() => {
    pendingStyleRef.current = null;
    if (formattingRef.current.activeTargetId === targetId) {
      formattingRef.current.setActiveTarget(null);
    }
  }, [targetId]);

  const handleSelectionChange = useSafeCallback(
    (selection: SelectionRange) => {
      const len = latestTextRef.current.length;
      const s = Math.max(0, Math.min(len, Math.min(selection.start, selection.end)));
      const e = Math.max(0, Math.min(len, Math.max(selection.start, selection.end)));
      const prev = selectionRef.current;
      if (prev.start !== s || prev.end !== e) {
        selectionRef.current = { start: s, end: e };
        if (pendingStyleRef.current !== null) {
          pendingStyleRef.current = null;
        }
        formattingRef.current.notifySelectionChange(targetId);
      }
    },
    [targetId],
  );

  const handleChangeText = useSafeCallback(
    (nextText: string) => {
      const prevText = latestTextRef.current;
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

      const nextOffset = inferCaretOffsetAfterDiff(prevText, nextText);
      selectionRef.current = { start: nextOffset, end: nextOffset };

      onTextAndRunsChangeRef.current(nextText, normalizedOutput);
      formattingRef.current.notifySelectionChange(targetId);
    },
    [targetId],
  );

  return {
    activateField,
    handleFocus,
    handleBlur,
    handleSelectionChange,
    handleChangeText,
    clearPendingAndSelection,
  };
}

// ---------------------------------------------------------------------------
// Mobile Table Formatting & Structural Alignment Helpers
// ---------------------------------------------------------------------------

const CELL_COORD_KEY_RE = /^(-1|0|[1-9]\d*),(0|[1-9]\d*)$/;

function parseCellCoordKey(key: string): { row: number; col: number } | null {
  const match = CELL_COORD_KEY_RE.exec(key);
  if (!match) return null;
  return { row: Number(match[1]), col: Number(match[2]) };
}

function cloneRuns(runs: StyleRun[] | undefined | null): StyleRun[] | undefined {
  if (!runs || runs.length === 0) return undefined;
  return runs.map((r) => ({ ...r }));
}

function pruneColumnRuns(
  columnRuns: (StyleRun[] | undefined)[] | undefined,
): (StyleRun[] | undefined)[] | undefined {
  if (!columnRuns) return undefined;
  return columnRuns.some((r) => r !== undefined && r.length > 0) ? columnRuns : undefined;
}

function pruneCellRuns(
  cellRuns: (StyleRun[] | undefined)[][] | undefined,
): (StyleRun[] | undefined)[][] | undefined {
  if (!cellRuns) return undefined;
  const hasAny = cellRuns.some((row) => row.some((r) => r !== undefined && r.length > 0));
  return hasAny ? cellRuns : undefined;
}

function pruneCellBackgrounds(
  cellBackgrounds: Record<string, BgColorToken> | undefined,
): Record<string, BgColorToken> | undefined {
  if (!cellBackgrounds) return undefined;
  const next: Record<string, BgColorToken> = {};
  for (const [key, bg] of Object.entries(cellBackgrounds)) {
    if (bg && bg !== 'none') {
      next[key] = bg;
    }
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

function normalizeTableShape(content: TableBlockContent): {
  columns: string[];
  rows: string[][];
} {
  const columns = content?.columns?.length ? [...content.columns] : ['Col 1', 'Col 2'];
  const rows = content?.rows?.length
    ? content.rows.map((r) => [...r])
    : [new Array(columns.length).fill('')];
  return { columns, rows };
}

/** Updates `columnRuns` (when `row === -1`) or `cellRuns[row][col]` (when `row >= 0`), pruning empty metadata. */
export function updateMobileTableCellRuns(
  content: TableBlockContent,
  row: number,
  col: number,
  runs: StyleRun[] | undefined,
): TableBlockContent {
  const { columns, rows } = normalizeTableShape(content);
  const colCount = columns.length;
  const rowCount = rows.length;
  if (col < 0 || col >= colCount || row < -1 || row >= rowCount) {
    return content;
  }

  const cellText = row === -1 ? (columns[col] ?? '') : (rows[row]?.[col] ?? '');
  const normalized = runs && runs.length > 0 ? normalizeRuns(runs, cellText.length) : [];
  const finalRuns = normalized.length > 0 ? normalized : undefined;

  const updated: TableBlockContent = { ...content };

  if (row === -1) {
    const nextColRuns = Array.from({ length: colCount }, (_, c) =>
      c === col ? finalRuns : cloneRuns(content.columnRuns?.[c]),
    );
    const pruned = pruneColumnRuns(nextColRuns);
    if (pruned) {
      updated.columnRuns = pruned;
    } else {
      delete updated.columnRuns;
    }
    return updated;
  }

  const nextCellRuns = Array.from({ length: rowCount }, (_, r) =>
    Array.from({ length: colCount }, (_, c) =>
      r === row && c === col ? finalRuns : cloneRuns(content.cellRuns?.[r]?.[c]),
    ),
  );
  const pruned = pruneCellRuns(nextCellRuns);
  if (pruned) {
    updated.cellRuns = pruned;
  } else {
    delete updated.cellRuns;
  }
  return updated;
}

/** Sets `cellBackgrounds["row,col"] = bg` (materializing empty body rows when `row >= rows.length`), or deletes it when `bg === 'none'`. */
export function updateMobileTableCellBg(
  content: TableBlockContent,
  row: number,
  col: number,
  bg: BgColorToken,
): TableBlockContent {
  const columns = content?.columns?.length ? [...content.columns] : ['Col 1', 'Col 2'];
  const colCount = Math.max(1, columns.length);
  if (bg !== 'none' && (row < -1 || col < 0 || col >= colCount)) {
    return content;
  }

  const key = `${row},${col}`;
  const nextBg: Record<string, BgColorToken> = { ...(content.cellBackgrounds ?? {}) };
  if (bg === 'none') {
    delete nextBg[key];
  } else {
    nextBg[key] = bg;
  }

  const updated: TableBlockContent = { ...content };
  if (bg !== 'none' && row >= 0) {
    const existingRows = Array.isArray(content?.rows) ? content.rows.map((r) => [...r]) : [];
    if (existingRows.length <= row) {
      while (existingRows.length <= row) {
        existingRows.push(new Array(colCount).fill(''));
      }
      if (!content?.columns?.length) {
        updated.columns = columns;
      }
      updated.rows = existingRows;
      if (content.cellRuns) {
        const paddedCellRuns = existingRows.map((_, r) =>
          Array.from({ length: colCount }, (_, c) => cloneRuns(content.cellRuns?.[r]?.[c])),
        );
        const prunedRuns = pruneCellRuns(paddedCellRuns);
        if (prunedRuns) {
          updated.cellRuns = prunedRuns;
        } else {
          delete updated.cellRuns;
        }
      }
    }
  }

  const pruned = pruneCellBackgrounds(nextBg);
  if (pruned) {
    updated.cellBackgrounds = pruned;
  } else {
    delete updated.cellBackgrounds;
  }
  return updated;
}

/** Clears both cell `runs` (`columnRuns` or `cellRuns`) and `cellBackgrounds["row,col"]`. */
export function clearMobileTableCellFormatting(
  content: TableBlockContent,
  row: number,
  col: number,
): TableBlockContent {
  const withoutRuns = updateMobileTableCellRuns(content, row, col, undefined);
  return updateMobileTableCellBg(withoutRuns, row, col, 'none');
}

/** Appends a new column and pads `columnRuns`, `cellRuns`, and `columnWidths`. */
export function remapMobileTableOnAddCol(content: TableBlockContent): TableBlockContent {
  const { columns, rows } = normalizeTableShape(content);
  const prevColCount = columns.length;
  const newCols = [...columns, `Col ${prevColCount + 1}`];
  const newRows = rows.map((r) => [...r, '']);

  const updated: TableBlockContent = {
    ...content,
    columns: newCols,
    rows: newRows,
  };

  if (content.columnWidths) {
    updated.columnWidths = [...content.columnWidths, 110];
  }

  if (content.columnRuns) {
    const nextColRuns = [
      ...Array.from({ length: prevColCount }, (_, c) => cloneRuns(content.columnRuns?.[c])),
      undefined,
    ];
    const pruned = pruneColumnRuns(nextColRuns);
    if (pruned) updated.columnRuns = pruned;
    else delete updated.columnRuns;
  }

  if (content.cellRuns) {
    const nextCellRuns = rows.map((_, r) => [
      ...Array.from({ length: prevColCount }, (_, c) => cloneRuns(content.cellRuns?.[r]?.[c])),
      undefined,
    ]);
    const pruned = pruneCellRuns(nextCellRuns);
    if (pruned) updated.cellRuns = pruned;
    else delete updated.cellRuns;
  }

  return updated;
}

/** Deletes column `colIndex` and shifts `columnRuns`, `cellRuns`, `columnWidths`, and `cellBackgrounds`. */
export function remapMobileTableOnDeleteCol(
  content: TableBlockContent,
  colIndex: number,
): TableBlockContent {
  const { columns, rows } = normalizeTableShape(content);
  if (columns.length <= 1 || colIndex < 0 || colIndex >= columns.length) {
    return content;
  }

  const newCols = columns.filter((_, ci) => ci !== colIndex);
  const newRows = rows.map((r) => r.filter((_, ci) => ci !== colIndex));

  const updated: TableBlockContent = {
    ...content,
    columns: newCols,
    rows: newRows,
  };

  if (content.columnWidths) {
    updated.columnWidths = content.columnWidths.filter((_, ci) => ci !== colIndex);
  }

  if (content.columnRuns) {
    const nextColRuns = Array.from({ length: columns.length }, (_, c) =>
      cloneRuns(content.columnRuns?.[c]),
    ).filter((_, ci) => ci !== colIndex);
    const pruned = pruneColumnRuns(nextColRuns);
    if (pruned) updated.columnRuns = pruned;
    else delete updated.columnRuns;
  }

  if (content.cellRuns) {
    const nextCellRuns = rows.map((_, r) =>
      Array.from({ length: columns.length }, (_, c) => cloneRuns(content.cellRuns?.[r]?.[c])).filter(
        (_, ci) => ci !== colIndex,
      ),
    );
    const pruned = pruneCellRuns(nextCellRuns);
    if (pruned) updated.cellRuns = pruned;
    else delete updated.cellRuns;
  }

  if (content.cellBackgrounds) {
    const nextBg: Record<string, BgColorToken> = {};
    for (const [key, bg] of Object.entries(content.cellBackgrounds)) {
      if (!bg || bg === 'none') continue;
      const coord = parseCellCoordKey(key);
      if (!coord) continue;
      if (coord.col === colIndex) continue;
      const nextCol = coord.col > colIndex ? coord.col - 1 : coord.col;
      nextBg[`${coord.row},${nextCol}`] = bg;
    }
    const pruned = pruneCellBackgrounds(nextBg);
    if (pruned) updated.cellBackgrounds = pruned;
    else delete updated.cellBackgrounds;
  }

  return updated;
}

/** Appends an empty body row and pads `cellRuns` and `rowHeights`. */
export function remapMobileTableOnAddRow(content: TableBlockContent): TableBlockContent {
  const { columns, rows } = normalizeTableShape(content);
  const colCount = columns.length;
  const newRows = [...rows, new Array(colCount).fill('')];

  const updated: TableBlockContent = {
    ...content,
    columns,
    rows: newRows,
  };

  if (content.rowHeights) {
    updated.rowHeights = [...content.rowHeights, 36];
  }

  if (content.cellRuns) {
    const nextCellRuns = [
      ...rows.map((_, r) =>
        Array.from({ length: colCount }, (_, c) => cloneRuns(content.cellRuns?.[r]?.[c])),
      ),
      new Array<StyleRun[] | undefined>(colCount).fill(undefined),
    ];
    const pruned = pruneCellRuns(nextCellRuns);
    if (pruned) updated.cellRuns = pruned;
    else delete updated.cellRuns;
  }

  return updated;
}

/** Deletes body row `rowIndex` and shifts `cellRuns`, `rowHeights`, and `cellBackgrounds` (preserving header `-1,col`). */
export function remapMobileTableOnDeleteRow(
  content: TableBlockContent,
  rowIndex: number,
): TableBlockContent {
  const { columns, rows } = normalizeTableShape(content);
  if (rows.length <= 1 || rowIndex < 0 || rowIndex >= rows.length) {
    return content;
  }

  const colCount = columns.length;
  const newRows = rows.filter((_, ri) => ri !== rowIndex);

  const updated: TableBlockContent = {
    ...content,
    columns,
    rows: newRows,
  };

  if (content.rowHeights) {
    updated.rowHeights = content.rowHeights.filter((_, ri) => ri !== rowIndex);
  }

  if (content.cellRuns) {
    const nextCellRuns = rows
      .map((_, r) =>
        Array.from({ length: colCount }, (_, c) => cloneRuns(content.cellRuns?.[r]?.[c])),
      )
      .filter((_, ri) => ri !== rowIndex);
    const pruned = pruneCellRuns(nextCellRuns);
    if (pruned) updated.cellRuns = pruned;
    else delete updated.cellRuns;
  }

  if (content.cellBackgrounds) {
    const nextBg: Record<string, BgColorToken> = {};
    for (const [key, bg] of Object.entries(content.cellBackgrounds)) {
      if (!bg || bg === 'none') continue;
      const coord = parseCellCoordKey(key);
      if (!coord) continue;
      if (coord.row === rowIndex) continue;
      const nextRow = coord.row > rowIndex ? coord.row - 1 : coord.row;
      nextBg[`${nextRow},${coord.col}`] = bg;
    }
    const pruned = pruneCellBackgrounds(nextBg);
    if (pruned) updated.cellBackgrounds = pruned;
    else delete updated.cellBackgrounds;
  }

  return updated;
}
