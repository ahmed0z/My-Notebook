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

These captures predate the color-only correction; the responsive layout did not change. The original report lacked fresh numeric `documentWidth` output. This is corrected by the controller run and post-Round-2 run recorded below.

### Round 1 concerns

- The standard web build remains blocked by the pre-existing `colorContract.test.ts` TypeScript error described above.
- The post-Round-2 capture results below supersede the earlier note that no fresh browser capture or width metrics were available.

## Round 2 fix: dark surface and text parity

### Root cause and changes

- The visual harness toggles the root `.dark` class directly. Before this fix, card and folder fills were inline colors chosen from React `ThemeContext.isDark`, while text and semantic `notebook-ink` colors followed the `.dark` CSS class. In the harness, context stayed light after the class changed, leaving pale fills behind near-white dark-theme text.
- Note cards and Recent folders now carry both light and dark fill values in CSS custom properties. Tailwind light/dark background classes select the matching value from the root `.dark` class, so surfaces stay synchronized with dark text even when the class is toggled independently of React state.
- The existing canonical note colors, `DARK_NOTE_COLORS` mapping, stored note values, `ColorPicker` values/callbacks, and note actions remain unchanged.

### Contrast regression coverage

- Extended `ReferenceRedesign.test.tsx` to assert that note and folder surfaces provide both theme values and that the dark selectors are present.
- Tests compute WCAG contrast ratios for the actual dark surface values against the respective rendered foreground mappings. Note title ratios are 10.10:1 or higher; folder title ratios are 9.90:1 or higher; folder note-count ratios are 8.78:1 or higher. Each exceeds the 4.5:1 ordinary-text target.
- The tests also retain the alias/picker assertions, proving display mapping does not rewrite `note.color` and the picker still emits canonical hex values.

### Controller screenshot evidence

The controller reran the supplied harness after commit `ec49df3`:

```text
PLAYWRIGHT_BROWSERS_PATH=/tmp/notebook-playwright-browsers node .superpowers/sdd/2026-12-06-notebook-reference-redesign-web/visual-check.cjs
```

Its console reported the following viewport/document widths for all eight combinations, followed by no browser errors:

```text
{"width":375,"theme":"light","viewport":375,"documentWidth":375}
{"width":375,"theme":"dark","viewport":375,"documentWidth":375}
{"width":768,"theme":"light","viewport":768,"documentWidth":768}
{"width":768,"theme":"dark","viewport":768,"documentWidth":768}
{"width":1024,"theme":"light","viewport":1024,"documentWidth":1024}
{"width":1024,"theme":"dark","viewport":1024,"documentWidth":1024}
{"width":1440,"theme":"light","viewport":1440,"documentWidth":1440}
{"width":1440,"theme":"dark","viewport":1440,"documentWidth":1440}
{"pageErrors":[]}
```

After the Round 2 code change, I reran the same browser scenario with a temporary workspace-local copy of the visual harness, reusing the already-extracted browser and placing its profile, screenshots, and temporary files under the task directory rather than `/tmp`:

```text
TMPDIR="$PWD/.superpowers/sdd/2026-12-06-notebook-reference-redesign-web/round2-tmp" node .superpowers/sdd/2026-12-06-notebook-reference-redesign-web/visual-check-round2.cjs
```

The post-change run again reported `documentWidth === viewport` at 375, 768, 1024, and 1440 in both light and dark themes, with `pageErrors: []`. I inspected all eight post-change captures: light folder/note fills retain the muted reference palette; dark cards use the mapped dark surfaces with readable light text; no horizontal clipping is visible. Temporary runner, profile, and screenshots were removed after inspection.

### Exact commands and results

- Red check before the CSS surface fix: `npm run test --workspace @notebook/web -- tests/ReferenceRedesign.test.tsx` — the four new surface/contrast assertions failed as expected; the three existing interaction tests passed.
- `npm run test --workspace @notebook/web -- tests/ReferenceRedesign.test.tsx` — passed, 7 tests.
- `npm run test --workspace @notebook/web -- --exclude tests/colorContract.test.ts` — passed, 36 files and 382 tests.
- `npm exec --workspace @notebook/web -- vite build` — passed; 1,544 modules transformed.
- `git diff --check` — passed.

### Round 2 concerns

- The normal `npm run build` TypeScript failure in the untouched baseline `colorContract.test.ts` remains as previously documented; the requested Vite build and excluded web suite pass.

## Follow-up fix: unmapped stored note colors in dark mode

### Change and regression test

- Root cause: an existing stored CSS color such as `#fff475` has no `DARK_NOTE_COLORS` entry, so `getNoteCardColor(color, true)` returns the original pale fill. The card's dark-theme foreground is light, producing insufficient contrast.
- For note colors whose light and dark mappings are identical, NoteCard now uses the existing dark default returned by `getNoteCardColor(undefined, true)` as its dark-only surface. Known palette mappings are unchanged, and the original stored value and ColorPicker behavior are preserved.
- Added a regression test that verifies the unmapped `#fff475` value gets the dark fallback, meets the 4.5:1 contrast threshold against the actual dark foreground, and remains unchanged in note data.
- The controller's eight screenshot fixtures use the existing `yellow`, `coral`, and `blue` aliases, all of which have explicit light/dark palette mappings; this fallback does not affect their rendered surfaces. The Round 2 post-change screenshots remain applicable to those fixtures. The new fallback branch is covered by the focused regression test.

### Exact commands and results

- Red check before the fallback: `npm run test --workspace @notebook/web -- tests/ReferenceRedesign.test.tsx` — failed as expected because `#fff475` remained the dark surface; the other 7 focused tests passed.
- `npm run test --workspace @notebook/web -- tests/ReferenceRedesign.test.tsx` — passed, 8 tests.
- `npm run test --workspace @notebook/web -- --exclude tests/colorContract.test.ts` — passed (exit code 0).
- `npm run test --workspace @notebook/web -- --exclude tests/colorContract.test.ts --reporter=dot` — passed, 36 files and 383 tests. Existing React `act(...)` warnings were printed by unrelated tests.
- `npm exec --workspace @notebook/web -- vite build` — passed; 1,544 modules transformed.
- `git diff --check` — passed.

### Final self-review and scope

- Current task changes are limited to `NoteCard.tsx`, `HomePage.tsx`, `ReferenceRedesign.test.tsx`, and this report. Note color values, picker callback values, note actions, and folder selection remain unchanged.
- The `colorContract.test.ts` baseline issue remains untouched. `SideMenu.tsx` and unrelated pre-existing modified/untracked files were not included.
- The generated backend `wwwroot` changes and other dirty/untracked files in the checkout are unrelated; they are intentionally excluded from the task commit.

### Concerns

- The standard web TypeScript build remains blocked by the known baseline `colorContract.test.ts` error documented above. The requested Vite build and excluded test suite pass.
