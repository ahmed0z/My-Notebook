# Task 2 report: Notes workspace restyle

## Changes

- Restyled the workspace around the existing `notebook` canvas, surface, border, ink, muted, and focus tokens.
- Added a responsive Recent folders section using the existing spaces and `onSelectSpace` callback; folder cards show their note counts. Added My notes and Search results headings without adding date controls or calendar behavior.
- Replaced the masonry note layout with responsive one-to-four-column grids. Kept pinned and other note grouping and all existing note callbacks.
- Updated note cards to wrap long titles/previews, keep actions below the content, use larger controls, reveal actions on keyboard focus as well as hover, and respect reduced-motion preferences. Existing note-color theme mapping remains in use.
- Restyled quick capture and retained its current create flow.
- Added HomePage regression coverage for note creation/selection, search result and cleared-search states, and archive action behavior.

## Files changed

- `apps/web/src/pages/HomePage.tsx`
- `apps/web/src/components/NoteGrid.tsx`
- `apps/web/src/components/NoteCard.tsx`
- `apps/web/src/components/QuickCaptureBar.tsx`
- `apps/web/tests/ReferenceRedesign.test.tsx`
- `.superpowers/sdd/2026-12-06-notebook-reference-redesign-web/task-2-report.md`

## Tests and build

- Baseline: `npm run test --workspace @notebook/web -- tests/ReferenceRedesign.test.tsx` — passed, 3 tests.
- Final focused run: `npm run test --workspace @notebook/web -- tests/ReferenceRedesign.test.tsx` — passed, 3 tests.
- `npm run test --workspace @notebook/web -- --exclude tests/colorContract.test.ts` — passed, 36 files and 378 tests. Existing React `act(...)` warnings were printed by unrelated tests.
- `npm run build --workspace @notebook/web` — blocked by the known baseline TypeScript error in `apps/web/tests/colorContract.test.ts`: `getSpaceDotColor` is not exported from `SpaceSelector`. That untracked test was not edited.
- `npm run test --workspace @notebook/web -- tests/colorContract.test.ts` — confirms the known baseline issue: 2 failed and 2 passed because `getSpaceDotColor` is not a function.
- `npm exec --workspace @notebook/web -- vite build` — passed.
- TypeScript check using a temporary copy of the web `tsconfig.json` excluding only `tests/colorContract.test.ts` — passed; the temporary config was removed.
- `git diff --check` — passed.

## Self-review

- `HomePageProps`, API usage, controlled/uncontrolled note state, and existing creation, search, selection, pin, archive, color, delete, and move callbacks remain intact.
- Folder navigation uses the provided `onSelectSpace`; no folder creation, date filtering, or calendar behavior was added.
- Note cards retain the existing color selection and dark-theme color mapping. Long content is constrained to the card content area, and the footer stays separate.
- Only the five listed code/test files and this report are task changes; existing unrelated modifications and untracked files were left untouched.

## Concerns

- The standard web build remains blocked by the pre-existing `colorContract.test.ts` TypeScript error described above.

## Round 1 fix: muted card colors

### Root cause and changes

- The controller screenshots supplied through `visual-check.cjs` use legacy note color names (`yellow`, `coral`, and `blue`). Light mode previously passed these CSS named colors directly to the card, producing highly saturated fills; dark mode did not find them in `DARK_NOTE_COLORS` and returned the same names unchanged.
- Recent folder cards always used `bg-notebook-surface`, so they appeared white in light mode.
- Note cards now resolve those three display-only aliases to the existing `KEEP_COLORS` palette (`Sand`, `Coral`, and `Sage`) before applying the existing light/dark note color mapping. The original `note.color` remains unchanged and is still passed to `ColorPicker`; picker selections still emit canonical hex colors.
- Folder cards cycle through existing `Storm`, `Coral`, and `Sand` swatches and use the same theme mapping. Text uses high-contrast foregrounds for both themes. No `SideMenu.tsx` changes were made.

### Focused assertions

- Added regression cases for the legacy note color aliases in light and dark themes, checking the rendered fill while verifying picker callbacks preserve the original note value and canonical picker output.
- Added folder-card assertions for the muted palette in light mode, the dark mapping, and the existing folder-selection callback.
- Measured foreground/background contrast for the chosen fills: note-card text is 9.80:1 or higher in light and 10.10:1 or higher in dark; folder note-count text is 5.75:1 or higher in light and 8.78:1 or higher in dark.

### Exact commands and results

- Red check before the color fix: `npm run test --workspace @notebook/web -- tests/ReferenceRedesign.test.tsx` — 4 new color assertions failed as expected; the 3 existing interaction tests passed.
- `npm run test --workspace @notebook/web -- tests/ReferenceRedesign.test.tsx` — passed, 7 tests.
- `npm run test --workspace @notebook/web -- --exclude tests/colorContract.test.ts` — passed, 36 files and 382 tests.
- `npm exec --workspace @notebook/web -- vite build` — passed; 1,544 modules transformed.
- TypeScript check using a temporary copy of the web `tsconfig.json` excluding only `tests/colorContract.test.ts` — passed; the temporary config was removed.
- `git diff --check` — passed.

### Controller-rendered viewport/theme captures

The existing screenshot set was inspected in both themes. Each file's PNG dimensions match its requested viewport (`375×900`, `768×900`, `1024×900`, and `1440×900`):

| Viewport | Light | Dark | Layout observation |
| --- | --- | --- | --- |
| 375px | `375-light.png` | `375-dark.png` | Folder and note cards use a single column; no horizontal clipping is visible. |
| 768px | `768-light.png` | `768-dark.png` | Folder cards wrap into two columns; no horizontal clipping is visible. |
| 1024px | `1024-light.png` | `1024-dark.png` | Folder cards remain in two columns; note groups fit the workspace without visible horizontal clipping. |
| 1440px | `1440-light.png` | `1440-dark.png` | Three folder cards fit across the row; note cards remain within the workspace. |

These captures predate the color-only correction; the responsive layout did not change. The supplied script also reports document widths, but no numeric `documentWidth` output was persisted with the screenshots. I did not rerun it because it writes browser extraction and screenshot files under `/tmp`.

### Round 1 concerns

- The standard web build remains blocked by the pre-existing `colorContract.test.ts` TypeScript error described above.
- There is no post-fix browser capture or fresh numeric `documentWidth` result; the existing captures verify the layout, while the new focused tests verify the corrected light/dark colors and folder palette.
