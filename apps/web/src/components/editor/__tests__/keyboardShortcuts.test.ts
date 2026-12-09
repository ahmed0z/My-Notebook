import { describe, expect, it } from 'vitest';
import { matchesShortcutKey } from '../utils/keyboardShortcuts';

describe('matchesShortcutKey', () => {
  it('matches physical key code regardless of non-English input language', () => {
    expect(matchesShortcutKey({ code: 'KeyC', key: 'ؤ' }, 'KeyC', 'c')).toBe(true);
    expect(matchesShortcutKey({ code: 'KeyZ', key: 'ئ' }, 'KeyZ', 'z')).toBe(true);
    expect(matchesShortcutKey({ code: 'KeyX', key: 'ء' }, 'KeyX', 'x')).toBe(true);
    expect(matchesShortcutKey({ code: 'KeyV', key: 'ر' }, 'KeyC', 'c')).toBe(false);
  });

  it('falls back to e.key when synthetic test events omit code', () => {
    expect(matchesShortcutKey({ key: 'c' }, 'KeyC', 'c')).toBe(true);
    expect(matchesShortcutKey({ key: 'C' }, 'KeyC', 'c')).toBe(true);
    expect(matchesShortcutKey({ key: 'x' }, 'KeyC', 'c')).toBe(false);
  });
});
