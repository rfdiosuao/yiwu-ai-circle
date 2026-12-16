"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const root = path.resolve(__dirname, "..");
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    if ([".git", "node_modules", "data"].includes(entry.name)) return [];
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(file) : file.endsWith(".js") ? [file] : [];
  });
}
for (const file of walk(root)) {
  const result = spawnSync(process.execPath, ["--check", file], { stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status || 1);
}
console.log("JavaScript syntax checks passed");

function walkHtml(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    if ([".git", "node_modules", "data"].includes(entry.name)) return [];
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? walkHtml(file) : file.endsWith(".html") ? [file] : [];
  });
}

function assetReferences(source) {
  const refs = [];
  const pattern = /\b(?:src|href)\s*=\s*["']([^"']+\.(?:css|js)(?:\?[^"'#]*)?)["']/gi;
  let match;
  while ((match = pattern.exec(source))) {
    let url;
    try { url = new URL(match[1], "https://yiwuai.invalid"); } catch (_) { continue; }
    if (url.origin !== "https://yiwuai.invalid" || !/^\/assets\/(?:css|js)\//.test(url.pathname)) continue;
    refs.push({ path: url.pathname, version: url.searchParams.get("v") });
  }
  return refs;
}

const htmlDocuments = walkHtml(root).map(file => {
  const relative = path.relative(root, file).split(path.sep).join("/");
  const current = assetReferences(fs.readFileSync(file, "utf8"));
  const previousResult = spawnSync("git", ["show", `HEAD:${relative}`], { cwd: root, encoding: "utf8" });
  return { relative, current, previous: previousResult.status === 0 ? assetReferences(previousResult.stdout) : [] };
});
const cacheFailures = [];
for (const doc of htmlDocuments) {
  for (const ref of doc.current) {
    if (!ref.version) cacheFailures.push(`${doc.relative}: ${ref.path} has no ?v= asset version`);
  }
}

const gitDiff = spawnSync("git", ["diff", "--name-only", "HEAD", "--", "assets/css", "assets/js"], { cwd: root, encoding: "utf8" });
const gitUntracked = spawnSync("git", ["ls-files", "--others", "--exclude-standard", "--", "assets/css", "assets/js"], { cwd: root, encoding: "utf8" });
if (gitDiff.status === 0 && gitUntracked.status === 0) {
  const changedAssets = new Set([...(gitDiff.stdout || "").split(/\r?\n/), ...(gitUntracked.stdout || "").split(/\r?\n/)].filter(Boolean));
  for (const changed of changedAssets) {
    const urlPath = "/" + changed.replace(/\\/g, "/");
    for (const doc of htmlDocuments) {
      const current = doc.current.filter(ref => ref.path === urlPath);
      const previous = doc.previous.filter(ref => ref.path === urlPath && ref.version);
      if (current.some(ref => previous.some(old => old.version === ref.version))) {
        cacheFailures.push(`${doc.relative}: bump the ?v= value for changed ${urlPath}`);
      }
    }
  }
}

if (cacheFailures.length) {
  console.error("Static asset cache version checks failed:\n- " + cacheFailures.join("\n- "));
  process.exit(1);
}
console.log("Static asset cache versions are present and changed files are bumped");
