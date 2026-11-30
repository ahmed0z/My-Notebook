import { execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(__dirname, "..");
const repoRoot = path.resolve(desktopDir, "..", "..");
const webDir = path.join(repoRoot, "apps", "web");
const sharedDir = path.join(repoRoot, "packages", "shared");
const webDistSrc = path.join(webDir, "dist");
const webDistDest = path.join(desktopDir, "web-dist");

console.log("[desktop] Building @notebook/shared...");
execSync("npm run build", { cwd: sharedDir, stdio: "inherit" });

console.log("[desktop] Building @notebook/web...");
execSync("npm run build", { cwd: webDir, stdio: "inherit" });

if (!existsSync(webDistSrc)) {
  throw new Error(`Expected web build output at ${webDistSrc}`);
}

rmSync(webDistDest, { recursive: true, force: true });
mkdirSync(webDistDest, { recursive: true });
cpSync(webDistSrc, webDistDest, { recursive: true });

console.log(`[desktop] Copied web dist to ${webDistDest}`);
