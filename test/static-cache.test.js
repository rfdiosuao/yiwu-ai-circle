"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");
const { once } = require("node:events");

const root = path.resolve(__dirname, "..");

async function start(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yiwu-static-cache-"));
  const env = {
    ...process.env,
    NODE_ENV: "development",
    PORT: "0",
    HOST: "127.0.0.1",
    DATA_DIR: dir,
    SESSION_SECRET: crypto.randomBytes(32).toString("hex"),
    ADMIN_USER: "cache-admin",
    ADMIN_PASS: crypto.randomBytes(20).toString("hex"),
    SMS_MODE: "demo",
    COOKIE_SECURE: "0",
    TRUST_PROXY: "0",
    PUBLIC_URL: "https://yiwuai.example.com",
    TZ: "UTC"
  };
  const child = spawn(process.execPath, ["server.js"], {
    cwd: root, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"]
  });
  let output = "";
  child.stdout.on("data", chunk => { output += chunk; });
  child.stderr.on("data", chunk => { output += chunk; });
  const port = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("startup timeout: " + output)), 5000);
    child.stdout.on("data", () => {
      const match = output.match(/http:\/\/127\.0\.0\.1:(\d+)/);
      if (match) { clearTimeout(timeout); resolve(Number(match[1])); }
    });
    child.once("exit", code => { clearTimeout(timeout); reject(new Error("startup exit " + code + ": " + output)); });
  });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const done = once(child, "exit");
      child.kill();
      await done;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return "http://127.0.0.1:" + port;
}

test("versioned CSS and JS get immutable caching; unversioned files and HTML revalidate", async t => {
  const base = await start(t);
  const [versioned, unversioned, html] = await Promise.all([
    fetch(base + "/assets/css/pages.css?v=17"),
    fetch(base + "/assets/css/pages.css"),
    fetch(base + "/products.html")
  ]);
  assert.equal(versioned.status, 200);
  assert.equal(unversioned.status, 200);
  assert.equal(html.status, 200);
  assert.equal(versioned.headers.get("cache-control"), "public, max-age=31536000, immutable");
  assert.equal(unversioned.headers.get("cache-control"), "no-cache");
  assert.equal(html.headers.get("cache-control"), "no-cache");
});
