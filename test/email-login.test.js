"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const net = require("node:net");
const { spawn } = require("node:child_process");
const { once } = require("node:events");

const root = path.resolve(__dirname, "..");

async function start(t, extraEnv) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yiwu-email-"));
  const env = { ...process.env, NODE_ENV: "development", PORT: "0", HOST: "127.0.0.1", DATA_DIR: dir,
    SESSION_SECRET: crypto.randomBytes(32).toString("hex"), ADMIN_USER: "email-admin", ADMIN_PASS: crypto.randomBytes(16).toString("hex"),
    SMS_MODE: "off", COOKIE_SECURE: "0", TRUST_PROXY: "0", PUBLIC_URL: "https://ywai.example.com",
    SMTP_HOST: "", SMTP_USER: "", SMTP_PASS: "", SMTP_FROM: "", ...(extraEnv || {}) };
  const child = spawn(process.execPath, ["server.js"], { cwd: root, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  child.stderr.on("data", c => { log += c; });
  const port = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("startup timeout: " + log)), 5000);
    child.stdout.on("data", chunk => {
      const m = String(chunk).match(/http:\/\/127\.0\.0\.1:(\d+)/);
      if (m) { clearTimeout(timer); resolve(Number(m[1])); }
    });
    child.once("exit", code => reject(new Error("startup exit " + code + ": " + log)));
  });
  t.after(async () => {
    if (child.exitCode === null) { const done = once(child, "exit"); child.kill(); await done; }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const base = "http://127.0.0.1:" + port;
  async function request(method, endpoint, body, cookie) {
    const res = await fetch(base + endpoint, { method,
      headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(cookie ? { Cookie: cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch (e) { data = text; }
    return { status: res.status, data, cookie: (res.headers.get("set-cookie") || "").split(";")[0] };
  }
  return { request, base };
}

async function fakeSmtp(t) {
  const mails = [];
  const server = net.createServer(sock => {
    let buf = ""; let inData = false; let mail = { rcpt: [], data: "" };
    sock.write("220 fake.smtp ready\r\n");
    sock.on("data", chunk => {
      buf += chunk.toString("utf8");
      if (inData) {
        const end = buf.indexOf("\r\n.\r\n");
        if (end < 0) return;
        mail.data = buf.slice(0, end);
        buf = buf.slice(end + 5);
        inData = false;
        mails.push(mail);
        mail = { rcpt: [], data: "" };
        sock.write("250 queued\r\n");
        return;
      }
      let i;
      while (!inData && (i = buf.indexOf("\r\n")) >= 0) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 2);
        if (/^EHLO/i.test(line)) sock.write("250-fake.smtp\r\n250 AUTH PLAIN LOGIN\r\n");
        else if (/^AUTH PLAIN/i.test(line)) sock.write("235 ok\r\n");
        else if (/^AUTH LOGIN/i.test(line)) sock.write("334 VXNlcm5hbWU6\r\n");
        else if (/^MAIL FROM:/i.test(line)) sock.write("250 ok\r\n");
        else if (/^RCPT TO:/i.test(line)) { mail.rcpt.push(line); sock.write("250 ok\r\n"); }
        else if (/^DATA/i.test(line)) { inData = true; sock.write("354 go\r\n"); }
        else if (/^QUIT/i.test(line)) { sock.end("221 bye\r\n"); return; }
        else if (i >= 0 && /^[A-Za-z0-9+/=]+$/.test(line) && line.length > 3) sock.write("235 ok\r\n");
        else sock.write("500 what\r\n");
      }
    });
    sock.on("error", () => {});
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(r => server.close(r)));
  return { port: server.address().port, mails };
}

test("email OTP login works while SMS is off (demo code path)", async t => {
  const app = await start(t, {});
  const site = await app.request("GET", "/api/site");
  assert.equal(site.data.settings.login, false, "短信关闭时手机号登录应关闭");
  assert.equal(site.data.settings.emailLogin, true, "开发环境邮箱登录应可用");

  assert.equal((await app.request("POST", "/api/auth/email/send", { email: "not-an-email" })).status, 400);
  assert.equal((await app.request("POST", "/api/auth/send", { phone: "13900001111" })).status, 503, "短信通道仍应关闭");

  const sent = await app.request("POST", "/api/auth/email/send", { email: "  User@Example.COM " });
  assert.equal(sent.status, 200);
  assert.match(sent.data.demoCode, /^\d{6}$/);

  const wrong = await app.request("POST", "/api/auth/email/session", { email: "user@example.com", code: "000000" });
  assert.equal(wrong.status, 401);

  const login = await app.request("POST", "/api/auth/email/session", { email: "USER@example.com", code: sent.data.demoCode });
  assert.equal(login.status, 200);
  assert.equal(login.data.user.email, "user@example.com", "邮箱应规范化为小写");
  assert.ok(login.cookie.startsWith("ywai_sid="));

  const me = await app.request("GET", "/api/auth/session", undefined, login.cookie);
  assert.equal(me.status, 200);
  assert.equal(me.data.user.userId, login.data.user.userId);
  assert.equal(me.data.user.email, "user@example.com");

  const again = await app.request("POST", "/api/auth/email/send", { email: "user@example.com" });
  assert.equal(again.status, 200, "登录成功后验证码已消耗，再次发码应被允许（与短信流程一致）");
  const cooled = await app.request("POST", "/api/auth/email/send", { email: "user@example.com" });
  assert.equal(cooled.status, 429, "未消耗的新验证码在 60 秒内不得重复发码");
});

test("email OTP wrong codes lock after 5 attempts; correct code then rejected while locked", async t => {
  const app = await start(t, {});
  const sent = await app.request("POST", "/api/auth/email/send", { email: "lock@example.com" });
  const code = sent.data.demoCode;
  const wrongCode = code === "000000" ? "111111" : "000000";
  let last = null;
  for (let i = 0; i < 5; i++) {
    last = await app.request("POST", "/api/auth/email/session", { email: "lock@example.com", code: wrongCode });
  }
  assert.equal(last.status, 429);
  assert.equal(last.data.error, "locked");
  const blocked = await app.request("POST", "/api/auth/email/session", { email: "lock@example.com", code: code });
  assert.equal(blocked.status, 429);
});

test("email OTP is delivered through configured SMTP mailer", async t => {
  const smtp = await fakeSmtp(t);
  const app = await start(t, {
    SMTP_HOST: "127.0.0.1", SMTP_PORT: String(smtp.port), SMTP_SECURE: "none",
    SMTP_USER: "login@example.com", SMTP_PASS: "secret-pass", SMTP_FROM: "义乌AI圈 <login@example.com>"
  });
  const sent = await app.request("POST", "/api/auth/email/send", { email: "buyer@example.com" });
  assert.equal(sent.status, 200);
  assert.equal(sent.data.demoCode, undefined, "真实发信时不得回显验证码");
  assert.equal(smtp.mails.length, 1);
  assert.match(smtp.mails[0].rcpt.join(" "), /buyer@example\.com/);
  const decodedParts = [];
  let run = "";
  const flush = () => { if (run.length >= 16) { try { decodedParts.push(Buffer.from(run, "base64").toString("utf8")); } catch (e) {} } run = ""; };
  for (const line of smtp.mails[0].data.split(/\r\n/)) {
    if (/^[A-Za-z0-9+/=]+$/.test(line) && line.length >= 8) run += line.trim();
    else flush();
  }
  flush();
  const body = decodedParts.join("\n") + "\n" + smtp.mails[0].data;
  const at = body.indexOf("验证码是");
  assert.ok(at >= 0, "邮件正文应包含验证码说明");
  const m = /(\d{6})/.exec(body.slice(at, at + 80));
  assert.ok(m, "邮件正文应包含 6 位验证码");
  const login = await app.request("POST", "/api/auth/email/session", { email: "buyer@example.com", code: m[1] });
  assert.equal(login.status, 200);
  assert.equal(login.data.user.email, "buyer@example.com");
});
