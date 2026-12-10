"""Where each character of a PDF's text sits on its page.

The PDF is read with pdfium, which reports a box for every character. We keep,
for every character of the *normalised* text Elle compares, the page and box it
came from, so any cited span can be drawn on the original page exactly:
citations stay reliable by construction, with no text search in the browser.

Coordinates are fractions of the page (origin top-left), so the frontend can
scale them to any zoom.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

from .parsing import normalize

Box = tuple[int, float, float, float, float]  # page, x0, y0, x1, y1 (fractions, top-left origin)


@dataclass
class Layout:
    pages: list[tuple[float, float]]  # page width, height in points
    boxes: list[Box | None]           # one per character of the normalised text

    def rects(self, start: int, end: int) -> list[list[float]]:
        """Merged line rectangles covering text[start:end]: [page, x, y, w, h]."""
        out: list[list[float]] = []
        cur: list[float] | None = None
        for b in self.boxes[max(0, start):max(0, end)]:
            if b is None:
                continue
            p, x0, y0, x1, y1 = b
            if cur is not None and cur[0] == p and _same_line(cur, y0, y1) and x0 >= cur[1] - 0.01:
                cur[1], cur[2] = min(cur[1], x0), min(cur[2], y0)
                cur[3], cur[4] = max(cur[3], x1), max(cur[4], y1)
                continue
            if cur is not None:
                out.append(cur)
            cur = [p, x0, y0, x1, y1]
        if cur is not None:
            out.append(cur)
        return [[int(p), round(x0, 4), round(y0, 4), round(x1 - x0, 4), round(y1 - y0, 4)] for p, x0, y0, x1, y1 in out]


    def caret(self, at: int) -> list[list[float]]:
        """A thin bar right after the last visible character before `at` (for insertion points)."""
        for i in range(min(at, len(self.boxes)) - 1, max(-1, at - 400), -1):
            b = self.boxes[i]
            if b is not None:
                p, _, y0, x1, y1 = b
                return [[int(p), round(x1, 4), round(y0, 4), 0.003, round(y1 - y0, 4)]]
        return []


def _same_line(cur: list[float], y0: float, y1: float) -> bool:
    overlap = min(cur[4], y1) - max(cur[2], y0)
    return overlap > 0.5 * min(cur[4] - cur[2], y1 - y0)


def _sub(pattern: str, repl: str, text: str, idx: list[int]) -> tuple[str, list[int]]:
    """re.sub that also carries a source-index map (replacement chars map to the match start)."""
    out: list[str] = []
    oi: list[int] = []
    pos = 0
    for m in re.finditer(pattern, text):
        out.append(text[pos:m.start()])
        oi.extend(idx[pos:m.start()])
        out.append(repl)
        oi.extend([idx[m.start()]] * len(repl))
        pos = m.end()
    out.append(text[pos:])
    oi.extend(idx[pos:])
    return "".join(out), oi


def normalize_with_map(raw: str) -> tuple[str, list[int]]:
    """Same output as parsing.normalize, plus each output char's index in `raw`."""
    text, idx = raw, list(range(len(raw)))
    for pat, rep in (("\r\n", "\n"), ("\r", "\n"), ("\xa0", " "), (r"[​-‍⁠﻿­]", ""), (r"[ \t]+", " "), (r" *\n *", "\n"), (r"\n{3,}", "\n\n")):
        text, idx = _sub(pat, rep, text, idx)
    lead = len(text) - len(text.lstrip())
    trail = len(text.rstrip())
    text, idx = text[lead:trail], idx[lead:trail]
    assert text == normalize(raw), "normalize_with_map drifted from normalize"
    return text, idx


def read_pdf(data: bytes) -> tuple[str, Layout]:
    import pypdfium2 as pdfium

    doc = pdfium.PdfDocument(data)
    try:
        raw: list[str] = []
        src: list[Box | None] = []
        pages: list[tuple[float, float]] = []
        for n in range(len(doc)):
            page = doc[n]
            cl, cb, cr, ct = page.get_cropbox()
            w, h = cr - cl, ct - cb
            pages.append((round(w, 2), round(h, 2)))
            tp = page.get_textpage()
            text = tp.get_text_range()
            skip: set[int] = set()
            # pdfium reports a hyphen at a line end as \x02 or U+FFFE (sometimes plus a line break).
            # In contracts these are nearly always real compounds ("third-party", "know-how"), so
            # keep a plain "-" and drop the break: re-wrapped text must not read as a change.
            for m in re.finditer("[\x02￾](\r\n|\n|\r)?", text):
                skip.update(range(m.start() + 1, m.end()))
            kept: list[str] = []
            for i, ch in enumerate(text):
                if i in skip:
                    continue
                if ch in "\x02￾":
                    ch = "-"
                kept.append(ch)
                if ch.isspace():
                    src.append(None)
                    continue
                l, b, r, t = tp.get_charbox(i, loose=True)
                src.append((n, (l - cl) / w, (ct - t) / h, (r - cl) / w, (ct - b) / h) if r > l else None)
            raw.append("".join(kept))
            if n < len(doc) - 1:
                raw.append("\n\n")
                src.extend([None, None])
            tp.close()
            page.close()
    finally:
        doc.close()
    full = "".join(raw)
    text, idx = normalize_with_map(full)
    return text, Layout(pages, [src[i] for i in idx])
