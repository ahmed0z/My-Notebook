import { dlopen, FFIType, ptr, type Pointer } from "bun:ffi";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { BrowserWindow } from "electrobun/main";
import { setApplicationMenu } from "electrobun/main/app-menu";
import { RESOURCES_FOLDER, VIEWS_FOLDER } from "electrobun/main/paths";

const DEFAULT_UPSTREAM = "https://mynotebook.runasp.net";
const UPSTREAM_URL = (process.env["NOTEBOOK_SERVER_URL"] || DEFAULT_UPSTREAM).replace(/\/+$/, "");
const PREFERRED_PORTS = [47821, 47822, 47823, 47824, 47825, 0];

function resolveWebRoot(): string {
  const candidates = [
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
      GetSystemMetrics: {
        args: [FFIType.i32],
        returns: FFIType.i32,
      },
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

    const smWidth = user32.symbols.GetSystemMetrics(49) || 16;
    const smHeight = user32.symbols.GetSystemMetrics(50) || 16;
    const lgWidth = user32.symbols.GetSystemMetrics(11) || 32;
    const lgHeight = user32.symbols.GetSystemMetrics(12) || 32;

    const pathBuf = Buffer.from(`${icoPath}\0`, "utf16le");
    const pathPtr = ptr(pathBuf);

    const hIconSmall = user32.symbols.LoadImageW(null, pathPtr, IMAGE_ICON, smWidth, smHeight, LR_LOADFROMFILE);
    const hIconBig = user32.symbols.LoadImageW(null, pathPtr, IMAGE_ICON, lgWidth, lgHeight, LR_LOADFROMFILE);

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

function startLocalServer(webRoot: string): ReturnType<typeof Bun.serve> {
  const resolvedRoot = path.resolve(webRoot);
  const indexHtmlPath = path.join(resolvedRoot, "index.html");

  const handler = async (req: Request): Promise<Response> => {
    const url = new URL(req.url);

    if (url.pathname.startsWith("/api/") || url.pathname === "/api" || url.pathname.startsWith("/uploads/")) {
      return proxyToUpstream(req, url);
    }

    const decodedPath = decodeURIComponent(url.pathname);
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

const webRoot = resolveWebRoot();
const server = startLocalServer(webRoot);
const appUrl = `http://127.0.0.1:${server.port}/`;

const mainWindow = new BrowserWindow({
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

mainWindow.on("close", () => {
  server.stop(true);
});

console.log(`NoteBook desktop started at ${appUrl} (upstream: ${UPSTREAM_URL})`);
