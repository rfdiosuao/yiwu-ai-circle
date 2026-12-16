"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createDirectory } = require("../lib/yiwugo");

function fixture(n) {
  const zones = ["一区", "二区", "四区"];
  const rows = [];
  for (let i = 0; i < n; i++) {
    rows.push({
      z: zones[i % zones.length], n: "店铺" + i + "号", o: "联系人" + i,
      p: "1390000" + String(i).padStart(4, "0"), w: "wx" + i, q: "1000" + i,
      s: zones[i % zones.length] + "街" + i + "号",
      t: i % 3 === 0 ? ["玩具", "饰品"] : ["箱包"],
      u: "https://www.yiwugo.com/hu/SHOP" + i + ".html"
    });
  }
  return rows;
}

test("yiwugo directory: drops invalid/non-yiwugo URLs and de-duplicates by URL", () => {
  const dir = createDirectory([
    { n: "好店", u: "https://www.yiwugo.com/hu/A1.html" },
    { n: "重复", u: "https://www.yiwugo.com/hu/A1.html" },
    { n: "站外", u: "https://example.com/shop" },
    { n: "明文协议", u: "http://www.yiwugo.com/hu/A2.html" },
    { n: "脚本注入", u: "javascript:alert(1)" },
    { n: "", u: "https://www.yiwugo.com/hu/A3.html" },
    null, "junk"
  ]);
  assert.equal(dir.total, 1);
  assert.equal(dir.search({}).items[0].name, "好店");
  const unicode = createDirectory([{ n: "中文路径店", u: "https://www.yiwugo.com/hu/日本馆260.html" }]);
  assert.equal(unicode.total, 1);
  assert.match(unicode.search({}).items[0].url, /^https:\/\/www\.yiwugo\.com\/hu\/%[0-9A-F]{2}/);
});

test("property: pagination partitions the filtered set without overlap or gaps", () => {
  const dir = createDirectory(fixture(200));
  for (const q of ["", "店铺1", "玩具", "一区街3", "不存在的关键词"]) {
    const first = dir.search({ q: q, size: 7, page: 1 });
    const seen = [];
    for (let page = 1; page <= first.pages; page++) {
      const got = dir.search({ q: q, size: 7, page: page });
      assert.equal(got.total, first.total);
      seen.push(...got.items.map(i => i.id));
    }
    assert.equal(new Set(seen).size, seen.length, "分页不得重复: " + q);
    assert.equal(seen.length, first.total, "分页必须覆盖全部命中: " + q);
  }
  const zone = dir.search({ zone: "四区", size: 60 });
  assert.ok(zone.items.every(i => i.zone === "四区"));
  assert.equal(zone.total + dir.search({ zone: "一区", size: 60 }).total + dir.search({ zone: "二区", size: 60 }).total, dir.total);
});

test("property: public items never leak contact fields; page/size clamp", () => {
  const dir = createDirectory(fixture(50));
  const out = dir.search({ size: 9999, page: 9999 });
  assert.equal(out.size, 60);
  assert.equal(out.page, out.pages);
  for (const item of out.items) {
    assert.deepEqual(Object.keys(item).sort(), ["id", "name", "source", "stall", "tags", "url", "weight", "zone"]);
    assert.match(item.url, /^https:\/\/www\.yiwugo\.com\//);
  }
  assert.equal(dir.search({ size: 0 }).size, 24);
  assert.equal(dir.search({ size: -3, page: 0 }).page, 1);
  assert.equal(dir.search({ q: "x".repeat(5000) }).total, 0);
  assert.deepEqual(dir.search({ q: "无结果" }).items, []);
  assert.equal(dir.search({ q: "无结果" }).pages, 0);
});

test("weight: higher weight ranks first in search; setWeight persists via weightsMap and clamps", () => {
  const rows = fixture(30);
  const dir = createDirectory(rows, { "yg-5": 500, "yg-2": 900, "yg-9": 500 });
  const out = dir.search({ q: "店铺", size: 60 });
  assert.equal(out.items[0].id, "yg-2", "最高权重应排第一");
  assert.deepEqual(out.items.slice(1, 3).map(i => i.id).sort(), ["yg-5", "yg-9"], "同权重按原始顺序");
  const moved = dir.setWeight("yg-20", 999);
  assert.equal(moved.weight, 999);
  assert.equal(dir.search({ q: "店铺", size: 60 }).items[0].id, "yg-20");
  assert.equal(dir.setWeight("yg-20", 5000).weight, 999, "超过上限应钳制到 999");
  assert.equal(dir.setWeight("yg-20", -5).weight, 0);
  assert.equal(dir.setWeight("nope", 10), null);
  assert.deepEqual(dir.weightsMap(), { "yg-2": 900, "yg-5": 500, "yg-9": 500 });
  const reloaded = createDirectory(rows, dir.weightsMap());
  assert.equal(reloaded.search({ q: "店铺", size: 60 }).items[0].id, "yg-2", "权重持久化重载后排序应一致");
});
