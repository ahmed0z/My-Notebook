# NoteBook Reference-Inspired Redesign

**Date:** 2026-12-06
**Status:** Draft (pending builder check and user approval)
**Scope:** Authenticated web and mobile UI
**Definitive reference:** `/workspace/My-NoteBook/Screenshot 2026-12-06 155506.png`

## Intent

Restyle the authenticated NoteBook experience to match the supplied desktop reference: a crisp white navigation/header, pale-blue workspace, colorful pastel folder and note cards, and clear, compact typography. Carry that visual direction through the authenticated screens on both web and mobile, adapting layouts to each platform rather than shrinking the desktop composition. Preserve current behavior.

The user selected web and mobile, all authenticated screens, and confirmed that the screenshot direction supersedes the existing untracked stone-palette proposal. Leave the existing untracked design drafts untouched.

## Goals

- Apply a cohesive screenshot-inspired visual system to the web and React Native authenticated experiences: notes workspace, archive, settings, and note editor/detail surfaces.
- Match the reference most closely on the desktop notes workspace: white header/sidebar, pale-blue content area, sectioned folders and notes, and pastel cards.
- Adapt the dashboard for mobile with compact navigation and a touch-friendly, scrollable card layout.
- Preserve existing light/dark theme controls, responsive behavior, accessibility semantics, and platform-specific interaction patterns.
- Retain every existing note, folder/space, archive, editor, account, and settings workflow.

## Non-goals

- Do not redesign login, setup, or other unauthenticated flows as part of this visual pass.
- Do not change API contracts, persistence, note data, authentication, business logic, or navigation architecture.
- Do not introduce a new cross-platform UI framework or add dependencies solely for styling.
- Do not edit or remove the existing untracked design proposal or plan.

## Constraints

- Build on the existing React web and React Native implementations and their component structures.
- Keep current handlers, state/data flows, accessibility labels/roles, and keyboard/touch interactions working.
- Use platform-specific tokens and components where needed; visual consistency does not require sharing runtime components.
- Preserve dark mode with readable semantic color mappings; do not make light-only colors the sole source of meaning.
- Apply responsive layouts and visible focus states. Respect reduced-motion preferences for any transitions.

## Approaches considered

1. **Restyle existing screens in place (selected).** Introduce aligned visual tokens and update the existing web and mobile components without changing their behavior. This is the lowest-risk approach and preserves platform-specific interactions.
2. **Replace the screens with a new shared cross-platform UI layer.** This could unify component implementation, but requires a broad migration and risks regressions without being necessary to match the reference.
3. **Copy the desktop composition literally onto mobile.** This would look closer at first glance but would create cramped navigation and cards on small screens, so it conflicts with usability.

## Visual direction

- **Desktop workspace:** fixed-feeling white side navigation and top header; pale-blue content canvas; clear “folders” and “notes” sections; pastel blue, coral, yellow/lime, and aqua note/folder surfaces; dark readable text; clean borders and restrained elevation.
- **Mobile workspace:** compact header/menu and search, followed by space/folder and note cards in a scrollable layout. Reuse the same palette and visual hierarchy while avoiding desktop-only fixed rails or overly dense grids.
- **Secondary authenticated screens:** apply the same typography, surfaces, spacing, card, button, and navigation language to archive, settings, and editor/detail screens while keeping their existing information hierarchy and controls.
- **Icons and motion:** reuse the icon libraries already present on each platform; use consistent sizing and accessible names for icon-only controls. Keep transitions restrained and honor reduced-motion preferences.
- **Themes:** maintain a light palette close to the reference and a deliberately mapped dark palette with sufficient text, border, and control contrast.

## Existing behavior to preserve

- Web: sidebar/page navigation, space filtering and management, search, quick note creation, note selection/editing, pinning, archiving/unarchiving, color changes, deletion, and move-to-space behavior.
- Mobile: menu and screen navigation, space selection, search, pull-to-refresh, note creation/selection/moving, archive/settings access, theme switching, and sign-out.
- Authenticated settings, archive, and editor/detail features must retain their current controls and persistence behavior.

## Builder decisions

- Choose exact token values and responsive breakpoints after reviewing current styles and the reference image.
- Reuse existing icon and styling dependencies; do not introduce new packages unless an existing requirement cannot be met otherwise.
- Add or update focused UI tests only where needed to protect redesigned interactions or behavior.
