"""Pieces shared by the compare endpoints and the saved-documents API."""
from __future__ import annotations

import os
import threading
from dataclasses import dataclass

from fastapi import UploadFile

from .compare import NoClauses, compare_texts
from .parsing import SUPPORTED, ParseError, extract, is_supported, normalize

MAX_BYTES = int(os.getenv("ELLE_MAX_BYTES", str(10 * 1024 * 1024)))
# comparisons are CPU-heavy (and may load the matching models): a few at a time, so a
# small host doesn't run out of memory. Callers run in worker threads, never the event loop.
JOBS = threading.BoundedSemaphore(int(os.getenv("ELLE_MAX_JOBS", "2")))


class ApiError(Exception):
    def __init__(self, status: int, title: str, detail: str):
        self.status, self.title, self.detail = status, title, detail


@dataclass
class Parsed:
    text: str
    name: str
    layout: object | None   # layout.Layout for PDFs with a text layer
    data: bytes | None      # the uploaded file (None for pasted text)


def read_upload(upload: UploadFile | None, text: str | None, label: str) -> Parsed:
    """Blocking: call from a worker thread (FastAPI runs plain `def` endpoints in one)."""
    if upload is not None and upload.filename:
        if not is_supported(upload.filename):
            raise ApiError(415, "Elle can’t read that file",
                           f"{label} is “{upload.filename}”. Use {', '.join(sorted(SUPPORTED))}.")
        data = upload.file.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise ApiError(413, "That file is too heavy",
                           f"{label} is over {MAX_BYTES // (1024 * 1024)} MB. Split it or export text only.")
        try:
            body, layout = extract(upload.filename, data)
        except ParseError as exc:
            raise ApiError(422, "Elle couldn’t find the words", f"{label}: {exc}")
        out = Parsed(body, upload.filename, layout, data)
    elif text and text.strip():
        if len(text.encode()) > MAX_BYTES:
            raise ApiError(413, "That text is too heavy", f"{label} is over {MAX_BYTES // (1024 * 1024)} MB.")
        out = Parsed(normalize(text), f"{label} (pasted)", None, None)
    else:
        raise ApiError(422, "One version is missing", f"Add {label} as a file or pasted text.")
    if len(out.text) < 40:
        raise ApiError(422, "Elle couldn’t find the words", f"{label} has almost no text to compare.")
    return out


def with_layout(result: dict, layouts: dict) -> dict:
    """Attach page rectangles for every cited span and sentence (PDF uploads only).
    Kept out of the cache: the cache is keyed by text, the layout by file."""
    for side, lay in layouts.items():
        if lay is None:
            continue
        result["docs"][side]["pages"] = [{"w": w, "h": h} for w, h in lay.pages]
        for c in result["changes"]:
            sp = c.get(side)
            if not sp:
                continue
            sp["rects"] = lay.rects(sp["start"], sp["end"])
            sp["caret"] = not sp["rects"]
            if sp["caret"]:  # text inserted in the other version: mark the point
                sp["rects"] = lay.caret(sp["start"])
            sp["sentence"]["rects"] = lay.rects(sp["sentence"]["start"], sp["sentence"]["end"])
    return result


def run_compare(t1: str, t2: str, n1: str, n2: str, l1=None, l2=None) -> dict:
    """Blocking: segment, align, diff, explain, then add page boxes."""
    with JOBS:
        try:
            result = compare_texts(t1, t2, n1, n2)
        except NoClauses:
            raise ApiError(422, "No clauses found",
                           "Elle couldn’t find numbered clauses or headings in one of the versions.")
    return with_layout(result, {"v1": l1, "v2": l2})
