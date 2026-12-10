"""Elle API. Run: uvicorn app.main:app --reload --port 8000 (from backend/)."""
from __future__ import annotations

import os
import threading
from pathlib import Path

from fastapi import Depends, FastAPI, File, Form, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import db, library, search, semantic
from .auth import User
from .common import ApiError, read_upload, run_compare
from .explain import provider_name
from .parsing import normalize

DEMO = Path(__file__).resolve().parent / "demo"

app = FastAPI(title="Elle", version="0.2.0")
# load the optional matching models now, not inside the first comparison
threading.Thread(target=semantic.warm_up, name="elle-warm-up", daemon=True).start()
app.add_middleware(
    CORSMiddleware,
    # browsers send the origin without a trailing slash; tolerate "https://site.app/ , ..."
    allow_origins=[o.strip().rstrip("/") for o in os.getenv("ELLE_CORS", "http://localhost:3000,http://127.0.0.1:3000").split(",") if o.strip()],
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(library.router)


@app.on_event("startup")
def _db() -> None:
    db.init()


@app.exception_handler(ApiError)
async def _api_error(_: Request, exc: ApiError):
    return JSONResponse(status_code=exc.status, content={"error": {"code": exc.status, "title": exc.title, "detail": exc.detail}})


@app.exception_handler(Exception)
async def _unhandled(_: Request, exc: Exception):
    return JSONResponse(status_code=500, content={"error": {"code": 500, "title": "Elle tripped",
                        "detail": f"Something broke while comparing ({exc.__class__.__name__}). Nothing was saved."}})


@app.get("/api/health")
def health():
    return {"ok": True, "explainer": provider_name(), "aligner": semantic.name(), "database": "postgres" if db.POSTGRES else "sqlite",
            "search": search.name() + (" (pgvector)" if db.VECTOR_TYPE else "")}


@app.post("/api/compare")
def compare(
    v1: UploadFile | None = File(None),
    v2: UploadFile | None = File(None),
    v1_text: str | None = Form(None),
    v2_text: str | None = Form(None),
    user: User | None = Depends(library.current_user),
):
    a = read_upload(v1, v1_text, "Version 1")
    b = read_upload(v2, v2_text, "Version 2")
    if user is None:  # anonymous: compare and forget
        return run_compare(a.text, b.text, a.name, b.name, a.layout, b.layout)
    return library.save_pair(user, a, b)


@app.get("/api/demo")
def demo():
    t1 = (DEMO / "msa_v1.txt").read_text("utf-8")
    t2 = (DEMO / "msa_v2.txt").read_text("utf-8")
    return run_compare(normalize(t1), normalize(t2), "MSA v1 (synthetic).txt", "MSA v2 (synthetic).txt")
