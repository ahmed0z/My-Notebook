import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { BrowserWindow } from "electrobun/main";
import { setApplicationMenu } from "electrobun/main/app-menu";
import { VIEWS_FOLDER } from "electrobun/main/paths";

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

mainWindow.on("close", () => {
  server.stop(true);
});

console.log(`NoteBook desktop started at ${appUrl} (upstream: ${UPSTREAM_URL})`);
