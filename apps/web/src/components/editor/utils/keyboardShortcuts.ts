/**
 * Matches a keyboard shortcut by physical key code (`e.code`, layout-independent
 * so shortcuts like Ctrl+C / Ctrl+Z work in Arabic and other non-Latin layouts),
 * falling back to `e.key` when synthetic events omit `code`.
 */
export function matchesShortcutKey(
  e: { code?: string; key?: string },
  code: string,
  fallbackKey: string,
): boolean {
  if (e.code) {
    return e.code === code;
  }
  return (e.key || '').toLowerCase() === fallbackKey;
}
