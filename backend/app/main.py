"""Elle API. Run: uvicorn app.main:app --reload --port 8000 (from backend/)."""
from __future__ import annotations

import asyncio
import os
import threading
from pathlib import Path

from fastapi import FastAPI, File, Form, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from . import semantic
from .compare import NoClauses, compare_texts
from .explain import provider_name
from .parsing import SUPPORTED, ParseError, extract, is_supported, normalize

MAX_BYTES = int(os.getenv("ELLE_MAX_BYTES", str(10 * 1024 * 1024)))
DEMO = Path(__file__).resolve().parent / "demo"
# comparisons are CPU-heavy (and load the matching models): run them off the event loop,
# a few at a time, so health checks still answer and a small host doesn't run out of memory
JOBS = asyncio.Semaphore(int(os.getenv("ELLE_MAX_JOBS", "2")))


async def _run(fn, *args):
    async with JOBS:
        return await run_in_threadpool(fn, *args)

app = FastAPI(title="Elle", version="0.1.0")
# load the optional matching models now, not inside the first comparison
threading.Thread(target=semantic.warm_up, name="elle-warm-up", daemon=True).start()
app.add_middleware(
    CORSMiddleware,
    # browsers send the origin without a trailing slash; tolerate "https://site.app/ , ..."
    allow_origins=[o.strip().rstrip("/") for o in os.getenv("ELLE_CORS", "http://localhost:3000,http://127.0.0.1:3000").split(",") if o.strip()],
    allow_methods=["*"],
    allow_headers=["*"],
)


class ApiError(Exception):
    def __init__(self, status: int, title: str, detail: str):
        self.status, self.title, self.detail = status, title, detail


@app.exception_handler(ApiError)
async def _api_error(_: Request, exc: ApiError):
    return JSONResponse(status_code=exc.status, content={"error": {"code": exc.status, "title": exc.title, "detail": exc.detail}})


@app.exception_handler(Exception)
async def _unhandled(_: Request, exc: Exception):
    return JSONResponse(status_code=500, content={"error": {"code": 500, "title": "Elle tripped",
                        "detail": f"Something broke while comparing ({exc.__class__.__name__}). Nothing was saved."}})


@app.get("/api/health")
def health():
    return {"ok": True, "explainer": provider_name(), "aligner": semantic.name()}


async def _read(upload: UploadFile | None, text: str | None, label: str):
    if upload is not None and upload.filename:
        if not is_supported(upload.filename):
            raise ApiError(415, "Elle can’t read that file",
                           f"{label} is “{upload.filename}”. Use {', '.join(sorted(SUPPORTED))}.")
        data = await upload.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise ApiError(413, "That file is too heavy",
                           f"{label} is over {MAX_BYTES // (1024 * 1024)} MB. Split it or export text only.")
        try:
            body, layout = await run_in_threadpool(extract, upload.filename, data)
        except ParseError as exc:
            raise ApiError(422, "Elle couldn’t find the words", f"{label}: {exc}")
        name = upload.filename
    elif text and text.strip():
        if len(text.encode()) > MAX_BYTES:
            raise ApiError(413, "That text is too heavy", f"{label} is over {MAX_BYTES // (1024 * 1024)} MB.")
        body, name, layout = normalize(text), f"{label} (pasted)", None
    else:
        raise ApiError(422, "One version is missing", f"Add {label} as a file or pasted text.")
    if len(body) < 40:
        raise ApiError(422, "Elle couldn’t find the words", f"{label} has almost no text to compare.")
    return body, name, layout


def _with_layout(result: dict, layouts: dict) -> dict:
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


@app.post("/api/compare")
async def compare(
    v1: UploadFile | None = File(None),
    v2: UploadFile | None = File(None),
    v1_text: str | None = Form(None),
    v2_text: str | None = Form(None),
):
    t1, n1, l1 = await _read(v1, v1_text, "Version 1")
    t2, n2, l2 = await _read(v2, v2_text, "Version 2")
    try:
        return _with_layout(await _run(compare_texts, t1, t2, n1, n2), {"v1": l1, "v2": l2})
    except NoClauses:
        raise ApiError(422, "No clauses found", "Elle couldn’t find numbered clauses or headings in one of the versions.")


@app.get("/api/demo")
async def demo():
    t1 = (DEMO / "msa_v1.txt").read_text("utf-8")
    t2 = (DEMO / "msa_v2.txt").read_text("utf-8")
    return await _run(compare_texts, normalize(t1), normalize(t2), "MSA v1 (synthetic).txt", "MSA v2 (synthetic).txt")
