"""Word-level diff of an aligned clause pair, with absolute citation spans."""
from __future__ import annotations

import re
from dataclasses import dataclass
from difflib import SequenceMatcher

# numbers ("1,000,000", "1.5") and parenthesised numerals ("(30)") stay whole
_TOKEN = re.compile(r"\(\d+\)|\d[\d,]*(?:\.\d+)?|\w+|[^\w\s]|\s+")


@dataclass
class Hunk:
    a_start: int
    a_end: int
    b_start: int
    b_end: int


def _tokens(text: str, offset: int) -> list[tuple[str, int, int]]:
    return [(m.group(0), offset + m.start(), offset + m.end()) for m in _TOKEN.finditer(text)]


def diff_spans(t1: str, s1: int, e1: int, t2: str, s2: int, e2: int) -> list[Hunk]:
    a = _tokens(t1[s1:e1], s1)
    b = _tokens(t2[s2:e2], s2)
    # compare whitespace-insensitively so reflowed lines are not "changes"
    ka = [" " if tok.isspace() else tok for tok, _, _ in a]
    kb = [" " if tok.isspace() else tok for tok, _, _ in b]
    sm = SequenceMatcher(None, ka, kb, autojunk=False)

    hunks: list[Hunk] = []
    for op, i1, i2, j1, j2 in sm.get_opcodes():
        if op == "equal":
            continue
        a_start = a[i1][1] if i1 < len(a) else e1
        a_end = a[i2 - 1][2] if i2 > i1 else a_start
        b_start = b[j1][1] if j1 < len(b) else e2
        b_end = b[j2 - 1][2] if j2 > j1 else b_start
        if not t1[a_start:a_end].strip() and not t2[b_start:b_end].strip():
            continue
        hunks.append(Hunk(a_start, a_end, b_start, b_end))

    # merge hunks separated by a short gap in the same sentence ("thirty (30)" -> "forty-five (45)")
    merged: list[Hunk] = []
    for h in hunks:
        if merged:
            p = merged[-1]
            gap_a, gap_b = t1[p.a_end:h.a_start], t2[p.b_end:h.b_start]
            # whitespace-insensitive: a PDF wraps the same words at different points in each version
            short = len(re.findall(r"\w+", gap_a)) <= 2 and " ".join(gap_a.split()) == " ".join(gap_b.split())
            # a single line break is a wrap, not a boundary; a blank line or sentence end still is
            if short and not re.search(r"[.;]|\n\s*\n", gap_a + gap_b):
                p.a_end, p.b_end = max(p.a_end, h.a_end), max(p.b_end, h.b_end)
                continue
        merged.append(Hunk(h.a_start, h.a_end, h.b_start, h.b_end))

    for h in merged:  # trim whitespace at span edges
        h.a_start, h.a_end = _trim(t1, h.a_start, h.a_end)
        h.b_start, h.b_end = _trim(t2, h.b_start, h.b_end)
    return merged


def _trim(t: str, s: int, e: int) -> tuple[int, int]:
    while s < e and t[s].isspace():
        s += 1
    while e > s and t[e - 1].isspace():
        e -= 1
    return s, e


_SENT_END = re.compile(r"(?<=[.;:])\s+(?=[A-Z\"“(0-9])|\n")


def sentence_around(text: str, start: int, end: int, lo: int, hi: int) -> tuple[int, int]:
    """Smallest sentence range in [lo, hi) that contains [start, end)."""
    s = lo
    for m in _SENT_END.finditer(text, lo, hi):
        if m.end() <= start:
            s = m.end()
        else:
            break
    e = hi
    for m in _SENT_END.finditer(text, max(end, s), hi):
        e = m.start()
        break
    return _trim(text, s, max(e, end))
