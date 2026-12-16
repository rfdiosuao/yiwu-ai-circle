"""Build a portable skill from tracked source files only."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import sys

root = Path(__file__).resolve().parents[1]
skill = root / "skills/yiwu-ai-circle"
client = root / "tools/ops"
with ZipFile(sys.argv[1], "w", ZIP_DEFLATED) as archive:
    for name in ["SKILL.md","agents/openai.yaml","scripts/connect.js","references/operations.md","references/site.md","references/trade.md"]:
        archive.write(skill/name, "yiwu-ai-circle/"+name)
    for name in ["index.js","public.js","package.json","package-lock.json","README.md"]:
        archive.write(client/name,"yiwu-ai-circle/scripts/ops/"+name)
