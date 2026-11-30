# NoteBook Desktop (Electrobun)

Desktop application for **NoteBook** built with [Electrobun](https://electrobun.dev/) (Bun main process + native OS WebView2 on Windows).

## Structure

- `electrobun.config.ts` — App metadata, Windows `.ico` / Linux `.png` icons, and asset copy config.
- `hutch.config.ts` — Electrobun/Hutch toolchain version pin (`2.0.7`).
- `src/bun/index.ts` — Bun main process serving the bundled React web app locally and proxying `/api/*` and `/uploads/*` to `https://mynotebook.runasp.net` (overridable via `NOTEBOOK_SERVER_URL`).
- `scripts/prepare-web.mjs` — Builds `@notebook/shared` and `@notebook/web` into `web-dist/` before packaging.
- `assets/` — Application icons (`icon.ico` for Windows, `icon.png` for Linux).

## Commands

```bash
# Install dependencies (from repo root)
npm install

# Run in development mode
npm --prefix apps/desktop run dev

# Build production desktop app & installer
npm --prefix apps/desktop run build
```

On Windows, production builds output the installer `.exe` under `apps/desktop/artifacts/` and the portable `.exe` bundle under `apps/desktop/build/stable-win-x64/NoteBook/`.
