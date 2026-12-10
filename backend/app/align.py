"""Deterministic clause alignment between v1 and v2.

Passes, strongest evidence first:
  1. same normalised heading (unique on both sides)       -> method "heading"
  2. same clause number and a compatible heading or body  -> method "number"
  2b. renumbered sub-clauses of a matched parent, by content and in order -> method "sibling"
  3. best fuzzy score over heading + body                 -> method "fuzzy"
     or, with app/semantic.py installed, reranker score      -> method "semantic"
Leftovers are additions (v2 only) or removals (v1 only).

Embeddings + a reranker (app/semantic.py) score only the leftover clauses of pass 3.
Without them installed, pass 3 uses difflib alone.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from difflib import SequenceMatcher

from . import semantic
from .segment import Clause


@dataclass
class Match:
    v1: int | None
    v2: int | None
    method: str  # heading | number | fuzzy | semantic | none
    confidence: float
    text_similarity: float
    moved: bool = False


def _norm(s: str) -> str:
    return re.sub(r"[^a-z0-9 ]+", "", s.lower()).strip()


def similarity(a: str, b: str) -> float:
    if not a and not b:
        return 1.0
    return SequenceMatcher(None, a, b, autojunk=False).ratio()


def _body(text: str, c: Clause) -> str:
    return text[c.body_start:c.end]


def _lis(seq: list[int]) -> set[int]:
    """Indices (into seq) of one longest increasing subsequence."""
    if not seq:
        return set()
    tails: list[int] = []
    tail_idx: list[int] = []
    prev = [-1] * len(seq)
    import bisect

    for i, v in enumerate(seq):
        j = bisect.bisect_left(tails, v)
        if j == len(tails):
            tails.append(v)
            tail_idx.append(i)
        else:
            tails[j] = v
            tail_idx[j] = i
        prev[i] = tail_idx[j - 1] if j > 0 else -1
    out, k = set(), tail_idx[-1]
    while k != -1:
        out.add(k)
        k = prev[k]
    return out


SIBLING_MIN = 0.6  # content score a renumbered sub-clause needs to pair with a sibling


def _lead(text: str) -> list[str]:
    """Words of a clause's first paragraph: what identifies a row. The tail of the last sub-clause
    often carries the parent's next paragraph on both sides, which says nothing about the row."""
    words: list[str] = []
    for para in re.split(r"\n[ \t]*\n", text.strip()):
        words += re.findall(r"\[\*\]|\w+", para.lower())
        if len(words) >= 3:
            break
    return words[:60]


def _containment(a: str, b: str) -> float:
    """Share of the shorter opening found, in order, in the other one: a row that gained words
    ("Year 2010: [*]" -> "Year 2010: Approx. [*] but no less than ...") still scores 1."""
    wa, wb = _lead(a), _lead(b)
    if not wa or not wb:
        return 0.0
    same = sum(blk.size for blk in SequenceMatcher(None, wa, wb, autojunk=False).get_matching_blocks())
    return same / min(len(wa), len(wb))


def _ancestor(key: str, index_of: dict[str, int]) -> int | None:
    while "." in key:
        key = key.rsplit(".", 1)[0]
        if key in index_of:
            return index_of[key]
    return None


def _siblings(t1: str, c1: list[Clause], t2: str, c2: list[Clause], used1: set[int], used2: set[int],
              matches: list["Match"], take) -> None:
    pair = {m.v1: m.v2 for m in matches}
    idx1 = {c.key: c.index for c in c1}
    idx2 = {c.key: c.index for c in c2}
    groups: dict[tuple[int, int], tuple[list[Clause], list[Clause]]] = {}
    for c in c1:
        p = _ancestor(c.key, idx1)
        if c.index not in used1 and p is not None and p in pair:
            groups.setdefault((p, pair[p]), ([], []))[0].append(c)
    for c in c2:
        p = _ancestor(c.key, idx2)
        if c.index not in used2 and p is not None:
            for (p1, p2), (_, right) in groups.items():
                if p2 == p:
                    right.append(c)
    for left, right in groups.values():
        cands = []
        for a in left:
            for b in right:
                score = _containment(_body(t1, a), _body(t2, b))
                if score >= SIBLING_MIN:
                    cands.append((score, a.index, b.index))
        chosen: list[tuple[int, int]] = []
        for score, i, j in sorted(cands, reverse=True):
            if i in used1 or j in used2:
                continue
            if any((i < x) != (j < y) for x, y in chosen):
                continue  # would cross an earlier pair: renumbering keeps order
            chosen.append((i, j))
            sim = similarity(_body(t1, c1[i]), _body(t2, c2[j]))
            take(i, j, "sibling", 0.6 + 0.4 * score, sim)


def align(t1: str, c1: list[Clause], t2: str, c2: list[Clause]) -> list[Match]:
    used1: set[int] = set()
    used2: set[int] = set()
    matches: list[Match] = []

    def take(i: int, j: int, method: str, conf: float, sim: float) -> None:
        used1.add(i)
        used2.add(j)
        matches.append(Match(i, j, method, round(conf, 3), round(sim, 3)))

    # 1. unique heading
    def heading_index(cs: list[Clause]) -> dict[str, int]:
        seen: dict[str, list[int]] = {}
        for c in cs:
            seen.setdefault(_norm(c.title), []).append(c.index)
        return {k: v[0] for k, v in seen.items() if len(v) == 1 and k}

    h1, h2 = heading_index(c1), heading_index(c2)
    for k, i in h1.items():
        if k in h2:
            j = h2[k]
            sim = similarity(_body(t1, c1[i]), _body(t2, c2[j]))
            take(i, j, "heading", 1.0 if sim >= 0.35 else 0.55, sim)

    # 2. same number
    by_key2 = {c.key: c.index for c in c2}
    for c in c1:
        if c.index in used1 or c.key not in by_key2:
            continue
        j = by_key2[c.key]
        if j in used2:
            continue
        tsim = similarity(_norm(c.title), _norm(c2[j].title))
        bsim = similarity(_body(t1, c), _body(t2, c2[j]))
        if tsim >= 0.6 or bsim >= 0.6:
            take(c.index, j, "number", 0.6 + 0.4 * max(tsim, bsim), bsim)

    # 2b. renumbered siblings: sub-clauses of one matched parent whose numbers shifted
    #     (3.1.1, 3.1.2 -> 3.1, 3.2). Paired by content, best first, never crossing each other.
    _siblings(t1, c1, t2, c2, used1, used2, matches, take)

    # 3. leftovers, greedy best-first: difflib on the wording, plus (when installed)
    #    embeddings + reranker on the meaning, for clauses that were renamed and reworded
    left = [a for a in c1 if a.index not in used1]
    right = [b for b in c2 if b.index not in used2]
    sem: dict[tuple[int, int], float] = {}
    if left and right and semantic.available():
        def text(t: str, c: Clause) -> str:
            return f"{c.title}. {_body(t, c)}"
        raw = semantic.match_scores([text(t1, a) for a in left], [text(t2, b) for b in right])
        sem = {(left[i].index, right[j].index): s for (i, j), s in raw.items()}
    cands: list[tuple[float, int, int, float, str]] = []
    for a in left:
        for b in right:
            tsim = similarity(_norm(a.title), _norm(b.title))
            bsim = similarity(_body(t1, a), _body(t2, b))
            score, method = 0.35 * tsim + 0.65 * bsim, "fuzzy"
            r = sem.get((a.index, b.index))
            if r is not None and r > score:
                score, method = r, "semantic"
            if score >= 0.45:
                cands.append((score, a.index, b.index, bsim, method))
    for score, i, j, bsim, method in sorted(cands, reverse=True):
        if i in used1 or j in used2:
            continue
        take(i, j, method, score, bsim)

    for c in c1:
        if c.index not in used1:
            matches.append(Match(c.index, None, "none", 1.0, 0.0))
    for c in c2:
        if c.index not in used2:
            matches.append(Match(None, c.index, "none", 1.0, 0.0))

    # moved = matched pairs that break the longest common order
    paired = sorted([m for m in matches if m.v1 is not None and m.v2 is not None], key=lambda m: m.v1)
    keep = _lis([m.v2 for m in paired])
    out_of_order = {m.v1 for k, m in enumerate(paired) if k not in keep}
    pair_of = {c1[m.v1].key: m.v1 for m in paired}
    for m in paired:
        if m.v1 not in out_of_order:
            continue
        key = c1[m.v1].key
        # a sub-clause that travelled with its moved parent is not a move of its own
        parent = pair_of.get(key.rsplit(".", 1)[0]) if "." in key else None
        if parent is None or parent not in out_of_order:
            m.moved = True

    matches.sort(key=lambda m: (m.v2 if m.v2 is not None else (m.v1 or 0) + 0.5))
    return matches
