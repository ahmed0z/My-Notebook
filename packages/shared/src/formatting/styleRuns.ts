import type { InlineStyle, StyleRun } from '../types/block.js';

export interface ActiveStyleResult {
  style: InlineStyle;
  mixed: Partial<Record<keyof InlineStyle, boolean>>;
}

export interface TextRunSegment {
  text: string;
  start: number;
  end: number;
  style: InlineStyle;
}

const STYLE_KEYS: readonly (keyof InlineStyle)[] = [
  'bold',
  'italic',
  'underline',
  'size',
  'color',
  'bg',
];

function cleanStyle(style: InlineStyle | undefined | null): InlineStyle {
  if (!style) return {};
  const cleaned: InlineStyle = {};
  if (style.bold) cleaned.bold = true;
  if (style.italic) cleaned.italic = true;
  if (style.underline) cleaned.underline = true;
  if (style.size && style.size !== 'md') cleaned.size = style.size;
  if (style.color && style.color !== 'default') cleaned.color = style.color;
  if (style.bg && style.bg !== 'none') cleaned.bg = style.bg;
  return cleaned;
}

function stylesEqual(a: InlineStyle, b: InlineStyle): boolean {
  return (
    Boolean(a.bold) === Boolean(b.bold) &&
    Boolean(a.italic) === Boolean(b.italic) &&
    Boolean(a.underline) === Boolean(b.underline) &&
    (a.size && a.size !== 'md' ? a.size : undefined) ===
      (b.size && b.size !== 'md' ? b.size : undefined) &&
    (a.color && a.color !== 'default' ? a.color : undefined) ===
      (b.color && b.color !== 'default' ? b.color : undefined) &&
    (a.bg && a.bg !== 'none' ? a.bg : undefined) ===
      (b.bg && b.bg !== 'none' ? b.bg : undefined)
  );
}

function mergeStylePatch(base: InlineStyle, patch: Partial<InlineStyle>): InlineStyle {
  const merged: InlineStyle = { ...base };
  if (patch.bold !== undefined) merged.bold = patch.bold;
  if (patch.italic !== undefined) merged.italic = patch.italic;
  if (patch.underline !== undefined) merged.underline = patch.underline;
  if (patch.size !== undefined) merged.size = patch.size;
  if (patch.color !== undefined) merged.color = patch.color;
  if (patch.bg !== undefined) merged.bg = patch.bg;
  return cleanStyle(merged);
}

function makeRun(start: number, end: number, style: InlineStyle): StyleRun {
  return { start, end, ...style };
}

function mergeAdjacentRuns(sortedRuns: StyleRun[]): StyleRun[] {
  const merged: StyleRun[] = [];
  for (const run of sortedRuns) {
    const prev = merged[merged.length - 1];
    if (prev && prev.end === run.start && stylesEqual(prev, run)) {
      prev.end = run.end;
    } else {
      merged.push(makeRun(run.start, run.end, cleanStyle(run)));
    }
  }
  return merged;
}

function styleAt(normalizedRuns: StyleRun[], index: number): InlineStyle {
  for (const run of normalizedRuns) {
    if (index >= run.start && index < run.end) {
      return cleanStyle(run);
    }
    if (run.start > index) break;
  }
  return {};
}

function getEffectiveStyleValue(style: InlineStyle, key: keyof InlineStyle): string | boolean {
  switch (key) {
    case 'bold':
      return Boolean(style.bold);
    case 'italic':
      return Boolean(style.italic);
    case 'underline':
      return Boolean(style.underline);
    case 'size':
      return style.size ?? 'md';
    case 'color':
      return style.color ?? 'default';
    case 'bg':
      return style.bg ?? 'none';
  }
}

/**
 * Returns `true` when at least one non-default inline formatting property is set.
 */
export function hasAnyStyle(style: InlineStyle | undefined | null): boolean {
  if (!style) return false;
  return Boolean(
    style.bold ||
      style.italic ||
      style.underline ||
      (style.size && style.size !== 'md') ||
      (style.color && style.color !== 'default') ||
      (style.bg && style.bg !== 'none'),
  );
}

/**
 * Clamps style runs to `[0, textLength]`, strips default/empty styles,
 * resolves any overlaps, sorts by start offset, and merges adjacent equal runs.
 */
export function normalizeRuns(
  runs: StyleRun[] | undefined,
  textLength: number,
): StyleRun[] {
  if (!runs || runs.length === 0 || textLength <= 0) return [];

  const valid: Array<{ run: StyleRun; order: number }> = [];
  for (let i = 0; i < runs.length; i++) {
    const raw = runs[i];
    if (!Number.isFinite(raw.start) || !Number.isFinite(raw.end)) continue;
    const start = Math.max(0, Math.min(textLength, raw.start));
    const end = Math.max(0, Math.min(textLength, raw.end));
    if (start >= end) continue;
    const style = cleanStyle(raw);
    if (!hasAnyStyle(style)) continue;
    valid.push({ run: makeRun(start, end, style), order: i });
  }

  if (valid.length === 0) return [];

  const sorted = [...valid].sort(
    (a, b) => a.run.start - b.run.start || a.run.end - b.run.end || a.order - b.order,
  );

  let hasOverlap = false;
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].run.start < sorted[i - 1].run.end) {
      hasOverlap = true;
      break;
    }
  }

  if (!hasOverlap) {
    return mergeAdjacentRuns(sorted.map((item) => item.run));
  }

  // Sweep-line partition to flatten overlapping runs while preserving later-run precedence.
  const boundaries = Array.from(
    new Set(valid.flatMap(({ run }) => [run.start, run.end])),
  ).sort((a, b) => a - b);

  const flattened: StyleRun[] = [];
  for (let i = 0; i < boundaries.length - 1; i++) {
    const segStart = boundaries[i];
    const segEnd = boundaries[i + 1];
    if (segStart >= segEnd) continue;

    let combined: InlineStyle = {};
    for (const { run } of valid) {
      if (run.start <= segStart && run.end >= segEnd) {
        combined = mergeStylePatch(combined, cleanStyle(run));
      }
    }
    if (hasAnyStyle(combined)) {
      flattened.push(makeRun(segStart, segEnd, combined));
    }
  }

  return mergeAdjacentRuns(flattened);
}

/**
 * Applies a partial style patch across `[start, end]`, splitting affected runs,
 * stripping default token values, and merging adjacent identical runs.
 */
export function applyStyleToRange(
  runs: StyleRun[] | undefined,
  start: number,
  end: number,
  patch: Partial<InlineStyle>,
  textLength: number,
): StyleRun[] {
  const baseRuns = normalizeRuns(runs, textLength);
  if (textLength <= 0) return [];

  const rangeStart = Math.max(0, Math.min(textLength, start));
  const rangeEnd = Math.max(0, Math.min(textLength, end));
  if (rangeStart >= rangeEnd) return baseRuns;

  const result: StyleRun[] = [];
  let cursor = rangeStart;

  for (const run of baseRuns) {
    const baseStyle = cleanStyle(run);

    if (run.end <= rangeStart || run.start >= rangeEnd) {
      result.push(makeRun(run.start, run.end, baseStyle));
      continue;
    }

    if (run.start < rangeStart) {
      result.push(makeRun(run.start, rangeStart, baseStyle));
    }

    const overlapStart = Math.max(run.start, rangeStart);
    const overlapEnd = Math.min(run.end, rangeEnd);

    if (overlapStart > cursor) {
      const gapStyle = mergeStylePatch({}, patch);
      if (hasAnyStyle(gapStyle)) {
        result.push(makeRun(cursor, overlapStart, gapStyle));
      }
    }

    const patchedStyle = mergeStylePatch(baseStyle, patch);
    if (hasAnyStyle(patchedStyle)) {
      result.push(makeRun(overlapStart, overlapEnd, patchedStyle));
    }
    cursor = overlapEnd;

    if (run.end > rangeEnd) {
      result.push(makeRun(rangeEnd, run.end, baseStyle));
    }
  }

  if (cursor < rangeEnd) {
    const gapStyle = mergeStylePatch({}, patch);
    if (hasAnyStyle(gapStyle)) {
      result.push(makeRun(cursor, rangeEnd, gapStyle));
    }
  }

  return normalizeRuns(result, textLength);
}

/**
 * Adjusts style run boundaries when text changes from `prevText` to `nextText`.
 * Insertions inherit from the adjacent preceding run unless `pendingStyle` is provided.
 */
export function adjustRunsForTextChange(
  runs: StyleRun[] | undefined,
  prevText: string,
  nextText: string,
  pendingStyle?: InlineStyle | null,
): StyleRun[] {
  if (prevText === nextText) return normalizeRuns(runs, nextText.length);
  if (nextText.length === 0) return [];

  const baseRuns = normalizeRuns(runs, prevText.length);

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

  const editStart = prefixLen;
  const deletedEnd = prevSuffix;
  const deletedLen = deletedEnd - editStart;
  const insertedLen = nextSuffix - editStart;
  const delta = insertedLen - deletedLen;

  const nextRuns: StyleRun[] = [];

  for (const run of baseRuns) {
    const style = cleanStyle(run);
    if (run.start < editStart) {
      nextRuns.push(makeRun(run.start, Math.min(run.end, editStart), style));
    }
    if (run.end > deletedEnd) {
      const shiftedStart = Math.max(run.start, deletedEnd) + delta;
      const shiftedEnd = run.end + delta;
      if (shiftedStart < shiftedEnd) {
        nextRuns.push(makeRun(shiftedStart, shiftedEnd, style));
      }
    }
  }

  if (insertedLen > 0) {
    let insertedStyle: InlineStyle;
    if (pendingStyle !== undefined && pendingStyle !== null) {
      insertedStyle = cleanStyle(pendingStyle);
    } else if (deletedLen === 0) {
      insertedStyle = editStart > 0 ? styleAt(baseRuns, editStart - 1) : {};
    } else {
      insertedStyle = styleAt(baseRuns, editStart);
    }

    if (hasAnyStyle(insertedStyle)) {
      nextRuns.push(makeRun(editStart, editStart + insertedLen, insertedStyle));
    }
  }

  return normalizeRuns(nextRuns, nextText.length);
}

/**
 * Resolves the active inline style and mixed-state flags for a caret or selection range.
 */
export function getActiveStyleAtRange(
  runs: StyleRun[] | undefined,
  start: number,
  end: number,
  pendingStyle?: InlineStyle | null,
): ActiveStyleResult {
  const s = Math.max(0, Math.min(start, end));
  const e = Math.max(0, Math.max(start, end));

  if (s === e) {
    const baseRuns = normalizeRuns(runs, s);
    const charStyle = s > 0 ? styleAt(baseRuns, s - 1) : {};
    const style =
      pendingStyle !== undefined && pendingStyle !== null
        ? mergeStylePatch(charStyle, pendingStyle)
        : charStyle;
    return { style, mixed: {} };
  }

  const normalized = normalizeRuns(runs, e);
  const segmentStyles: InlineStyle[] = [];
  let cursor = s;

  for (const run of normalized) {
    if (run.end <= s) continue;
    if (run.start >= e) break;

    if (run.start > cursor) {
      segmentStyles.push({});
    }
    segmentStyles.push(cleanStyle(run));
    cursor = Math.min(run.end, e);
  }

  if (cursor < e) {
    segmentStyles.push({});
  }

  if (segmentStyles.length === 0) {
    return { style: {}, mixed: {} };
  }

  const resolved: InlineStyle = {};
  const mixed: Partial<Record<keyof InlineStyle, boolean>> = {};

  for (const key of STYLE_KEYS) {
    const firstVal = getEffectiveStyleValue(segmentStyles[0], key);
    let isMixed = false;

    for (let i = 1; i < segmentStyles.length; i++) {
      if (getEffectiveStyleValue(segmentStyles[i], key) !== firstVal) {
        isMixed = true;
        break;
      }
    }

    if (isMixed) {
      mixed[key] = true;
    } else {
      Object.assign(resolved, { [key]: firstVal });
    }
  }

  return { style: cleanStyle(resolved), mixed };
}

/**
 * Splits `text` into contiguous styled and unstyled segments covering `[0, text.length]`.
 */
export function splitTextByRuns(
  text: string,
  runs: StyleRun[] | undefined,
): TextRunSegment[] {
  if (text.length === 0) return [];

  const normalized = normalizeRuns(runs, text.length);
  const segments: TextRunSegment[] = [];
  let cursor = 0;

  for (const run of normalized) {
    if (run.start > cursor) {
      segments.push({
        text: text.slice(cursor, run.start),
        start: cursor,
        end: run.start,
        style: {},
      });
    }
    segments.push({
      text: text.slice(run.start, run.end),
      start: run.start,
      end: run.end,
      style: cleanStyle(run),
    });
    cursor = run.end;
  }

  if (cursor < text.length) {
    segments.push({
      text: text.slice(cursor),
      start: cursor,
      end: text.length,
      style: {},
    });
  }

  return segments;
}
