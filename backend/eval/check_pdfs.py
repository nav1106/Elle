"""PDF reading check: page furniture and tables split across pages.

    python -m eval.check_pdfs        (from backend/)

pricing_v1/v2.pdf (from eval.make_pdf_tables) have a running header, "Page n of N"
footers and a price table that repeats its header row on each page; v2 moves every
page break. Exactly the four planted edits may be reported, and each must be cited
on a PDF page.
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

os.environ.setdefault("ELLE_CACHE", "off")
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.compare import compare_texts  # noqa: E402
from app.parsing import extract  # noqa: E402

PDF = ROOT / "eval" / "contracts" / "pdf"
EXPECTED = [
    ("Added", "Each Order shall state the Products"),
    ("Amount changed from $1.75 to $1.95", None),
    ("Removed", "A-133 Rotary switch, 3-position $7.90 100"),
    ("Period changed from eighteen (18) months to twenty-four (24) months", None),
]


def main() -> int:
    a, la = extract("pricing_v1.pdf", (PDF / "pricing_v1.pdf").read_bytes())
    b, lb = extract("pricing_v2.pdf", (PDF / "pricing_v2.pdf").read_bytes())
    fails = []
    for t, name in ((a, "v1"), (b, "v2")):
        for junk in ("Page 1 of", "Larkspur / Ferrow"):
            if junk in t:
                fails.append(f"{name}: page furniture “{junk}” left in the text")
        if t.count("Item Description Unit price Min. order") != 1:
            fails.append(f"{name}: table header row appears {t.count('Item Description Unit price Min. order')} times, expected 1")
    changes = [c for c in compare_texts(a, b)["changes"] if not c.get("minor")]
    texts = [c["explanation"]["text"] for c in changes]
    for start, quote in EXPECTED:
        if not any(x.startswith(start) and (quote is None or quote in x) for x in texts):
            fails.append(f"missing change: {start} {quote or ''}".strip())
    if len(changes) != len(EXPECTED):
        fails.append(f"{len(changes)} changes reported, expected {len(EXPECTED)}: {texts}")
    for c in changes:
        for side, lay in (("v1", la), ("v2", lb)):
            sp = c.get(side)
            if sp and sp["end"] > sp["start"] and not lay.rects(sp["start"], sp["end"]):
                fails.append(f"{side} span “{sp['text'][:40]}” has no box on the page")
    for f in fails:
        print("FAIL", f)
    print("pdf check:", "ok" if not fails else f"{len(fails)} problem(s)")
    return 1 if fails else 0


if __name__ == "__main__":
    raise SystemExit(main())
