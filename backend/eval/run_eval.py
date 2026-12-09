"""Internal eval: change-detection recall, citation accuracy, false "found" rate.

Run from backend/:  .venv/Scripts/python -m eval.run_eval
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.compare import compare_texts  # noqa: E402
from app.parsing import normalize  # noqa: E402


def key_of(ch: dict, side: str) -> str | None:
    c = ch["clause"][side]
    return c["key"] if c else None


def matches(exp: dict, ch: dict) -> bool:
    side = "v1" if exp["type"] == "removed" else "v2"
    if exp["type"] != ch["type"] or key_of(ch, side) != exp["clause"]:
        return False
    return True


def cited(exp: dict, ch: dict) -> bool:
    ok = True
    for side in ("v1", "v2"):
        want = exp.get(f"cite_{side}")
        if want and ch[side]:
            ok &= want in ch[side]["sentence"]["text"] or want in ch[side]["text"]
        elif want:
            ok = False
    return ok


def run(case_path: Path) -> dict:
    case = json.loads(case_path.read_text("utf-8"))
    t1 = normalize((ROOT / case["v1"]).read_text("utf-8"))
    t2 = normalize((ROOT / case["v2"]).read_text("utf-8"))
    result = compare_texts(t1, t2)
    changes = [c for c in result["changes"] if not c.get("minor")]
    used: set[str] = set()
    found = citation_ok = 0
    for exp in case["expected"]:
        hit = next((c for c in changes if c["id"] not in used and matches(exp, c) and cited(exp, c)), None)
        hit = hit or next((c for c in changes if c["id"] not in used and matches(exp, c)), None)
        if hit:
            used.add(hit["id"])
            found += 1
            citation_ok += cited(exp, hit)
        else:
            print(f"  MISSED {exp}")
    false_found = [c for c in changes if c["id"] not in used]
    for c in false_found:
        print(f"  EXTRA  {c['type']} {key_of(c, 'v2') or key_of(c, 'v1')}: {c['explanation']['text']}")
    n = len(case["expected"])
    return {
        "case": case_path.name,
        "recall": round(found / n, 3),
        "citation_accuracy": round(citation_ok / max(1, found), 3),
        "false_found_rate": round(len(false_found) / max(1, len(changes)), 3),
        "minor_flagged": sum(1 for c in result["changes"] if c.get("minor")),
    }


if __name__ == "__main__":
    for p in sorted((ROOT / "eval" / "cases").glob("*.json")):
        print(json.dumps(run(p)))
