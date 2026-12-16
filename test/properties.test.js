"use strict";
/* 历史 Bug 的属性化回归：确定性伪随机生成输入，只断言不变量，失败即可复现（种子固定）。 */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");
const { once } = require("node:events");

const events = require("../lib/events");
const qrcode = require("../lib/qrcode");
const { validAdminDoc } = require("../lib/admin-document");

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const CHARS = ["a", "Z", "0", " ", "\t", "\n", "\"", "'", "=", "+", "-", "@", ",", "，", "、", "<", ">", "&", "义", "乌", "😀", "《", "》", "|", "\r", "é"];
function randStr(rng, maxLen) {
  const n = Math.floor(rng() * (maxLen + 1));
  let s = "";
  for (let i = 0; i < n; i++) s += CHARS[Math.floor(rng() * CHARS.length)];
  return s;
}
function hasLoneSurrogate(s) {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) { const d = s.charCodeAt(i + 1); if (!(d >= 0xdc00 && d <= 0xdfff)) return true; i++; }
    else if (c >= 0xdc00 && c <= 0xdfff) return true;
  }
  return false;
}
const cpLen = s => [...s].length;

test("property: csvCell 往返无损且公式前缀必被中和（含空白绕过）", () => {
  const rng = mulberry32(20261211);
  for (let iter = 0; iter < 2000; iter++) {
    const input = randStr(rng, 24);
    const cell = events.csvCell(input);
    assert.ok(cell.startsWith("\"") && cell.endsWith("\""), JSON.stringify(input));
    const recovered = cell.slice(1, -1).replace(/""/g, "\"");
    const neutralized = recovered.startsWith("'") && recovered.slice(1) === input;
    assert.ok(neutralized || recovered === input, JSON.stringify({ input, cell }));
    assert.ok(!/^[=+\-@|]/.test(recovered.trimStart()), "未中和的公式前缀: " + JSON.stringify({ input, recovered }));
    assert.ok(!/^[\t\r\n]/.test(recovered), "未中和的控制字符前缀: " + JSON.stringify({ input, recovered }));
  }
});

test("property: esc 输出不含裸 HTML 特殊字符", () => {
  const rng = mulberry32(7);
  for (let iter = 0; iter < 1000; iter++) {
    const out = events.esc(randStr(rng, 30));
    assert.ok(!/[<>"']/.test(out), out);
    assert.ok(!/&(?!(amp|lt|gt|quot|#39);)/.test(out), out);
  }
  assert.equal(events.esc(null), "");
  assert.equal(events.esc(undefined), "");
});

test("property: localTime/eventTime/fmtEventTime 对无效日期一致拒绝", () => {
  const rng = mulberry32(99);
  const pad = (n, w = 2) => String(n).padStart(w, "0");
  for (let iter = 0; iter < 1500; iter++) {
    const y = 2023 + Math.floor(rng() * 6), mo = 1 + Math.floor(rng() * 12), d = 1 + Math.floor(rng() * 31);
    const s = `${y}-${pad(mo)}-${pad(d)}T${pad(Math.floor(rng() * 24))}:${pad(Math.floor(rng() * 60))}`;
    const valid = events.localTime(s) === s;
    assert.equal(events.eventTime(s) === Infinity, !valid, s);
    if (!valid) assert.equal(events.fmtEventTime(s), "", s);
    else assert.match(events.fmtEventTime(s), new RegExp(`^${y}年`));
  }
  assert.equal(events.fmtEventTime("2026-02-29T10:00"), "", "2026 非闰年 2-29 必须拒绝");
  assert.match(events.fmtEventTime("2028-02-29T10:00"), /^2028年2月29日（周二）10:00$/, "2028 闰年 2-29 合法");
  assert.equal(events.fmtEventTime(""), "");
  assert.equal(events.fmtEventTime("not-a-date"), "");
  assert.equal(events.localTime("2026-13-01T00:00"), "");
  assert.equal(events.localTime("2026-12-09 14:00"), "");
});

test("property: 列表清洗函数长度按码点截断、无孤立代理对、数量与去重有界", () => {
  const rng = mulberry32(4242);
  for (let iter = 0; iter < 800; iter++) {
    const names = events.nameList(Array.from({ length: Math.floor(rng() * 20) }, () => randStr(rng, 45)));
    assert.ok(names.length <= 12);
    assert.equal(new Set(names).size, names.length, "nameList 必须去重");
    for (const n of names) { assert.ok(cpLen(n) <= 30 && !hasLoneSurrogate(n) && n.trim() !== "", JSON.stringify(n)); }

    const groups = events.orgGroups(Array.from({ length: Math.floor(rng() * 12) }, () => ({ label: randStr(rng, 12), names: randStr(rng, 40) })));
    assert.ok(groups.length <= 8);
    for (const g of groups) { assert.ok(cpLen(g.label) <= 8 && g.label && g.names.length >= 1, JSON.stringify(g)); }

    const agenda = events.agendaList(Array.from({ length: Math.floor(rng() * 20) }, () => ({ time: randStr(rng, 25), item: randStr(rng, 60) })));
    assert.ok(agenda.length <= 16);
    for (const a of agenda) assert.ok(a.item && cpLen(a.item) <= 50 && cpLen(a.time) <= 20 && !hasLoneSurrogate(a.item + a.time));

    const talks = events.talkList(Array.from({ length: Math.floor(rng() * 16) }, () => ({ title: randStr(rng, 50), speaker: randStr(rng, 25), role: randStr(rng, 45) })));
    assert.ok(talks.length <= 12);
    for (const t2 of talks) assert.ok(t2.title && cpLen(t2.title) <= 40 && cpLen(t2.speaker) <= 20 && cpLen(t2.role) <= 40 && !hasLoneSurrogate(t2.title + t2.speaker + t2.role));
  }
  assert.deepEqual(events.nameList(null), []);
  assert.deepEqual(events.orgGroups("junk"), []);
  assert.deepEqual(events.agendaList({}), []);
});

test("property: sniff 只认完整文件头，截断与随机内容拒绝", () => {
  const rng = mulberry32(13);
  const cases = [
    [Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(8)]), "jpg"],
    [Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(4)]), "png"],
    [Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP")]), "webp"],
    [Buffer.concat([Buffer.from("ID3"), Buffer.alloc(9)]), "mp3"],
    [Buffer.concat([Buffer.alloc(4), Buffer.from("ftyp"), Buffer.alloc(4)]), "m4a"],
    [Buffer.concat([Buffer.from("OggS"), Buffer.alloc(8)]), "ogg"]
  ];
  for (const [buf, ext] of cases) {
    assert.equal(events.sniff(buf).ext, ext);
    assert.equal(events.sniff(buf.subarray(0, 11)), null, "截断到 11 字节必须拒绝");
  }
  for (let iter = 0; iter < 500; iter++) {
    const buf = Buffer.alloc(16);
    for (let i = 0; i < 16; i++) buf[i] = Math.floor(rng() * 256);
    buf[0] = 0; buf[1] = 0; /* 破坏所有文件头首字节的巧合命中 */
    const got = events.sniff(buf);
    assert.ok(got === null || !["jpg", "png", "webp", "mp3", "m4a", "ogg"].includes(got.ext));
  }
});

test("property: receiptDigest 只接受 43 字符base64url并输出64位hex；adminLead 必剥离 receiptHash", () => {
  const rng = mulberry32(5);
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
  for (let iter = 0; iter < 500; iter++) {
    const tok = Array.from({ length: 43 }, () => alphabet[Math.floor(rng() * 64)]).join("");
    assert.match(events.receiptDigest(tok), /^[0-9a-f]{64}$/);
    assert.equal(events.receiptDigest(tok.slice(0, 42)), "");
    assert.equal(events.receiptDigest(tok + "A"), "");
    assert.equal(events.receiptDigest(tok.slice(0, 42) + "+"), "");
    assert.equal(events.receiptDigest(12345), "");
  }
  const lead = { id: "l1", phone: "13900000000", receiptHash: "secret", name: "王" };
  const visible = events.adminLead(lead);
  assert.equal(visible.receiptHash, undefined);
  assert.equal(visible.name, "王");
  assert.equal(lead.receiptHash, "secret", "原对象不得被修改");
});

test("property: validAdminDoc 变异后仍成立则行唯一性与引用完整性必须成立", () => {
  const rng = mulberry32(2026);
  const seed = require("../lib/admin-seed").seed({ demo: false });
  assert.ok(validAdminDoc(seed), "种子文档本身必须合法");
  const mutations = [
    doc => { doc.extra = 1; },
    doc => { doc.plans = doc.plans.concat(doc.plans[0]); },
    doc => { doc.merchants.push({ id: "bad id" }); },
    doc => { doc.orders.push({ id: "o-new", userId: "u1", userName: "x", plan: "missing-plan", amount: 1, method: "manual", status: "paid", createdAt: "2026-01-01" }); },
    doc => { doc.stats.revenue = [-1]; },
    doc => { doc.products.push({ id: "p1", name: "x".repeat(201) }); },
    doc => { doc.meta.version = 2; },
    doc => { doc.settings = []; },
    doc => { delete doc.plans; },
    doc => { doc.dicts.cats = []; },
    doc => { doc.plans[0].tone = "purple"; },
    doc => { doc.articles.push({ id: "__proto__" }); }
  ];
  for (const mutate of mutations) {
    const doc = JSON.parse(JSON.stringify(seed));
    mutate(doc);
    assert.equal(validAdminDoc(doc), false);
  }
  for (let iter = 0; iter < 300; iter++) {
    const doc = JSON.parse(JSON.stringify(seed));
    const pathPick = [["settings", "siteName"], ["meta", "revision"], ["plans", 0, "price"], ["stats", "revenue", 0]];
    const [a, b, c] = pathPick[Math.floor(rng() * pathPick.length)];
    const value = [randStr(rng, 20), -1, 1e20, null, NaN][Math.floor(rng() * 5)];
    if (c === undefined) doc[a][b] = value; else if (typeof b === "number") doc[a][b][c] = value; else doc[a][b] = value;
    if (validAdminDoc(doc)) {
      for (const key of ["plans", "orders", "merchants", "products", "articles"]) {
        const ids = doc[key].map(row => row.id);
        assert.equal(new Set(ids).size, ids.length, key + " id 必须唯一");
      }
      const planIds = new Set(doc.plans.map(p => p.id));
      assert.ok(doc.orders.every(o => planIds.has(o.plan)), "订单 plan 必须指向存在的方案");
      assert.ok(Buffer.byteLength(JSON.stringify(doc), "utf8") <= 8 * 1024 * 1024);
    }
  }
});

test("property: QR 矩阵恒为方形、版本随输入增长不回退、超限抛错", () => {
  const rng = mulberry32(31);
  let prevVersion = 0;
  for (const n of [1, 5, 20, 50, 100, 200, 400]) {
    const qr = qrcode.encode("https://ywai.example.com/e/" + "a".repeat(n), { ecl: "M" });
    assert.equal(qr.size, qr.version * 4 + 17);
    assert.equal(qr.modules.length, qr.size);
    assert.ok(qr.modules.every(row => row.length === qr.size && row.every(v => v === 0 || v === 1 || v === true || v === false)));
    assert.ok(qr.version >= prevVersion, "版本不得随输入变长而回退");
    prevVersion = qr.version;
  }
  for (let iter = 0; iter < 100; iter++) {
    const s = "义乌" + randStr(rng, 60);
    const qr = qrcode.encode(s, { ecl: "M" });
    assert.equal(qr.modules.length, qr.size);
  }
  assert.throws(() => qrcode.encode("a".repeat(5000), { ecl: "M" }));
});

/* HTTP 属性：容量与去重不变量在随机报名序列下恒成立 */
const root = path.resolve(__dirname, "..");
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d8a8a70000000049454e44ae426082", "hex");
async function startApp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yiwu-prop-"));
  const pass = crypto.randomBytes(20).toString("hex");
  const env = { ...process.env, NODE_ENV: "development", PORT: "0", HOST: "127.0.0.1", DATA_DIR: dir,
    SESSION_SECRET: crypto.randomBytes(32).toString("hex"), ADMIN_USER: "prop-admin", ADMIN_PASS: pass,
    SMS_MODE: "demo", COOKIE_SECURE: "0", TRUST_PROXY: "0", TZ: "UTC", PUBLIC_URL: "https://ywai.example.com" };
  const child = spawn(process.execPath, ["server.js"], { cwd: root, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  child.stderr.on("data", c => { log += c; });
  const port = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("startup timeout: " + log)), 5000);
    child.stdout.on("data", chunk => { const m = String(chunk).match(/127\.0\.0\.1:(\d+)/); if (m) { clearTimeout(timer); resolve(Number(m[1])); } });
    child.once("exit", code => reject(new Error("exit " + code + ": " + log)));
  });
  t.after(async () => {
    if (child.exitCode === null) { const done = once(child, "exit"); child.kill(); await done; }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const base = "http://127.0.0.1:" + port;
  async function request(method, endpoint, body, cookie) {
    const res = await fetch(base + endpoint, { method, headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(cookie ? { Cookie: cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch (e) { data = text; }
    return { status: res.status, data, cookie: (res.headers.get("set-cookie") || "").split(";")[0] };
  }
  const login = await request("POST", "/api/admin/login", { user: "prop-admin", pass });
  assert.equal(login.status, 200);
  return { request, admin: login.cookie };
}

test("property: 随机报名序列下名额不超限、同手机号不重复建档", async t => {
  const app = await startApp(t);
  const poster = await app.request("POST", "/api/admin/uploads", { name: "poster.png", kind: "image", data: PNG.toString("base64") }, app.admin);
  assert.equal(poster.status, 200);
  const created = await app.request("POST", "/api/admin/events", {
    title: "属性测试活动", place: "义乌", startAt: "2026-12-20T14:00", poster: poster.data.upload.id,
    fields: { name: "required", company: "optional", project: "optional" }, status: "open", capacity: 3
  }, app.admin);
  assert.equal(created.status, 200);
  const slug = created.data.event.slug;
  const rng = mulberry32(8080);
  const phones = Array.from({ length: 10 }, (_, i) => "1390000000" + i);
  const firstSuccess = new Set();
  for (let iter = 0; iter < 24; iter++) {
    const phone = phones[Math.floor(rng() * phones.length)];
    const name = rng() < 0.2 ? "😀".repeat(45) : randStr(rng, 10) || "王";
    const r = await app.request("POST", "/api/events/" + slug + "/register", { phone, name, company: randStr(rng, 15), consent: true });
    if (r.status === 200) {
      assert.ok(!hasLoneSurrogate(JSON.stringify(r.data)));
      if (r.data.updated === false) firstSuccess.add(phone);
    }
  }
  const leads = (await app.request("GET", "/api/admin/leads?event=" + created.data.event.id, undefined, app.admin)).data.leads;
  assert.ok(leads.length <= 3, "客资数不得超过名额 3，实际 " + leads.length);
  assert.equal(new Set(leads.map(l => l.phone)).size, leads.length, "同手机号不得重复建档");
  assert.deepEqual(new Set(leads.map(l => l.phone)), firstSuccess, "建档集合必须与首次成功集合一致");
  for (const lead of leads) {
    assert.ok(cpLen(lead.name) <= 40 && !hasLoneSurrogate(lead.name), JSON.stringify(lead.name));
    assert.ok(lead.receiptHash === undefined, "管理员列表不得泄漏 receiptHash");
  }
});

test("i18n: 英文词典拆为按需加载，中文初始路径不背 140KB 词典", () => {
  const engine = fs.readFileSync(path.join(root, "assets/js/i18n.js"), "utf8");
  const dict = fs.readFileSync(path.join(root, "assets/js/i18n-en.js"), "utf8");
  assert.ok(Buffer.byteLength(engine) < 20000, "引擎应保持小体积，实测 " + Buffer.byteLength(engine));
  assert.ok(Buffer.byteLength(dict) > 100000, "词典主体应在独立文件");
  assert.match(dict, /window\.YW_EN_DICT = \{/);
  assert.match(dict, /"首页": "Home"/);
  assert.match(engine, /i18n-en\.js/);
  assert.ok(!engine.includes("\"首页\": \"Home\""), "词条不得回流到引擎文件");
  assert.match(engine, /language !== "en" \|\| !translations/, "中文模式与词典未就绪时 translated 必须短路");
});

test("property: 英文词典完整性——规模不塌陷、空译仅限已知计数词、恒等译文不得含中文", () => {
  const vm = require("node:vm");
  const src = fs.readFileSync(path.join(root, "assets/js/i18n-en.js"), "utf8");
  const fakeWindow = {};
  vm.runInNewContext(src, { window: fakeWindow });
  const dict = fakeWindow.YW_EN_DICT;
  assert.ok(dict && typeof dict === "object", "词典必须挂到 window.YW_EN_DICT");
  const keys = Object.keys(dict);
  assert.ok(keys.length >= 1300, "词条数不得塌陷，实测 " + keys.length);
  const emptyValues = keys.filter(k => typeof dict[k] !== "string" || !dict[k].trim());
  assert.deepEqual(emptyValues, ["个"], "除已知计数词外不得有空译文");
  assert.ok(keys.every(k => k.trim() !== ""), "不得有空键");
  assert.ok(keys.every(k => typeof dict[k] === "string"), "译文必须全为字符串");
  const identity = keys.filter(k => dict[k] === k);
  assert.ok(identity.every(k => !/[\u4e00-\u9fff]/.test(k)), "含中文的键不得恒等译文（漏翻）: " + identity.filter(k => /[\u4e00-\u9fff]/.test(k)).join(","));
  const prefixAble = keys.filter(k => /\s$/.test(k) || /\s$/.test(dict[k]));
  assert.ok(prefixAble.length >= 40, "前缀匹配键规模异常，实测 " + prefixAble.length);
});
