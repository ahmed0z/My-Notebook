# Mobile Plan Task 1 Report

## Changes

- Updated the mobile theme palette to use the reference-aligned light/dark canvas, surface, border, text, muted-text, and focus colors.
- Kept the `useTheme()` contract, theme toggle, and persistence logic unchanged.
- Made default note-card colors follow the theme's semantic `card` token; retained the existing dark pastel mappings.
- Added focused exact-token and WCAG contrast tests for workspace text, buttons, and dark note cards.

## Verification

### Baseline, before palette implementation

Command:

```text
npm run test --workspace @notebook/mobile -- tests/ThemeContext.test.ts
```

Exact output:

```text
> @notebook/mobile@0.1.3-beta test
> vitest run "tests/ThemeContext.test.ts"


 RUN  v1.6.1 /workspace/My-NoteBook/apps/mobile

 ✓ tests/ThemeContext.test.ts  (8 tests) 5ms

 Test Files  1 passed (1)
      Tests  8 passed (8)
   Start at  15:53:58
   Duration  327ms (transform 78ms, setup 0ms, collect 91ms, tests 5ms, environment 0ms, prepare 61ms)
```

### Final focused theme test

Command:

```text
npm run test --workspace @notebook/mobile -- tests/ThemeContext.test.ts
```

Exact output:

```text
> @notebook/mobile@0.1.3-beta test
> vitest run "tests/ThemeContext.test.ts"


 RUN  v1.6.1 /workspace/My-NoteBook/apps/mobile

 ✓ tests/ThemeContext.test.ts  (8 tests) 5ms

 Test Files  1 passed (1)
      Tests  8 passed (8)
   Start at  15:54:55
   Duration  288ms (transform 64ms, setup 0ms, collect 76ms, tests 5ms, environment 0ms, prepare 61ms)
```

### Full mobile suite

Command:

```text
npm run test --workspace @notebook/mobile
```

Passing test-file output:

```text
 ✓ tests/MobileFormatting.test.ts  (22 tests) 74ms
 ✓ tests/MobileUndoRedo.test.ts  (11 tests) 145ms
 ✓ tests/MobileToggleAndColumns.test.ts  (11 tests) 31ms
 ✓ tests/SettingsScreen.test.ts  (14 tests) 19ms
 ✓ tests/MobileImageBlock.test.ts  (13 tests) 36ms
 ✓ tests/MobileBacklinks.test.ts  (8 tests) 20ms
 ✓ tests/MobileSpaceSelector.test.ts  (8 tests) 13ms
 ✓ tests/ArchiveScreen.test.ts  (4 tests) 20ms
 ✓ tests/ThemeContext.test.ts  (8 tests) 6ms
 ✓ tests/MobileChecklist.test.ts  (3 tests) 12ms
 ✓ tests/MobileSearchBar.test.ts  (4 tests) 11ms
 ✓ tests/NotesGridScreen.test.ts  (2 tests) 8ms
 ✓ tests/MobileAvatar.test.ts  (5 tests) 9ms
 ✓ tests/MobileSideMenu.test.ts  (6 tests) 8ms
 ✓ tests/MobileBlockEditor.test.ts  (4 tests) 4ms
 ✓ tests/SettingsContext.test.ts  (6 tests) 4ms
 ✓ tests/authStorage.test.ts  (5 tests) 3ms

 Test Files  17 passed (17)
      Tests  134 passed (134)
   Start at  15:54:57
   Duration  4.27s (transform 566ms, setup 1ms, collect 980ms, tests 423ms, environment 3ms, prepare 1.02s)
```

The full suite also emitted 94 existing invalid-hook warnings. One emitted warning block:

```text
Warning: Invalid hook call. Hooks can only be called inside of the body of a function component. This could happen for one of the following reasons:
1. You might have mismatching versions of React and the renderer (such as React DOM)
2. You might be breaking the Rules of Hooks
3. You might have more than one copy of React in the same app
See https://reactjs.org/link/invalid-hook-call for tips about how to debug and fix this problem.
```

No unrelated warnings or dirty files were changed.

## Round 1 Fix

- Darkened authenticated light-theme `textSecondary` and `textMuted` to `#596d76`, which has 4.707:1 contrast against the `#e5f1f5` workspace background. Added assertions that both roles meet 4.5:1.
- Preserved the login screen's original light/dark palette locally in `LoginScreen`, selected by `isDark`; it no longer consumes the redesigned shared color tokens. Theme selection, persistence, and authenticated `useTheme().colors` roles are unchanged.
- Added rendered-screen regression tests for the original login surface, text, input, and button colors in both themes.

### Focused theme test

Command:

```text
npm run test --workspace @notebook/mobile -- tests/ThemeContext.test.ts
```

Exact output:

```text
> @notebook/mobile@0.1.3-beta test
> vitest run "tests/ThemeContext.test.ts"


 RUN  v1.6.1 /workspace/My-NoteBook/apps/mobile

 ✓ tests/ThemeContext.test.ts  (8 tests) 5ms

 Test Files  1 passed (1)
      Tests  8 passed (8)
   Start at  15:57:43
   Duration  601ms (transform 139ms, setup 0ms, collect 194ms, tests 5ms, environment 0ms, prepare 114ms)
```

### Focused login appearance test

Command:

```text
npm run test --workspace @notebook/mobile -- tests/LoginScreen.test.ts
```

Exact output:

```text
> @notebook/mobile@0.1.3-beta test
> vitest run "tests/LoginScreen.test.ts"


 RUN  v1.6.1 /workspace/My-NoteBook/apps/mobile

 ✓ tests/LoginScreen.test.ts  (2 tests) 58ms

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  15:57:43
   Duration  600ms (transform 124ms, setup 0ms, collect 135ms, tests 58ms, environment 0ms, prepare 169ms)
```

### Full mobile suite

Command:

```text
npm run test --workspace @notebook/mobile
```

Passing test-file output and summary:

```text
 ✓ tests/MobileFormatting.test.ts  (22 tests) 89ms
 ✓ tests/MobileUndoRedo.test.ts  (11 tests) 186ms
 ✓ tests/MobileToggleAndColumns.test.ts  (11 tests) 29ms
 ✓ tests/SettingsScreen.test.ts  (14 tests) 20ms
 ✓ tests/MobileImageBlock.test.ts  (13 tests) 55ms
 ✓ tests/MobileBacklinks.test.ts  (8 tests) 23ms
 ✓ tests/MobileSpaceSelector.test.ts  (8 tests) 13ms
 ✓ tests/ArchiveScreen.test.ts  (4 tests) 19ms
 ✓ tests/ThemeContext.test.ts  (8 tests) 6ms
 ✓ tests/MobileChecklist.test.ts  (3 tests) 10ms
 ✓ tests/MobileSearchBar.test.ts  (4 tests) 14ms
 ✓ tests/NotesGridScreen.test.ts  (2 tests) 14ms
 ✓ tests/MobileAvatar.test.ts  (5 tests) 9ms
 ✓ tests/LoginScreen.test.ts  (2 tests) 6ms
 ✓ tests/MobileSideMenu.test.ts  (6 tests) 9ms
 ✓ tests/MobileBlockEditor.test.ts  (4 tests) 4ms
 ✓ tests/SettingsContext.test.ts  (6 tests) 4ms
 ✓ tests/authStorage.test.ts  (5 tests) 3ms

 Test Files  18 passed (18)
      Tests  136 passed (136)
   Start at  15:57:47
   Duration  5.34s (transform 741ms, setup 2ms, collect 1.36s, tests 513ms, environment 3ms, prepare 1.28s)
```

The full suite emitted the same 94 existing invalid-hook warnings documented above; no warning cleanup was attempted.
