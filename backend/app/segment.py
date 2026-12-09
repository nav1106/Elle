"""Split a contract into clauses by heading / number.

Every clause keeps absolute character offsets into the document text, so any
span we cite later can be highlighted exactly.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, asdict

# "ARTICLE IV", "Section 3.2", "SECTION 12:"
_ARTICLE = re.compile(r"^(?:ARTICLE|Article|SECTION|Section)\s+([0-9IVXLC]+(?:\.[0-9]+)*)\.?\s*[:.\-–—]?\s*")
# "1. Title", "7.2 Text", "12.3.1 Text" (single-level numbers need a trailing dot)
_NUMBERED = re.compile(r"^((?:\d+\.)+\d*|\d+(?:\.\d+)+)\s+(?=[A-Z\"“(])")


@dataclass
class Clause:
    index: int
    key: str  # clause number as written, e.g. "7.2"; "preamble" for leading text
    title: str
    start: int
    end: int
    body_start: int

    def dict(self) -> dict:
        return asdict(self)


def _title_from(rest: str) -> str:
    rest = rest.strip()
    m = re.match(r"^(.{2,80}?)[.:](\s|$)", rest)
    if m:
        return m.group(1).strip()
    words = rest.split()
    return " ".join(words[:7]) + ("…" if len(words) > 7 else "")


def segment(text: str) -> list[Clause]:
    heads: list[tuple[int, str, str, int]] = []  # (start, key, title, body_start)
    pos = 0
    for line in text.split("\n"):
        stripped = line.lstrip()
        lead = len(line) - len(stripped)
        m = _ARTICLE.match(stripped) or _NUMBERED.match(stripped)
        if m:
            key = m.group(1).rstrip(".")
            rest = stripped[m.end():]
            heads.append((pos + lead, key, _title_from(rest), pos + lead + m.end()))
        pos += len(line) + 1

    clauses: list[Clause] = []
    if not heads or heads[0][0] > 0:
        first = heads[0][0] if heads else len(text)
        if text[:first].strip():
            clauses.append(Clause(0, "preamble", "Preamble", 0, first, 0))
    for i, (start, key, title, body) in enumerate(heads):
        end = heads[i + 1][0] if i + 1 < len(heads) else len(text)
        clauses.append(Clause(len(clauses), key, title, start, end, body))
    # sub-clauses whose "title" is really their first sentence borrow the parent's heading
    by_key = {c.key: c for c in clauses}
    for c in clauses:
        parent = by_key.get(c.key.rsplit(".", 1)[0]) if "." in c.key else None
        if parent and len(c.title) > 40:
            c.title = parent.title
    # trim trailing whitespace from clause ends
    for c in clauses:
        while c.end > c.start and text[c.end - 1].isspace():
            c.end -= 1
    return clauses
