"""Generate v1/v2 eval pairs from real contracts by applying scripted, known edits.

Each edit records exactly where it sits in v1 and in v2 (character offsets into the
normalised text), so scoring never depends on Elle's own clause segmentation.

Run from backend/:  .venv/Scripts/python -m eval.make_cases
Writes eval/contracts/generated/<name>.v2.txt (+ .ctrl.txt) and eval/cases/cuad/<name>.json
"""
from __future__ import annotations

import json
import random
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from app.parsing import normalize  # noqa: E402

SRC = ROOT / "eval" / "contracts" / "cuad"
GEN = ROOT / "eval" / "contracts" / "generated"
OUT = ROOT / "eval" / "cases" / "cuad"

ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
TENS = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split()


def words(n: int) -> str:
    if n < 20:
        return ONES[n]
    if n < 100:
        return TENS[n // 10] + ("" if n % 10 == 0 else "-" + ONES[n % 10])
    return ONES[n // 100] + " hundred" + ("" if n % 100 == 0 else " " + words(n % 100))


MONTHS = "January February March April May June July August September October November December".split()
STATES = ["Delaware", "New York", "California", "Texas", "Florida", "Illinois", "Massachusetts", "Nevada"]
RENAMES = {"confidentiality": "Non-Disclosure", "termination": "Ending the Agreement", "indemnification": "Indemnity",
           "insurance": "Insurance Coverage", "notices": "Communications", "term": "Duration", "warranties": "Assurances",
           "governing law": "Applicable Law", "payment": "Fees and Invoicing", "assignment": "Transfer of Rights",
           "force majeure": "Events Beyond Control", "audit": "Inspection Rights"}
INSERTS = [
    "Each party shall maintain commercial general liability insurance of at least $2,000,000 per occurrence.",
    "Either party may terminate this Agreement on ninety (90) days' written notice if the other party undergoes a change of control.",
    "Neither party shall issue any press release regarding this Agreement without the other party's prior written consent.",
    "All amounts payable under this Agreement are exclusive of value added tax, which shall be added where applicable.",
]
NEW_SUBCLAUSE = ("Data Protection. Each party shall comply with all applicable data protection laws when it "
                 "processes personal data received from the other party under this Agreement.")
REWRITE = ("The parties will hold a joint review meeting each calendar quarter to assess performance, agree corrective "
           "actions and update the forecast. Minutes of each meeting will be circulated within ten (10) business days "
           "and will not amend this Agreement unless signed by both parties.")


class Builder:
    """Collects non-overlapping edits on v1 and renders v2 with exact offsets."""

    def __init__(self, text: str, rng: random.Random):
        self.t, self.rng = text, rng
        self.ops: list[tuple[int, int, str, int]] = []  # (start, end, replacement, edit_index)
        self.edits: list[dict] = []
        self.taken: list[tuple[int, int]] = []

    def free(self, s: int, e: int, pad: int = 150) -> bool:
        if "[*" in self.t[max(0, s - 20):e + 20]:
            return False  # skip redacted regions
        return all(e + pad <= a or s - pad >= b for a, b in self.taken)

    def add(self, kind: str, accept: list[str], ops: list[tuple[int, int, str]], note: str) -> None:
        idx = len(self.edits)
        for s, e, r in ops:
            self.ops.append((s, e, r, idx))
            self.taken.append((s, max(e, s + 1)))
        self.edits.append({"kind": kind, "accept": accept, "note": note})

    def pick(self, pattern: str, flags=0, group: int = 0):
        ms = [m for m in re.finditer(pattern, self.t, flags) if self.free(m.start(group), m.end(group))]
        return self.rng.choice(ms) if ms else None

    def render(self) -> tuple[str, list[dict]]:
        out, pos, delta = [], 0, 0
        per: dict[int, list[tuple[list[int], list[int]]]] = {}
        for s, e, r, idx in sorted(self.ops, key=lambda o: (o[0], o[1])):
            out.append(self.t[pos:s])
            v2s = s + delta
            per.setdefault(idx, []).append(([s, e], [v2s, v2s + len(r)]))
            out.append(r)
            pos, delta = e, delta + len(r) - (e - s)
        out.append(self.t[pos:])
        v2 = "".join(out)
        edits = []
        for i, ed in enumerate(self.edits):
            spans = per[i]
            # a move is a deletion plus an insertion: v1 cites the removed text, v2 the inserted text
            v1 = max((sp[0] for sp in spans), key=lambda r: r[1] - r[0])
            v2r = max((sp[1] for sp in spans), key=lambda r: r[1] - r[0])
            edits.append(dict(ed, v1=v1, v2=v2r, v1_text=self.t[v1[0]:v1[1]], v2_text=v2[v2r[0]:v2r[1]]))
        return v2, edits


def make(text: str, seed: int) -> tuple[str, list[dict]]:
    rng = random.Random(seed)
    b = Builder(text, rng)

    def money():
        m = b.pick(r"\$\s?(\d{1,3}(?:,\d{3})+|\d{3,})(?:\.\d{2})?")
        if m:
            v = int(m.group(1).replace(",", ""))
            new = f"${(v * 2 if rng.random() < 0.5 else max(1, v // 2)):,}"
            b.add("amount", ["modified"], [(m.start(), m.end(), new)], f"{m.group(0)} -> {new}")

    def duration():
        m = b.pick(r"\b([a-z]+(?:-[a-z]+)?) \((\d{1,3})\) ((?:business |calendar )?(?:days|months|years))")
        if m:
            n = int(m.group(2))
            n2 = n + (15 if "day" in m.group(3) else 6 if "month" in m.group(3) else 1)
            new = f"{words(n2)} ({n2}) {m.group(3)}"
            b.add("period", ["modified"], [(m.start(), m.end(), new)], f"{m.group(0)} -> {new}")
        else:
            m = b.pick(r"\b(\d{1,3}) ((?:business |calendar )?(?:days|months|years))\b")
            if m:
                n2 = int(m.group(1)) + 10
                b.add("period", ["modified"], [(m.start(1), m.end(1), str(n2))], f"{m.group(0)} -> {n2} {m.group(2)}")

    def date():
        m = b.pick(r"\b(" + "|".join(MONTHS) + r") (\d{1,2}), (\d{4})")
        if m:
            new = f"{MONTHS[(MONTHS.index(m.group(1)) + 3) % 12]} {m.group(2)}, {int(m.group(3)) + 1}"
            b.add("date", ["modified"], [(m.start(), m.end(), new)], f"{m.group(0)} -> {new}")

    def modal():
        m = b.pick(r"(?<=[a-z] )shall(?= [a-z])", 0)
        if m:
            b.add("modal", ["modified"], [(m.start(), m.end(), "may")], "shall -> may")

    def negate():
        m = b.pick(r"(?<=[a-z] )(will|shall) (?=(?:use|provide|pay|deliver|notify|maintain|keep|indemnify|permit)\b)")
        if m:
            b.add("negation", ["modified"], [(m.end() - 1, m.end() - 1, " not")], f"{m.group(1)} -> {m.group(1)} not")

    def state():
        m = b.pick(r"\b(?:State|Commonwealth) of (" + "|".join(STATES) + r")\b")
        if m:
            other = rng.choice([s for s in STATES if s != m.group(1)])
            b.add("jurisdiction", ["modified"], [(m.start(1), m.end(1), other)], f"{m.group(1)} -> {other}")

    def sentences():
        return [m for m in re.finditer(r"(?<=[.;] )[A-Z][^.;\n]{60,380}\.(?= [A-Z(]|\n)", b.t)
                if m.start() > len(b.t) * 0.1 and b.free(m.start(), m.end())]

    def delete_sentence():
        c = sentences()
        if c:
            m = rng.choice(c)
            st, e = m.start(), m.end()
            if b.t[e:e + 1] == " ":
                e += 1  # take the following space with it
            elif b.t[st - 1:st] == " ":
                st -= 1  # last sentence of a paragraph: take the preceding space
            b.add("sentence_removed", ["modified"], [(st, e, "")], m.group(0)[:60])

    def insert_sentence():
        c = sentences()
        if c:
            m = rng.choice(c)
            ins = " " + rng.choice(INSERTS)
            b.add("sentence_added", ["modified"], [(m.end(), m.end(), ins)], ins[:60])

    def paragraphs():
        return [m for m in re.finditer(r"(?<=\n\n)[^\n]{150,1200}(?=\n\n)", b.t) if m.start() > len(b.t) * 0.15]

    def move():
        ps = [p for p in paragraphs() if b.free(p.start(), p.end(), pad=10)]
        if len(ps) < 4:
            return
        p = rng.choice(ps)
        dests = [q for q in ps if abs(q.start() - p.start()) > 2000 and b.free(q.start(), q.start(), pad=10)]
        if not dests:
            return
        q = rng.choice(dests)
        body = p.group(0)
        kind = "moved"
        h = re.match(r"^(\d+(?:\.\d+)*\.?\s+)([A-Z][A-Za-z ]{2,30})(\.)", body)
        if h and h.group(2).strip().lower() in RENAMES:
            body = h.group(1) + RENAMES[h.group(2).strip().lower()] + body[h.end(2):]
            kind = "moved_renamed"
        b.add(kind, ["moved"], [(p.start(), p.end() + 2, ""), (q.start(), q.start(), body + "\n\n")], body[:60])

    def rewrite():
        ps = [p for p in paragraphs() if 300 <= len(p.group(0)) <= 900 and b.free(p.start(), p.end())]
        if ps:
            p = rng.choice(ps)
            h = re.match(r"^(\d+(?:\.\d+)*\.?\s+(?:[A-Z][A-Za-z ]{2,30}\.\s+)?)", p.group(0))
            s = p.start() + (h.end() if h else 0)
            b.add("rewritten", ["unclear", "modified"], [(s, p.end(), REWRITE)], "paragraph rewritten")

    def move_renamed():
        # a numbered clause whose heading we can rename, moved far away: the hard case for alignment
        hs = [m for m in re.finditer(r"(?<=\n\n)(\d+(?:\.\d+)*\.?\s+)([A-Z][A-Za-z ]{2,30})\.[^\n]{40,1500}(?=\n\n)", b.t)
              if m.group(2).strip().lower() in RENAMES and b.free(m.start(), m.end(), pad=10)]
        if not hs:
            return
        p = rng.choice(hs)
        dests = [q.start() for q in paragraphs() if abs(q.start() - p.start()) > 1500 and b.free(q.start(), q.start(), pad=10)]
        if not dests:
            return
        d = rng.choice(dests)
        body = p.group(1) + RENAMES[p.group(2).strip().lower()] + p.group(0)[p.end(2) - p.start():]
        b.add("moved_renamed", ["moved"], [(p.start(), p.end() + 2, ""), (d, d, body + "\n\n")], body[:60])

    def renumber():
        # a new sub-clause inserted at the head of a run of numbered siblings: every later sibling
        # shifts (7.2 -> 7.3, ...). Only the insertion is a real change; each new number is cosmetic.
        heads = list(re.finditer(r"(?<=\n\n)(\d+)\.(\d+)(\.?)[ \t]+(?=[A-Z])", b.t))
        runs, run = [], []
        for m in heads:
            if run and m.group(1) == run[-1].group(1) and int(m.group(2)) == int(run[-1].group(2)) + 1:
                run.append(m)
            else:
                if len(run) >= 3:
                    runs.append(run)
                run = [m]
        if len(run) >= 3:
            runs.append(run)
        runs = [r for r in runs if all(b.free(m.start(), m.end(), pad=10) for m in r) and b.free(r[0].start(), r[0].start())]
        if not runs:
            return
        r = random.Random(seed + 7919).choice(runs)
        first = r[0]
        new = f"{first.group(1)}.{first.group(2)}{first.group(3)} {NEW_SUBCLAUSE}\n\n"
        b.add("subclause_inserted", ["added"], [(first.start(), first.start(), new)], new[:60])
        for m in r:
            n2 = f"{m.group(1)}.{int(m.group(2)) + 1}"
            b.add("renumbered", ["modified"], [(m.start(), m.start() + len(m.group(1)) + 1 + len(m.group(2)), n2)],
                  f"{m.group(1)}.{m.group(2)} -> {n2}")
            b.edits[-1]["optional"] = True

    def last_siblings():
        """(heading, next heading or None, paragraph end) for numbered sub-clauses, with whether each is
        the last of its run: splitting or merging the last one needs no renumbering."""
        heads = list(re.finditer(r"(?<=\n\n)(\d+)\.(\d+)(\.?)[ \t]+(?=[A-Z])", b.t))
        out = []
        for k, m in enumerate(heads):
            nxt = heads[k + 1] if k + 1 < len(heads) else None
            end = b.t.find("\n\n", m.end())
            end = len(b.t) if end == -1 else end
            is_next = bool(nxt and nxt.group(1) == m.group(1) and int(nxt.group(2)) == int(m.group(2)) + 1)
            out.append((m, nxt if is_next else None, end))
        return out

    TAIL = ", unless the parties agree otherwise in writing"  # inserted before the final full stop

    def split():
        # the last sub-clause of a run cut in two at a sentence boundary, and the new part reworded:
        # only the rewording is a real change; the new number is cosmetic
        rs = random.Random(seed + 104729)
        cands = []
        for m, nxt, end in last_siblings():
            if nxt is not None or b.t[end - 1:end] != ".":
                continue
            cuts = [x.start() + 1 for x in re.finditer(r"\. (?=[A-Z])", b.t[m.end():end])]
            cuts = [m.end() + c for c in cuts if c >= 80 and end - (m.end() + c) >= 80]
            if cuts and b.free(m.start(), end, pad=10):
                cands.append((m, cuts, end))
        if not cands:
            return
        m, cuts, end = rs.choice(cands)
        cut = rs.choice(cuts)
        n2 = f"{m.group(1)}.{int(m.group(2)) + 1}{m.group(3)}"
        b.add("split", ["modified"], [(cut, cut + 1, f"\n\n{n2} ")], f"{m.group(1)}.{m.group(2)} split; new {n2}")
        b.edits[-1]["optional"] = True
        b.add("split_reworded", ["modified"], [(end - 1, end - 1, TAIL)], "split-off part reworded")

    def merge():
        # the last two sub-clauses of a run joined into one, and the joined part reworded
        rs = random.Random(seed + 130363)
        sib = last_siblings()
        last = {id(m) for m, nxt, _ in sib if nxt is None}
        cands = [(m, nxt) for m, nxt, end in sib
                 if nxt is not None and id(nxt) in last and end + 2 == nxt.start()]
        ends = {id(m): end for m, _, end in sib}
        cands = [(m, nxt) for m, nxt in cands if b.t[ends[id(nxt)] - 1:ends[id(nxt)]] == "."
                 and b.free(m.start(), ends[id(nxt)], pad=10)]
        if not cands:
            return
        m, nxt = rs.choice(cands)
        end = ends[id(nxt)]
        b.add("merge", ["modified"], [(nxt.start() - 2, nxt.end(), " ")], f"{nxt.group(1)}.{nxt.group(2)} merged into {m.group(1)}.{m.group(2)}")
        b.edits[-1]["optional"] = True
        b.add("merge_reworded", ["modified"], [(end - 1, end - 1, TAIL)], "merged-in part reworded")

    # renumber, split and merge run last on their own random streams, so adding them left every other edit unchanged
    for fn in (move_renamed, move, rewrite, money, duration, date, modal, negate, state, delete_sentence, insert_sentence,
               renumber, split, merge):
        fn()
    return b.render()


def control(text: str, seed: int) -> str:
    """Same words, different line wrapping: a correct comparer reports nothing."""
    rng = random.Random(seed)
    out = []
    for i, ch in enumerate(text):
        out.append("\n" if ch == " " and rng.random() < 0.01 and text[i - 1] not in ".:;" else ch)
    return "".join(out)


def paraphrase_case() -> dict:
    """Hand-written: three clauses renamed, reworded and moved (same obligation, new words),
    plus two decoys a semantic matcher must NOT pair: a deleted clause and an unrelated new one."""
    v1p, v2p = "app/demo/msa_v1.txt", "eval/contracts/handmade/msa_paraphrase.v2.txt"
    v1 = normalize((ROOT / v1p).read_text("utf-8"))
    v2 = normalize((ROOT / v2p).read_text("utf-8"))

    def para(t: str, head: str) -> list[int]:
        s = t.index(head)
        e = t.find("\n", s)
        return [s, e if e != -1 else len(t.rstrip())]

    same = ["moved", "modified", "unclear"]
    pairs = [("paraphrased", same, "8. Confidentiality.", "11. Non-Disclosure."),
             ("paraphrased", same, "9. Audit Rights.", "8. Records and Inspection."),
             ("paraphrased", same, "10. Non-Solicitation.", "9. Hiring Restrictions.")]
    expected = []
    for kind, accept, h1, h2 in pairs:
        a, b = para(v1, h1), para(v2, h2)
        expected.append({"kind": kind, "accept": accept, "note": f"{h1} -> {h2}", "v1": a, "v2": b,
                         "v1_text": v1[a[0]:a[1]], "v2_text": v2[b[0]:b[1]]})
    n = para(v1, "12. Notices.")
    end = len(v2.rstrip())
    expected.append({"kind": "decoy_removed", "accept": ["removed"], "note": "Notices deleted", "v1": n,
                     "v2": [end, end], "v1_text": v1[n[0]:n[1]], "v2_text": ""})
    i = para(v2, "12. Insurance.")
    expected.append({"kind": "decoy_added", "accept": ["added"], "note": "Insurance added", "v1": [len(v1), len(v1)],
                     "v2": i, "v1_text": "", "v2_text": v2[i[0]:i[1]]})
    return {"name": "msa_paraphrase", "source": v1p, "v1": v1p, "v2": v2p, "expected": expected}


def main() -> None:
    GEN.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    total = 0
    for i, p in enumerate(sorted(SRC.glob("*.txt"))):
        v1 = normalize(p.read_text("utf-8", errors="replace"))
        v2, edits = make(v1, seed=1000 + i)
        assert normalize(v2) == v2, f"{p.name}: v2 not normalisation-stable"
        for ed in edits:
            assert v1[slice(*ed["v1"])] == ed["v1_text"] and v2[slice(*ed["v2"])] == ed["v2_text"]
        ctrl = control(v1, seed=2000 + i)
        (GEN / f"{p.stem}.v2.txt").write_text(v2, "utf-8")
        (GEN / f"{p.stem}.ctrl.txt").write_text(ctrl, "utf-8")
        case = {"name": p.stem, "source": f"eval/contracts/cuad/{p.name}", "v1": f"eval/contracts/cuad/{p.name}",
                "v2": f"eval/contracts/generated/{p.stem}.v2.txt", "control": f"eval/contracts/generated/{p.stem}.ctrl.txt",
                "expected": edits}
        (OUT / f"{p.stem}.json").write_text(json.dumps(case, indent=1), "utf-8")
        total += len(edits)
        print(f"{p.stem:14} {len(edits):2} edits: {', '.join(e['kind'] for e in edits)}")
    hand = paraphrase_case()
    (OUT / f"{hand['name']}.json").write_text(json.dumps(hand, indent=1), "utf-8")
    total += len(hand["expected"])
    print(f"{hand['name']:14} {len(hand['expected']):2} edits: {', '.join(e['kind'] for e in hand['expected'])}")
    print(f"total labelled edits: {total}")


if __name__ == "__main__":
    main()
