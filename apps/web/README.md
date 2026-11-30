# NoteBook Web Client 🌐

**Package:** `@notebook/web`  
**Version:** `0.1.3-beta` (`V 0.1.3 Beta`)  
**Live Site:** [https://mynotebook.runasp.net/](https://mynotebook.runasp.net/)  

The web client for NoteBook, built with **React 18**, **TypeScript**, **Vite**, **Tailwind CSS**, and **Material Design 3**.

---

## Current Status (V 0.1.3 Beta)

- **Authentication & Sign Up:**
  - Modern sign-in and public registration tabbed interface with Material Design 3 pill segmented controls.
  - 2-step password reset flow via 6-digit email codes dispatched through Resend.
  - Automatic session restore and token refresh via `AuthContext`.
- **Note-Taking & Block Editing:**
  - Dynamic block types: Paragraphs, Headings (H1/H2/H3), Checklists, Images, Interactive Tables (with compact corner Options icon), Toggle Lists (nested blocks up to depth 10), and In-Card 2-Column Splits (resizable barrier clamped `20%–80%`).
  - Free-space drag-and-drop across top-level, toggle lists, and split columns with zero-shift midpoint indicators and unified `BlockActionsMenu`.
  - Per-note `Full Width` toggle, Google Keep card colors, and real-time `[[WikiLink]]` backlinks panel.
- **Profile & Customization:**
  - User profile customization in Settings: 12 modern geometric SVG shape avatars (`shape:<id>`), file upload (`/api/uploads`), image URLs, and username editing.
  - Consistent avatar and username rendering across Header, SideMenu, Archive, and Settings, plus minimalist geometric `favicon.svg`.
  - Dark, Light, and System theme toggles.
- **Testing:**
  - 270 Vitest tests across 30 test suites (`npm test`).

---

## Scripts

```bash
# Start Vite development server
npm run dev

# Run full component test suite
npm test

# Build production bundle
npm run build
```
