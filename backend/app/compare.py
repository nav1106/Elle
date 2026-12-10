"""Compare two document texts: segment -> align -> diff -> explain."""
from __future__ import annotations

import hashlib
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from . import semantic
from .align import align
from .diff import diff_spans, sentence_around
from .explain import llm_explanation, provider_name, rule_explanation
from .segment import segment

UNCLEAR_CONFIDENCE = 0.6   # below this, alignment is too weak to describe the change
UNCLEAR_SIMILARITY = 0.35  # below this, the clause was rewritten beyond a reliable diff
UNCLEAR_CHURN = 0.45       # above this share of rewritten text, a word diff would mislead
UNCLEAR_KEPT = 0.2         # at most this share of the old text touched: the clause only grew, diff it
CACHE_DIR = Path(__file__).resolve().parent.parent / ".cache"
PIPELINE_VERSION = "0.3.2"  # bump when segmenting/alignment/diff logic changes, to invalidate the cache


class NoClauses(Exception):
    pass


def _span(text: str, s: int, e: int, ss: int, se: int) -> dict:
    return {"start": s, "end": e, "text": text[s:e], "sentence": {"start": ss, "end": se, "text": text[ss:se]}}


def _ref(c) -> dict:
    return {"key": c.key, "title": c.title, "start": c.start, "end": c.end}


def compare_texts(t1: str, t2: str, name1: str = "v1", name2: str = "v2") -> dict:
    key = "\x00".join((PIPELINE_VERSION, t1, t2, provider_name(), semantic.name()))
    pair_id = hashlib.sha256(key.encode()).hexdigest()[:16]
    cache = CACHE_DIR / f"{pair_id}.json"
    if cache.exists():
        out = json.loads(cache.read_text("utf-8"))
        out["docs"]["v1"]["name"], out["docs"]["v2"]["name"] = name1, name2
        out["cached"] = True
        return out

    c1, c2 = segment(t1), segment(t2)
    if len(c1) < 1 or len(c2) < 1:
        raise NoClauses()
    matches = align(t1, c1, t2, c2)
    renumbered = {c1[m.v1].key: c2[m.v2].key for m in matches
                  if m.v1 is not None and m.v2 is not None and c1[m.v1].key != c2[m.v2].key}

    changes: list[dict] = []
    for m in matches:
        a = c1[m.v1] if m.v1 is not None else None
        b = c2[m.v2] if m.v2 is not None else None
        if a and not b:
            changes.append({"type": "removed", "clause": {"v1": _ref(a), "v2": None},
                            "v1": _span(t1, a.start, a.end, a.start, a.end), "v2": None,
                            "confidence": 1.0, "method": "none", "meta": {"title": a.title}})
            continue
        if b and not a:
            changes.append({"type": "added", "clause": {"v1": None, "v2": _ref(b)},
                            "v1": None, "v2": _span(t2, b.start, b.end, b.start, b.end),
                            "confidence": 1.0, "method": "none", "meta": {"title": b.title}})
            continue
        assert a and b
        clause = {"v1": _ref(a), "v2": _ref(b)}
        if m.moved:
            changes.append({"type": "moved", "clause": clause,
                            "v1": _span(t1, a.start, a.body_start, a.start, a.end),
                            "v2": _span(t2, b.start, b.body_start, b.start, b.end),
                            "confidence": m.confidence, "method": m.method,
                            "meta": {"title": b.title, "from": a.key, "to": b.key}})
        hunks = diff_spans(t1, a.body_start, a.end, t2, b.body_start, b.end)
        if not hunks:
            continue
        old_churn = sum(h.a_end - h.a_start for h in hunks) / max(1, a.end - a.body_start)
        churn = max(old_churn, sum(h.b_end - h.b_start for h in hunks) / max(1, b.end - b.body_start))
        # a clause that kept its old wording and only gained text diffs reliably, however much it grew
        grew_only = old_churn <= UNCLEAR_KEPT
        if m.confidence < UNCLEAR_CONFIDENCE or (not grew_only and (m.text_similarity < UNCLEAR_SIMILARITY
                                                                    or churn > UNCLEAR_CHURN)):
            changes.append({"type": "unclear", "clause": clause,
                            "v1": _span(t1, a.body_start, a.end, a.start, a.end),
                            "v2": _span(t2, b.body_start, b.end, b.start, b.end),
                            "confidence": m.confidence, "method": m.method,
                            "meta": {"title": b.title, "similarity": round(1 - churn, 3) if churn > UNCLEAR_CHURN else m.text_similarity}})
            continue
        for h in hunks:
            s1 = sentence_around(t1, h.a_start, h.a_end, a.body_start, a.end)
            s2 = sentence_around(t2, h.b_start, h.b_end, b.body_start, b.end)
            changes.append({"type": "modified", "clause": clause,
                            "v1": _span(t1, h.a_start, h.a_end, *s1),
                            "v2": _span(t2, h.b_start, h.b_end, *s2),
                            "confidence": m.confidence, "method": m.method,
                            "meta": {"title": b.title, "renumbered": renumbered}})

    def explain(ch: dict) -> dict:
        before = ch["v1"]["text"] if ch["v1"] else ""
        after = ch["v2"]["text"] if ch["v2"] else ""
        rule = rule_explanation(ch["type"], before, after,
                                ch["v1"]["sentence"]["text"] if ch["v1"] else "",
                                ch["v2"]["sentence"]["text"] if ch["v2"] else "", ch["meta"])
        # "minor" comes from the rules, so a model's wording never changes what counts as a change
        ch["minor"] = rule.startswith("Cross-reference updated")
        text, status, raw = None, "off", ""
        if ch["type"] == "modified" and not ch["minor"]:
            text, status, raw = llm_explanation(before, after, ch["v1"]["sentence"]["text"], ch["v2"]["sentence"]["text"], ch["meta"]["title"])
        ch["explanation"] = {"text": text or rule, "source": "llm" if text else "rules", "llm": status}
        if status != "off":
            ch["explanation"].update(rules=rule, raw=raw)
        ch["meta"].pop("renumbered", None)
        return ch

    with ThreadPoolExecutor(max_workers=4) as pool:
        changes = list(pool.map(explain, changes))

    def order(ch: dict) -> tuple:
        if ch["v2"]:
            return (ch["v2"]["start"], 0)
        # removed: place where its v1 neighbour landed
        return (_v2_anchor(ch["v1"]["start"], matches, c1, c2), 1)

    changes.sort(key=order)
    for i, ch in enumerate(changes):
        ch["id"] = f"c{i + 1}"

    stats = {k: sum(1 for c in changes if c["type"] == k) for k in ("modified", "added", "removed", "moved", "unclear")}
    stats["minor"] = sum(1 for c in changes if c.get("minor"))
    out = {
        "pair_id": pair_id,
        "docs": {
            "v1": {"name": name1, "text": t1, "clauses": [c.dict() for c in c1]},
            "v2": {"name": name2, "text": t2, "clauses": [c.dict() for c in c2]},
        },
        "alignment": [{"v1": m.v1, "v2": m.v2, "method": m.method, "confidence": m.confidence,
                       "similarity": m.text_similarity, "moved": m.moved} for m in matches],
        "changes": changes,
        "stats": stats,
        "engine": {"explainer": provider_name(), "aligner": f"heading/number + {semantic.name()}"},
        "cached": False,
    }
    CACHE_DIR.mkdir(exist_ok=True)
    cache.write_text(json.dumps(out), "utf-8")
    return out


def _v2_anchor(v1_start: int, matches, c1, c2) -> int:
    best = 0
    for m in matches:
        if m.v1 is not None and m.v2 is not None and c1[m.v1].start < v1_start:
            best = max(best, c2[m.v2].end)
    return best
