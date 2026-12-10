"""Compare two document texts: segment -> align -> diff -> explain."""
from __future__ import annotations

import hashlib
import json
import os
from difflib import SequenceMatcher
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from . import semantic
from .align import align
from .diff import diff_spans, sentence_around
from .explain import _MARKER, llm_explanation, provider_name, rule_explanation
from .segment import segment

UNCLEAR_CONFIDENCE = 0.6   # below this, alignment is too weak to describe the change
UNCLEAR_SIMILARITY = 0.35  # below this, the clause was rewritten beyond a reliable diff
UNCLEAR_CHURN = 0.45       # above this share of rewritten text, a word diff would mislead
UNCLEAR_KEPT = 0.2         # at most this share of the old text touched: the clause only grew, diff it
CACHE_DIR = Path(os.getenv("ELLE_CACHE_DIR") or Path(__file__).resolve().parent.parent / ".cache")
# ELLE_CACHE=off keeps uploaded text off disk (hosted demo); results are then recomputed each time
CACHE_ON = os.getenv("ELLE_CACHE", "on").lower() not in ("off", "0", "false", "no")
PIPELINE_VERSION = "0.5.8"  # bump when segmenting/alignment/diff logic changes, to invalidate the cache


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
    if CACHE_ON and cache.exists():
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

    # diff every matched pair first, so a passage deleted in one place and inserted in another
    # (in the same clause or a different one) can be reported once, as a move
    diffs: dict[int, list] = {}
    for k, m in enumerate(matches):
        if m.v1 is None or m.v2 is None:
            continue
        if m.method == "region":
            diffs[k] = diff_spans(t1, c1[m.v1].start, c1[m.v1_last].end, t2, c2[m.v2].start, c2[m.v2_last].end)
        else:
            diffs[k] = diff_spans(t1, c1[m.v1].body_start, c1[m.v1].end, t2, c2[m.v2].body_start, c2[m.v2].end)
    changes, moved_ids = _moved_passages(t1, c1, t2, c2, [h for hs in diffs.values() for h in hs], renumbered)
    diffs = {k: [h for h in hs if id(h) not in moved_ids] for k, hs in diffs.items()}

    for k, m in enumerate(matches):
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
        if m.method == "region":
            changes += _region_changes(t1, c1, t2, c2, m, renumbered, diffs[k])
            continue
        clause = {"v1": _ref(a), "v2": _ref(b)}
        if m.moved:
            changes.append({"type": "moved", "clause": clause,
                            "v1": _span(t1, a.start, a.body_start, a.start, a.end),
                            "v2": _span(t2, b.start, b.body_start, b.start, b.end),
                            "confidence": m.confidence, "method": m.method,
                            "meta": {"title": b.title, "from": a.key, "to": b.key}})
        hunks = diffs[k]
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
        ch["minor"] = rule.startswith(("Cross-reference updated", "Numbering changed", "Page number"))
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
                       "similarity": m.text_similarity, "moved": m.moved,
                       **({"v1_last": m.v1_last, "v2_last": m.v2_last} if m.method == "region" else {})}
                      for m in matches],
        "changes": changes,
        "stats": stats,
        "engine": {"explainer": provider_name(), "aligner": f"heading/number + {semantic.name()}"},
        "cached": False,
    }
    if CACHE_ON:
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        cache.write_text(json.dumps(out), "utf-8")
    return out


def _region_changes(t1, c1, t2, c2, m, renumbered, hunks) -> list[dict]:
    """A run whose clause boundaries moved (split, merged, re-lettered): diff it as one stretch of text,
    numbers and headings included, and cite each edit inside the clause that holds it."""
    g1, g2 = c1[m.v1:m.v1_last + 1], c2[m.v2:m.v2_last + 1]
    s1, e1, s2, e2 = g1[0].start, g1[-1].end, g2[0].start, g2[-1].end
    keys = {"v1": [c.key for c in g1], "v2": [c.key for c in g2]}
    churn = max(sum(h.a_end - h.a_start for h in hunks) / max(1, e1 - s1),
                sum(h.b_end - h.b_start for h in hunks) / max(1, e2 - s2)) if hunks else 0.0
    if churn > UNCLEAR_CHURN:
        return [{"type": "unclear", "clause": {"v1": _ref(g1[0]), "v2": _ref(g2[0])},
                 "v1": _span(t1, s1, e1, s1, e1), "v2": _span(t2, s2, e2, s2, e2),
                 "confidence": m.confidence, "method": m.method,
                 "meta": {"title": g2[0].title, "similarity": round(1 - churn, 3), "region": keys}}]

    def holder(cs, pos):
        return max((c for c in cs if c.start <= pos), key=lambda c: c.start, default=cs[0])

    def number_at(t: str, s: int, e: int) -> bool:
        """Empty, or a clause number / list marker standing at the start of its own line."""
        w = t[s:e].strip()
        return not w or (bool(_MARKER.fullmatch(w)) and not t[t.rfind("\n", 0, s) + 1:s].strip()
                         and (e >= len(t) or t[e].isspace()))

    out = []
    for h in hunks:
        a, b = holder(g1, h.a_start), holder(g2, h.b_start)
        numbering = number_at(t1, h.a_start, h.a_end) and number_at(t2, h.b_start, h.b_end)
        sa = sentence_around(t1, h.a_start, h.a_end, a.start, max(a.end, h.a_end))
        sb = sentence_around(t2, h.b_start, h.b_end, b.start, max(b.end, h.b_end))
        out.append({"type": "modified", "clause": {"v1": _ref(a), "v2": _ref(b)},
                    "v1": _span(t1, h.a_start, h.a_end, *sa), "v2": _span(t2, h.b_start, h.b_end, *sb),
                    "confidence": m.confidence, "method": m.method,
                    "meta": {"title": b.title, "renumbered": renumbered, "region": keys, "numbering": numbering}})
    return out


MOVE_MIN = 60    # characters: shorter deleted/inserted passages are too generic to call a move
MOVE_SIM = 0.85  # a deleted and an inserted passage this similar are one passage that moved


def _holder(cs, pos: int):
    """The innermost clause containing a position (clauses are consecutive, so: the last one starting at or before it)."""
    return max((c for c in cs if c.start <= pos), key=lambda c: c.start, default=cs[0])


def _flat(t: str) -> str:
    return " ".join(t.split())


def _slide(t: str, s: int, e: int) -> tuple[int, int]:
    """Shift a pure insertion/deletion right while that leaves the same text: a word diff may cut a
    moved paragraph as ". Paragraph ... law" instead of "Paragraph ... law." Also trim surrounding space."""
    while e < len(t) and t[s] == t[e] and not t[s].isalnum():
        s, e = s + 1, e + 1
    while s < e and t[s].isspace():
        s += 1
    while e > s and t[e - 1].isspace():
        e -= 1
    return s, e


def _moved_passages(t1, c1, t2, c2, hunks, renumbered) -> tuple[list[dict], set[int]]:
    """Pair pure deletions with pure insertions whose text is nearly the same: a passage that moved
    within a clause or between clauses. Returns the "moved" changes (plus any edits made inside the
    moved text) and the ids of the hunks they account for."""
    dels = [h for h in hunks if h.b_end == h.b_start and h.a_end - h.a_start >= MOVE_MIN]
    ins = [h for h in hunks if h.a_end == h.a_start and h.b_end - h.b_start >= MOVE_MIN]
    cands = []
    for d in dels:
        x = _flat(t1[d.a_start:d.a_end])
        for i in ins:
            y = _flat(t2[i.b_start:i.b_end])
            if min(len(x), len(y)) < MOVE_SIM * max(len(x), len(y)):
                continue
            sm = SequenceMatcher(None, x, y, autojunk=False)
            if sm.quick_ratio() >= MOVE_SIM and (r := sm.ratio()) >= MOVE_SIM:
                cands.append((r, id(d), id(i), d, i))
    out: list[dict] = []
    used: set[int] = set()
    for r, _, _, d, i in sorted(cands, key=lambda c: -c[0]):
        if id(d) in used or id(i) in used:
            continue
        used |= {id(d), id(i)}
        d1, d2 = _slide(t1, d.a_start, d.a_end)
        i1, i2 = _slide(t2, i.b_start, i.b_end)
        a, b = _holder(c1, d1), _holder(c2, i1)
        clause = {"v1": _ref(a), "v2": _ref(b)}
        out.append({"type": "moved", "clause": clause,
                    "v1": _span(t1, d1, d2, d1, d2),
                    "v2": _span(t2, i1, i2, i1, i2),
                    "confidence": round(r, 3), "method": "passage",
                    "meta": {"title": b.title, "from": a.key, "to": b.key, "passage": True}})
        # the moved text may also have been edited on the way
        for h in diff_spans(t1, d1, d2, t2, i1, i2):
            s1 = sentence_around(t1, h.a_start, h.a_end, d1, d2)
            s2 = sentence_around(t2, h.b_start, h.b_end, i1, i2)
            out.append({"type": "modified", "clause": {"v1": _ref(_holder(c1, h.a_start)), "v2": _ref(_holder(c2, h.b_start))},
                        "v1": _span(t1, h.a_start, h.a_end, *s1), "v2": _span(t2, h.b_start, h.b_end, *s2),
                        "confidence": round(r, 3), "method": "passage",
                        "meta": {"title": b.title, "renumbered": renumbered}})
    return out, used


def _v2_anchor(v1_start: int, matches, c1, c2) -> int:
    best = 0
    for m in matches:
        if m.v1 is not None and m.v2 is not None and c1[m.v1].start < v1_start:
            best = max(best, c2[m.v2].end)
    return best
