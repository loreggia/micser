#!/usr/bin/env node
/**
 * Fails when package-lock.json installs a package into a workspace's own node_modules. npm nests a package there when the
 * workspaces ask for versions that one copy at the root can't satisfy (e.g. Dependabot raising a dependency in one workspace
 * and a peer dependency in another to different minimums). The UI and the plugin bundles must share one copy of the modules
 * they share, and CI caches only the root node_modules.
 *
 * Usage: node scripts/check-lockfile.mts
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

interface LockPackage {
  version?: string;
  link?: boolean;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}

const lockPath = path.join(import.meta.dirname, "..", "package-lock.json");
const packages: Record<string, LockPackage> = JSON.parse(readFileSync(lockPath, "utf8")).packages;

// workspaces are the entries outside node_modules, apart from the root ("")
const workspaces = Object.keys(packages).filter((key) => key !== "" && !key.includes("node_modules/"));
const nested = Object.keys(packages).filter((key) =>
  workspaces.some((workspace) => key.startsWith(`${workspace}/node_modules/`))
);

if (nested.length === 0) {
  process.exit(0);
}

const packageName = (key: string) => key.slice(key.lastIndexOf("node_modules/") + "node_modules/".length);
const rangesOf = (name: string) =>
  ["", ...workspaces].flatMap((workspace) => {
    const entry = packages[workspace];
    const range =
      entry.dependencies?.[name] ??
      entry.devDependencies?.[name] ??
      entry.peerDependencies?.[name] ??
      entry.optionalDependencies?.[name];
    return range ? [`    ${workspace || "(root)"}: ${range}`] : [];
  });

console.error("package-lock.json installs packages into workspaces instead of the root node_modules:");
for (const key of nested) {
  const name = packageName(key);
  const root = packages[`node_modules/${name}`]?.version ?? "none";
  console.error(`  ${key} ${packages[key].version} (root: ${root}), ranges:`);
  console.error(rangesOf(name).join("\n"));
}
console.error('Give the package the same range in every package.json, then run "npm install".');
process.exit(1);
