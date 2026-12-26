# NoteBook Web Reference Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle all authenticated web screens to match the supplied NoteBook reference while preserving current behavior.

**Architecture:** Keep the existing React pages and components, applying a shared web visual system through Tailwind/CSS and screen-level component styles. Retain the current state, API, and navigation flows.

**Tech Stack:** React 18, TypeScript, Tailwind CSS 3, Vite, Vitest, Testing Library, lucide-react.

**Spec:** `docs/superpowers/specs/2026-12-06-notebook-reference-redesign-design.md`

## Global Constraints

- Scope is authenticated web UI; do not redesign login, setup, or other unauthenticated flows.
- Do not change API contracts, persistence, note data, authentication, business logic, or navigation architecture.
- Do not introduce a new cross-platform UI framework or add dependencies solely for styling.
- Keep current handlers, state/data flows, accessibility labels/roles, and keyboard/touch interactions working.
- Preserve dark mode with readable semantic color mappings; do not make light-only colors the sole source of meaning.
- Apply responsive layouts and visible focus states. Respect reduced-motion preferences for any transitions.
- Match `/workspace/My-NoteBook/Screenshot 2026-12-06 155506.png` on desktop; leave the existing untracked design drafts untouched.
- The pre-existing untracked `apps/web/tests/colorContract.test.ts` fails before this work because `getSpaceDotColor` is absent; leave it untouched and run the web suite with `--exclude tests/colorContract.test.ts`, recording the known baseline failure.

## Review Focus

- **Narrow viewports (375px and 768px):** navigation, search, folder cards, and notes remain reachable without horizontal overflow. Verify during Task 2 with responsive browser inspection.
- **Long note titles/previews:** text wraps or truncates without covering card actions. Verify during Task 2 with long-content fixtures or browser inspection.
- **Search and empty states:** clearing search restores the normal note list, and no-result messages remain legible. Exercise in Task 2's HomePage regression test.
- **Dark mode:** workspace, cards, text, borders, and focus states remain distinguishable. Verify both themes during Tasks 1-3.
- **Keyboard/screen-reader controls:** navigation, search, and note actions retain accessible names and visible focus. Exercise in Tasks 1-3 and inspect during responsive review.
- **Unmodeled date controls:** do not add date filtering or calendar behavior unless the existing app already supports it; preserve current list semantics.

---

### Task 1: Establish the web visual system and authenticated shell

**Files:**
- Modify: `apps/web/tailwind.config.js`
- Modify: `apps/web/src/index.css`
- Modify: `apps/web/src/App.tsx`
- Modify: `apps/web/src/components/Header.tsx`
- Modify: `apps/web/src/components/SideMenu.tsx`
- Test: `apps/web/tests/AuthenticatedShell.test.tsx`

**Interfaces:**
- Consumes: current theme context, route/page callbacks, search and sidebar props.
- Produces: semantic web color/surface tokens and an authenticated shell with white navigation/header and a pale-blue workspace surface; no API changes.

- [ ] **Step 1: Add focused shell regression coverage** in `AuthenticatedShell.test.tsx` for navigation callbacks, search access, and theme controls using existing components and their current public props.
- [ ] **Step 2: Run `npm run test --workspace @notebook/web -- tests/AuthenticatedShell.test.tsx`** and confirm the baseline interaction assertions pass before changing styles.
- [ ] **Step 3: Implement semantic tokens and shell styling** in the listed files. Use the screenshot's white/pale-blue surfaces, visible focus states, and a corresponding high-contrast dark mapping; keep existing callbacks and storage behavior unchanged.
- [ ] **Step 4: Run `npm run test --workspace @notebook/web -- tests/AuthenticatedShell.test.tsx`, `npm run test --workspace @notebook/web -- --exclude tests/colorContract.test.ts`, and `npm run build --workspace @notebook/web`; all selected checks must pass. Report the separately known baseline failure in `colorContract.test.ts`.**

### Task 2: Restyle the notes workspace and preserve note actions

**Files:**
- Modify: `apps/web/src/pages/HomePage.tsx`
- Modify: `apps/web/src/components/NoteGrid.tsx`
- Modify: `apps/web/src/components/NoteCard.tsx`
- Modify: `apps/web/src/components/QuickCaptureBar.tsx`
- Test: `apps/web/tests/ReferenceRedesign.test.tsx`

**Interfaces:**
- Consumes: existing `HomePageProps`, `NoteDto`, `SpaceDto`, and the shell tokens from Task 1.
- Produces: desktop folder/note sections and a responsive pastel card grid while preserving search, create, select, pin, archive, color, delete, and move-to-space behavior.

- [ ] **Step 1: Write dashboard regression tests** in `ReferenceRedesign.test.tsx` for note creation/selection, search result and cleared-search states, and at least one existing card action (archive or pin).
- [ ] **Step 2: Run `npm run test --workspace @notebook/web -- tests/ReferenceRedesign.test.tsx`** and confirm the baseline interaction assertions pass before changing styles.
- [ ] **Step 3: Restyle the listed dashboard components** to match the reference hierarchy and pastel palette. Keep the existing API calls, controlled/uncontrolled note state, and callbacks intact; ensure long titles/previews do not cover card actions.
- [ ] **Step 4: Run `npm run test --workspace @notebook/web -- tests/ReferenceRedesign.test.tsx`, `npm run test --workspace @notebook/web -- --exclude tests/colorContract.test.ts`, and `npm run build --workspace @notebook/web`; all selected checks must pass. Report the separately known baseline failure in `colorContract.test.ts`.**
- [ ] **Step 5: Inspect the dashboard at 375px, 768px, 1024px, and 1440px in light and dark themes.** Confirm the note list stays usable, controls do not overlap, and keyboard focus is visible.

### Task 3: Carry the visual system through archive, settings, and editor

**Files:**
- Modify: `apps/web/src/pages/ArchivePage.tsx`
- Modify: `apps/web/src/pages/SettingsPage.tsx`
- Modify: `apps/web/src/components/editor/BlockEditorModal.tsx`
- Test: `apps/web/tests/ArchivePage.test.tsx`
- Test: `apps/web/tests/SettingsPage.test.tsx`

**Interfaces:**
- Consumes: the web tokens and shell established in Task 1 and existing archive/settings/editor props and handlers.
- Produces: cohesive authenticated secondary screens with unchanged archive, settings, and editor behavior.

- [ ] **Step 1: Add or update focused assertions** in the existing archive/settings tests to cover their primary controls and accessible names without asserting decorative CSS class strings.
- [ ] **Step 2: Run `npm run test --workspace @notebook/web -- tests/ArchivePage.test.tsx tests/SettingsPage.test.tsx`** and confirm existing flows remain represented.
- [ ] **Step 3: Apply the shared surface, typography, spacing, and card language** to the listed screens while preserving editor interaction boundaries, callbacks, and theme switching.
- [ ] **Step 4: Run `npm run test --workspace @notebook/web -- tests/ArchivePage.test.tsx tests/SettingsPage.test.tsx`, `npm run test --workspace @notebook/web -- --exclude tests/colorContract.test.ts`, and `npm run build --workspace @notebook/web`; all selected checks must pass. Report the separately known baseline failure in `colorContract.test.ts`.**

