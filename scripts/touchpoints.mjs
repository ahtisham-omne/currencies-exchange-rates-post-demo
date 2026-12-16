// Shared helpers for running the touchpoint apps that live under /touchpoints.
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/* Each touchpoint's built copy lives in public/touchpoint-apps/<slug>/, so the main
   app serves it as static files wherever it runs (locally, Lovable, any host). */
export const touchpoints = JSON.parse(
  readFileSync(path.join(root, "touchpoints", "touchpoints.json"), "utf8"),
).map((t) => ({
  ...t,
  dir: path.join(root, "touchpoints", t.slug),
  base: `/touchpoint-apps/${t.slug}/`,
  builtDir: path.join(root, "public", "touchpoint-apps", t.slug),
  // A touchpoint whose own Vite config doesn't build a static app (RMA is a
  // TanStack Start app) names the one the shell runs and builds it with.
  configArgs: t.viteConfig ? ["--config", t.viteConfig] : [],
}));

/* Vite's own start script, run with the Node that runs these scripts. npm's
   `.bin/vite` is a shell script on macOS and Linux and a `.cmd` file on Windows,
   which Node won't start without a shell, so this works the same everywhere. */
export const viteBin = (dir) => path.join(dir, "node_modules", "vite", "bin", "vite.js");

export const isInstalled = (t) => existsSync(viteBin(t.dir));

/** Runs the Vite installed in `dir` (a touchpoint's, or the shell's). */
export const runVite = (name, dir, args, env) => run(name, process.execPath, [viteBin(dir), ...args], dir, env);

/** Written beside a built copy: the fingerprint of the source it was built from. */
export const HASH_FILE = ".source-hash";

/* What git ignores in a touchpoint is not its source: installs, build output, a
   lockfile its repo doesn't keep (RMA's package-lock.json), a framework's
   generated folders (TanStack Start's .tanstack/ and .output/). Ignored folders
   come back whole ("node_modules/"), so this stays quick. */
function gitIgnored(dir) {
  try {
    const out = execFileSync("git", ["ls-files", "--others", "--ignored", "--exclude-standard", "--directory", "-z", "--", "."], {
      cwd: dir,
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
    });
    return new Set(out.split("\0").filter(Boolean).map((p) => path.join(dir, p)));
  } catch {
    return new Set();
  }
}

/** A fingerprint of a touchpoint's source (everything but installs, build output and what git ignores). */
export function sourceHash(t) {
  const hash = createHash("sha1");
  const ignored = gitIgnored(t.dir);
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (["node_modules", "dist", ".git"].includes(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (ignored.has(full)) continue;
      if (entry.isDirectory()) walk(full);
      // Forward slashes, so Windows gets the same fingerprint as macOS and Linux.
      else if (entry.isFile()) hash.update(path.relative(t.dir, full).split(path.sep).join("/")).update(readFileSync(full));
    }
  };
  walk(t.dir);
  return hash.digest("hex");
}

/** The fingerprint the built copy was made from, or null when there is none. */
export function builtHash(t) {
  const file = path.join(t.builtDir, HASH_FILE);
  return existsSync(file) ? readFileSync(file, "utf8").trim() : null;
}

/** Runs a command, prefixing each output line with `[name]`. Resolves with the exit code. */
export function run(name, cmd, args, cwd, env = {}) {
  const child = spawn(cmd, args, { cwd, env: { ...process.env, FORCE_COLOR: "1", ...env } });
  const prefix = (stream, out) => {
    let buffered = "";
    stream.on("data", (chunk) => {
      const lines = (buffered + chunk).split("\n");
      buffered = lines.pop();
      for (const line of lines) out.write(`[${name}] ${line}\n`);
    });
    stream.on("end", () => buffered && out.write(`[${name}] ${buffered}\n`));
  };
  prefix(child.stdout, process.stdout);
  prefix(child.stderr, process.stderr);
  child.done = new Promise((resolve) => {
    child.on("close", (code) => resolve(code ?? 1));
    // A command that can't start reports it and fails, instead of crashing the script.
    child.on("error", (err) => {
      process.stderr.write(`[${name}] ${err.message}\n`);
      resolve(1);
    });
  });
  return child;
}
