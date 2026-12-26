# NoteBook Mobile Reference Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle all authenticated React Native screens with the reference's color and card language while retaining mobile-first layouts and behavior.

**Architecture:** Keep the current React Native screens, components, theme context, and API/state flows. Add platform-appropriate visual tokens and adapt the desktop reference into compact, touch-friendly mobile layouts.

**Tech Stack:** React Native 0.74, Expo SDK 51, TypeScript, Vitest, existing mobile components and icon dependencies.

**Spec:** `docs/superpowers/specs/2026-12-06-notebook-reference-redesign-design.md`

## Global Constraints

- Scope is authenticated mobile UI; do not redesign login, setup, or other unauthenticated flows.
- Do not change API contracts, persistence, note data, authentication, business logic, or navigation architecture.
- Do not introduce a new cross-platform UI framework or add dependencies solely for styling.
- Keep current handlers, state/data flows, accessibility labels/roles, and keyboard/touch interactions working.
- Preserve dark mode with readable semantic color mappings; do not make light-only colors the sole source of meaning.
- Apply responsive layouts and visible focus states. Respect reduced-motion preferences for any transitions.
- Match the visual direction of `/workspace/My-NoteBook/Screenshot 2026-12-06 155506.png` without copying its desktop layout onto a phone; leave existing untracked design drafts untouched.

## Review Focus

- **Small screens and landscape:** headers, search, and actions remain reachable and do not collide. Verify in Task 2 with simulator/device inspection.
- **Long note titles/previews:** cards remain readable and actions remain tappable. Verify in Task 2 with long-content fixtures or device inspection.
- **Search, empty, loading, and refresh states:** messaging remains visible and refresh/search continue to use existing client calls. Exercise in Task 2's screen tests.
- **Dark mode:** cards, surfaces, text, borders, and controls retain contrast. Verify both theme mappings in Tasks 1-3.
- **Touch and assistive controls:** interactive targets remain touch-friendly and retain accessibility labels/roles. Exercise existing tests and inspect during Tasks 2-3.

---

### Task 1: Add mobile visual tokens and theme mappings

**Files:**
- Modify: `apps/mobile/src/context/ThemeContext.tsx`
- Test: `apps/mobile/tests/ThemeContext.test.ts`

**Interfaces:**
- Consumes: existing `useTheme()` contract and persisted theme preference.
- Produces: semantic light/dark surface, text, border, and note-card colors for the reference-inspired UI; keep current theme-toggle behavior and context contract.

- [ ] **Step 1: Add focused theme tests** for the light workspace/card roles and readable dark surface/text roles using the existing theme context test setup.
- [ ] **Step 2: Run `npm run test --workspace @notebook/mobile -- tests/ThemeContext.test.ts`** and confirm the baseline theme assertions pass before changing colors.
- [ ] **Step 3: Implement the mobile semantic palette** in `ThemeContext.tsx`, keeping current public context values and persistence semantics compatible.
- [ ] **Step 4: Run `npm run test --workspace @notebook/mobile -- tests/ThemeContext.test.ts` and `npm run test --workspace @notebook/mobile`; both must pass.**

### Task 2: Restyle the mobile notes workspace

**Files:**
- Modify: `apps/mobile/src/screens/NotesGridScreen.tsx`
- Modify: `apps/mobile/src/components/MobileNoteCard.tsx`
- Modify: `apps/mobile/src/components/MobileSearchBar.tsx`
- Modify: `apps/mobile/src/components/MobileSideMenu.tsx`
- Test: `apps/mobile/tests/NotesGridScreen.test.ts`

**Interfaces:**
- Consumes: existing screen props, `MobileApiClient`, `useTheme()`, and the visual roles from Task 1.
- Produces: compact header/search, scrollable folders/spaces and pastel note cards, preserving create, search, select, refresh, move, menu, theme, and logout flows.

- [ ] **Step 1: Extend `NotesGridScreen.test.ts`** to assert the existing create/select, search/empty, and space-selection flows remain available through the redesigned screen.
- [ ] **Step 2: Run `npm run test --workspace @notebook/mobile -- tests/NotesGridScreen.test.ts`** and confirm the baseline interaction assertions pass before changing styles.
- [ ] **Step 3: Restyle the listed screen/components** with mobile-first spacing, touch-friendly controls, card colors matching the reference, accessible names/roles, and no desktop-only fixed rail.
- [ ] **Step 4: Run `npm run test --workspace @notebook/mobile -- tests/NotesGridScreen.test.ts` and `npm run test --workspace @notebook/mobile`; both must pass.**
- [ ] **Step 5: Inspect portrait and landscape layouts** on a small phone and a larger device in light and dark themes. Confirm cards scroll, controls remain reachable, and long text does not hide actions.

### Task 3: Restyle authenticated archive, settings, and note detail/editor

**Files:**
- Modify: `apps/mobile/src/screens/ArchiveScreen.tsx`
- Modify: `apps/mobile/src/screens/SettingsScreen.tsx`
- Modify: `apps/mobile/src/screens/NoteDetailScreen.tsx`
- Test: `apps/mobile/tests/AuthenticatedSecondaryScreens.test.ts`

**Interfaces:**
- Consumes: the theme roles from Task 1 and existing screen props, storage, and API handlers.
- Produces: cohesive archive, settings, and editor/detail surfaces without changing navigation, persistence, or note-editing gestures.

- [ ] **Step 1: Add focused tests** in `AuthenticatedSecondaryScreens.test.ts` for archive back/note selection, settings profile update callback, and note-detail back/linked-note callbacks, using the existing screen props and API mocks.
- [ ] **Step 2: Run `npm run test --workspace @notebook/mobile -- tests/AuthenticatedSecondaryScreens.test.ts`** and confirm the baseline callback assertions pass before changing styles.
- [ ] **Step 3: Apply the reference-inspired surface, typography, spacing, and card language** while preserving current screen callbacks, touch targets, editor gestures, and keyboard alternatives.
- [ ] **Step 4: Run `npm run test --workspace @notebook/mobile -- tests/AuthenticatedSecondaryScreens.test.ts` and `npm run test --workspace @notebook/mobile`; all must pass.**
- [ ] **Step 5: Inspect archive, settings, and note detail/editor** in portrait and landscape, light and dark themes; confirm no controls are clipped or hidden by scroll/fixed elements.

