"""Generate DATA_DIR/yiwugo-merchants.json from the YiwuGo full catalog spreadsheet.

Usage: python scripts/import-yiwugo.py <input.xlsx> <output.json>
Requires: pip install openpyxl
Output rows use short keys consumed by lib/yiwugo.js:
  z=分区 n=店名 o=联系人 p=手机 w=微信 q=QQ s=铺位 t=[主营…] u=店铺URL
"""
import sys, json
import openpyxl

def main():
    src, dst = sys.argv[1], sys.argv[2]
    wb = openpyxl.load_workbook(src, data_only=True, read_only=True)
    ws = max(wb.worksheets, key=lambda s: s.max_row)
    rows = ws.iter_rows(values_only=True)
    header = [str(c or "").strip() for c in next(rows)]
    col = {name: i for i, name in enumerate(header)}
    required = ["分区", "店名", "联系人", "手机", "微信", "QQ", "铺位", "主营", "店铺URL"]
    missing = [c for c in required if c not in col]
    if missing:
        raise SystemExit("missing columns: " + ",".join(missing))
    def cell(r, name):
        v = r[col[name]]
        return "" if v is None else str(v).strip()
    out = []
    for r in rows:
        url = cell(r, "店铺URL")
        name = cell(r, "店名")
        if not name or not url.startswith("https://www.yiwugo.com/"):
            continue
        tags = [t.strip()[:20] for t in cell(r, "主营").split("/") if t.strip()][:8]
        out.append({
            "z": cell(r, "分区"), "n": name[:120], "o": cell(r, "联系人")[:40],
            "p": cell(r, "手机")[:30], "w": cell(r, "微信")[:40], "q": cell(r, "QQ")[:30],
            "s": cell(r, "铺位")[:60], "t": tags, "u": url[:300]
        })
    with open(dst, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(f"wrote {len(out)} rows to {dst}")

if __name__ == "__main__":
    main()
