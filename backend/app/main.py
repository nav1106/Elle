"""Elle API. Run: uvicorn app.main:app --reload --port 8000 (from backend/)."""
from __future__ import annotations

import os
from pathlib import Path

from fastapi import FastAPI, File, Form, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .compare import NoClauses, compare_texts
from .explain import provider_name
from .parsing import SUPPORTED, ParseError, extract_text, is_supported, normalize

MAX_BYTES = int(os.getenv("ELLE_MAX_BYTES", str(10 * 1024 * 1024)))
DEMO = Path(__file__).resolve().parent / "demo"

app = FastAPI(title="Elle", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("ELLE_CORS", "http://localhost:3000,http://127.0.0.1:3000").split(","),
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
    return {"ok": True, "explainer": provider_name()}


async def _read(upload: UploadFile | None, text: str | None, label: str) -> tuple[str, str]:
    if upload is not None and upload.filename:
        if not is_supported(upload.filename):
            raise ApiError(415, "Elle can’t read that file",
                           f"{label} is “{upload.filename}”. Use {', '.join(sorted(SUPPORTED))}.")
        data = await upload.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise ApiError(413, "That file is too heavy",
                           f"{label} is over {MAX_BYTES // (1024 * 1024)} MB. Split it or export text only.")
        try:
            body = extract_text(upload.filename, data)
        except ParseError as exc:
            raise ApiError(422, "Elle couldn’t find the words", f"{label}: {exc}")
        name = upload.filename
    elif text and text.strip():
        if len(text.encode()) > MAX_BYTES:
            raise ApiError(413, "That text is too heavy", f"{label} is over {MAX_BYTES // (1024 * 1024)} MB.")
        body, name = normalize(text), f"{label} (pasted)"
    else:
        raise ApiError(422, "One version is missing", f"Add {label} as a file or pasted text.")
    if len(body) < 40:
        raise ApiError(422, "Elle couldn’t find the words", f"{label} has almost no text to compare.")
    return body, name


@app.post("/api/compare")
async def compare(
    v1: UploadFile | None = File(None),
    v2: UploadFile | None = File(None),
    v1_text: str | None = Form(None),
    v2_text: str | None = Form(None),
):
    t1, n1 = await _read(v1, v1_text, "Version 1")
    t2, n2 = await _read(v2, v2_text, "Version 2")
    try:
        return compare_texts(t1, t2, n1, n2)
    except NoClauses:
        raise ApiError(422, "No clauses found", "Elle couldn’t find numbered clauses or headings in one of the versions.")


@app.get("/api/demo")
def demo():
    t1 = (DEMO / "msa_v1.txt").read_text("utf-8")
    t2 = (DEMO / "msa_v2.txt").read_text("utf-8")
    return compare_texts(normalize(t1), normalize(t2), "MSA v1 (synthetic).txt", "MSA v2 (synthetic).txt")
