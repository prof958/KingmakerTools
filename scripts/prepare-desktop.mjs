// Build the server the desktop app runs (`npm run desktop:build`):
// `next build` for the desktop, then assemble from its output:
//   .desktop-build/server/  = .next/standalone + .next/static + public + migrations
import {
  cpSync,
  existsSync,
  lstatSync,
  readdirSync,
  realpathSync,
  rmSync,
} from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const root = path.resolve(import.meta.dirname, "..");
// The server goes one folder down: electron-builder always skips a
// node_modules folder at the top of what it copies.
const out = path.join(root, ".desktop-build", "server");
const standalone = path.join(root, ".next", "standalone");

execSync("npx next build", {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, KT_DESKTOP_BUILD: "1" },
});
if (!existsSync(path.join(standalone, "server.js"))) {
  console.error("next build produced no standalone server.");
  process.exit(1);
}

function replaceSymlinks(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) {
      const target = realpathSync(full);
      rmSync(full);
      cpSync(target, full, { recursive: lstatSync(target).isDirectory() });
    } else if (entry.isDirectory()) {
      replaceSymlinks(full);
    }
  }
}

/** Drop files the desktop app never loads, to keep the installer small. */
function prune(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    // PGlite's optional Postgres extensions (the app uses none).
    if (entry.isFile() && entry.name.endsWith(".tar.gz") && full.includes("pglite")) {
      rmSync(full);
    // The native image library: images are served unoptimized (next.config.ts).
    } else if (entry.isDirectory() && (entry.name === "sharp" || entry.name === "@img")) {
      rmSync(full, { recursive: true });
    } else if (entry.isDirectory()) {
      prune(full);
    }
  }
}

rmSync(out, { recursive: true, force: true });
// Turbopack links external packages into .next/node_modules with absolute
// symlinks into this machine's build folder, which would break once
// installed elsewhere (and Windows installers can't hold symlinks), so copy
// the real files instead.
cpSync(standalone, out, { recursive: true });
replaceSymlinks(out);
cpSync(path.join(root, ".next", "static"), path.join(out, ".next", "static"), { recursive: true });
cpSync(path.join(root, "public"), path.join(out, "public"), { recursive: true });
rmSync(path.join(out, "prisma"), { recursive: true, force: true });
cpSync(path.join(root, "prisma", "migrations"), path.join(out, "prisma", "migrations"), { recursive: true });
prune(out);
// Never ship a developer's local env file inside the app.
for (const f of [".env", ".env.local", ".env.production"]) rmSync(path.join(out, f), { force: true });

console.log(`Desktop server ready in ${path.relative(root, out)}/`);
