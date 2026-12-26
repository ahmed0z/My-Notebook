# Dark Theme, Folder Density, and Slash To-do Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refresh dark mode and compact main-screen folders across web and mobile, while making slash-command To-do selection open an empty focused task.

**Architecture:** Keep the existing semantic theme systems and update their dark values only. Reduce folder presentation in the existing home-screen components without changing navigation or data. In the web editor, keep slash filtering separate from checklist content and explicitly focus the new checklist's first item.

**Tech Stack:** React, Tailwind CSS, React Native, TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-07-dark-theme-folder-slash-todo-design.md`

## Global Constraints

- UI-only scope; no backend or database changes.
- Preserve light-mode colors and stored note color values; dark-mode display mappings may change. Preserve folder data/actions and other slash-command behavior.
- Normal text in dark mode must maintain at least 4.5:1 contrast.
- Preserve mobile interactive target sizes and keyboard focus behavior.
- Slash-command filter text must not become checklist content; preserve unrelated text.

## Review Focus

- **Theme switching:** changing dark tokens must not alter light mode or persisted note colors; cover in Task 1 tests.
- **Dark-mode readability:** primary and muted text must remain readable on canvas, card, and raised surfaces; cover in Task 1 contrast assertions.
- **Long folder labels:** compact cards must still display long and Unicode names without obscuring folder selection; cover in Task 2.
- **Folder selection:** resized web cards and mobile chips must preserve active-space state and tap targets; cover in Task 2.
- **Slash-query edge cases:** `/todo` and `/task` must produce an empty first item, while unrelated text remains intact; cover in Task 3.

## Plan Rulings

- Dark-mode note-color display mappings may be refreshed while canonical stored note colors remain unchanged; otherwise colored folder/note surfaces would keep the old dark palette.
- Reuse `ReferenceRedesign.test.tsx` for web folder assertions; it already covers HomePage folder color, rendering, and selection, so a separate HomePage test file would duplicate setup.

---

### Task 1: Refresh Web and Mobile Dark Theme Tokens

**Files:**
- Modify: `apps/web/src/index.css`
- Modify: `apps/web/src/context/ThemeContext.tsx`
- Modify: `apps/mobile/src/context/ThemeContext.tsx`
- Test: `apps/mobile/tests/ThemeContext.test.ts`
- Test: `apps/web/tests/ReferenceRedesign.test.tsx`
- Test: `apps/web/tests/ThemeContext.test.tsx`
- Test: `apps/web/tests/BlockEditorModal.test.tsx`

**Interfaces:**
- Consumes: Existing web `notebook-*` CSS tokens and mobile `darkThemeColors`.
- Produces: Updated dark-mode canvas, surface, foreground, muted, border, accent, focus, and display-only note-color mappings; light-mode tokens and canonical stored note colors remain unchanged.

- [ ] **Step 1: Add failing dark-theme assertions**

  Update expected dark token and display-mapping values in both `ThemeContext.test.ts` and `ThemeContext.test.tsx`. Assert dark text contrast against background, surface, card, and mapped note-color surfaces is at least 4.5:1, and assert light-theme values and canonical stored note colors remain unchanged.

- [ ] **Step 2: Run the focused tests**

  Run: `cd apps/mobile && npm test -- tests/ThemeContext.test.ts`

  Run: `cd apps/web && npm test -- tests/ThemeContext.test.tsx tests/ReferenceRedesign.test.tsx tests/BlockEditorModal.test.tsx`

  Expected: the new dark-palette assertions fail before token updates.

- [ ] **Step 3: Update only dark semantic values**

  Use the approved deep-ink/navy canvas, layered slate/indigo surfaces, teal primary accent, and soft violet secondary accent. Update dark display mappings in both `ThemeContext.ts` files; the existing web note-color helper already consumes that mapping. Retain the 12 canonical palette keys and keep all light-mode values and stored note color values unchanged. Keep normal foreground and muted text contrast at or above 4.5:1.

- [ ] **Step 4: Verify theme and web rendering**

  Run: `cd apps/mobile && npm test -- tests/ThemeContext.test.ts`

  Run: `cd apps/web && npm test -- tests/ThemeContext.test.tsx tests/ReferenceRedesign.test.tsx tests/BlockEditorModal.test.tsx`

  Run: `cd apps/web && ../../node_modules/.bin/vite build`

  Expected: both targeted test runs and the web asset build pass.

### Task 2: Compact Main-Screen Folder Presentation

**Files:**
- Modify: `apps/web/src/pages/HomePage.tsx`
- Modify: `apps/mobile/src/screens/NotesGridScreen.tsx`
- Test: `apps/web/tests/ReferenceRedesign.test.tsx`
- Test: `apps/mobile/tests/NotesGridScreen.test.ts`

**Interfaces:**
- Consumes: Updated semantic theme tokens from Task 1 and existing `SpaceDto` selection callbacks.
- Produces: More compact web folder cards and a proportionately compact mobile folder strip; folder names, active state, and selection callbacks remain unchanged.

- [ ] **Step 1: Add focused folder presentation tests**

  Extend the existing HomePage folder test in `ReferenceRedesign.test.tsx` to assert compact folder-card styling, selection behavior, and a long Unicode folder name. In `NotesGridScreen.test.ts`, verify the compact folder control retains a minimum 48dp height and the active folder remains selected.

- [ ] **Step 2: Run the focused tests**

  Run: `cd apps/web && npm test -- tests/ReferenceRedesign.test.tsx`

  Run: `cd apps/mobile && npm test -- tests/NotesGridScreen.test.ts`

  Expected: the new compact-size assertions fail before the layout changes; existing folder selection tests continue to pass.

- [ ] **Step 3: Reduce folder visual footprint**

  In `HomePage.tsx`, reduce folder-card height and vertical padding without changing the responsive grid or folder actions. In `NotesGridScreen.tsx`, reduce chip padding and visual weight while keeping each touch target at least 48dp and preserving selected-state styling.

- [ ] **Step 4: Verify folder behavior**

  Run: `cd apps/web && npm test -- tests/ReferenceRedesign.test.tsx`

  Run: `cd apps/mobile && npm test -- tests/NotesGridScreen.test.ts`

  Expected: both test runs pass, including long-label rendering and selection.

### Task 3: Start Slash-Inserted To-do Lists with a Blank Focused Item

**Files:**
- Modify: `apps/web/src/components/editor/blocks/TextBlock.tsx`
- Modify: `apps/web/src/components/editor/BlockEditorModal.tsx`
- Modify: `apps/web/src/components/editor/blocks/ChecklistBlock.tsx`
- Test: `apps/web/tests/BlockEditorModal.test.tsx`
- Test: `apps/web/tests/ChecklistBlock.test.tsx`

**Interfaces:**
- Consumes: Existing `SlashCommandOption` selection callback and checklist item model.
- Produces: `ChecklistBlock` accepts optional `autoFocusFirstItem?: boolean` (default `false`); the editor uses it only on a checklist created from the slash menu. Slash filter text is excluded from task text.

- [ ] **Step 1: Add failing slash-selection and focus tests**

  In `BlockEditorModal.test.tsx`, exercise both `/todo` and `/task`, select **To-do list**, and assert each resulting checklist contains one empty unchecked item rather than the slash query. Assert prior unrelated text remains intact. In `ChecklistBlock.test.tsx`, assert `autoFocusFirstItem` focuses the first item input and the default does not steal focus.

- [ ] **Step 2: Run the focused tests**

  Run: `cd apps/web && npm test -- tests/BlockEditorModal.test.tsx tests/ChecklistBlock.test.tsx`

  Expected: the new assertions fail before the slash-query and focus changes.

- [ ] **Step 3: Separate menu query from checklist content**

  Update the existing slash-selection path to consume the command trigger and filter query without copying them into checklist content. Create one empty unchecked item, preserve unrelated text, and mark only the newly created checklist for initial focus.

- [ ] **Step 4: Implement one-shot first-item focus**

  In `ChecklistBlock.tsx`, focus the first task input when `autoFocusFirstItem` is true. Do not change focus behavior for existing checklists.

- [ ] **Step 5: Verify slash and checklist behavior**

  Run: `cd apps/web && npm test -- tests/BlockEditorModal.test.tsx tests/ChecklistBlock.test.tsx`

  Expected: all tests pass, including `/todo` and `/task` selection, unrelated-text preservation, blank initial task, and focus.

## Final Verification

- Run the focused tests from all three tasks.
- Run the web Vite production build.
- Run `git diff --check`.
- Confirm the unrelated pre-existing untracked `apps/web/tests/colorContract.test.ts` and other dirty files remain untouched.
