"use strict";

/**
 * 义乌AI圈 — 站点服务 + 业务接口
 * 运行时：Node.js 20+，仅使用内置模块，无外部依赖。
 *
 * 数据持久化在 DATA_DIR/db.json（默认 ./data），包含：
 *   用户与密码（scrypt）、个人主页、社区帖子 / 点赞 / 收藏 / 评论、商家认证申请、运营后台数据。
 */

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const net = require("node:net");
const { createAliyunSms } = require("./lib/aliyun-sms");
const { validAdminDoc, validMerchant } = require("./lib/admin-document");
const installEvents = require("./lib/events");
const installPartners = require("./lib/partners");
const installOrders = require("./lib/orders");
const { createMailer } = require("./lib/mailer");
const { createStore } = require("./lib/store");
const adminSeed = require("./lib/admin-seed");
const { loadDirectory } = require("./lib/yiwugo");

/* ------------------------------------------------------------------ 配置 */

function loadSecrets() {
  try {
    const file = path.join(__dirname, "secrets.json");
    if (!fs.existsSync(file)) return {};
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (err) {
    return {};
  }
}

const SECRETS = loadSecrets();

function conf(name) {
  const fromEnv = process.env[name];
  if (fromEnv !== undefined && fromEnv !== "") return String(fromEnv);
  if (SECRETS[name] !== undefined && SECRETS[name] !== "") return String(SECRETS[name]);
  return "";
}

const PORT = Number(conf("PORT") || 8000);
const HOST = conf("HOST") || "127.0.0.1";
const NODE_ENV = (conf("NODE_ENV") || "development").toLowerCase();
const IS_PRODUCTION = NODE_ENV === "production";
const TRUST_PROXY = conf("TRUST_PROXY") === "1";
const TRUSTED_PROXY_IPS = new Set((conf("TRUSTED_PROXY_IPS") || "127.0.0.1,::1").split(",").map(normalizeIp));
const ADMIN_ALLOWED_IPS_SETTING = conf("ADMIN_ALLOWED_IPS").trim();
const ADMIN_ALLOWED_IPS = ADMIN_ALLOWED_IPS_SETTING.split(",").map(normalizeIp).filter(Boolean);
const adminAllowedAddresses = new net.BlockList();
for (const ip of ADMIN_ALLOWED_IPS) {
  const family = net.isIP(ip);
  if (family) adminAllowedAddresses.addAddress(ip, family === 6 ? "ipv6" : "ipv4");
}
function normalizeIp(ip) { return String(ip).trim().replace(/^::ffff:/, ""); }
function trustedProxy(req) { return TRUST_PROXY && TRUSTED_PROXY_IPS.has(normalizeIp(req.socket.remoteAddress)); }

/* 静态目录：显式配置优先；否则有 public/ 用 public/，没有就用项目根目录。 */
const STATIC_DIR = path.resolve(
  conf("STATIC_DIR") ||
  (fs.existsSync(path.join(__dirname, "public")) ? path.join(__dirname, "public") : __dirname)
);
const DATA_DIR = path.resolve(conf("DATA_DIR") || path.join(__dirname, "data"));

const WAG_BASE_URL = (conf("WAG_BASE_URL") || "https://pay.watcha.cn").replace(/\/+$/, "");
const WAG_API_KEY = conf("WAG_API_KEY").trim();
const WAG_ENTITLEMENT_ID = (conf("WAG_BASIC_ENTITLEMENT_ID") || conf("WAG_ENTITLEMENT_ID") || "ent_01m9m4x4349v5djm4zec6qtjaf").trim();
const WAG_PREMIUM_ENTITLEMENT_ID = (conf("WAG_PREMIUM_ENTITLEMENT_ID") || "ent_01m9m50xz0gxbfhpxy6py39zch").trim();
const CERT_PLANS = {
  basic: { id: "basic", name: "基础会员", price: "199", durationLabel: "1 个月", entitlementId: WAG_ENTITLEMENT_ID },
  premium: { id: "premium", name: "高级会员", price: "999", durationLabel: "1 个月", entitlementId: WAG_PREMIUM_ENTITLEMENT_ID }
};
const CERT_PRICE = CERT_PLANS.basic.price;

const store = createStore(DATA_DIR);
const db = function () { return store.data; };
const yiwugoDirectory = loadDirectory(DATA_DIR);
function persistYiwugoWeights() {
  const file = path.join(DATA_DIR, "yiwugo-weights.json");
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(yiwugoDirectory.weightsMap()));
  fs.renameSync(tmp, file);
}

/* 会话密钥：未配置时生成一次并写入数据目录，保证重启后登录态仍有效。 */
const SESSION_SECRET_CONFIGURED = Boolean(conf("SESSION_SECRET"));
const SESSION_SECRET = conf("SESSION_SECRET") || (function () {
  const file = path.join(DATA_DIR, ".session-secret");
  try {
    if (fs.existsSync(file)) return fs.readFileSync(file, "utf8").trim();
    const s = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(file, s, { mode: 0o600 });
    return s;
  } catch (err) {
    return crypto.randomBytes(32).toString("hex");
  }
})();

const SESSION_TTL_SECONDS = 30 * 24 * 3600;
const SHORT_TTL_SECONDS = 12 * 3600;
const ADMIN_TTL_SECONDS = 8 * 3600;
const COOKIE_NAME = "ywai_sid";
const ADMIN_COOKIE = "ywai_admin";
const adminSessions = new Map();
/* COOKIE_SECURE：1 强制 Secure，0 关闭，留空则按请求是否 HTTPS 自动判断。 */
const COOKIE_SECURE = conf("COOKIE_SECURE") || (IS_PRODUCTION ? "1" : "");

/* api：真实短信；demo：本地演示（验证码显示在页面上，生产环境禁止）；off：暂不开放会员登录（还没开通短信时上线用） */
const SMS_MODE = (conf("SMS_MODE") || (IS_PRODUCTION ? "api" : "demo")).toLowerCase();
const DEMO_CODE = conf("DEMO_CODE");
const SMS_PROVIDER = (conf("SMS_PROVIDER") || "http").toLowerCase();
const SMS_SEND_URL = conf("SMS_SEND_URL").trim();
const SMS_VERIFY_URL = conf("SMS_VERIFY_URL").trim();
const SMS_ALIYUN_ACCESS_KEY_ID = conf("ALIBABA_CLOUD_ACCESS_KEY_ID").trim();
const SMS_ALIYUN_ACCESS_KEY_SECRET = conf("ALIBABA_CLOUD_ACCESS_KEY_SECRET").trim();
const SMS_ALIYUN_SIGN_NAME = conf("SMS_SIGN_NAME").trim();
const SMS_ALIYUN_TEMPLATE_CODE = conf("SMS_TEMPLATE_CODE").trim();
const SMS_ALIYUN_SCHEME_NAME = conf("SMS_SCHEME_NAME").trim();
const SMS_ALIYUN_CONFIGURED = Boolean(SMS_ALIYUN_ACCESS_KEY_ID && SMS_ALIYUN_ACCESS_KEY_SECRET && SMS_ALIYUN_SIGN_NAME && SMS_ALIYUN_TEMPLATE_CODE);
const aliyunSms = SMS_MODE === "api" && SMS_PROVIDER === "aliyun" && SMS_ALIYUN_CONFIGURED
  ? createAliyunSms({
      accessKeyId: SMS_ALIYUN_ACCESS_KEY_ID,
      accessKeySecret: SMS_ALIYUN_ACCESS_KEY_SECRET,
      signName: SMS_ALIYUN_SIGN_NAME,
      templateCode: SMS_ALIYUN_TEMPLATE_CODE,
      schemeName: SMS_ALIYUN_SCHEME_NAME
    })
  : null;

/* 生产的活动链接、二维码和邮件链接统一使用配置的站点源。 */
const PUBLIC_URL_SETTING = conf("PUBLIC_URL").trim();
function siteOrigin(value) {
  if (!/^https?:\/\//i.test(value) || value.length > 300) return "";
  try {
    const url = new URL(value);
    return url.pathname === "/" && !url.username && !url.password && !url.search && !url.hash ? url.origin : "";
  } catch {
    return "";
  }
}
const PUBLIC_URL = siteOrigin(PUBLIC_URL_SETTING);

/* 发邮件（报名后把邀请函发到报名人邮箱）；不配 SMTP_HOST 就不发 */
const mailer = createMailer({
  host: conf("SMTP_HOST"), port: conf("SMTP_PORT"), secure: conf("SMTP_SECURE"),
  user: conf("SMTP_USER"), pass: conf("SMTP_PASS"), from: conf("SMTP_FROM")
});

const ADMIN_USER = conf("ADMIN_USER");
const ADMIN_PASS = conf("ADMIN_PASS");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8"
};

/* 只对外暴露页面与 assets/，防止 server.js、data/、secrets.json 被直接下载。 */
const STATIC_ALLOW = /^\/(?:[A-Za-z0-9_-]+\.html|favicon\.ico|robots\.txt|llms\.txt|sitemap\.xml|assets\/[A-Za-z0-9_./-]+)$/;

/* ------------------------------------------------------------------ 工具 */

function sendJSON(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
    "Cache-Control": "no-store"
  });
  res.end(payload);
}

function fail(res, status, error, message) {
  return sendJSON(res, status, { ok: false, error: error, message: message || "", msg: message || "" });
}

function readBody(req, limit) {
  const max = limit || 65536;
  return new Promise(function (resolve, reject) {
    let size = 0;
    let exceeded = false;
    const chunks = [];
    req.on("data", function (chunk) {
      if (exceeded) return;
      size += chunk.length;
      if (size > max) {
        exceeded = true;
        chunks.length = 0;
        reject(new Error("body_too_large"));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", function () {
      if (exceeded) return;
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) return resolve({});
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return reject(new Error("invalid_json"));
        resolve(parsed);
      } catch (err) {
        reject(new Error("invalid_json"));
      }
    });
    req.on("error", reject);
  });
}

function parseCookies(req) {
  const out = {};
  (req.headers.cookie || "").split(";").forEach(function (part) {
    const idx = part.indexOf("=");
    if (idx < 0) return;
    const key = part.slice(0, idx).trim();
    if (!key) return;
    try {
      out[key] = decodeURIComponent(part.slice(idx + 1).trim());
    } catch (err) {
      out[key] = "";
    }
  });
  return out;
}

function setCookie(res, name, value, maxAge) {
  const parts = [name + "=" + encodeURIComponent(value), "Path=/", "HttpOnly", "SameSite=Lax"];
  if (maxAge !== null) parts.push("Max-Age=" + maxAge);
  const req = res.req;
  const https = Boolean(req && (req.socket.encrypted || (trustedProxy(req) && String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https")));
  if (COOKIE_SECURE === "1" || (COOKIE_SECURE !== "0" && https)) parts.push("Secure");
  const prev = res.getHeader("Set-Cookie");
  const list = prev ? [].concat(prev) : [];
  list.push(parts.join("; "));
  res.setHeader("Set-Cookie", list);
}

function sign(payloadObj) {
  const payload = Buffer.from(JSON.stringify(payloadObj), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
  return payload + "." + sig;
}

function unsign(token, ttlSeconds) {
  if (!token || token.indexOf(".") < 0) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const expected = crypto.createHmac("sha256", SESSION_SECRET).update(parts[0]).digest("base64url");
  const a = Buffer.from(parts[1]);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let data;
  try {
    data = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
  } catch (err) {
    return null;
  }
  if (!data || !Number.isSafeInteger(data.i) || data.i > Date.now() || data.i <= 0) return null;
  if (Date.now() - data.i > ttlSeconds * 1000) return null;
  return data;
}

function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(String(pw), salt, 32);
  return "scrypt$" + salt.toString("hex") + "$" + key.toString("hex");
}

function checkPassword(pw, stored) {
  if (!stored || stored.indexOf("scrypt$") !== 0) return false;
  const parts = stored.split("$");
  if (parts.length !== 3 || !/^[0-9a-f]{32}$/.test(parts[1]) || !/^[0-9a-f]{64}$/.test(parts[2])) return false;
  try {
    const key = crypto.scryptSync(String(pw), Buffer.from(parts[1], "hex"), 32);
    const expect = Buffer.from(parts[2], "hex");
    return key.length === expect.length && crypto.timingSafeEqual(key, expect);
  } catch (err) {
    return false;
  }
}

function safeEqual(a, b) {
  const x = crypto.createHash("sha256").update(String(a)).digest();
  const y = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

function userIdFor(phone) {
  return "u_" + crypto.createHash("sha256").update("ywai:" + phone).digest("hex").slice(0, 24);
}

function maskPhone(phone) {
  return String(phone).replace(/^(\d{3})\d{4}(\d{4})$/, "$1****$2");
}

function isValidPhone(phone) {
  return /^1[3-9]\d{9}$/.test(String(phone || ""));
}

function toneFor(phone) {
  let sum = 0;
  for (let i = 0; i < phone.length; i++) sum += phone.charCodeAt(i);
  return (sum % 3) + 1;
}

function str(v, max) {
  const s = String(v == null ? "" : v).trim();
  return [...s].slice(0, max).join("");
}

function clientIp(req, requireForwarded = false) {
  const direct = normalizeIp(req.socket.remoteAddress || "");
  if (!trustedProxy(req)) return direct;
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",").map(normalizeIp);
  if (!forwarded.every(ip => net.isIP(ip))) return requireForwarded ? "" : direct;
  const chain = forwarded.concat(direct);
  while (chain.length > 1 && TRUSTED_PROXY_IPS.has(chain[chain.length - 1])) chain.pop();
  return chain[chain.length - 1];
}

function adminIpAllowed(req) {
  if (!ADMIN_ALLOWED_IPS.length) return true;
  const ip = clientIp(req, true);
  const family = net.isIP(ip);
  return family !== 0 && adminAllowedAddresses.check(ip, family === 6 ? "ipv6" : "ipv4");
}

/* 简单的内存限流：key -> [时间戳] */
const hits = new Map();
function rateLimited(key, max, windowMs) {
  const now = Date.now();
  const list = (hits.get(key) || []).filter(function (t) { return now - t < windowMs; });
  if (list.length >= max) {
    hits.set(key, list);
    return true;
  }
  list.push(now);
  hits.set(key, list);
  return false;
}
setInterval(function () {
  const now = Date.now();
  adminSessions.forEach((expires, id) => { if (expires <= now) adminSessions.delete(id); });
  otps.forEach((entry, phone) => { if (entry.exp <= now) otps.delete(phone); });
  emailOtps.forEach((entry, email) => { if (entry.exp <= now) emailOtps.delete(email); });
  hits.forEach(function (list, key) {
    if (!list.length || now - list[list.length - 1] > 3600e3) hits.delete(key);
  });
}, 600e3).unref();

/* ------------------------------------------------------------------ 用户 */

const founderId="u_46bc2a441869f0fdea59636c";
const publicNumbers=new Map();
function assignNumber(uid){
  if(publicNumbers.has(uid))return publicNumbers.get(uid);
  const registry=db().publicNumbers;
  let number="10001";
  if(uid!==founderId){
    do {number=String(crypto.randomInt(10000000,100000000));} while(registry[number]);
  }
  if(registry[number] && registry[number]!==uid)throw Error("Public number conflict");
  registry[number]=uid;
  publicNumbers.set(uid,number);
  return number;
}
function initNumbers(){
  db().publicNumbers ||= {};
  for(const [number,uid] of Object.entries(db().publicNumbers))publicNumbers.set(uid,number);
  const count=publicNumbers.size;
  for(const uid of Object.keys(db().users))assignNumber(uid);
  if(publicNumbers.size!==count)store.flushSync();
}
function ensureUser(phone) {
  const id = userIdFor(phone);
  const users = db().users;
  let isNew = false;
  if (!users[id]) {
    users[id] = {
      id: id,
      phone: phone,
      nickname: "义乌新朋友" + phone.slice(-4),
      tone: toneFor(phone),
      pwHash: "",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      onboarded: false
    };
    assignNumber(id);
    isNew = true;
    store.save();
  }
  return { user: users[id], isNew: isNew };
}

function avatarKey(uid) {
  const image=db().profiles[uid]?.avatar;
  if (!image || !DATA_IMG.test(image)) return "";
  return crypto.createHash("sha256").update(uid).update(image).digest("hex").slice(0,24);
}
function publicMe(u) {

  return {
    userId: u.id,
    avatarKey: avatarKey(u.id),
    phone: maskPhone(u.phone),
    mobile: u.phone,
    email: u.email || "",
    nickname: u.nickname,
    tone: u.tone || 1,
    hasPassword: Boolean(u.pwHash),
    onboarded: u.onboarded !== false,
    createdAt: u.createdAt
  };
}

const EMAIL_RE = /^[^\s@<>()",;:\\]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,24}$/;
function normalizeEmail(v) { return String(v == null ? "" : v).trim().toLowerCase().slice(0, 254); }
function isValidEmail(email) { return EMAIL_RE.test(email); }
function userIdForEmail(email) {
  return "u_" + crypto.createHash("sha256").update("ywai-email:" + email).digest("hex").slice(0, 24);
}
function ensureEmailUser(email) {
  const id = userIdForEmail(email);
  const users = db().users;
  let isNew = false;
  if (!users[id]) {
    const local = email.split("@")[0].replace(/[^\w.-]/g, "").slice(0, 20);
    users[id] = {
      id: id,
      phone: "",
      email: email,
      nickname: local || "义乌新朋友",
      tone: toneFor(email),
      pwHash: "",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      onboarded: false
    };
    assignNumber(id);
    isNew = true;
    store.save();
  }
  return { user: users[id], isNew: isNew };
}

function currentUser(req) {
  const data = unsign(parseCookies(req)[COOKIE_NAME], SESSION_TTL_SECONDS);
  if (!data) return null;
  let user = null;
  if (data.p && isValidPhone(data.p)) user = db().users[userIdFor(data.p)];
  else if (data.e && isValidEmail(data.e)) user = db().users[userIdForEmail(data.e)];
  else return null;
  if (!user || user.status === "frozen") return null;
  return user;
}

function startSession(res, user, remember) {
  const payload = user.phone ? { p: user.phone, i: Date.now() } : { e: user.email, i: Date.now() };
  setCookie(res, COOKIE_NAME, sign(payload), remember === false ? SHORT_TTL_SECONDS : SESSION_TTL_SECONDS);
}

/* 验证码与锁定，进程内存即可（5 分钟有效）。 */
const otps = new Map();   // phone -> { code, exp, sentAt }
const emailOtps = new Map(); // email -> { code, exp, sentAt }
const guards = new Map(); // phone -> { code, pw, lockUntil }

function guardOf(phone) {
  return guards.get(phone) || { code: 0, pw: 0, lockUntil: 0 };
}

function invalidCode(res, phone, message) {
  const guard = guardOf(phone);
  const fails = (guard.code || 0) + 1;
  if (fails >= 5) {
    guards.set(phone, Object.assign({}, guard, { code: 0, lockUntil: Date.now() + 60e3 }));
    return fail(res, 429, "locked", "连续 5 次输入错误，已锁定 60 秒");
  }
  guards.set(phone, Object.assign({}, guard, { code: fails }));
  return fail(res, 401, "invalid_code", message || ("验证码不正确，还可尝试 " + (5 - fails) + " 次"));
}

async function postForm(url, fields) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields).toString(),
    signal: AbortSignal.timeout(10000)
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch (err) { data = null; }
  return { status: res.status, data: data, text: text };
}

/* ----------------------------------------------------- 爱猹收 权益查询 */

async function fetchAccess(userId, planId) {
  const plan = CERT_PLANS[planId] || CERT_PLANS.basic;
  if (!WAG_API_KEY || !plan.entitlementId) return { ok: false, code: "payment_not_configured" };
  let res;
  try {
    res = await fetch(WAG_BASE_URL + "/v1/entitlements/access", {
      method: "POST",
      headers: { "Authorization": "Bearer " + WAG_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ entitlement_id: plan.entitlementId, user_id: userId }),
      signal: AbortSignal.timeout(10000)
    });
  } catch (err) {
    return { ok: false, code: "payment_unreachable" };
  }
  let data = null;
  try { data = await res.json(); } catch (err) { data = null; }
  if (res.status < 200 || res.status >= 300 || !data) {
    return { ok: false, code: "payment_unavailable", status: res.status };
  }
  const externalUrl = function (value) {
    try {
      const u = new URL(String(value));
      return u.protocol === "https:" || u.protocol === "http:" || (u.protocol === "alipays:" && u.hostname === "platformapi") ? u.toString() : "";
    } catch (err) {
      return "";
    }
  };
  const purchaseUrl = data.purchase && externalUrl(data.purchase.url);
  const qrCodeUrl = data.purchase && externalUrl(data.purchase.qr_code_url);
  const purchase = purchaseUrl ? { url: purchaseUrl, qrCodeUrl: qrCodeUrl } : null;
  return {
    ok: true,
    access: data.access || "unavailable",
    planId: plan.id,
    entitlement: data.entitlement || null,
    purchase: purchase,
    reason: data.reason || null
  };
}

/* ------------------------------------------------------------- 社区数据 */

// The public community page also renders nine built-in posts.
function publicPostIds() {
  return new Set(db().posts.filter(p => !p.hidden).map(p => p.id).concat(
    Array.from({ length: 9 }, (_, index) => "p" + index)
  ));
}

function canInteractWithPost(id) {
  return /^p[0-8]$/.test(id) || db().posts.some(p => p.id === id && !p.hidden);
}

const communityKeys=new WeakMap();
function communityIdentity(uid) {
  const publicId=publicNumbers.get(uid);
  const profile=db().profiles[uid];
  if(!publicId || !profile?.avatar)return {publicId};
  let cached=communityKeys.get(profile);
  if(!cached || cached.image!==profile.avatar){
    cached={image:profile.avatar,key:avatarKey(uid)};
    communityKeys.set(profile,cached);
  }
  return {publicId,avatarKey:cached.key};
}
function publicPost(p) {
  const author = db().users[p.uid];
  return {
    id: p.id,
    uid: p.uid,
    ...communityIdentity(p.uid),
    name: author ? author.nickname : p.name,
    tone: author ? author.tone : 1,
    title: p.title,
    body: p.body,
    tag: p.tag,
    at: p.at,
    hasProfile: Boolean(author || db().profiles[p.uid])
  };
}

function reactionSummary(viewerId, visibleIds) {
  const out = {};
  const all = db().reactions;
  Object.keys(all).forEach(function (id) {
    if (!visibleIds.has(id)) return;
    const r = all[id];
    out[id] = {
      likes: r.likes.length,
      marks: r.marks.length,
      liked: viewerId ? r.likes.indexOf(viewerId) >= 0 : false,
      marked: viewerId ? r.marks.indexOf(viewerId) >= 0 : false
    };
  });
  return out;
}

function commentsSummary(visibleIds) {
  const out = {};
  const all = db().comments;
  Object.keys(all).forEach(function (id) {
    if (!visibleIds.has(id)) return;
    out[id] = all[id].map(function (c) {
      const author = db().users[c.uid];
      return { id: c.id, ...communityIdentity(c.uid), tone:author?.tone, name: author ? author.nickname : c.name, text: c.text, at: c.at };
    });
  });
  return out;
}

function sameDay(a, b) {
  const x = new Date(a), y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}

/* ------------------------------------------------------------- 个人主页 */

const DATA_IMG = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

const contacts = require("./assets/js/contacts.js");
function cleanProfile(src, user) {
  const p = src && typeof src === "object" ? src : {};
  const img = function (v) { return typeof v === "string" && DATA_IMG.test(v) && v.length < 900000 ? v : ""; };
  const tone = Number(p.tone);
  return {
    nickname: str(p.nickname, 14) || user.nickname,
    role: str(p.role, 20),
    city: str(p.city, 20),
    tagline: str(p.tagline, 40),
    bio: str(p.bio, 200),
    theme: ["paper", "ink", "red", "teal"].indexOf(p.theme) >= 0 ? p.theme : "paper",
    tone: tone >= 1 && tone <= 3 ? tone : user.tone || 1,
    video: (() => {
      try {
        const u = new URL(str(p.video, 600));
        if (u.protocol === "https:" && !u.username && !u.password && !u.port &&
            /(^|\.)(1688\.com|alicdn\.com|douyin\.com|bilibili\.com|b23\.tv|youtube\.com|youtu\.be|yiwuai\.homes|yiwugo\.com)$/i.test(u.hostname)) return u.href;
      } catch {}
      return "";
    })(),
    avatar: img(p.avatar),
    ...Object.fromEntries(contacts.fields.map(k=>[k,contacts.normalize(k,p[k])])),
    publicPhone: p.publicPhone === true && Boolean(p.phone),
    publicWechat: p.publicWechat === true && Boolean(str(p.wechat,30)),
    phone: /^(?:1[3-9]\d{9}|\+[1-9]\d{6,14})$/.test(p.phone) ? String(p.phone) : "",
    wechat: str(p.wechat, 30),
    joined: /^\d{4}-\d{2}-\d{2}$/.test(p.joined) ? p.joined : new Date(user.createdAt).toISOString().slice(0, 10),
    updated: new Date().toISOString().slice(0, 10),
    tags: (Array.isArray(p.tags) ? p.tags : []).map(function (t) { return str(t, 12); }).filter(Boolean).slice(0, 8),
    doing: (Array.isArray(p.doing) ? p.doing : []).slice(0, 3).map(function (d) {
      return { t: str(d && d.t, 24), d: str(d && d.d, 90) };
    }).filter(function (d) { return d.t; }),
    gallery: (Array.isArray(p.gallery) ? p.gallery : []).slice(0, 6).map(function (g) {
      return {
        src: img(g && g.src),
        label: str(g && g.label, 60) || "现场照片",
        glyph: str(g && g.glyph, 1) || "照",
        tone: ["ink", "red", "teal"].indexOf(g && g.tone) >= 0 ? g.tone : "ink"
      };
    })
  };
}

/* ------------------------------------------------------------- 运营后台 */

const RETIRED_ADMIN_PASSWORD = "ywai2026";
const DOC_LABELS = { plans: "方案", orders: "订单", merchants: "商家", products: "AI 工具", articles: "资讯" };

function day(ts) {
  const d = new Date(ts || Date.now());
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

/* 启动时：没有后台数据就写入初始内容；旧版数据做一次迁移。 */
function initAdminDoc() {
  const d = db();
  if (!d.admin) {
    d.admin = adminSeed.seed({ demo: !IS_PRODUCTION });
    d.adminRev = 1;
  }
  const doc = adminSeed.migrate(d.admin);
  doc.settings = doc.settings || {};
  const legacy = doc.settings.admin || {};
  /* 旧版把后台口令明文存在 settings.admin.pass：转成哈希后删除明文 */
  if (legacy.pass && String(legacy.pass) !== RETIRED_ADMIN_PASSWORD) {
    if (!d.adminAuth) {
      d.adminAuth = { user: str(legacy.user, 32) || "admin", name: str(legacy.name, 20) || "管理员", pwHash: hashPassword(String(legacy.pass)), ver: 1, updatedAt: Date.now() };
    }
  }
  doc.settings.admin = { name: str(legacy.name, 20) || "管理员" };
  /* 旧版的演示用户 / 演示帖子不再使用，后台改读真实数据 */
  doc.users = [];
  doc.posts = [];
  if (Array.isArray(doc.settings.ticker) && doc.settings.ticker.some(function (t) { return /今日新帖 46|认证商家 128/.test(t); })) {
    doc.settings.ticker = [];
  }
  if (!d.adminRev) d.adminRev = 1;
  if (!Array.isArray(d.audit)) d.audit = [];
  store.save();
}

function adminAccount() {
  const a = db().adminAuth;
  if (ADMIN_USER && ADMIN_PASS) return { user: ADMIN_USER, name: (a && a.name) || "管理员", source: "env", ver: 0 };
  if (a && a.pwHash) return { user: a.user, name: a.name || "管理员", source: "db", ver: a.ver || 1 };
  return { user: "", name: "管理员", source: "unset", ver: 0 };
}

function checkAdminLogin(user, pass) {
  const acc = adminAccount();
  if (acc.source === "unset" || pass === RETIRED_ADMIN_PASSWORD || !safeEqual(user, acc.user)) return false;
  if (acc.source === "env") return safeEqual(pass, ADMIN_PASS);
  if (acc.source === "db") return checkPassword(pass, db().adminAuth.pwHash);
  return false;
}

/* 后台会话绑定账号与口令版本：改密码后旧会话全部失效。 */
function adminSession(req) {
  if (!adminIpAllowed(req)) return null;
  const data = unsign(parseCookies(req)[ADMIN_COOKIE], ADMIN_TTL_SECONDS);
  if (!data || !data.a || !data.s || !(adminSessions.get(data.s) > Date.now())) return null;
  const acc = adminAccount();
  if (data.a !== acc.user || Number(data.v || 0) !== acc.ver) return null;
  return acc;
}

function issueAdminSession(res, acc) {
  const id = crypto.randomBytes(24).toString("base64url");
  adminSessions.set(id, Date.now() + ADMIN_TTL_SECONDS * 1000);
  setCookie(res, ADMIN_COOKIE, sign({ a: acc.user, v: acc.ver, s: id, i: Date.now() }), ADMIN_TTL_SECONDS);
}

function isAdmin(req) {
  return Boolean(adminSession(req));
}

function publicAccount(acc) {
  return { user: acc.user, name: acc.name, source: acc.source };
}

function audit(req, action, detail, who) {
  const acc = who ? null : adminSession(req);
  db().audit.unshift({
    at: Date.now(),
    user: who || (acc ? acc.user : "—"),
    ip: clientIp(req),
    action: action,
    detail: String(detail || "").slice(0, 400)
  });
  if (db().audit.length > 500) db().audit.length = 500;
  store.save();
}

function nameIn(list, id) {
  const it = list.find(function (z) { return z && z.id === id; });
  return (it && (it.name || it.title || it.userName || it.id)) || id;
}

/* 对比保存前后的后台数据，生成一句人能看懂的变更摘要。 */
function diffDoc(a, b) {
  const parts = [];
  Object.keys(DOC_LABELS).forEach(function (k) {
    const x = Array.isArray(a && a[k]) ? a[k] : [];
    const y = Array.isArray(b && b[k]) ? b[k] : [];
    const mx = new Map(x.map(function (i) { return [i && i.id, JSON.stringify(i)]; }));
    const my = new Map(y.map(function (i) { return [i && i.id, JSON.stringify(i)]; }));
    let add = 0, del = 0, mod = 0;
    const names = [];
    my.forEach(function (v, id) {
      if (!mx.has(id)) { add++; names.push(nameIn(y, id)); }
      else if (mx.get(id) !== v) { mod++; names.push(nameIn(y, id)); }
    });
    mx.forEach(function (v, id) {
      if (!my.has(id)) { del++; names.push(nameIn(x, id)); }
    });
    if (add || del || mod) {
      parts.push(DOC_LABELS[k] + (add ? " 新增 " + add : "") + (mod ? " 修改 " + mod : "") + (del ? " 删除 " + del : "") +
        "（" + names.slice(0, 3).join("、") + (names.length > 3 ? " 等" : "") + "）");
    }
  });
  const other = { settings: "站点设置", dicts: "字典", stats: "统计数据" };
  Object.keys(other).forEach(function (k) {
    if (JSON.stringify(a && a[k]) !== JSON.stringify(b && b[k])) parts.push(other[k]);
  });
  return parts.join("；");
}

/* 保存前清洗：用户与帖子是实时数据，不随整库保存；口令字段一律丢弃。 */
function cleanDoc(doc, prev) {
  const out = Object.assign({}, doc);
  out.users = [];
  out.posts = [];
  out.merchants = (Array.isArray(doc.merchants) ? doc.merchants : []).filter(function (m) { return m && !m.live; });
  out.settings = Object.assign({}, doc.settings || {});
  out.settings.admin = { name: str(out.settings.admin && out.settings.admin.name, 20) || (prev && prev.settings && prev.settings.admin && prev.settings.admin.name) || "管理员" };
  return out;
}

function siteToggles() {
  const s = db().admin && db().admin.settings;
  return Object.assign({ register: true, comment: true, showPrice: true, merchantApply: true, maintenance: false }, (s && s.toggles) || {});
}

function approvedMerchants() {
  const doc = db().admin;
  if (!doc || !Array.isArray(doc.merchants)) return null;
  return doc.merchants.filter(function (m) { return m && m.status === "approved"; }).length;
}

function memberStatus(u) {
  if (u.status === "frozen") return "frozen";
  if (u.status === "expired") return "expired";
  if (u.expire && (u.plan || "free") !== "free" && new Date(u.expire + "T23:59:59").getTime() < Date.now()) return "expired";
  return "active";
}

function adminMembers() {
  const d = db();
  const count = {};
  d.posts.forEach(function (p) { count[p.uid] = (count[p.uid] || 0) + 1; });
  return Object.keys(d.users).map(function (k) { return d.users[k]; })
    .sort(function (a, b) { return b.createdAt - a.createdAt; })
    .map(function (u) {
      return {
        id: u.id, name: u.nickname, phone: u.phone, plan: u.plan || "free", status: memberStatus(u),
        joined: day(u.createdAt), expire: u.expire || "", spend: u.spend || 0, posts: count[u.id] || 0,
        tone: u.tone || 1, note: u.note || "", live: true
      };
    });
}

function adminPostList() {
  const d = db();
  return d.posts.map(function (p) {
    const author = d.users[p.uid];
    const r = d.reactions[p.id];
    return {
      id: p.id, author: author ? author.nickname : p.name, authorId: p.uid, tag: p.tag, title: p.title, body: p.body,
      likes: r ? r.likes.length : 0, comments: (d.comments[p.id] || []).length, reports: 0,
      status: p.hidden ? "hidden" : "normal", date: day(p.at), live: true
    };
  });
}

const ZONE_KEYS = [["北下朱", "beixiazhu"], ["青口", "qingkou"], ["廿三里", "niansanli"], ["佛堂", "fotang"], ["商贸城", "tradecity"], ["篁园", "tradecity"]];
function zoneKey(text) {
  const hit = ZONE_KEYS.find(function (z) { return String(text || "").indexOf(z[0]) >= 0; });
  return hit ? hit[1] : "tradecity";
}

function adminApplications() {
  const d = db();
  return Object.keys(d.applications).map(function (k) { return d.applications[k]; })
    .filter(function (a) { return a.status !== "approved"; })
    .map(function (a) {
      const u = d.users[a.userId];
      return {
        id: "AP-" + a.userId.slice(2, 10), appUid: a.userId, name: a.shopName, stall: a.stallNo,
        zone: zoneKey(a.zone), zoneName: a.zone, owner: a.contactName, phone: u ? u.phone : "", wechat: a.wechat,
        tags: [], intro: a.intro || "", level: "normal", minOrder: "1 件", leadTime: "当天", hours: "08:30 - 17:30",
        license: "", certExpire: "", verified: false, status: a.status === "rejected" ? "rejected" : "pending",
        rejectReason: a.rejectReason || "", featured: false, weight: 60, views: 0, leads: 0,
        joined: day(a.submittedAt), updated: day(a.submittedAt), live: true
      };
    });
}

function liveData() {
  return { members: adminMembers(), posts: adminPostList(), applications: adminApplications() };
}

function cleanMerchant(src, base) {
  const m = Object.assign({}, base || {}, src || {});
  const tags = Array.isArray(m.tags) ? m.tags : String(m.tags || "").split(/[、,，\s]+/);
  return {
    id: base && base.id, name: str(m.name, 40), stall: str(m.stall, 24), zone: str(m.zone, 20) || "tradecity",
    zoneName: str(m.zoneName, 30), owner: str(m.owner, 20), phone: str(m.phone, 20), wechat: str(m.wechat, 40),
    tags: tags.map(function (t) { return str(t, 12); }).filter(Boolean).slice(0, 6), intro: str(m.intro, 200),
    level: ["diamond", "gold", "normal"].indexOf(m.level) >= 0 ? m.level : "normal",
    minOrder: str(m.minOrder, 20), leadTime: str(m.leadTime, 20), hours: str(m.hours, 30),
    license: str(m.license, 30), certExpire: str(m.certExpire, 10), verified: true, status: "approved",
    rejectReason: "", featured: Boolean(m.featured), weight: Number(m.weight) || 60, views: 0, leads: 0,
    joined: day(), updated: day(), fromApplication: m.appUid || ""
  };
}

function nextMerchantId(list) {
  let max = 0;
  list.forEach(function (m) {
    const n = parseInt(String(m.id || "").replace(/\D/g, ""), 10);
    if (!isNaN(n) && n > max) max = n;
  });
  return "M-" + String(max + 1).padStart(3, "0");
}

const MAINTENANCE_HTML = "<!DOCTYPE html><html lang=\"zh-CN\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">" +
  "<title>维护中 · 义乌AI圈</title><body style=\"margin:0;min-height:100vh;display:grid;place-items:center;background:#f6f3ec;color:#17150f;" +
  "font:16px/1.8 'PingFang SC','Microsoft YaHei',system-ui,sans-serif\"><div style=\"max-width:420px;padding:40px 28px;text-align:center\">" +
  "<div style=\"display:inline-grid;place-items:center;width:64px;height:64px;border:2px solid #c8381e;border-radius:50%;color:#c8381e;" +
  "font-weight:700;transform:rotate(-8deg);margin-bottom:18px\">维护</div><h1 style=\"margin:0 0 8px;font-size:24px\">站点维护中</h1>" +
  "<p style=\"margin:0;color:rgba(23,21,15,.6)\">我们正在升级服务，稍后回来看看。</p></div></body></html>";

/* ------------------------------------------------------------- 静态资源 */

function serveStatic(req, res, pathname) {
  if (req.method !== "GET" && req.method !== "HEAD") return fail(res, 405, "method_not_allowed");
  let rel;
  try {
    rel = decodeURIComponent(pathname);
  } catch (err) {
    return fail(res, 400, "bad_path");
  }
  if (rel === "/" || rel === "") rel = "/index.html";
  if (rel === "/admin.html" && !adminIpAllowed(req)) return fail(res, 403, "admin_ip_denied", "当前网络无法访问后台");

  const notFound = function () {
    const page = path.join(STATIC_DIR, "404.html");
    if (fs.existsSync(page)) {
      res.writeHead(404, { "Content-Type": MIME[".html"], "Cache-Control": "no-store" });
      return fs.createReadStream(page).pipe(res);
    }
    res.writeHead(404, { "Content-Type": MIME[".html"], "Cache-Control": "no-store" });
    res.end("<!DOCTYPE html><meta charset=\"utf-8\"><title>404</title><p style=\"font:16px/1.8 system-ui;padding:48px\">页面不存在。<a href=\"/\">回首页</a></p>");
  };

  if (!STATIC_ALLOW.test(rel) || rel.indexOf("..") >= 0) return notFound();

  if (/\.html$/.test(rel) && rel !== "/admin.html" && siteToggles().maintenance && !isAdmin(req)) {
    res.writeHead(503, { "Content-Type": MIME[".html"], "Cache-Control": "no-store", "Retry-After": "600" });
    return res.end(MAINTENANCE_HTML);
  }

  const filePath = path.resolve(STATIC_DIR, "." + rel);
  if (!filePath.startsWith(STATIC_DIR + path.sep)) return notFound();

  fs.stat(filePath, function (err, stat) {
    if (err || !stat.isFile()) return notFound();
    const ext = path.extname(filePath).toLowerCase();
    const type = MIME[ext] || "application/octet-stream";
    if(ext===".html" && rel!=="/admin.html" && rel!=="/404.html"){
      const htmlTag='W/"world1620-'+stat.size+'-'+Math.floor(stat.mtimeMs)+'"';
      if(req.headers["if-none-match"]===htmlTag){
        res.writeHead(304,{ETag:htmlTag,"Cache-Control":"no-cache"});return res.end();
      }
      return fs.readFile(filePath,"utf8",(error,html)=>{
        if(error)return notFound();
        const world=["/login.html","/certify.html","/legal.html"].includes(rel)?"":'<link rel="stylesheet" href="/assets/world.css?v=1620"><script defer src="/assets/js/world.js?v=1620"></script>';
        const wx=conf("OWNER_WECHAT")||"";
        const doc=html.replace('data-wx=""', /^[a-zA-Z0-9_-]{5,32}$/.test(wx)?'data-wx="'+wx+'"':'data-wx=""').replace("community.js?v=12141","community.js?v=1612").replace("</head>",world+'<script src="/assets/js/traffic.js?v=1612" defer></script></head>');
        res.writeHead(200,{"Content-Type":type,"Cache-Control":"no-cache",ETag:htmlTag,"Content-Length":Buffer.byteLength(doc)});
        res.end(req.method==="HEAD"?undefined:doc);
      });
    }
    const etag = 'W/"' + stat.size.toString(16) + "-" + Math.floor(stat.mtimeMs).toString(16) + '"';
    const hasVersion = /(?:[?&])v=[A-Za-z0-9._-]+(?:&|$)/.test(req.url || "");
    const versionedAsset = hasVersion && (ext === ".css" || ext === ".js");
    const cache = ext === ".html" ? "no-cache" :
      versionedAsset ? "public, max-age=31536000, immutable" :
      ext === ".css" || ext === ".js" ? "no-cache" : "public, max-age=86400";
    if (req.headers["if-none-match"] === etag) {
      res.writeHead(304, { ETag: etag, "Cache-Control": cache });
      return res.end();
    }
    res.writeHead(200, { "Content-Type": type, "Content-Length": stat.size, "Cache-Control": cache, "ETag": etag });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(filePath).pipe(res);
  });
}

/* ------------------------------------------------------------------ 路由 */

const routes = [];
function route(method, pattern, opts, handler) {
  if (typeof opts === "function") { handler = opts; opts = {}; }
  routes.push({ method: method, pattern: pattern, opts: opts, handler: handler });
}

async function withBody(req, res, limit) {
  try {
    return await readBody(req, limit);
  } catch (err) {
    fail(res, err.message === "body_too_large" ? 413 : 400, err.message === "body_too_large" ? "too_large" : "invalid_request",
      err.message === "body_too_large" ? "内容太大了" : "请求格式不正确");
    return null;
  }
}

/* --- 基础 --- */
route("GET", "/api/health", function (req, res) {
  sendJSON(res, 200, { ok: true, service: "yiwu-ai-circle", time: Date.now() });
});

route("GET", "/api/stats", function (req, res) {
  const d = db();
  const now = Date.now();
  sendJSON(res, 200, {
    ok: true,
    users: Object.keys(d.users).length,
    posts: d.posts.length,
    postsToday: d.posts.filter(function (p) { return !p.hidden && sameDay(p.at, now); }).length,
    merchants: approvedMerchants()
  });
});

route("GET", "/api/yiwugo/merchants", function (req, res) {
  if (rateLimited("yiwugo:" + clientIp(req), 300, 60000)) return fail(res, 429, "too_frequent", "请求太频繁，请稍后再试");
  const url = new URL(req.url, "http://127.0.0.1");
  const out = yiwugoDirectory.search({
    q: url.searchParams.get("q") || "",
    zone: url.searchParams.get("zone") || "",
    page: Number(url.searchParams.get("page") || 1),
    size: Number(url.searchParams.get("size") || 24)
  });
  sendJSON(res, 200, Object.assign({ ok: true }, out));
});

route("GET", "/api/admin/yiwugo/weights", function (req, res) {
  if (!isAdmin(req)) return fail(res, 401, "unauthorized", "请先登录后台");
  const weights = yiwugoDirectory.weightsMap();
  sendJSON(res, 200, { ok: true, weights: weights, count: Object.keys(weights).length });
});

route("POST", "/api/admin/yiwugo/weights", async function (req, res) {
  if (!isAdmin(req)) return fail(res, 401, "unauthorized", "请先登录后台");
  const body = await withBody(req, res);
  if (!body) return;
  const id = str(body.id, 40);
  if (!Number.isSafeInteger(body.weight) || body.weight < 0 || body.weight > 999) {
    return fail(res, 400, "invalid_weight", "权重必须是 0–999 的整数");
  }
  const row = yiwugoDirectory.setWeight(id, body.weight);
  if (!row) return fail(res, 404, "not_found", "未找到该店铺");
  persistYiwugoWeights();
  audit(req, "调整义乌购商家权重", row.name + " → " + row.weight);
  sendJSON(res, 200, { ok: true, id: row.id, weight: row.weight });
});

route("GET", "/api/cert/config", function (req, res) {
  sendJSON(res, 200, {
    ok: true,
    price: CERT_PRICE,
    currency: "CNY",
    configured: Boolean(WAG_API_KEY && WAG_ENTITLEMENT_ID),
    plans: Object.keys(CERT_PLANS).map(function (id) {
      const plan = CERT_PLANS[id];
      return { id: plan.id, name: plan.name, price: plan.price, durationLabel: plan.durationLabel, configured: Boolean(WAG_API_KEY && plan.entitlementId) };
    }),
    smsMode: SMS_MODE
  });
});

const LOGIN_CLOSED_MESSAGE = "会员登录暂未开放。活动报名不需要登录，扫码就能报名";

/* --- 登录：发送验证码 --- */
route("POST", "/api/auth/send", async function (req, res) {
  const body = await withBody(req, res);
  if (!body) return;
  if (SMS_MODE === "off") return fail(res, 503, "login_closed", LOGIN_CLOSED_MESSAGE);
  if (IS_PRODUCTION && SMS_MODE !== "api") return fail(res, 503, "sms_not_configured", "生产环境未启用真实短信");
  const phone = str(body.phone, 20).replace(/\s|-/g, "");
  if (!isValidPhone(phone)) return fail(res, 400, "invalid_phone", "请输入有效的 11 位手机号");

  const rec = otps.get(phone);
  if (rec && (rec.sending || rec.verifying)) return fail(res, 429, "too_frequent", "验证码请求正在处理");
  if (rec && Date.now() - rec.sentAt < 60e3) {
    return fail(res, 429, "too_frequent", "请求过于频繁，请 " + Math.ceil((60e3 - (Date.now() - rec.sentAt)) / 1000) + " 秒后再试");
  }
  if (rateLimited("send:" + clientIp(req), 10, 3600e3)) {
    return fail(res, 429, "too_frequent", "今天发送次数太多了，请稍后再试");
  }

  if (SMS_MODE === "api") {
    if (SMS_PROVIDER === "aliyun" ? !aliyunSms : !SMS_SEND_URL) return fail(res, 503, "sms_not_configured", "短信通道未配置");
    const pending = { sending: true, exp: Date.now() + 15e3 };
    otps.set(phone, pending);
    try {
      if (SMS_PROVIDER === "aliyun") {
        await aliyunSms.send(phone);
        otps.set(phone, { code: "", exp: Date.now() + 300e3, sentAt: Date.now() });
        return sendJSON(res, 200, { ok: true, expire: 300 });
      }
      const r = await postForm(SMS_SEND_URL, { phone: phone });
      if (r.status >= 200 && r.status < 300 && r.data && r.data.ok === true) {
        otps.set(phone, { code: "", exp: Date.now() + 300e3, sentAt: Date.now() });
        return sendJSON(res, 200, { ok: true, expire: 300 });
      }
      return fail(res, 502, "sms_failed", (r.data && r.data.msg) || "验证码发送失败");
    } catch (err) {
      return fail(res, 502, "sms_failed", "验证码发送失败");
    } finally {
      if (otps.get(phone) === pending) otps.delete(phone);
    }
  }

  const code = DEMO_CODE || String(crypto.randomInt(100000, 1000000));
  otps.set(phone, { code: code, exp: Date.now() + 300e3, sentAt: Date.now() });
  sendJSON(res, 200, { ok: true, expire: 300, demoCode: code, message: "演示模式：验证码为 " + code });
});

/* --- 登录：验证码换会话 --- */
route("POST", "/api/auth/session", async function (req, res) {
  const body = await withBody(req, res);
  if (!body) return;
  if (SMS_MODE === "off") return fail(res, 503, "login_closed", LOGIN_CLOSED_MESSAGE);
  if (IS_PRODUCTION && SMS_MODE !== "api") return fail(res, 503, "sms_not_configured", "生产环境未启用真实短信");
  const phone = str(body.phone, 20).replace(/\s|-/g, "");
  const code = str(body.code, 10);
  if (!isValidPhone(phone)) return fail(res, 400, "invalid_phone", "请输入有效的 11 位手机号");
  if (!/^\d{6}$/.test(code)) return fail(res, 400, "invalid_code", "请输入 6 位数字验证码");

  const g = guardOf(phone);
  if (g.lockUntil > Date.now()) {
    return fail(res, 429, "locked", "尝试次数过多，请 " + Math.ceil((g.lockUntil - Date.now()) / 1000) + " 秒后再试");
  }
  if (rateLimited("code-ip:" + clientIp(req), 30, 600e3)) {
    return fail(res, 429, "too_frequent", "验证尝试过多，请稍后再试");
  }

  const challenge = otps.get(phone);
  if (!challenge || challenge.sending || challenge.exp <= Date.now()) return fail(res, 400, "no_code", "请重新获取验证码");
  if (challenge.verifying) return fail(res, 429, "too_frequent", "验证码正在验证中");
  challenge.verifying = true;
  try {
    if (SMS_MODE === "api") {
      if (SMS_PROVIDER === "aliyun") {
        if (!aliyunSms) return fail(res, 503, "sms_not_configured", "短信通道未配置");
        try {
          if (!await aliyunSms.verify(phone, code)) return invalidCode(res, phone);
        } catch (err) {
          return fail(res, 502, "sms_failed", "验证服务暂不可用");
        }
      } else {
        if (!SMS_VERIFY_URL) return fail(res, 503, "sms_not_configured", "短信通道未配置");
        try {
          const r = await postForm(SMS_VERIFY_URL, { phone: phone, code: code });
          const invalid = (r.data && r.data.ok === false) || r.status === 400 || r.status === 401 || r.status === 403;
          if (invalid) {
            return invalidCode(res, phone, (r.data && (r.data.msg || r.data.message)) || "验证码不正确");
          }
          if (r.status < 200 || r.status >= 300 || !r.data || r.data.ok !== true) {
            return fail(res, 502, "sms_failed", "验证服务暂不可用");
          }
        } catch (err) {
          return fail(res, 502, "sms_failed", "验证服务暂不可用");
        }
      }
    } else {
      const rec = otps.get(phone);
      if (!rec) return fail(res, 400, "no_code", "请先获取验证码");
      if (Date.now() > rec.exp) {
        otps.delete(phone);
        return fail(res, 400, "expired", "验证码已过期，请重新获取");
      }
      if (!/^\d{6}$/.test(code)) return fail(res, 400, "invalid_code", "请输入 6 位数字验证码");
      if (code !== rec.code) {
        return invalidCode(res, phone);
      }
    }

    const existing = db().users[userIdFor(phone)];
    if (!existing && siteToggles().register === false) {
      return fail(res, 403, "register_closed", "暂停新用户注册，已有账号可正常登录");
    }
    if (existing && existing.status === "frozen") {
      return fail(res, 403, "frozen", "账号已被冻结，如有疑问请联系运营");
    }
    otps.delete(phone);
    guards.set(phone, Object.assign({}, g, { code: 0 }));
    const r = ensureUser(phone);
    startSession(res, r.user, body.remember);
    sendJSON(res, 200, { ok: true, isNew: r.isNew || r.user.onboarded === false, user: publicMe(r.user) });
  } finally { challenge.verifying = false; }
});

/* --- 登录：邮箱验证码（与短信无关，SMS_MODE=off 时仍可用，前提是已配置发信邮箱） --- */
route("POST", "/api/auth/email/send", async function (req, res) {
  const body = await withBody(req, res);
  if (!body) return;
  const email = normalizeEmail(body.email);
  if (!isValidEmail(email)) return fail(res, 400, "invalid_email", "请输入有效的邮箱地址");
  const rec = emailOtps.get(email);
  if (rec && Date.now() - rec.sentAt < 60e3) {
    return fail(res, 429, "too_frequent", "请求过于频繁，请 " + Math.ceil((60e3 - (Date.now() - rec.sentAt)) / 1000) + " 秒后再试");
  }
  if (rateLimited("email-send:" + clientIp(req), 10, 3600e3)) {
    return fail(res, 429, "too_frequent", "今天发送次数太多了，请稍后再试");
  }
  const code = String(crypto.randomInt(100000, 1000000));
  if (!mailer.configured) {
    if (IS_PRODUCTION) return fail(res, 503, "email_not_configured", "邮箱登录尚未开通，请稍后再试");
    emailOtps.set(email, { code: code, exp: Date.now() + 300e3, sentAt: Date.now() });
    return sendJSON(res, 200, { ok: true, expire: 300, demoCode: code, message: "演示模式：验证码为 " + code });
  }
  try {
    await mailer.send({
      to: email,
      subject: "义乌AI圈登录验证码",
      text: "您的登录验证码是：" + code + "\n\n5 分钟内有效，请勿告诉他人。如果不是您本人操作，请忽略这封邮件。\n\n义乌AI圈",
      html: "<div style=\"font-family:-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;font-size:15px;line-height:1.8;color:#1f2a44\">" +
        "<p>您的登录验证码是：<b style=\"font-size:22px;letter-spacing:4px\">" + code + "</b></p>" +
        "<p>5 分钟内有效，请勿告诉他人。如果不是您本人操作，请忽略这封邮件。</p><p>义乌AI圈</p></div>"
    });
  } catch (err) {
    return fail(res, 502, "email_failed", "验证码发送失败，请稍后再试");
  }
  emailOtps.set(email, { code: code, exp: Date.now() + 300e3, sentAt: Date.now() });
  sendJSON(res, 200, { ok: true, expire: 300 });
});

route("POST", "/api/auth/email/session", async function (req, res) {
  const body = await withBody(req, res);
  if (!body) return;
  const email = normalizeEmail(body.email);
  const code = str(body.code, 10);
  if (!isValidEmail(email)) return fail(res, 400, "invalid_email", "请输入有效的邮箱地址");
  if (!/^\d{6}$/.test(code)) return fail(res, 400, "invalid_code", "请输入 6 位数字验证码");
  const guardKey = "email:" + email;
  const g = guardOf(guardKey);
  if (g.lockUntil > Date.now()) {
    return fail(res, 429, "locked", "尝试次数过多，请 " + Math.ceil((g.lockUntil - Date.now()) / 1000) + " 秒后再试");
  }
  if (rateLimited("email-code-ip:" + clientIp(req), 30, 600e3)) {
    return fail(res, 429, "too_frequent", "验证尝试过多，请稍后再试");
  }
  const rec = emailOtps.get(email);
  if (!rec) return fail(res, 400, "no_code", "请先获取验证码");
  if (Date.now() > rec.exp) {
    emailOtps.delete(email);
    return fail(res, 400, "expired", "验证码已过期，请重新获取");
  }
  if (code !== rec.code) return invalidCode(res, guardKey);
  const existing = db().users[userIdForEmail(email)];
  if (!existing && siteToggles().register === false) {
    return fail(res, 403, "register_closed", "暂停新用户注册，已有账号可正常登录");
  }
  if (existing && existing.status === "frozen") {
    return fail(res, 403, "frozen", "账号已被冻结，如有疑问请联系运营");
  }
  emailOtps.delete(email);
  guards.set(guardKey, Object.assign({}, g, { code: 0 }));
  const r = ensureEmailUser(email);
  startSession(res, r.user, body.remember);
  sendJSON(res, 200, { ok: true, isNew: r.isNew || r.user.onboarded === false, user: publicMe(r.user) });
});

/* --- 登录：密码 --- */
route("POST", "/api/auth/password", async function (req, res) {
  const body = await withBody(req, res);
  if (!body) return;
  if (SMS_MODE === "off") return fail(res, 503, "login_closed", LOGIN_CLOSED_MESSAGE);
  const phone = str(body.phone, 20).replace(/\s|-/g, "");
  const pw = String(body.password || "");
  if (!isValidPhone(phone)) return fail(res, 400, "invalid_phone", "请输入有效的 11 位手机号");

  const g = guardOf(phone);
  if (g.lockUntil > Date.now()) {
    return fail(res, 429, "locked", "账号已临时锁定，请 " + Math.ceil((g.lockUntil - Date.now()) / 1000) + " 秒后再试");
  }
  const user = db().users[userIdFor(phone)];
  if (!user || !user.pwHash) {
    return fail(res, 400, "no_password", "该手机号尚未设置密码，请先用验证码登录");
  }
  if (user.status === "frozen") return fail(res, 403, "frozen", "账号已被冻结，如有疑问请联系运营");
  if (!checkPassword(pw, user.pwHash)) {
    const fails = (g.pw || 0) + 1;
    if (fails >= 5) {
      guards.set(phone, Object.assign({}, g, { pw: 0, lockUntil: Date.now() + 300e3 }));
      return fail(res, 429, "locked", "连续 5 次密码错误，账号锁定 5 分钟");
    }
    guards.set(phone, Object.assign({}, g, { pw: fails }));
    return fail(res, 401, "bad_password", "密码不正确，还可尝试 " + (5 - fails) + " 次");
  }
  guards.set(phone, Object.assign({}, g, { pw: 0 }));
  startSession(res, user, body.remember);
  sendJSON(res, 200, { ok: true, user: publicMe(user) });
});

route("GET",/^\/api\/community\/avatar\/([1-9]\d{4,7})\/([0-9a-f]{24})$/,function(req,res,m){
  const uid=db().publicNumbers[m[1]];
  if(!uid || communityIdentity(uid).avatarKey!==m[2])return fail(res,404,"not_found");
  const [meta,data]=db().profiles[uid].avatar.split(",");
  res.writeHead(200,{"Content-Type":meta.slice(5,-7),"Cache-Control":"public, max-age=3600"});
  res.end(Buffer.from(data,"base64"));
});
route("GET", "/api/auth/avatar", function(req,res,m,url){
  const user=currentUser(req);
  const key=user && avatarKey(user.id);
  if (!key || key!==url.searchParams.get("v")) return fail(res,404,"not_found");
  const [meta,data]=db().profiles[user.id].avatar.split(",");
  res.writeHead(200,{"Content-Type":meta.slice(5,-7),"Cache-Control":"private, max-age=86400","Vary":"Cookie"});
  res.end(Buffer.from(data,"base64"));
});
route("GET", "/api/auth/session", function (req, res) {
  const user = currentUser(req);
  if (!user) return fail(res, 401, "unauthorized");
  sendJSON(res, 200, { ok: true, user: publicMe(user) });
});

/* --- 修改昵称 / 设置密码 --- */
route("PATCH", "/api/auth/me", async function (req, res) {
  const user = currentUser(req);
  if (!user) return fail(res, 401, "unauthorized", "请先登录");
  const body = await withBody(req, res);
  if (!body) return;
  if (body.nickname !== undefined) {
    const nick = str(body.nickname, 30);
    if (nick.length < 2 || nick.length > 14) return fail(res, 400, "invalid_nickname", "昵称 2-14 个字");
    user.nickname = nick;
  }
  if (body.tone !== undefined) {
    const tone = Number(body.tone);
    if (tone >= 1 && tone <= 3) user.tone = tone;
  }
  if (body.password) {
    const pw = String(body.password);
    if (pw.length < 8 || !/[a-zA-Z]/.test(pw) || !/\d/.test(pw)) {
      return fail(res, 400, "weak_password", "密码至少 8 位，需同时包含字母和数字");
    }
    user.pwHash = hashPassword(pw);
  }
  user.onboarded = true;
  user.updatedAt = Date.now();
  store.save();
  sendJSON(res, 200, { ok: true, user: publicMe(user) });
});

route("POST", "/api/auth/logout", function (req, res) {
  setCookie(res, COOKIE_NAME, "", 0);
  sendJSON(res, 200, { ok: true });
});

/* --- 社区：帖子 --- */
const translateCommunity = require("./lib/community-translate");
route("POST","/api/posts/translate",async function(req,res){
  if(rateLimited("translate:"+clientIp(req),120,60000)) return fail(res,429,"too_frequent");
  const b=await withBody(req,res,32768);
  if(!b)return;
  if(!["en","zh"].includes(b.lang)||!Array.isArray(b.texts)||!b.texts.length||b.texts.length>16)
    return fail(res,400,"invalid_request");
  const visible=publicPostIds();
  const allowed=new Set();
  for(const post of db().posts)if(!post.hidden){allowed.add(post.title);allowed.add(post.body);}
  for(const id of visible)for(const c of db().comments[id]||[])allowed.add(c.text);
  if(!b.texts.every(x=>typeof x==="string" && x.trim() && allowed.has(x)))return fail(res,400,"unknown_post");
  try{
    sendJSON(res,200,{ok:true,texts:await translateCommunity(b.texts,b.lang)});
  }catch(e){fail(res,503,"translation_unavailable");}
});

route("GET", "/api/posts", function (req, res) {
  const user = currentUser(req);
  const visibleIds = publicPostIds();
  sendJSON(res, 200, {
    ok: true,
    posts: db().posts.filter(function (p) { return !p.hidden; }).slice(0, 200).map(publicPost),
    reactions: reactionSummary(user && user.id, visibleIds),
    comments: commentsSummary(visibleIds)
  });
});

route("POST", "/api/posts", async function (req, res) {
  const user = currentUser(req);
  if (!user) return fail(res, 401, "unauthorized", "发帖需要先登录");
  if (rateLimited("post:" + user.id, 10, 600e3)) return fail(res, 429, "too_frequent", "发得太快了，歇一会儿再发");
  const body = await withBody(req, res);
  if (!body) return;
  const title = str(body.title, 60);
  const text = str(body.body, 400);
  const tag = str(body.tag, 8) || "闲聊";
  if (title.length < 2) return fail(res, 400, "invalid_title", "再多写几个字吧");
  const post = {
    id: "s" + Date.now().toString(36) + crypto.randomBytes(3).toString("hex"),
    uid: user.id,
    name: user.nickname,
    title: title,
    body: text,
    tag: tag,
    at: Date.now()
  };
  db().posts.unshift(post);
  if (db().posts.length > 5000) db().posts.length = 5000;
  store.save();
  sendJSON(res, 200, { ok: true, post: publicPost(post) });
});

route("DELETE", /^\/api\/posts\/([A-Za-z0-9_-]{1,40})$/, function (req, res, m) {
  const user = currentUser(req);
  if (!user) return fail(res, 401, "unauthorized", "请先登录");
  const list = db().posts;
  const idx = list.findIndex(function (p) { return p.id === m[1]; });
  if (idx < 0) return fail(res, 404, "not_found", "帖子不存在");
  if (list[idx].uid !== user.id) return fail(res, 403, "forbidden", "只能删除自己的帖子");
  list.splice(idx, 1);
  delete db().reactions[m[1]];
  delete db().comments[m[1]];
  store.save();
  sendJSON(res, 200, { ok: true });
});

route("POST", /^\/api\/posts\/([A-Za-z0-9_-]{1,40})\/react$/, async function (req, res, m) {
  const user = currentUser(req);
  if (!user) return fail(res, 401, "unauthorized", "请先登录");
  const body = await withBody(req, res);
  if (!body) return;
  const kind = body.kind === "mark" ? "marks" : body.kind === "like" ? "likes" : null;
  if (!kind) return fail(res, 400, "invalid_request");
  if (!canInteractWithPost(m[1])) return fail(res, 404, "not_found", "帖子不存在");
  const all = db().reactions;
  const r = all[m[1]] || (all[m[1]] = { likes: [], marks: [] });
  const idx = r[kind].indexOf(user.id);
  if (idx >= 0) r[kind].splice(idx, 1);
  else r[kind].push(user.id);
  store.save();
  sendJSON(res, 200, {
    ok: true,
    likes: r.likes.length,
    marks: r.marks.length,
    liked: r.likes.indexOf(user.id) >= 0,
    marked: r.marks.indexOf(user.id) >= 0
  });
});

route("POST", /^\/api\/posts\/([A-Za-z0-9_-]{1,40})\/comments$/, async function (req, res, m) {
  const user = currentUser(req);
  if (!user) return fail(res, 401, "unauthorized", "请先登录");
  if (siteToggles().comment === false) return fail(res, 403, "comment_closed", "评论功能暂时关闭");
  if (rateLimited("cmt:" + user.id, 20, 600e3)) return fail(res, 429, "too_frequent", "评论太频繁了，稍后再试");
  const body = await withBody(req, res);
  if (!body) return;
  const text = str(body.text, 120);
  if (!text) return fail(res, 400, "empty", "评论不能为空");
  if (!canInteractWithPost(m[1])) return fail(res, 404, "not_found", "帖子不存在");
  const all = db().comments;
  const list = all[m[1]] || (all[m[1]] = []);
  const c = { id: "c" + Date.now().toString(36) + crypto.randomBytes(2).toString("hex"), uid: user.id, name: user.nickname, text: text, at: Date.now() };
  list.unshift(c);
  if (list.length > 200) list.length = 200;
  store.save();
  sendJSON(res, 200, { ok: true, comment: { id: c.id, ...communityIdentity(user.id), tone:user.tone, name: user.nickname, text: c.text, at: c.at } });
});

/* --- 个人主页 --- */
route("GET", "/api/profiles", function (req, res, m, url) {
  const byPhone = url.searchParams.get("u");
  const byId = url.searchParams.get("id");
  const viewer = currentUser(req);
  let uid = "";
  if (byId && /^u_[a-f0-9]{24}$/.test(byId)) uid = byId;
  else if (byId && /^[1-9]\d{4,7}$/.test(byId)) uid=db().publicNumbers[byId] || "";
  else if (byId) return fail(res,404,"not_found");
  else if (byPhone && isValidPhone(byPhone)) uid = userIdFor(byPhone);
  else if (viewer) uid = viewer.id;
  if (!uid) return fail(res, 400, "invalid_request");

  const isOwner = Boolean(viewer && viewer.id === uid);
  let profile = db().profiles[uid] || null;
  /* Legacy contacts remain private until explicitly published. */
  if (profile && !isOwner) profile = Object.assign({}, profile, { phone: profile.publicPhone === true ? profile.phone : "", wechat: profile.publicWechat === true ? profile.wechat : "" });
  const author = db().users[uid];
  const posts = db().posts.filter(function (p) { return p.uid === uid && !p.hidden; }).slice(0, 50).map(publicPost);
  const reactions = db().reactions;
  const likes = posts.reduce(function (s, p) { return s + ((reactions[p.id] && reactions[p.id].likes.length) || 0); }, 0);
  sendJSON(res, 200, {
    ok: true,
    uid: uid,
    isOwner: isOwner,
    publicId: author ? publicNumbers.get(uid) : null,
    exists: Boolean(author),
    member: author ? { nickname: author.nickname, tone: author.tone, joined: new Date(author.createdAt || Date.now()).toISOString().slice(0,10) } : null,
    profile: profile,
    posts: posts,
    likes: likes,
    me: isOwner ? publicMe(viewer) : null
  });
});

route("PUT", "/api/profiles/me", { limit: 6 * 1024 * 1024 }, async function (req, res) {
  const user = currentUser(req);
  if (!user) return fail(res, 401, "unauthorized", "请先登录");
  const body = await withBody(req, res, 6 * 1024 * 1024);
  if (!body) return;
  const profile = cleanProfile(body.profile, user);
  const oldItems=db().profiles[user.id]?.gallery||[];
  const used=new Set();
  for(const [i,item] of profile.gallery.entries()){
    const raw=body.profile.gallery[i]||{};
    const old=oldItems.find(x=>x.pid && x.pid===raw.pid && !used.has(x.pid));
    if(old)used.add(old.pid);
    if(raw.listed===true){
      const min=Number(raw.moq||0);
      if(!item.src||!str(raw.label,60)||!Number.isSafeInteger(min)||min<0||min>99999999)
        return fail(res,400,"invalid_product","请检查商品名称和起订量");
      Object.assign(item,{listed:true,pid:old?.pid||crypto.randomBytes(8).toString("hex"),moq:min,
        description:str(raw.description,600),enName:str(raw.enName,120),enDesc:str(raw.enDesc,1200)});
    }else if(old){
      Object.assign(item,{listed:false,pid:old.pid,moq:old.moq,description:old.description,enName:old.enName,enDesc:old.enDesc});
    }
  }
  for (const k of [...contacts.fields,"phone"]) {
    if(body.profile && String(body.profile[k]||"").trim() && !profile[k]) return fail(res,400,"invalid_contact","请检查联系方式");
  }
  const prev = db().profiles[user.id];
  if(prev && body.profile)for(const key of ["yiwugo","chinagoods"]){
    if(!(key in body.profile))profile[key]=prev[key]||"";
  }
  if(prev && body.profile && !("publicPhone" in body.profile)){
    for(const k of [...contacts.fields,"publicPhone","publicWechat"])profile[k]=prev[k];
    if(profile.phone!==prev.phone)profile.publicPhone=false;
    if(profile.wechat!==prev.wechat)profile.publicWechat=false;
  }
  if (prev && prev.joined) profile.joined = prev.joined;
  db().profiles[user.id] = profile;
  if (profile.nickname.length >= 2) user.nickname = profile.nickname;
  user.tone = profile.tone;
  user.onboarded = true;
  user.updatedAt = Date.now();
  store.save();
  sendJSON(res, 200, { ok: true, profile: profile, user: publicMe(user) });
});

/* --- 商家认证 --- */
route("POST", "/api/cert/apply", async function (req, res) {
  const user = currentUser(req);
  if (!user) return fail(res, 401, "unauthorized", "请先登录");
  if (siteToggles().merchantApply === false) return fail(res, 403, "apply_closed", "商家入驻申请暂时关闭");
  const body = await withBody(req, res);
  if (!body) return;
  const shopName = str(body.shopName, 80);
  const zone = str(body.zone, 40);
  const stallNo = str(body.stallNo, 48);
  const contactName = str(body.contactName, 40);
  const wechat = str(body.wechat, 64);
  const intro = str(body.intro, 400);
  const planId = body.planId === "premium" ? "premium" : "basic";

  if (shopName.length < 2 || shopName.length > 40) return fail(res, 400, "invalid_shop", "商家名称需 2–40 字");
  if (!zone) return fail(res, 400, "invalid_zone", "请选择所在区域");
  if (stallNo.length < 1 || stallNo.length > 24) return fail(res, 400, "invalid_stall", "请填写铺位号");
  if (contactName.length < 2 || contactName.length > 20) return fail(res, 400, "invalid_contact", "请填写联系人姓名");
  if (!/^[A-Za-z0-9_-]{4,32}$/.test(wechat)) return fail(res, 400, "invalid_wechat", "微信号需 4–32 位字母、数字、下划线或减号");
  if (intro.length > 200) return fail(res, 400, "invalid_intro", "简介最多 200 字");

  const prev = db().applications[user.id];
  const record = {
    userId: user.id,
    phone: maskPhone(user.phone),
    shopName: shopName,
    zone: zone,
    stallNo: stallNo,
    contactName: contactName,
    wechat: wechat,
    intro: intro,
    planId: planId,
    status: prev && prev.status === "approved" ? "approved" : "pending",
    submittedAt: Date.now()
  };
  db().applications[user.id] = record;
  store.save();
  sendJSON(res, 200, { ok: true, application: record });
});

route("GET", "/api/cert/status", async function (req, res) {
  const user = currentUser(req);
  if (!user) return fail(res, 401, "unauthorized", "请先登录");
  const application = db().applications[user.id] || null;
  const planId = application && CERT_PLANS[application.planId] ? application.planId : "basic";
  const plan = CERT_PLANS[planId];
  const access = await fetchAccess(user.id, planId);
  if (!access.ok) {
    return sendJSON(res, access.code === "payment_not_configured" ? 503 : 502, {
      ok: false,
      error: access.code,
      message: access.code === "payment_not_configured" ? "支付通道未配置" : "支付服务暂不可用，请稍后再试",
      application: application,
      planId: planId
    });
  }
  sendJSON(res, 200, {
    ok: true,
    user: { userId: user.id, phone: maskPhone(user.phone) },
    price: plan.price,
    access: access.access,
    planId: plan.id,
    plan: { id: plan.id, name: plan.name, price: plan.price, durationLabel: plan.durationLabel },
    entitlement: access.entitlement,
    purchase: access.purchase,
    reason: access.reason,
    application: db().applications[user.id] || null
  });
});

/* --- 前台：站点配置与商品目录（来自运营后台） --- */
route("GET", "/api/site", function (req, res) {
  const doc = db().admin || {};
  const s = doc.settings || {};
  const viewer = currentUser(req);
  const t = siteToggles();
  const hidePrice = t.showPrice === false && !viewer;
  sendJSON(res, 200, {
    ok: true,
    settings: {
      siteName: s.siteName || "义乌AI圈",
      tagline: s.tagline || "",
      ticker: Array.isArray(s.ticker) ? s.ticker : [],
      toggles: { register: t.register !== false, comment: t.comment !== false, showPrice: t.showPrice !== false, merchantApply: t.merchantApply !== false },
      /* 短信没开通时（SMS_MODE=off）登录页显示「暂未开放」 */
      login: SMS_MODE !== "off" || mailer.configured,
      emailLogin: Boolean(mailer.configured || !IS_PRODUCTION)
    },
    dicts: doc.dicts || { zones: [], cats: [] },
    merchants: (doc.merchants || []).filter(function (m) { return m && m.status === "approved"; })
      .sort(function (a, b) { return (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || (b.weight || 0) - (a.weight || 0); })
      .map(function (m) {
        return {
          id: m.id, name: m.name, stall: m.stall, zone: m.zone, zoneName: m.zoneName, tags: m.tags || [], intro: m.intro,
          level: m.level, minOrder: m.minOrder, leadTime: m.leadTime, hours: m.hours, verified: Boolean(m.verified),
          featured: Boolean(m.featured), certExpire: m.certExpire || ""
        };
      }),
    products: (doc.products || []).filter(function (p) { return p && p.status === "on"; })
      .sort(function (a, b) { return (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || (b.weight || 0) - (a.weight || 0); })
      .map(function (p) {
        return {
          id: p.id, name: p.name, cat: p.cat, platform: p.platform, price: hidePrice ? null : p.price, unit: p.unit,
          billing: p.billing, trial: p.trial, delivery: p.delivery, langs: p.langs, vendor: p.vendor, desc: p.desc,
          badge: p.badge, featured: Boolean(p.featured)
        };
      }),
    priceHidden: hidePrice
  });
});

route("GET", /^\/api\/merchants\/([A-Za-z0-9_-]{1,20})\/contact$/, function (req, res, m) {
  const user = currentUser(req);
  if (!user) return fail(res, 401, "unauthorized", "查看联系方式需要先登录");
  if (rateLimited("contact:" + user.id, 60, 3600e3)) return fail(res, 429, "too_frequent", "查看太频繁了，稍后再试");
  const doc = db().admin || {};
  const mer = (doc.merchants || []).find(function (x) { return x.id === m[1] && x.status === "approved"; });
  if (!mer) return fail(res, 404, "not_found", "商家不存在或已下线");
  sendJSON(res, 200, { ok: true, contact: { owner: mer.owner, phone: mer.phone, wechat: mer.wechat, hours: mer.hours } });
});

/* --- 运营后台：登录与账号 --- */
route("POST", "/api/admin/login", async function (req, res) {
  const body = await withBody(req, res);
  if (!body) return;
  if (rateLimited("admin:" + clientIp(req), 8, 600e3)) return fail(res, 429, "too_frequent", "尝试次数过多，请 10 分钟后再试");
  const user = str(body.user, 64);
  if (adminAccount().source === "unset") return fail(res, 503, "admin_not_configured", "后台账号未配置");
  if (!checkAdminLogin(user, String(body.pass || ""))) {
    audit(req, "登录失败", "账号：" + (user || "（空）"), user || "—");
    return fail(res, 401, "bad_credentials", "账号或密码不正确");
  }
  const acc = adminAccount();
  issueAdminSession(res, acc);
  audit(req, "登录后台", "", acc.user);
  sendJSON(res, 200, { ok: true, account: publicAccount(acc) });
});

route("POST", "/api/admin/logout", function (req, res) {
  const data = unsign(parseCookies(req)[ADMIN_COOKIE], ADMIN_TTL_SECONDS);
  if (data && data.s) adminSessions.delete(data.s);
  setCookie(res, ADMIN_COOKIE, "", 0);
  sendJSON(res, 200, { ok: true });
});

route("POST", "/api/admin/account", async function (req, res) {
  const acc = adminSession(req);
  if (!acc) return fail(res, 401, "unauthorized", "请先登录后台");
  if (acc.source === "env") return fail(res, 409, "managed_by_env", "后台账号由服务器环境变量 ADMIN_USER / ADMIN_PASS 管理，请在服务器上修改");
  const body = await withBody(req, res);
  if (!body) return;
  if (!isAdmin(req)) return fail(res, 401, "unauthorized", "请先登录后台");
  if (rateLimited("adminpw:" + clientIp(req), 10, 600e3)) return fail(res, 429, "too_frequent", "尝试次数过多，请稍后再试");
  if (!checkAdminLogin(acc.user, String(body.current || ""))) return fail(res, 401, "bad_current", "当前密码不正确");
  const user = str(body.user, 32) || acc.user;
  const name = str(body.name, 20) || acc.name;
  const pass = String(body.pass || "");
  if (!/^[A-Za-z0-9_.-]{3,32}$/.test(user)) return fail(res, 400, "invalid_user", "账号需 3–32 位字母、数字、下划线、点或减号");
  if (pass && (pass.length < 10 || !/[A-Za-z]/.test(pass) || !/\d/.test(pass))) {
    return fail(res, 400, "weak_password", "新密码至少 10 位，且同时包含字母和数字");
  }
  if (pass && pass === RETIRED_ADMIN_PASSWORD) return fail(res, 400, "weak_password", "不能使用默认密码");
  const prev = db().adminAuth || {};
  db().adminAuth = {
    user: user,
    name: name,
    pwHash: pass ? hashPassword(pass) : prev.pwHash,
    ver: (prev.ver || 0) + 1,
    updatedAt: Date.now()
  };
  if (db().admin && db().admin.settings) {
    db().admin.settings.admin = { name: name };
    db().adminRev += 1;
  }
  store.save();
  const next = adminAccount();
  adminSessions.clear();
  issueAdminSession(res, next);
  audit(req, "修改后台账号", (user !== acc.user ? "账号 " + acc.user + " → " + user + "；" : "") + (pass ? "已更换密码；" : "") + "其他会话已失效", user);
  sendJSON(res, 200, { ok: true, account: publicAccount(next) });
});

/* --- 运营后台：整库数据（带版本号，防止多人同时编辑互相覆盖） --- */
route("GET", "/api/admin/db", function (req, res) {
  const acc = adminSession(req);
  if (!acc) return fail(res, 401, "unauthorized", "请先登录后台");
  sendJSON(res, 200, { ok: true, doc: db().admin, rev: db().adminRev, live: liveData(), account: publicAccount(acc), demoAllowed: !IS_PRODUCTION });
});

route("PUT", "/api/admin/db", { limit: 8 * 1024 * 1024 }, async function (req, res) {
  if (!isAdmin(req)) return fail(res, 401, "unauthorized", "请先登录后台");
  const body = await withBody(req, res, 8 * 1024 * 1024);
  if (!body) return;
  const doc = body.doc;
  if (!isAdmin(req)) return fail(res, 401, "unauthorized", "请先登录后台");
  if (!validAdminDoc(doc)) {
    return fail(res, 400, "invalid_doc", "数据结构不正确");
  }
  if (!Number.isSafeInteger(body.rev) || body.rev < 1) return fail(res, 400, "invalid_revision", "必须提供有效的数据版本号");
  if (body.rev !== db().adminRev) {
    return sendJSON(res, 409, {
      ok: false, error: "conflict", message: "后台数据已更新，请刷新后重新应用修改",
      rev: db().adminRev
    });
  }
  const prev = db().admin;
  const next = cleanDoc(doc, prev);
  const summary = diffDoc(prev, next);
  if (!summary) return sendJSON(res, 200, { ok: true, rev: db().adminRev, unchanged: true });
  db().admin = next;
  db().adminRev += 1;
  store.save();
  audit(req, "保存后台数据", summary);
  sendJSON(res, 200, { ok: true, rev: db().adminRev });
});

route("POST", "/api/admin/reset", function (req, res) {
  if (!isAdmin(req)) return fail(res, 401, "unauthorized", "请先登录后台");
  if (IS_PRODUCTION) return fail(res, 403, "demo_disabled", "生产环境不能恢复演示数据");
  const prev = db().admin;
  db().admin = adminSeed.seed();
  db().admin.settings.admin = { name: (prev && prev.settings && prev.settings.admin && prev.settings.admin.name) || "管理员" };
  db().adminRev += 1;
  store.save();
  audit(req, "恢复初始数据", "商家、AI 工具、资讯、方案、订单恢复为初始内容（真实用户与帖子不受影响）");
  sendJSON(res, 200, { ok: true, rev: db().adminRev });
});

route("GET", "/api/admin/audit", function (req, res) {
  if (!isAdmin(req)) return fail(res, 401, "unauthorized", "请先登录后台");
  sendJSON(res, 200, { ok: true, items: db().audit.slice(0, 200) });
});

/* --- 运营后台：真实用户 --- */
const PLAN_IDS = ["free", "pro", "studio"];

function applyMemberPatch(u, body) {
  if (body.name !== undefined) {
    const n = str(body.name, 30);
    if (n.length < 2 || n.length > 14) return "昵称 2-14 个字";
    u.nickname = n;
  }
  if (body.plan !== undefined) {
    const plans = ((db().admin && db().admin.plans) || []).map(function (p) { return p.id; });
    if ((plans.length ? plans : PLAN_IDS).indexOf(body.plan) < 0) return "订阅方案不存在";
    u.plan = body.plan;
  }
  if (body.status !== undefined) {
    if (["active", "expired", "frozen"].indexOf(body.status) < 0) return "账号状态不正确";
    u.status = body.status;
  }
  if (body.expire !== undefined) {
    if (body.expire && !/^\d{4}-\d{2}-\d{2}$/.test(body.expire)) return "到期日格式不正确";
    u.expire = body.expire || "";
  }
  if (body.spend !== undefined) u.spend = Math.max(0, Math.round(Number(body.spend) || 0));
  if (body.note !== undefined) u.note = str(body.note, 200);
  u.updatedAt = Date.now();
  return "";
}

route("POST", "/api/admin/members", async function (req, res) {
  if (!isAdmin(req)) return fail(res, 401, "unauthorized", "请先登录后台");
  const body = await withBody(req, res);
  if (!body) return;
  const phone = str(body.phone, 20).replace(/\s|-/g, "");
  if (!isValidPhone(phone)) return fail(res, 400, "invalid_phone", "请输入有效的 11 位手机号");
  const id = userIdFor(phone);
  if (db().users[id]) return fail(res, 409, "exists", "这个手机号已经注册过了");
  const u = { id: id, phone: phone, nickname: "义乌新朋友" + phone.slice(-4), tone: toneFor(phone), pwHash: "", createdAt: Date.now(), updatedAt: Date.now(), onboarded: true, createdBy: "admin" };
  const err = applyMemberPatch(u, body);
  if (err) return fail(res, 400, "invalid", err);
  db().users[id] = u;
  assignNumber(id);
  store.save();
  audit(req, "新增用户", u.nickname + "（" + maskPhone(phone) + "）");
  sendJSON(res, 200, { ok: true, member: adminMembers().find(function (x) { return x.id === id; }) });
});

route("PATCH", /^\/api\/admin\/members\/(u_[a-f0-9]{24})$/, async function (req, res, m) {
  if (!isAdmin(req)) return fail(res, 401, "unauthorized", "请先登录后台");
  const u = db().users[m[1]];
  if (!u) return fail(res, 404, "not_found", "用户不存在");
  const body = await withBody(req, res);
  if (!body) return;
  const before = { plan: u.plan || "free", status: memberStatus(u), expire: u.expire || "" };
  const err = applyMemberPatch(u, body);
  if (err) return fail(res, 400, "invalid", err);
  store.save();
  const after = { plan: u.plan || "free", status: memberStatus(u), expire: u.expire || "" };
  const changes = Object.keys(after).filter(function (k) { return before[k] !== after[k]; })
    .map(function (k) { return { plan: "方案", status: "状态", expire: "到期" }[k] + " " + (before[k] || "—") + " → " + (after[k] || "—"); });
  audit(req, after.status === "frozen" && before.status !== "frozen" ? "冻结用户" : "修改用户", u.nickname + (changes.length ? "：" + changes.join("，") : ""));
  sendJSON(res, 200, { ok: true });
});

route("DELETE", /^\/api\/admin\/members\/(u_[a-f0-9]{24})$/, function (req, res, m) {
  if (!isAdmin(req)) return fail(res, 401, "unauthorized", "请先登录后台");
  const u = db().users[m[1]];
  if (!u) return fail(res, 404, "not_found", "用户不存在");
  delete db().users[m[1]];
  delete db().shopStats?.[m[1]];
  delete db().shopInbox?.[m[1]];
  delete db().profiles[m[1]];
  store.save();
  audit(req, "删除用户", u.nickname + "（" + maskPhone(u.phone) + "），帖子保留");
  sendJSON(res, 200, { ok: true });
});

/* --- 运营后台：社区帖子 --- */
route("PATCH", /^\/api\/admin\/posts\/([A-Za-z0-9_-]{1,40})$/, async function (req, res, m) {
  if (!isAdmin(req)) return fail(res, 401, "unauthorized", "请先登录后台");
  const p = db().posts.find(function (x) { return x.id === m[1]; });
  if (!p) return fail(res, 404, "not_found", "帖子不存在");
  const body = await withBody(req, res);
  if (!body) return;
  p.hidden = body.status === "hidden";
  store.save();
  audit(req, p.hidden ? "隐藏帖子" : "恢复帖子", "「" + p.title + "」");
  sendJSON(res, 200, { ok: true });
});

route("DELETE", /^\/api\/admin\/posts\/([A-Za-z0-9_-]{1,40})$/, function (req, res, m) {
  if (!isAdmin(req)) return fail(res, 401, "unauthorized", "请先登录后台");
  const list = db().posts;
  const idx = list.findIndex(function (x) { return x.id === m[1]; });
  if (idx < 0) return fail(res, 404, "not_found", "帖子不存在");
  const p = list[idx];
  list.splice(idx, 1);
  delete db().reactions[p.id];
  delete db().comments[p.id];
  store.save();
  audit(req, "删除帖子", "「" + p.title + "」");
  sendJSON(res, 200, { ok: true });
});

/* --- 运营后台：商家认证申请 --- */
route("POST", /^\/api\/admin\/applications\/(u_[a-f0-9]{24})$/, async function (req, res, m) {
  if (!isAdmin(req)) return fail(res, 401, "unauthorized", "请先登录后台");
  const app = db().applications[m[1]];
  if (!app) return fail(res, 404, "not_found", "申请不存在");
  const body = await withBody(req, res);
  if (!body) return;
  if (!isAdmin(req)) return fail(res, 401, "unauthorized", "请先登录后台");
  if (db().applications[m[1]] !== app || app.status === "approved") return fail(res, 409, "application_changed", "申请已变更，请刷新后重试");
  if (body.action === "approve") {
    const doc = db().admin;
    const mer = cleanMerchant(Object.assign({}, body.merchant || {}, { appUid: m[1] }), {
      name: app.shopName, stall: app.stallNo, zone: zoneKey(app.zone), zoneName: app.zone, owner: app.contactName,
      phone: (db().users[m[1]] || {}).phone || "", wechat: app.wechat, intro: app.intro
    });
    mer.id = nextMerchantId(doc.merchants);
    if (!validMerchant(mer)) return fail(res, 400, "invalid_merchant", "商家字段格式不正确");
    doc.merchants.unshift(mer);
    app.status = "approved";
    app.rejectReason = "";
    app.decidedAt = Date.now();
    db().adminRev += 1;
    store.save();
    audit(req, "通过商家认证", app.shopName + " → 已上架为 " + mer.id);
    return sendJSON(res, 200, { ok: true, rev: db().adminRev, merchantId: mer.id });
  }
  if (body.action === "reject") {
    app.status = "rejected";
    app.rejectReason = str(body.reason, 120) || "资料不完整，请补充后重新提交";
    app.decidedAt = Date.now();
    store.save();
    audit(req, "拒绝商家认证", app.shopName + "：" + app.rejectReason);
    return sendJSON(res, 200, { ok: true });
  }
  fail(res, 400, "invalid_action", "操作不正确");
});

route("DELETE", /^\/api\/admin\/applications\/(u_[a-f0-9]{24})$/, function (req, res, m) {
  if (!isAdmin(req)) return fail(res, 401, "unauthorized", "请先登录后台");
  const app = db().applications[m[1]];
  if (!app) return fail(res, 404, "not_found", "申请不存在");
  delete db().applications[m[1]];
  store.save();
  audit(req, "删除认证申请", app.shopName);
  sendJSON(res, 200, { ok: true });
});

/* --- 活动报名与客资 --- */
function publicBase(req) {
  if (PUBLIC_URL) return PUBLIC_URL;
  const scheme = requestIsHttps(req) ? "https://" : "http://";
  return siteOrigin(scheme + (req.headers.host || "localhost")) || scheme + "localhost";
}
const ops = {};
const eventsModule = installEvents({ops,
  route, db, store, sendJSON, fail, withBody, isAdmin, audit, rateLimited, clientIp, isValidPhone, str,
  dataDir: DATA_DIR, publicBase, configuredPublicBase: PUBLIC_URL, mailer, currentUser
});
installPartners({ route, db, store, sendJSON, fail, withBody, isAdmin, audit, str, uploadUrl: eventsModule.uploadUrl });
require("./lib/languages")({route,withBody,rateLimited,clientIp,fail,sendJSON});
require("./lib/traffic")({ops,route,db,isAdmin,withBody,sendJSON,fail,dataDir:DATA_DIR,clientIp,rateLimited});
require("./lib/ops")({ops,route,db,store,isAdmin,audit,withBody,sendJSON,fail,dataDir:DATA_DIR,clientIp,rateLimited});
installOrders({ ops,dataDir:DATA_DIR, route, db, store, sendJSON, fail, withBody, currentUser, isAdmin, audit, rateLimited, str });

async function handleApi(req, res, pathname, url) {
  if (req.method === "OPTIONS") {
    res.writeHead(204, { "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS", "Access-Control-Allow-Headers": "Content-Type" });
    return res.end();
  }
  /* 写请求只接受同源 JSON，挡住跨站表单提交。 */
  if (req.method !== "GET" && req.method !== "HEAD") {
    const ct = String(req.headers["content-type"] || "");
    const origin = req.headers.origin;
    if (origin && req.headers.host && origin.replace(/^https?:\/\//, "") !== req.headers.host) {
      return fail(res, 403, "cross_origin", "不允许跨站请求");
    }
    if ((Number(req.headers["content-length"]) > 0 || req.headers["transfer-encoding"]) && !(req.method==="POST" && ct==="application/zip" && /^\/api\/(admin\/order-material|orders\/[\w-]{8,48}\/delivery)$/.test(pathname)) && !/^application\/json(?:\s*;|$)/i.test(ct)) {
      return fail(res, 415, "unsupported_media_type", "请使用 JSON");
    }
  }
  for (const r of routes) {
    if (r.method !== req.method) continue;
    if (typeof r.pattern === "string") {
      if (r.pattern === pathname) return r.handler(req, res, null, url);
    } else {
      const m = pathname.match(r.pattern);
      if (m) return r.handler(req, res, m, url);
    }
  }
  return fail(res, 404, "not_found");
}

function requestIsHttps(req) {
  return Boolean(req.socket.encrypted || (trustedProxy(req) && req.headers["x-forwarded-proto"] === "https"));
}

const server = http.createServer(function (req, res) {
  let url;
  try {
    url = new URL(req.url, "http://localhost");
  } catch (err) {
    return fail(res, 400, "bad_request");
  }
  const pathname = url.pathname;
  const shortProfile=/^\/([1-9]\d{4,7})$/.exec(pathname);

  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  let documentPath = pathname;
  try { documentPath = decodeURIComponent(pathname); } catch { /* 静态路由负责返回格式错误 */ }
  const profile = !!shortProfile || documentPath === "/profile.html" || documentPath === "/admin.html";
  const images = "img-src 'self' data: blob:" + (profile ? " https:" : "");
  res.setHeader("Content-Security-Policy", [
    "default-src 'self'", "base-uri 'self'", "object-src 'none'", "frame-ancestors 'self'", "form-action 'self'",
    "script-src 'self'", "style-src 'self' 'unsafe-inline'", images,
    "connect-src 'self' https://api.exchangerate-api.com https://api.frankfurter.dev https://open.er-api.com",
    "font-src 'self' data:"
  ].join("; "));
  if (IS_PRODUCTION && requestIsHttps(req)) res.setHeader("Strict-Transport-Security", "max-age=31536000");

  if (pathname.startsWith("/api/")) {
    if (pathname.startsWith("/api/admin/") && !adminIpAllowed(req)) {
      return fail(res, 403, "admin_ip_denied", "当前网络无法访问后台");
    }
    Promise.resolve(handleApi(req, res, pathname, url)).catch(function (err) {
      console.error("[api]", req.method, pathname, err);
      if (!res.headersSent) fail(res, 500, "internal_error", "服务器开小差了，请稍后再试");
    });
    return;
  }
  if (pathname.startsWith("/uploads/")) {
    if (eventsModule.serveUpload(req, res, pathname)) return;
    return serveStatic(req, res, "/__missing__");
  }
  /* 活动短链 /e/<slug> 统一由 event.html 渲染 */
  if (/^\/e\/[a-z0-9-]{1,40}\/?$/.test(pathname)) return serveStatic(req, res, "/event.html");
  if((req.method==="GET"||req.method==="HEAD")&&shopPage(req,res,pathname))return;
  if(shortProfile){
    const uid=db().publicNumbers[shortProfile[1]];
    if(!uid || !db().users[uid])return serveStatic(req,res,"/__missing__");
    return serveStatic(req,res,"/profile.html");
  }
  if(pathname==="/profile.html" && url.searchParams.has("id")){
    const id=url.searchParams.get("id");
    const number=publicNumbers.get(id);
    if(number && db().users[id]){
      res.writeHead(302,{Location:"/"+number,"Cache-Control":"no-store"});
      return res.end();
    }
  }
  serveStatic(req, res, pathname);
});

const configurationErrors = [];
if (ADMIN_ALLOWED_IPS_SETTING && (!ADMIN_ALLOWED_IPS.length || ADMIN_ALLOWED_IPS.some(ip => !net.isIP(ip)))) {
  configurationErrors.push("ADMIN_ALLOWED_IPS (comma-separated IP addresses)");
}
if (!["api", "demo", "off"].includes(SMS_MODE)) configurationErrors.push("SMS_MODE (api / demo / off)");
if (!["http", "aliyun"].includes(SMS_PROVIDER)) configurationErrors.push("SMS_PROVIDER (http / aliyun)");
configurationErrors.push(...mailer.problems(IS_PRODUCTION));
if (PUBLIC_URL_SETTING && !PUBLIC_URL) configurationErrors.push("PUBLIC_URL (site origin only)");
if (IS_PRODUCTION && !PUBLIC_URL.startsWith("https://")) configurationErrors.push("PUBLIC_URL (HTTPS site origin)");
if (IS_PRODUCTION) {
  if (!SESSION_SECRET_CONFIGURED || Buffer.byteLength(SESSION_SECRET) < 32) configurationErrors.push("SESSION_SECRET (32+ random bytes)");
  if (COOKIE_SECURE !== "1") configurationErrors.push("COOKIE_SECURE=1");
  if (SMS_MODE === "demo") configurationErrors.push("SMS_MODE=api or SMS_MODE=off");
  else if (SMS_MODE === "api" && SMS_PROVIDER === "http" && (!SMS_SEND_URL || !SMS_VERIFY_URL)) configurationErrors.push("SMS_SEND_URL / SMS_VERIFY_URL");
  else if (SMS_MODE === "api" && SMS_PROVIDER === "aliyun" && !SMS_ALIYUN_CONFIGURED) configurationErrors.push("Aliyun PNVS AccessKey, SMS_SIGN_NAME and SMS_TEMPLATE_CODE");
  if (ADMIN_USER || ADMIN_PASS) {
    if (!ADMIN_USER || ADMIN_PASS.length < 12 || ADMIN_PASS === RETIRED_ADMIN_PASSWORD) configurationErrors.push("ADMIN_USER / ADMIN_PASS (12+ characters)");
  } else if (!db().adminAuth || !db().adminAuth.pwHash) {
    configurationErrors.push("ADMIN_USER / ADMIN_PASS or a migrated hashed admin account");
  }
}
if (configurationErrors.length) {
  console.error("[yiwu-ai-circle] configuration invalid: " + configurationErrors.join(", "));
  process.exit(1);
}

const shopPage=require("./lib/shop")({db,store,route,currentUser,withBody,fail,sendJSON,rateLimited,clientIp,str,publicNumbers});
route("POST","/api/shop/english",async(req,res)=>{
  const user=currentUser(req);
  if(!user)return fail(res,401,"login");
  if(rateLimited("draft:"+user.id,20,3600000))return fail(res,429,"limit");
  const b=await withBody(req,res,4096);if(!b)return;
  if(!Array.isArray(b.texts)||!b.texts.length||b.texts.length>2||!b.texts.every(t=>typeof t==="string"&&t.trim()&&t.length<=600))return fail(res,400,"invalid");
  try{sendJSON(res,200,{ok:true,texts:await translateCommunity(b.texts,"en")})}catch{fail(res,503,"translate")}
});
initAdminDoc();
initNumbers();
server.listen(PORT, HOST, function () {
  console.log("[yiwu-ai-circle] http://" + HOST + ":" + server.address().port);
  console.log("[yiwu-ai-circle] payment=" + Boolean(WAG_API_KEY && WAG_ENTITLEMENT_ID) + " sms=" + SMS_MODE + "/" + SMS_PROVIDER + " mail=" + mailer.configured + " admin=" + adminAccount().source);
});

function shutdown() {
  try { store.flushSync(); } catch (err) { console.error("[store] 退出前写盘失败：", err.message); }
  server.close(function () { process.exit(0); });
  setTimeout(function () { process.exit(0); }, 2000).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
