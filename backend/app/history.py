"""Clause history across a document's versions.

Each clause is followed from version to version through the alignment of the
comparison between neighbours (V1→V2, V2→V3, ...). That gives a chain per
clause: where it appears, and what changed at each step, with the same cited
spans the comparison already holds. A clause can start late (added), end early
(removed), split into several (a region match) or merge into another.

Nothing here re-reads the documents: it reuses stored comparisons and only runs
a comparison for a neighbouring pair that has none yet (say, after a middle
version was deleted).
"""
from __future__ import annotations

from typing import Callable

# what a step looks like when several changes land on one clause; the strongest wins
_RANK = {"same": 0, "minor": 1, "moved": 2, "modified": 3, "unclear": 4, "added": 5, "removed": 6}


class _Chain:
    __slots__ = ("id", "at", "steps", "origin", "end")

    def __init__(self, cid: str):
        self.id = cid
        self.at: dict[int, int] = {}      # version number -> clause index in that version
        self.steps: dict[int, dict] = {}  # "to" version number -> step
        self.origin: dict | None = None   # {"kind": "split", "from": key} for a clause split off another
        self.end: dict | None = None      # {"kind": "merged", "into": key}


def _map(alignment: list[dict]) -> tuple[dict[int, int], dict[int, list[int]]]:
    """v1 clause -> v2 clause it continues as, and v1 clause -> extra v2 clauses split off it."""
    forward: dict[int, int] = {}
    extra: dict[int, list[int]] = {}
    for m in alignment:
        a, b = m.get("v1"), m.get("v2")
        if a is None or b is None:
            continue
        if m.get("method") == "region":
            a_last, b_last = m.get("v1_last", a), m.get("v2_last", b)
            n1, n2 = a_last - a + 1, b_last - b + 1
            for i in range(n1):  # spread the region's clauses over each other, in order
                forward.setdefault(a + i, b + round(i * (n2 - 1) / max(1, n1 - 1)) if n1 > 1 else b)
            used = set(forward[a + i] for i in range(n1))
            for j in range(n2):
                if b + j not in used:
                    owner = a + round(j * (n1 - 1) / max(1, n2 - 1)) if n2 > 1 else a
                    extra.setdefault(owner, []).append(b + j)
        else:
            forward[a] = b
    return forward, extra


def _short(ch: dict) -> dict:
    side = lambda s: s and {"text": s["text"], "sentence": s["sentence"]["text"]}  # noqa: E731
    return {"id": ch["id"], "type": ch["type"], "minor": bool(ch.get("minor")),
            "explanation": ch["explanation"]["text"], "v1": side(ch.get("v1")), "v2": side(ch.get("v2"))}


def build(versions: list[dict], pair: Callable[[dict, dict], tuple[str, dict]]) -> dict:
    """versions: [{"id", "number", "clauses": [...]}] oldest first (clauses filled from the comparisons).
    pair(v_prev, v_next) -> (comparison_id, stored result) for neighbouring versions."""
    chains: list[_Chain] = []
    owner: dict[tuple[int, int], _Chain] = {}  # (version number, clause index) -> chain
    order: list[_Chain] = []
    clauses: dict[int, list[dict]] = {}

    def new(num: int, idx: int) -> _Chain:
        c = _Chain(f"k{len(chains) + 1}")
        c.at[num] = idx
        chains.append(c)
        owner[(num, idx)] = c
        return c

    steps: list[dict] = []
    for prev, nxt in zip(versions, versions[1:]):
        cid, result = pair(prev, nxt)
        a_num, b_num = prev["number"], nxt["number"]
        clauses.setdefault(a_num, result["docs"]["v1"]["clauses"])
        clauses[b_num] = result["docs"]["v2"]["clauses"]
        steps.append({"from": a_num, "to": b_num, "comparison_id": cid})
        if not order:
            order = [new(a_num, i) for i in range(len(clauses[a_num]))]

        forward, extra = _map(result.get("alignment", []))
        taken: set[int] = set()
        for i in range(len(clauses[a_num])):
            ch = owner.get((a_num, i))
            if ch is None:
                continue
            j = forward.get(i)
            if j is None:
                ch.steps[b_num] = {"status": "removed", "changes": []}
                continue
            if j in taken:  # two clauses ran into one: the first continues, this one merged into it
                ch.steps[b_num] = {"status": "removed", "changes": []}
                ch.end = {"kind": "merged", "into": clauses[b_num][j]["key"]}
                continue
            taken.add(j)
            ch.at[b_num] = j
            owner[(b_num, j)] = ch
            ch.steps[b_num] = {"status": "same", "changes": []}

        new_order: list[_Chain] = []
        placed: set[str] = set()
        for j in range(len(clauses[b_num])):
            ch = owner.get((b_num, j))
            if ch is None:
                ch = new(b_num, j)
                src = next((a for a, bs in extra.items() if j in bs), None)
                if src is not None:
                    ch.origin = {"kind": "split", "from": clauses[a_num][src]["key"]}
                ch.steps[b_num] = {"status": "added", "changes": []}
            new_order.append(ch)
            placed.add(ch.id)
        # clauses that ended here stay listed, right after the clause that preceded them
        for pos, ch in enumerate(order):
            if ch.id in placed or ch.steps.get(b_num, {}).get("status") != "removed":
                continue
            before = next((order[k] for k in range(pos - 1, -1, -1) if order[k].id in placed), None)
            at = new_order.index(before) + 1 if before else 0
            new_order.insert(at, ch)
            placed.add(ch.id)
        # clauses removed in an earlier step keep their place too
        for pos, ch in enumerate(order):
            if ch.id not in placed:
                before = next((order[k] for k in range(pos - 1, -1, -1) if order[k].id in placed), None)
                new_order.insert(new_order.index(before) + 1 if before else 0, ch)
                placed.add(ch.id)
        order = new_order

        # attach each change to the clause it cites
        start_a = {c["start"]: i for i, c in enumerate(clauses[a_num])}
        start_b = {c["start"]: i for i, c in enumerate(clauses[b_num])}
        for change in result["changes"]:
            ref = change["clause"]
            ch = None
            if ref.get("v2") and ref["v2"]["start"] in start_b:
                ch = owner.get((b_num, start_b[ref["v2"]["start"]]))
            if ch is None and ref.get("v1") and ref["v1"]["start"] in start_a:
                ch = owner.get((a_num, start_a[ref["v1"]["start"]]))
            if ch is None or b_num not in ch.steps:
                continue
            step = ch.steps[b_num]
            step["changes"].append(_short(change))
            kind = "minor" if change.get("minor") else change["type"]
            if _RANK.get(kind, 0) > _RANK[step["status"]]:
                step["status"] = kind

    if not versions:
        return {"versions": [], "steps": [], "clauses": []}
    if len(versions) == 1:  # one version: every clause, nothing to compare yet
        only = versions[0]
        clauses[only["number"]] = only.get("clauses", [])
        order = [new(only["number"], i) for i in range(len(clauses[only["number"]]))]

    out = []
    for ch in order:
        last = max(ch.at)
        c = clauses[last][ch.at[last]]
        changed = sorted(n for n, s in ch.steps.items() if s["status"] not in ("same",))
        out.append({
            "id": ch.id, "key": c["key"], "title": c["title"],
            "first": min(ch.at), "last": last, "at": {str(n): i for n, i in ch.at.items()},
            "keys": {str(n): clauses[n][i]["key"] for n, i in ch.at.items()},
            "origin": ch.origin, "end": ch.end,
            "changed_in": changed,
            "steps": [{"from": s["from"], "to": s["to"], "comparison_id": s["comparison_id"], **ch.steps[s["to"]]}
                      for s in steps if s["to"] in ch.steps],
        })
    return {"versions": [{"id": v["id"], "number": v["number"]} for v in versions], "steps": steps, "clauses": out}
