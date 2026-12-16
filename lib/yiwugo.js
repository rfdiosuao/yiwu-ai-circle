"use strict";

/**
 * 义乌购店铺名录（外部导入数据集）
 *
 * 数据文件：DATA_DIR/yiwugo-merchants.json，短键格式
 *   { z: 分区, n: 店名, o: 联系人, p: 手机, w: 微信, q: QQ, s: 铺位, t: [主营…], u: 店铺URL }
 * 由 scripts/import-yiwugo.py 从义乌购全站总表生成（约 5.4 万家）。
 * 列表接口只返回公开字段；手机/微信/QQ/联系人只存服务器文件，不通过搜索接口下发。
 */
const fs = require("node:fs");
const path = require("node:path");

const SHOP_URL = /^https:\/\/www\.yiwugo\.com\/[^\s"'<>]+$/;
const MAX_SIZE = 60;

function cpSlice(s, n) { return [...String(s)].slice(0, n).join(""); }
function text(v, max) { return typeof v === "string" ? cpSlice(v.trim(), max) : ""; }
function clampWeight(v) {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.min(999, Math.max(0, n)) : 0;
}

function normalizeRow(row, index) {
  if (!row || typeof row !== "object") return null;
  const name = text(row.n != null ? row.n : row.name, 120);
  const rawUrl = text(row.u != null ? row.u : row.url, 300);
  const url = SHOP_URL.test(rawUrl) ? encodeURI(rawUrl) : rawUrl;
  if (!name || !SHOP_URL.test(url)) return null;
  const rawTags = Array.isArray(row.t) ? row.t : Array.isArray(row.tags) ? row.tags : String(row.t != null ? row.t : row.tags || "").split("/");
  const tags = [];
  for (const t of rawTags) {
    const tag = text(t, 20);
    if (tag && tags.indexOf(tag) < 0) tags.push(tag);
    if (tags.length >= 8) break;
  }
  return {
    id: "yg-" + index,
    zone: text(row.z != null ? row.z : row.zone, 30) || "未分区",
    name: name,
    stall: text(row.s != null ? row.s : row.stall, 60),
    tags: tags,
    url: url,
    weight: clampWeight(row.weight),
    ord: index,
    owner: text(row.o != null ? row.o : row.owner, 40),
    phone: text(row.p != null ? row.p : row.phone, 30),
    wechat: text(row.w != null ? row.w : row.wechat, 40),
    qq: text(row.q != null ? row.q : row.qq, 30),
    hay: ""
  };
}

function publicItem(row) {
  return { id: row.id, zone: row.zone, name: row.name, stall: row.stall, tags: row.tags.slice(), url: row.url, weight: row.weight || 0, source: "yiwugo" };
}

function createDirectory(rows, weights) {
  const items = [];
  const seenUrl = new Set();
  const byId = new Map();
  const zoneCounts = new Map();
  const list = Array.isArray(rows) ? rows : [];
  list.forEach(function (raw, i) {
    const row = normalizeRow(raw, i);
    if (!row || seenUrl.has(row.url)) return;
    seenUrl.add(row.url);
    if (weights && Object.prototype.hasOwnProperty.call(weights, row.id)) row.weight = clampWeight(weights[row.id]);
    row.hay = (row.name + " " + row.stall + " " + row.zone + " " + row.tags.join(" ")).toLowerCase();
    items.push(row);
    byId.set(row.id, row);
    zoneCounts.set(row.zone, (zoneCounts.get(row.zone) || 0) + 1);
  });
  const zones = Array.from(zoneCounts.entries()).map(function ([zone, count]) { return { zone: zone, count: count }; });

  function search(opts) {
    const o = opts || {};
    const q = cpSlice(String(o.q || "").trim().toLowerCase(), 50);
    const zone = String(o.zone || "").trim();
    let size = Math.floor(Number(o.size));
    if (!Number.isFinite(size) || size < 1) size = 24;
    size = Math.min(size, MAX_SIZE);
    const matched = items.filter(function (row) {
      if (zone && row.zone !== zone) return false;
      return !q || row.hay.indexOf(q) >= 0;
    });
    matched.sort(function (a, b) { return (b.weight - a.weight) || (a.ord - b.ord); });
    const total = matched.length;
    const pages = total ? Math.ceil(total / size) : 0;
    let page = Math.floor(Number(o.page));
    if (!Number.isFinite(page) || page < 1) page = 1;
    if (pages && page > pages) page = pages;
    const start = (page - 1) * size;
    return {
      total: total,
      page: page,
      pages: pages,
      size: size,
      zones: zones,
      items: pages ? matched.slice(start, start + size).map(publicItem) : []
    };
  }

  function setWeight(id, weight) {
    const row = byId.get(String(id || ""));
    if (!row) return null;
    row.weight = clampWeight(weight);
    return row;
  }

  function weightsMap() {
    const out = {};
    for (const row of items) if (row.weight) out[row.id] = row.weight;
    return out;
  }

  return { total: items.length, zones: zones, search: search, rows: items, setWeight: setWeight, weightsMap: weightsMap };
}

function loadDirectory(dataDir) {
  const file = path.join(dataDir, "yiwugo-merchants.json");
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    let weights = null;
    try { weights = JSON.parse(fs.readFileSync(path.join(dataDir, "yiwugo-weights.json"), "utf8")); } catch (e) { weights = null; }
    const dir = createDirectory(parsed, weights);
    console.log("[yiwugo] 店铺名录已加载 " + dir.total + " 家");
    return dir;
  } catch (err) {
    if (err && err.code !== "ENOENT") console.error("[yiwugo] 名录加载失败，以空库启动:", err.message);
    return createDirectory([]);
  }
}

module.exports = { createDirectory: createDirectory, loadDirectory: loadDirectory, SHOP_URL: SHOP_URL, clampWeight: clampWeight };
