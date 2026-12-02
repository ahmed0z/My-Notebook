# Editor Fixes & Layout Polish Design

**Date:** 2026-12-01
**Scope:** Web/desktop note editor ([BlockEditorModal.tsx](file:///workspace/My-NoteBook/apps/web/src/components/editor/BlockEditorModal.tsx) and related block/toolbar components). This covers items 2–6 from the request as a small change; item 1 (collapsible formatting bar and table/text/to-do styling) will be designed separately.

## Intent & Why
Fix two workflow-breaking bugs (block drag-reordering and pasting tables inside toggle lists) and polish vertical density, hover affordances, and bottom-bar layout stability so the note workspace feels cohesive and compact.

## Goals
- Dragging any block above or below any other block (including toggles and columns) reliably shows the drop indicator and reorders the block.
- Pasting tabular clipboard data when the cursor is inside a toggle list inserts or replaces inside that toggle rather than deleting the toggle and appending at top level.
- Reduce excess empty space beneath tables and tighten vertical spacing between blocks across main note view, toggles, and split columns.
- Give the normal note canvas the same hover-to-add-block shape and animation under the last block that split view and toggle lists have.
- Integrate the bottom block toolbar into the backlinks bar row to save vertical space, and eliminate horizontal shifting when save status switches between `Saving...` and `Saved`.

## Non-Goals & Anti-Goals
- **Non-Goals:** Text/table formatting bar, color/size styling, mobile editor changes, or replacing HTML5 drag-and-drop with pointer events / a third-party DnD library.
- **Anti-Goals:** Breaking drag-into-toggle, drag-into-column, or drag-to-split-columns right-edge drops while fixing above/below block reordering.

## Constraints
- Preserve existing block schemas and backend API contracts (`reorderBlocks`, `patchBlock`, `addBlock`, `deleteBlock`).
- Keep existing unit and integration tests for `BlockEditorModal`, `ToggleBlock`, `ColumnsBlock`, `TableBlock`, and `BacklinksPanel` aligned with updated behavior.

## Approaches Considered
1. **Option 1 — Targeted in-place fixes (Selected):** Keep HTML5 drag-and-drop and fix root causes directly (non-`<button>` drag handle without border-width shifts, active drag payload fallback on drop instead of relying solely on React state cleared in capture phase, and edge-vs-center drop handling on toggles/columns). Handle nested table paste directly in `NestedBlockList` / `ToggleBlock`, tighten spacing tokens, add the hover strip above `block-canvas-area`, and slot `EditorToolbar` with a fixed-width save status into `BacklinksPanel`'s header row.
2. **Option 2 — Pointer-event DnD rewrite & centralized tree controller:** Replace native HTML5 DnD across all block containers and route every drag/paste through a tree-path controller. Rejected as disproportionate churn for a small fix pass.

## Decisions
- **Block Drag Reordering:** Use a non-`<button>` draggable grip (or equivalent focusable `role="button"` handle) without adding layout-shifting `border-2` on drag start, avoid clearing drag payload before React's `onDrop` reads it (using `getActiveDrag()` / `dataTransfer` fallback for `sourceIndex`), and allow top/bottom edges of `ToggleBlock` and `ColumnsBlock` to pass through to top-level reordering while preserving center drop-inside behavior.
- **Table Paste in Toggles:** Intercept `onPaste` inside `NestedBlockList` and `ToggleBlock` when tabular data is detected (`parseClipboardTableData`): replace an empty focused child text block in place with a nested `table` block, or insert a new nested `table` child if the cursor is in a non-empty child or the toggle title, calling `e.stopPropagation()` so `BlockEditorModal`'s `handleCanvasPaste` does not delete the outer toggle. Outside nested containers, keep top-level table paste behavior.
- **Tighter Spacing:** Reduce bottom padding inside `TableBlock` (trimming `pb-6` and `my-2`) and tighten vertical gaps in `BlockEditorModal` (`space-y-3` / wrapper padding) and `NestedBlockList` (`space-y-2`).
- **Unified Add-Block Hover:** Render the same subtle rounded hover strip (`min-h-[28px]`, smooth hover background transition) directly below the last top-level block in `BlockEditorModal`, while keeping the remaining canvas below clickable to append a text block.
- **Backlinks-Row Toolbar & Shake Fix:** Render `EditorToolbar` inline on the right side of `BacklinksPanel`'s header row (wrapping cleanly on narrow viewports), and give the save-status container in `EditorToolbar` a fixed width so switching between `Saving...`, `Saved`, and `Ready` never shifts toolbar width.

## Left to the Builder
- Tune exact Tailwind spacing classes, hover strip visual polish, and responsive wrap breakpoints in `BlockEditorModal`, `TableBlock`, `NestedBlockList`, `BacklinksPanel`, and `EditorToolbar`.
- Verify all drag-and-drop paths (top-level up/down, across toggles/columns, into toggles/columns, and right-edge column split) with automated tests and browser/DOM checks.
