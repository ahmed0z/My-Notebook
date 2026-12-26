# Dark Theme, Folder Density, and Slash To-do Design

**Date:** 2026-12-07  
**Status:** Approved by user  
**Scope:** Web and mobile UI; no backend or database changes.

## Intent

Make NoteBook's dark mode feel more contemporary and cohesive, reduce the visual footprint of folders on the main screen, and make choosing the To-do slash command open a clean task input instead of carrying the command search text into the first item.

## Goals

- Refresh dark semantic colors across web and mobile with deep ink/navy surfaces, restrained teal primary accents, and soft violet secondary accents.
- Keep text, borders, controls, and focus states legible in dark mode; maintain at least 4.5:1 contrast for normal text.
- Compact main-screen folder cards on web and the equivalent folder selector on mobile without changing navigation or folder actions.
- When a user filters the slash menu and selects **To-do list**, remove the slash command text from inserted content, create one empty first task, and focus it for typing.

## Non-goals and Anti-goals

- Do not change light-mode colors, stored note color values, note/folder data, or any API/database behavior. Dark-mode display mappings may change to fit the refreshed palette.
- Do not redesign unrelated screens or change other slash commands.
- Do not reduce interactive hit areas below platform accessibility guidance.
- Do not discard text entered before the slash command; only the command trigger and its filter query should be excluded from checklist content.

## Approaches

1. **Web-only polish:** Refresh the deployed web app's dark palette, main-page folders, and slash-to-do flow. This is the smallest change but leaves mobile's dark appearance inconsistent.
2. **Cross-platform dark theme and folder density (selected):** Apply the new dark semantic palette and compact folder presentation to web and mobile, and fix the web editor's slash-to-do initialization. This preserves the cross-platform scope of the existing redesign while keeping the behavior change limited to the editor.

## Design and Behavior

- Use a dark canvas in deep blue-black, layered slate/indigo surfaces, and restrained teal/violet accents. Avoid pure black and over-saturated neon; keep semantic colors consistent between clients.
- Reduce main-page folder card height/padding and visual weight while retaining the folder name, existing actions, and accessible target size. Apply a proportionate compact treatment to the mobile folder strip.
- Treat the slash query as menu-filter text, not task content. Selecting **To-do list** creates a checklist with one empty item and places keyboard focus in that item. Preserve any unrelated text in the invoking block.
- Keep existing save, navigation, checklist editing, and other slash-command behavior unchanged.

## Validation

- Add or update focused tests for folder rendering, dark semantic tokens, and slash-command checklist initialization/focus.
- Run the targeted web and mobile tests; run the web production asset build and applicable type checks.
