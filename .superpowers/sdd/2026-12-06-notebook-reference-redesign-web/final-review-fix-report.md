# Final whole-web review fix

## Change

Extracted the note card display-color resolution into `apps/web/src/utils/noteColor.ts` and use it in both `NoteCard` and `BlockEditorModal`. The shared resolver maps legacy `yellow`, `coral`, and `blue` values to the muted Sand, Coral, and Sage palette, and uses the existing dark default when a stored color has no dark palette mapping. Stored note values, ColorPicker values and callbacks, editor state, and note actions are unchanged.

Added editor/card parity regression coverage for legacy `yellow` and unmapped `#fff475` values in light and dark themes. It checks both card theme surfaces and the editor's visible background.

## Verification

- Red check with the original editor color logic restored: `npm run test --workspace @notebook/web -- tests/BlockEditorModal.test.tsx -t 'matches the note card display surface' --reporter=dot` — 3 failed and 1 passed. Both `yellow` cases and the unmapped `#fff475` dark case failed on the card/editor mismatch; the unmapped light case passed. The assertion compares browser-normalized values because jsdom normalizes hex colors to RGB.
- Focused color parity check after the fix: `npm run test --workspace @notebook/web -- tests/BlockEditorModal.test.tsx -t 'matches the note card display surface' --reporter=dot` — passed, 4 tests.
- Card/editor interaction suites: `npm run test --workspace @notebook/web -- tests/BlockEditorModal.test.tsx tests/NoteCard.test.tsx --reporter=dot` — passed, 2 files and 67 tests. Existing React `act(...)` and duplicate-key warnings appeared.
- Full requested web suite: `npm run test --workspace @notebook/web -- --exclude tests/colorContract.test.ts` — passed, 36 files and 387 tests. Existing React `act(...)` warnings appeared.
- Requested production bundle: `npm exec --workspace @notebook/web -- vite build` — passed; 1,545 modules transformed.
- `git diff --check` — passed.

The prior Task 2 report documents the known baseline standard TypeScript build failure: `npm run build --workspace @notebook/web` fails because the untouched `apps/web/tests/colorContract.test.ts` expects a `getSpaceDotColor` export that `SpaceSelector` does not provide. That file was not edited, and the standard build was not rerun for this fix.

## Scope and concerns

Only the shared resolver, `NoteCard`, `BlockEditorModal`, this focused editor test, and this report are task files. `apps/web/tests/colorContract.test.ts`, SideMenu, and all other pre-existing dirty or untracked files were left untouched and excluded from the commit. The warning-only test output noted above is the only verification concern.
