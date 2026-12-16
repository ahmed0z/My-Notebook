import { dlopen, FFIType, ptr, type Pointer } from "bun:ffi";
import { accessSync, constants, existsSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { BrowserWindow, Screen } from "electrobun/main";
import { setApplicationMenu } from "electrobun/main/app-menu";
import { RESOURCES_FOLDER, VIEWS_FOLDER } from "electrobun/main/paths";
import {
  loadPillConfig,
  sanitizePillConfig,
  savePillConfig,
  type DesktopPillConfig,
} from "./pillConfig";
import {
  computeEdgeTriggerRect,
  computeExpandedIslandRect,
  computeFixedPillWindowFrame,
  isPointInRect,
  scaleMargin,
  type Rect,
} from "./pillGeometry";

const DEFAULT_UPSTREAM = "https://mynotebook.runasp.net";
const UPSTREAM_URL = (process.env["NOTEBOOK_SERVER_URL"] || DEFAULT_UPSTREAM).replace(/\/+$/, "");
const PREFERRED_PORTS = [47821, 47822, 47823, 47824, 47825, 0];

function resolveWebRoot(): string {
  const candidates = [
    path.resolve(import.meta.dir, "..", "views", "web"),
    path.join(VIEWS_FOLDER, "web"),
    path.resolve(import.meta.dir, "..", "..", "web-dist"),
  ];
  for (const dir of candidates) {
    if (existsSync(path.join(dir, "index.html"))) {
      return dir;
    }
  }
  throw new Error(`Could not locate bundled web assets in: ${candidates.join(", ")}`);
}

function resolveWindowsIconPath(): string | null {
  const candidates = [
    path.resolve(import.meta.dir, "..", "views", "web", "app.ico"),
    path.join(RESOURCES_FOLDER, "app.ico"),
    path.join(VIEWS_FOLDER, "web", "app.ico"),
    path.resolve(import.meta.dir, "..", "..", "assets", "icon.ico"),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function setWindowsTitleBarIcon(hwnd: Pointer | null): void {
  if (process.platform !== "win32" || !hwnd) {
    return;
  }
  const icoPath = resolveWindowsIconPath();
  if (!icoPath) {
    return;
  }

  try {
    const user32 = dlopen("user32.dll", {
      LoadImageW: {
        args: [FFIType.ptr, FFIType.ptr, FFIType.u32, FFIType.i32, FFIType.i32, FFIType.u32],
        returns: FFIType.ptr,
      },
      SendMessageW: {
        args: [FFIType.ptr, FFIType.u32, FFIType.u64, FFIType.ptr],
        returns: FFIType.u64,
      },
      SetClassLongPtrW: {
        args: [FFIType.ptr, FFIType.i32, FFIType.ptr],
        returns: FFIType.ptr,
      },
    });

    const IMAGE_ICON = 1;
    const LR_LOADFROMFILE = 0x0010;
    const WM_SETICON = 0x0080;
    const ICON_SMALL = 0n;
    const ICON_BIG = 1n;
    const GCLP_HICON = -14;
    const GCLP_HICONSM = -34;

    const pathBuf = Buffer.from(`${icoPath}\0`, "utf16le");
    const pathPtr = ptr(pathBuf);

    // Load high-res 64px (title bar) and 256px (taskbar / Alt+Tab) frames so DWM never upscales 16px/32px
    const hIconSmall = user32.symbols.LoadImageW(null, pathPtr, IMAGE_ICON, 64, 64, LR_LOADFROMFILE);
    const hIconBig = user32.symbols.LoadImageW(null, pathPtr, IMAGE_ICON, 256, 256, LR_LOADFROMFILE);

    if (hIconSmall) {
      user32.symbols.SendMessageW(hwnd, WM_SETICON, ICON_SMALL, hIconSmall);
      user32.symbols.SetClassLongPtrW(hwnd, GCLP_HICONSM, hIconSmall);
    }
    if (hIconBig) {
      user32.symbols.SendMessageW(hwnd, WM_SETICON, ICON_BIG, hIconBig);
      user32.symbols.SetClassLongPtrW(hwnd, GCLP_HICON, hIconBig);
    }
  } catch (error) {
    console.warn("Could not apply Windows title bar icon:", error);
  }
}

const GWL_EXSTYLE = -20;
const WS_EX_TRANSPARENT = 0x00000020n;
const WS_EX_TOOLWINDOW = 0x00000080n;
const WS_EX_NOACTIVATE = 0x08000000n;
const WS_EX_APPWINDOW = 0x00040000n;
const SWP_NOACTIVATE_FRAMECHANGED = 0x0001 | 0x0002 | 0x0004 | 0x0010 | 0x0020;

const cursorPointBuf = new Int32Array(2);
const windowRectBuf = new Int32Array(4);

type User32PillLibrary = ReturnType<typeof openUser32PillLibrary>;
let cachedUser32Pill: User32PillLibrary | null | undefined;

function openUser32PillLibrary() {
  return dlopen("user32.dll", {
    GetWindowLongPtrW: {
      args: [FFIType.ptr, FFIType.i32],
      returns: FFIType.i64,
    },
    SetWindowLongPtrW: {
      args: [FFIType.ptr, FFIType.i32, FFIType.i64],
      returns: FFIType.i64,
    },
    SetWindowPos: {
      args: [FFIType.ptr, FFIType.ptr, FFIType.i32, FFIType.i32, FFIType.i32, FFIType.i32, FFIType.u32],
      returns: FFIType.bool,
    },
    GetCursorPos: {
      args: [FFIType.ptr],
      returns: FFIType.bool,
    },
    GetWindowRect: {
      args: [FFIType.ptr, FFIType.ptr],
      returns: FFIType.bool,
    },
  });
}

function getUser32PillSymbols(): User32PillLibrary["symbols"] | null {
  if (process.platform !== "win32") {
    return null;
  }
  if (cachedUser32Pill === undefined) {
    try {
      cachedUser32Pill = openUser32PillLibrary();
    } catch (error) {
      console.warn("Could not load user32.dll for pill window:", error);
      cachedUser32Pill = null;
    }
  }
  return cachedUser32Pill?.symbols ?? null;
}

function setWindowClickThrough(hwnd: Pointer | null, clickThrough: boolean): void {
  if (process.platform !== "win32" || !hwnd) {
    return;
  }
  const symbols = getUser32PillSymbols();
  if (!symbols) {
    return;
  }
  try {
    const exStyle = BigInt(symbols.GetWindowLongPtrW(hwnd, GWL_EXSTYLE));
    const baseStyle = (exStyle | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE) & ~WS_EX_APPWINDOW;
    const nextStyle = clickThrough
      ? baseStyle | WS_EX_TRANSPARENT
      : baseStyle & ~WS_EX_TRANSPARENT;
    if (nextStyle !== exStyle) {
      symbols.SetWindowLongPtrW(hwnd, GWL_EXSTYLE, nextStyle);
      symbols.SetWindowPos(hwnd, null, 0, 0, 0, 0, SWP_NOACTIVATE_FRAMECHANGED);
    }
  } catch (error) {
    console.warn("Could not update pill window click-through style:", error);
  }
}

const DWMWA_WINDOW_CORNER_PREFERENCE = 33;
const DWMWA_BORDER_COLOR = 34;
const DWMWCP_ROUND = 2;
const DWMWA_COLOR_NONE = 0xfffffffe;

function applyWindowsRoundedCorners(hwnd: Pointer | null): void {
  if (process.platform !== "win32" || !hwnd) {
    return;
  }
  try {
    const dwmapi = dlopen("dwmapi.dll", {
      DwmSetWindowAttribute: {
        args: [FFIType.ptr, FFIType.u32, FFIType.ptr, FFIType.u32],
        returns: FFIType.i32,
      },
    });
    const cornerPref = Uint32Array.of(DWMWCP_ROUND);
    dwmapi.symbols.DwmSetWindowAttribute(
      hwnd,
      DWMWA_WINDOW_CORNER_PREFERENCE,
      ptr(cornerPref),
      cornerPref.byteLength
    );
    const borderColor = Uint32Array.of(DWMWA_COLOR_NONE);
    dwmapi.symbols.DwmSetWindowAttribute(
      hwnd,
      DWMWA_BORDER_COLOR,
      ptr(borderColor),
      borderColor.byteLength
    );
  } catch (error) {
    console.warn("Could not apply Windows rounded corners:", error);
  }
}

function getCursorPos(): { x: number; y: number } | null {
  const symbols = getUser32PillSymbols();
  if (!symbols) {
    return null;
  }
  try {
    if (!symbols.GetCursorPos(ptr(cursorPointBuf))) {
      return null;
    }
    return { x: cursorPointBuf[0]!, y: cursorPointBuf[1]! };
  } catch {
    return null;
  }
}

function getWindowRect(hwnd: Pointer | null): Rect | null {
  if (!hwnd) {
    return null;
  }
  const symbols = getUser32PillSymbols();
  if (!symbols) {
    return null;
  }
  try {
    if (!symbols.GetWindowRect(hwnd, ptr(windowRectBuf))) {
      return null;
    }
    const left = windowRectBuf[0]!;
    const top = windowRectBuf[1]!;
    const width = windowRectBuf[2]! - left;
    const height = windowRectBuf[3]! - top;
    if (width <= 0 || height <= 0) {
      return null;
    }
    return { x: left, y: top, width, height };
  } catch {
    return null;
  }
}

async function proxyToUpstream(req: Request, url: URL): Promise<Response> {
  const targetUrl = `${UPSTREAM_URL}${url.pathname}${url.search}`;
  const forwardHeaders = new Headers(req.headers);
  forwardHeaders.delete("host");
  forwardHeaders.delete("connection");
  forwardHeaders.delete("accept-encoding");

  try {
    const upstreamRes = await fetch(targetUrl, {
      method: req.method,
      headers: forwardHeaders,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : req.body,
    });

    const responseHeaders = new Headers(upstreamRes.headers);
    responseHeaders.delete("content-encoding");
    responseHeaders.delete("content-length");
    responseHeaders.delete("transfer-encoding");

    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      statusText: upstreamRes.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upstream request failed";
    return Response.json({ error: `Unable to reach NoteBook server: ${message}` }, { status: 502 });
  }
}

type DesktopRequestHandler = (req: Request, url: URL) => Promise<Response | null>;

function startLocalServer(
  webRoot: string,
  onDesktopRequest: DesktopRequestHandler,
): ReturnType<typeof Bun.serve> {
  const resolvedRoot = path.resolve(webRoot);
  const indexHtmlPath = path.join(resolvedRoot, "index.html");

  const handler = async (req: Request): Promise<Response> => {
    const url = new URL(req.url);

    if (url.pathname.startsWith("/__desktop/")) {
      const desktopRes = await onDesktopRequest(req, url);
      if (desktopRes) {
        return desktopRes;
      }
      return Response.json({ error: "Not found" }, { status: 404 });
    }

    if (url.pathname.startsWith("/api/") || url.pathname === "/api" || url.pathname.startsWith("/uploads/")) {
      return proxyToUpstream(req, url);
    }

    let decodedPath: string;
    try {
      decodedPath = decodeURIComponent(url.pathname);
    } catch {
      return Response.json({ error: "Invalid URL encoding" }, { status: 400 });
    }
    const relativePath = decodedPath === "/" ? "index.html" : decodedPath.replace(/^\/+/, "");
    const candidate = path.resolve(resolvedRoot, relativePath);

    if (
      (candidate === resolvedRoot || candidate.startsWith(`${resolvedRoot}${path.sep}`)) &&
      existsSync(candidate) &&
      statSync(candidate).isFile()
    ) {
      return new Response(Bun.file(candidate));
    }

    // SPA fallback for client routes
    return new Response(Bun.file(indexHtmlPath), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  };

  for (const port of PREFERRED_PORTS) {
    try {
      return Bun.serve({
        hostname: "127.0.0.1",
        port,
        fetch: handler,
      });
    } catch {
      // Port in use; try next candidate
    }
  }

  throw new Error("Failed to bind local NoteBook desktop server on localhost");
}

function resolvePillConfigPath(): string {
  const bundledPath = path.join(RESOURCES_FOLDER, "..", "desktop-pill-config.json");
  const bundledDir = path.dirname(bundledPath);
  try {
    if (existsSync(bundledPath)) {
      accessSync(bundledPath, constants.W_OK);
      return bundledPath;
    }
    if (existsSync(bundledDir)) {
      accessSync(bundledDir, constants.W_OK);
      return bundledPath;
    }
  } catch {
    // Fall back to user data directory when bundle folder is read-only
  }
  const userDataBase =
    process.platform === "win32"
      ? process.env["APPDATA"] || os.homedir()
      : process.platform === "darwin"
        ? path.join(os.homedir(), "Library", "Application Support")
        : process.env["XDG_CONFIG_HOME"] || path.join(os.homedir(), ".config");
  return path.join(userDataBase, "NoteBook", "desktop-pill-config.json");
}

function getWorkArea(): Rect {
  try {
    const display = Screen.getPrimaryDisplay();
    const area =
      display.workArea.width > 0 && display.workArea.height > 0 ? display.workArea : display.bounds;
    if (area.width > 0 && area.height > 0) {
      return area;
    }
  } catch {
    // Fallback if Screen FFI is unavailable
  }
  return { x: 0, y: 0, width: 1280, height: 800 };
}

function getDisplayScaleFactor(): number {
  try {
    const factor = Screen.getPrimaryDisplay().scaleFactor;
    if (typeof factor === "number" && Number.isFinite(factor) && factor > 0) {
      return factor;
    }
  } catch {
    // Fallback if Screen FFI is unavailable
  }
  return 1;
}

function scaleRect(rect: Rect, factor: number): Rect {
  if (factor === 1) {
    return rect;
  }
  return {
    x: Math.round(rect.x * factor),
    y: Math.round(rect.y * factor),
    width: Math.round(rect.width * factor),
    height: Math.round(rect.height * factor),
  };
}

async function readJsonBody(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const data = await req.json();
    return data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

if (process.platform === "darwin") {
  setApplicationMenu([
    {
      submenu: [{ role: "about" }, { type: "separator" }, { role: "hide" }, { role: "quit" }],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
  ]);
}

const pillConfigPath = resolvePillConfigPath();
let pillConfig = loadPillConfig(pillConfigPath);
let pillExpanded = false;

const stickyWindows = new Map<string, { window: BrowserWindow; alwaysOnTop: boolean }>();
const sseClients = new Set<ReadableStreamDefaultController<Uint8Array>>();
const textEncoder = new TextEncoder();

function broadcastDesktopEvent(payload: Record<string, unknown>): void {
  const encoded = textEncoder.encode(`data: ${JSON.stringify(payload)}\n\n`);
  for (const controller of sseClients) {
    try {
      controller.enqueue(encoded);
    } catch {
      sseClients.delete(controller);
    }
  }
}

let mainWindow: BrowserWindow;
let pillWindow: BrowserWindow;
let appUrl = "";
let isShuttingDown = false;
let hoverEnterTimestamp: number | null = null;
let hoverExitTimestamp: number | null = null;
let clickThroughRestoreTimer: ReturnType<typeof setTimeout> | null = null;
let openRevealTimer: ReturnType<typeof setTimeout> | null = null;
let pillPreviewTimer: ReturnType<typeof setTimeout> | null = null;
let cursorPollInterval: ReturnType<typeof setInterval> | null = null;

function clearPillPreviewTimer(): void {
  if (pillPreviewTimer) {
    clearTimeout(pillPreviewTimer);
    pillPreviewTimer = null;
  }
}

function triggerPillPreview(durationMs = 2000): void {
  clearPillPreviewTimer();
  if (isShuttingDown || !pillWindow || !pillConfig.enabled) {
    return;
  }
  broadcastDesktopEvent({ type: "pill-preview", active: true });
  try {
    pillWindow.showInactive();
    pillWindow.setAlwaysOnTop(true);
    setWindowClickThrough(pillWindow.ptr, !pillExpanded);
  } catch {
    // Ignore FFI errors if pillWindow is closing/disposed during shutdown
  }
  pillPreviewTimer = setTimeout(() => {
    pillPreviewTimer = null;
    if (isShuttingDown) {
      return;
    }
    broadcastDesktopEvent({ type: "pill-preview", active: false });
    if (!pillExpanded) {
      syncPillWindow();
    }
  }, durationMs);
}

function clearClickThroughRestoreTimer(): void {
  if (clickThroughRestoreTimer) {
    clearTimeout(clickThroughRestoreTimer);
    clickThroughRestoreTimer = null;
  }
}

function clearOpenRevealTimer(): void {
  if (openRevealTimer) {
    clearTimeout(openRevealTimer);
    openRevealTimer = null;
  }
}

function openPill(): void {
  clearClickThroughRestoreTimer();
  clearOpenRevealTimer();
  clearPillPreviewTimer();
  hoverEnterTimestamp = null;
  hoverExitTimestamp = null;
  if (pillExpanded || !pillConfig.enabled) {
    return;
  }
  pillExpanded = true;
  if (pillWindow) {
    try {
      if (process.platform === "win32") {
        pillWindow.showInactive();
        pillWindow.setAlwaysOnTop(true);
      }
      setWindowClickThrough(pillWindow.ptr, false);
    } catch {
      // Ignore if closing
    }
  }
  if (process.platform === "win32") {
    openRevealTimer = setTimeout(() => {
      openRevealTimer = null;
      if (!isShuttingDown && pillExpanded) {
        broadcastDesktopEvent({ type: "pill-state", expanded: true });
      }
    }, 16);
  } else {
    broadcastDesktopEvent({ type: "pill-state", expanded: true });
  }
}

function closePill(): void {
  clearOpenRevealTimer();
  hoverEnterTimestamp = null;
  hoverExitTimestamp = null;
  if (!pillExpanded) {
    return;
  }
  pillExpanded = false;
  broadcastDesktopEvent({ type: "pill-state", expanded: false });
  clearClickThroughRestoreTimer();
  clickThroughRestoreTimer = setTimeout(() => {
    clickThroughRestoreTimer = null;
    if (!isShuttingDown && !pillExpanded && pillWindow) {
      setWindowClickThrough(pillWindow.ptr, true);
      if (process.platform === "win32") {
        try {
          pillWindow.hide();
        } catch {
          // Ignore if closing
        }
      }
    }
  }, 220);
}

function pollPillCursor(): void {
  if (isShuttingDown || !pillWindow || !pillConfig.enabled) {
    hoverEnterTimestamp = null;
    hoverExitTimestamp = null;
    return;
  }
  const cursor = getCursorPos();
  if (!cursor) {
    return;
  }
  const windowRect =
    getWindowRect(pillWindow.ptr) ??
    scaleRect(computeFixedPillWindowFrame(pillConfig, getWorkArea()), getDisplayScaleFactor());
  const now = Date.now();

  if (!pillExpanded) {
    const triggerRect = computeEdgeTriggerRect(pillConfig, windowRect);
    if (isPointInRect(cursor.x, cursor.y, triggerRect)) {
      if (hoverEnterTimestamp === null) {
        hoverEnterTimestamp = now;
      }
      if (now - hoverEnterTimestamp >= pillConfig.hoverSensitivityMs) {
        openPill();
      }
    } else {
      hoverEnterTimestamp = null;
    }
    return;
  }

  const islandRect = computeExpandedIslandRect(pillConfig, windowRect);
  if (isPointInRect(cursor.x, cursor.y, islandRect, scaleMargin(windowRect, 12))) {
    hoverExitTimestamp = null;
  } else {
    if (hoverExitTimestamp === null) {
      hoverExitTimestamp = now;
    }
    if (now - hoverExitTimestamp >= 160) {
      closePill();
    }
  }
}

function syncPillWindow(): void {
  if (isShuttingDown || !pillWindow) {
    return;
  }
  if (!pillConfig.enabled && pillExpanded) {
    pillExpanded = false;
    hoverEnterTimestamp = null;
    hoverExitTimestamp = null;
    clearClickThroughRestoreTimer();
    broadcastDesktopEvent({ type: "pill-state", expanded: false });
  }
  if (!pillConfig.enabled && pillPreviewTimer !== null) {
    clearPillPreviewTimer();
    broadcastDesktopEvent({ type: "pill-preview", active: false });
  }
  const frame = computeFixedPillWindowFrame(pillConfig, getWorkArea());
  try {
    pillWindow.setFrame(frame.x, frame.y, frame.width, frame.height);
    if (pillConfig.enabled) {
      if (process.platform === "win32") {
        if (pillExpanded || pillPreviewTimer !== null) {
          pillWindow.showInactive();
          pillWindow.setAlwaysOnTop(true);
        } else {
          pillWindow.hide();
        }
      } else {
        pillWindow.showInactive();
        pillWindow.setAlwaysOnTop(true);
      }
      setWindowClickThrough(pillWindow.ptr, !pillExpanded);
    } else {
      setWindowClickThrough(pillWindow.ptr, true);
      pillWindow.hide();
    }
  } catch {
    // Ignore FFI errors if pillWindow is closing/disposed during shutdown
  }
}

function focusMainWindowAndNavigate(target: "home" | "settings"): void {
  mainWindow.show();
  mainWindow.activate();
  broadcastDesktopEvent({ type: "navigate", target });
}

function openOrFocusStickyWindow(noteId: string): { alwaysOnTop: boolean; focused: boolean } {
  const existing = stickyWindows.get(noteId);
  if (existing) {
    existing.window.show();
    existing.window.activate();
    return { alwaysOnTop: existing.alwaysOnTop, focused: true };
  }

  const workArea = getWorkArea();
  const offset = (stickyWindows.size % 8) * 24;
  const width = 420;
  const height = 480;
  const x = Math.round(workArea.x + Math.max(40, (workArea.width - width) / 2) + offset);
  const y = Math.round(workArea.y + Math.max(40, (workArea.height - height) / 2) + offset);

  const stickyWin = new BrowserWindow({
    title: "NoteBook Sticky",
    url: `${appUrl}?desktopMode=sticky&noteId=${encodeURIComponent(noteId)}`,
    frame: { x, y, width, height },
    titleBarStyle: "hiddenInset",
    transparent: true,
    styleMask: {
      Borderless: false,
      Titled: true,
      Closable: true,
      Miniaturizable: true,
      Resizable: true,
    },
  });
  stickyWin.setAlwaysOnTop(true);
  stickyWindows.set(noteId, { window: stickyWin, alwaysOnTop: true });
  applyWindowsRoundedCorners(stickyWin.ptr);
  setTimeout(() => {
    if (!isShuttingDown && stickyWindows.get(noteId)?.window === stickyWin) {
      applyWindowsRoundedCorners(stickyWin.ptr);
    }
  }, 100);
  stickyWin.on("close", () => {
    if (stickyWindows.get(noteId)?.window === stickyWin) {
      stickyWindows.delete(noteId);
    }
  });

  return { alwaysOnTop: true, focused: false };
}

const handleDesktopRequest: DesktopRequestHandler = async (req, url) => {
  const { pathname } = url;
  const method = req.method.toUpperCase();

  if (method === "GET" && pathname === "/__desktop/status") {
    return Response.json({
      isDesktop: true,
      nativeHover: process.platform === "win32",
    });
  }

  if (method === "GET" && pathname === "/__desktop/events") {
    let streamController: ReadableStreamDefaultController<Uint8Array> | null = null;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        streamController = controller;
        sseClients.add(controller);
        controller.enqueue(textEncoder.encode(": connected\n\n"));
      },
      cancel() {
        if (streamController) {
          sseClients.delete(streamController);
        }
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  }

  if (method === "GET" && pathname === "/__desktop/pill-config") {
    return Response.json(pillConfig);
  }

  if (method === "PUT" && pathname === "/__desktop/pill-config") {
    const body = (await readJsonBody(req)) as Partial<DesktopPillConfig> | null;
    if (!body) {
      return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    const prevConfig = pillConfig;
    pillConfig = sanitizePillConfig(body, pillConfig);
    savePillConfig(pillConfigPath, pillConfig);
    syncPillWindow();
    broadcastDesktopEvent({ type: "pill-config-updated", config: pillConfig });
    const triggerGeometryChanged =
      pillConfig.side !== prevConfig.side ||
      pillConfig.triggerWidthPx !== prevConfig.triggerWidthPx ||
      pillConfig.triggerHeightPx !== prevConfig.triggerHeightPx ||
      pillConfig.triggerOffsetYPx !== prevConfig.triggerOffsetYPx;
    if (triggerGeometryChanged && pillConfig.enabled) {
      triggerPillPreview(2000);
    }
    return Response.json(pillConfig);
  }

  if (method === "POST" && pathname === "/__desktop/pill-open") {
    openPill();
    return Response.json({ expanded: pillExpanded });
  }

  if (method === "POST" && pathname === "/__desktop/pill-close") {
    closePill();
    return Response.json({ expanded: false });
  }

  if (method === "POST" && pathname === "/__desktop/focus-home") {
    focusMainWindowAndNavigate("home");
    return Response.json({ ok: true, target: "home" });
  }

  if (method === "POST" && pathname === "/__desktop/open-settings") {
    focusMainWindowAndNavigate("settings");
    return Response.json({ ok: true, target: "settings" });
  }

  const stickyPrefix = "/__desktop/sticky/";
  if ((method === "POST" || method === "GET") && pathname.startsWith(stickyPrefix)) {
    const rest = pathname.slice(stickyPrefix.length);
    const segments = rest.split("/").filter(Boolean);
    if (segments.length === 0) {
      return Response.json({ error: "Missing noteId" }, { status: 400 });
    }
    let noteId: string;
    try {
      noteId = decodeURIComponent(segments[0]!);
    } catch {
      return Response.json({ error: "Invalid noteId encoding" }, { status: 400 });
    }

    if (method === "POST" && segments.length === 1) {
      const result = openOrFocusStickyWindow(noteId);
      return Response.json({ ok: true, noteId, ...result });
    }

    const entry = stickyWindows.get(noteId);
    if (!entry) {
      return Response.json({ error: "Sticky window not found" }, { status: 404 });
    }

    if (method === "POST" && segments.length === 2 && segments[1] === "always-on-top") {
      const body = await readJsonBody(req);
      const nextAlwaysOnTop =
        typeof body?.["alwaysOnTop"] === "boolean" ? body["alwaysOnTop"] : !entry.alwaysOnTop;
      entry.alwaysOnTop = nextAlwaysOnTop;
      entry.window.setAlwaysOnTop(nextAlwaysOnTop);
      return Response.json({ alwaysOnTop: nextAlwaysOnTop });
    }

    if (segments.length === 2 && segments[1] === "frame") {
      if (method === "GET") {
        return Response.json(entry.window.getFrame());
      }
      const body = await readJsonBody(req);
      const current = entry.window.getFrame();
      const width = Math.max(
        260,
        Math.round(typeof body?.["width"] === "number" ? body["width"] : current.width),
      );
      const height = Math.max(
        280,
        Math.round(typeof body?.["height"] === "number" ? body["height"] : current.height),
      );
      const x = Math.round(typeof body?.["x"] === "number" ? body["x"] : current.x);
      const y = Math.round(typeof body?.["y"] === "number" ? body["y"] : current.y);
      entry.window.setFrame(x, y, width, height);
      return Response.json({ x, y, width, height });
    }

    if (method === "POST" && segments.length === 2 && segments[1] === "minimize") {
      entry.window.minimize();
      return Response.json({ ok: true, noteId });
    }

    if (method === "POST" && segments.length === 2 && segments[1] === "maximize") {
      if (entry.window.isMaximized()) {
        entry.window.unmaximize();
      } else {
        entry.window.maximize();
      }
      return Response.json({ maximized: entry.window.isMaximized() });
    }

    if (method === "POST" && segments.length === 2 && segments[1] === "close") {
      stickyWindows.delete(noteId);
      entry.window.close();
      return Response.json({ ok: true, noteId });
    }
  }

  return null;
};

const webRoot = resolveWebRoot();
const server = startLocalServer(webRoot, handleDesktopRequest);
appUrl = `http://127.0.0.1:${server.port}/`;

mainWindow = new BrowserWindow({
  title: "NoteBook",
  url: appUrl,
  frame: {
    width: 1280,
    height: 840,
    x: 100,
    y: 80,
  },
});

setWindowsTitleBarIcon(mainWindow.ptr);
const startupTitleBarIconTimer = setTimeout(() => setWindowsTitleBarIcon(mainWindow.ptr), 150);

const initialPillFrame = computeFixedPillWindowFrame(pillConfig, getWorkArea());
pillWindow = new BrowserWindow({
  title: "NoteBook Pill",
  url: `${appUrl}?desktopMode=pill`,
  frame: initialPillFrame,
  titleBarStyle: "hidden",
  transparent: true,
  passthrough: true,
  hidden: process.platform === "win32" ? true : !pillConfig.enabled,
  activate: false,
  styleMask: {
    Borderless: true,
    Titled: false,
    Closable: false,
    Miniaturizable: false,
    Resizable: false,
  },
});
pillWindow.setAlwaysOnTop(true);
pillWindow.setVisibleOnAllWorkspaces(true);
setWindowClickThrough(pillWindow.ptr, true);
const startupClickThroughTimer = setTimeout(() => {
  if (!isShuttingDown) {
    setWindowClickThrough(pillWindow.ptr, !pillExpanded);
  }
}, 150);

if (process.platform === "win32") {
  cursorPollInterval = setInterval(pollPillCursor, 32);
}

mainWindow.on("close", () => {
  isShuttingDown = true;
  clearTimeout(startupTitleBarIconTimer);
  clearTimeout(startupClickThroughTimer);
  if (cursorPollInterval) {
    clearInterval(cursorPollInterval);
    cursorPollInterval = null;
  }
  clearClickThroughRestoreTimer();
  clearOpenRevealTimer();
  clearPillPreviewTimer();
  for (const controller of sseClients) {
    try {
      controller.close();
    } catch {
      // Ignore already-closed stream
    }
  }
  sseClients.clear();

  for (const entry of stickyWindows.values()) {
    try {
      entry.window.close();
    } catch {
      // Ignore close errors during shutdown
    }
  }
  stickyWindows.clear();

  try {
    pillWindow.close();
  } catch {
    // Ignore close errors during shutdown
  }

  server.stop(true);
});

console.log(`NoteBook desktop started at ${appUrl} (upstream: ${UPSTREAM_URL})`);
