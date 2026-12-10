"""Signed-in users: documents with versions over time, and the history of comparisons.

A document ("Acme MSA") collects versions v1, v2, v3... Each new version is
compared with the one before it as soon as it is added; any two versions can be
compared on demand. Every comparison is kept until the user deletes it.
Each query is filtered by the caller's user id: one user never sees another's rows.
"""
from __future__ import annotations

import os
import re
from datetime import datetime, timezone

from fastapi import APIRouter, Body, Depends, File, Form, Request, UploadFile
from fastapi.responses import Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import auth, db, history, search
from .auth import AuthError, User
from .common import ApiError, Parsed, read_upload, run_compare
from .parsing import extract
from .segment import segment

router = APIRouter(prefix="/api")
QUOTA = int(float(os.getenv("ELLE_USER_QUOTA_MB", "50")) * 1024 * 1024)


# ---- who is calling -------------------------------------------------------------------------

def current_user(request: Request) -> User | None:
    header = request.headers.get("authorization", "")
    if not header.lower().startswith("bearer "):
        return None
    if not auth.enabled():
        raise ApiError(401, "Sign-in is off here", "This server doesn’t accept sign-ins. Compare without signing in.")
    try:
        return auth.verify(header[7:].strip())
    except AuthError as exc:
        raise ApiError(401, "Please sign in again", str(exc))


def signed_in(user: User | None = Depends(current_user)) -> User:
    if user is None:
        raise ApiError(401, "Sign in to keep comparisons", "Saved documents and history need an account.")
    return user


def session():
    s = db.SessionLocal()
    try:
        yield s
    finally:
        s.close()


# ---- shapes sent to the browser -------------------------------------------------------------

def _iso(t: datetime) -> str:
    return (t if t.tzinfo else t.replace(tzinfo=timezone.utc)).isoformat()


def _version_out(v: db.Version) -> dict:
    return {"id": v.id, "number": v.number, "filename": v.filename, "pdf": v.file is not None,
            "size": v.size, "created_at": _iso(v.created_at)}


def _comparison_out(c: db.Comparison, versions: dict[str, db.Version], title: str) -> dict:
    v1, v2 = versions.get(c.v1_id), versions.get(c.v2_id)
    return {"id": c.id, "document": {"id": c.document_id, "title": title},
            "v1": v1 and {"id": v1.id, "number": v1.number, "filename": v1.filename},
            "v2": v2 and {"id": v2.id, "number": v2.number, "filename": v2.filename},
            "stats": c.stats, "created_at": _iso(c.created_at)}


def _full(c: db.Comparison, v1: db.Version, v2: db.Version, doc: db.Document) -> dict:
    """The stored result with both texts put back, plus where it is saved."""
    r = dict(c.result)
    r["docs"] = {k: dict(v) for k, v in r["docs"].items()}
    r["docs"]["v1"]["text"], r["docs"]["v2"]["text"] = v1.text, v2.text
    r["saved"] = {"comparison_id": c.id, "document_id": doc.id, "document_title": doc.title,
                  "v1": {"id": v1.id, "number": v1.number, "pdf": v1.file is not None},
                  "v2": {"id": v2.id, "number": v2.number, "pdf": v2.file is not None}}
    r["cached"] = False
    return r


# ---- storing --------------------------------------------------------------------------------

def _title_from(name: str) -> str:
    base = re.sub(r"\.(pdf|docx|txt|md)$", "", name, flags=re.I)
    base = re.sub(r"[_\-.]+v(?:ersion)?\s*\d+$|\s*\(pasted\)$", "", base, flags=re.I).strip(" _-.")
    return (base or "Untitled document")[:200]


def _check_quota(s: Session, user: User, adding: int) -> None:
    if db.used_bytes(s, user.id) + adding > QUOTA:
        raise ApiError(413, "Your storage is full",
                       f"Each account keeps up to {QUOTA // (1024 * 1024)} MB. Delete old documents or comparisons to make room.")


def _add_version(s: Session, user: User, doc: db.Document, p: Parsed) -> db.Version:
    is_pdf = p.data is not None and p.layout is not None
    size = len(p.text.encode()) + (len(p.data) if is_pdf else 0)
    _check_quota(s, user, size)
    number = (s.scalar(select(func.max(db.Version.number)).where(db.Version.document_id == doc.id)) or 0) + 1
    v = db.Version(document_id=doc.id, user_id=user.id, number=number, filename=p.name,
                   text=p.text, file=p.data if is_pdf else None, size=size)
    s.add(v)
    doc.updated_at = db._now()
    s.flush()
    search.index_version(s, v)
    return v


def _layout(v: db.Version):
    if v.file is None:
        return None
    return extract(v.filename if v.filename.lower().endswith(".pdf") else "file.pdf", v.file)[1]


def _compare_versions(s: Session, user: User, doc: db.Document, v1: db.Version, v2: db.Version,
                      l1=None, l2=None) -> dict:
    result = run_compare(v1.text, v2.text, v1.filename, v2.filename,
                         l1 if l1 is not None else _layout(v1), l2 if l2 is not None else _layout(v2))
    stored = dict(result)
    stored["docs"] = {k: {kk: vv for kk, vv in d.items() if kk != "text"} for k, d in result["docs"].items()}
    c = db.Comparison(user_id=user.id, document_id=doc.id, v1_id=v1.id, v2_id=v2.id,
                      stats=result["stats"], result=stored)
    s.add(c)
    s.flush()
    return _full(c, v1, v2, doc)


def save_pair(user: User, a: Parsed, b: Parsed) -> dict:
    """A signed-in two-file comparison: a new document holding both as v1 and v2."""
    with db.SessionLocal() as s:
        doc = db.Document(user_id=user.id, title=_title_from(b.name))
        s.add(doc)
        s.flush()
        v1, v2 = _add_version(s, user, doc, a), _add_version(s, user, doc, b)
        out = _compare_versions(s, user, doc, v1, v2, a.layout, b.layout)
        s.commit()
        search.queue_embeddings(user.id)
        return out


def _doc(s: Session, user: User, doc_id: str) -> db.Document:
    doc = s.get(db.Document, doc_id)
    if doc is None or doc.user_id != user.id:
        raise ApiError(404, "Document not found", "It may have been deleted.")
    return doc


def _version(s: Session, user: User, version_id: str) -> db.Version:
    v = s.get(db.Version, version_id)
    if v is None or v.user_id != user.id:
        raise ApiError(404, "Version not found", "It may have been deleted.")
    return v


# ---- account --------------------------------------------------------------------------------

@router.get("/me")
def me(user: User | None = Depends(current_user), s: Session = Depends(session)):
    return {"auth": auth.enabled(), "user": user and {"id": user.id, "email": user.email},
            "used_bytes": db.used_bytes(s, user.id) if user else 0, "quota_bytes": QUOTA}


@router.delete("/me")
def delete_me(user: User = Depends(signed_in), s: Session = Depends(session)):
    db.delete_user_data(s, user.id)
    s.commit()
    try:
        account = auth.delete_account(user.id)
    except Exception:
        account = False
    return {"deleted": True, "account_deleted": account}


# ---- documents and versions -----------------------------------------------------------------

@router.get("/documents")
def list_documents(user: User = Depends(signed_in), s: Session = Depends(session)):
    docs = s.scalars(select(db.Document).where(db.Document.user_id == user.id)
                     .order_by(db.Document.updated_at.desc())).all()
    counts = dict(s.execute(select(db.Version.document_id, func.count()).where(db.Version.user_id == user.id)
                            .group_by(db.Version.document_id)).all())
    return [{"id": d.id, "title": d.title, "versions": counts.get(d.id, 0),
             "created_at": _iso(d.created_at), "updated_at": _iso(d.updated_at)} for d in docs]


@router.post("/documents")
def create_document(title: str = Form(""), file: UploadFile | None = File(None), text: str | None = Form(None),
                    user: User = Depends(signed_in), s: Session = Depends(session)):
    first = read_upload(file, text, "Version 1") if (file is not None and file.filename) or (text and text.strip()) else None
    name = title.strip() or (first and _title_from(first.name)) or ""
    if not name:
        raise ApiError(422, "Name the document", "Give it a title, or add its first version.")
    doc = db.Document(user_id=user.id, title=name[:200])
    s.add(doc)
    s.flush()
    if first:
        _add_version(s, user, doc, first)
    s.commit()
    search.queue_embeddings(user.id)
    return get_document(doc.id, user, s)


@router.get("/documents/{doc_id}")
def get_document(doc_id: str, user: User = Depends(signed_in), s: Session = Depends(session)):
    doc = _doc(s, user, doc_id)
    versions = {v.id: v for v in doc.versions}
    comps = s.scalars(select(db.Comparison).where(db.Comparison.document_id == doc.id)
                      .order_by(db.Comparison.created_at.desc())).all()
    return {"id": doc.id, "title": doc.title, "created_at": _iso(doc.created_at), "updated_at": _iso(doc.updated_at),
            "versions": [_version_out(v) for v in doc.versions],
            "comparisons": [_comparison_out(c, versions, doc.title) for c in comps]}


@router.patch("/documents/{doc_id}")
def rename_document(doc_id: str, title: str = Body(..., embed=True), user: User = Depends(signed_in),
                    s: Session = Depends(session)):
    doc = _doc(s, user, doc_id)
    if not title.strip():
        raise ApiError(422, "Name the document", "The title can’t be empty.")
    doc.title = title.strip()[:200]
    s.commit()
    return {"id": doc.id, "title": doc.title}


@router.delete("/documents/{doc_id}")
def delete_document(doc_id: str, user: User = Depends(signed_in), s: Session = Depends(session)):
    doc = _doc(s, user, doc_id)
    s.query(db.Comparison).filter(db.Comparison.document_id == doc.id).delete(synchronize_session=False)
    s.delete(doc)
    s.commit()
    return {"deleted": doc_id}


@router.post("/documents/{doc_id}/versions")
def add_version(doc_id: str, file: UploadFile | None = File(None), text: str | None = Form(None),
                user: User = Depends(signed_in), s: Session = Depends(session)):
    doc = _doc(s, user, doc_id)
    prev = doc.versions[-1] if doc.versions else None
    p = read_upload(file, text, f"Version {(prev.number + 1) if prev else 1}")
    v = _add_version(s, user, doc, p)
    comparison = _compare_versions(s, user, doc, prev, v, None, p.layout) if prev else None
    s.commit()
    search.queue_embeddings(user.id)
    return {"version": _version_out(v), "comparison": comparison}


@router.post("/search")
def search_clauses(q: str = Body("", embed=True), all: bool = Body(False, embed=True),
                   user: User = Depends(signed_in), s: Session = Depends(session)):
    """Clauses across all of the caller's documents, by words and by meaning. Latest versions unless all is true.
    POST, so search terms (often contract wording) stay out of URLs and access logs."""
    return search.search(s, user.id, q, all_versions=all)


@router.get("/documents/{doc_id}/clauses")
def clause_history(doc_id: str, user: User = Depends(signed_in), s: Session = Depends(session)):
    """Every clause of the document followed across its versions, with what changed at each step."""
    doc = _doc(s, user, doc_id)
    vs = list(doc.versions)
    by_id = {v.id: v for v in vs}
    stored = {(c.v1_id, c.v2_id): c for c in s.scalars(select(db.Comparison).where(db.Comparison.document_id == doc.id))}
    ran = False

    def pair(a: dict, b: dict) -> tuple[str, dict]:
        nonlocal ran
        c = stored.get((a["id"], b["id"]))
        if c is not None:
            return c.id, c.result
        ran = True  # neighbours never compared (a middle version was deleted): compare and keep it
        full = _compare_versions(s, user, doc, by_id[a["id"]], by_id[b["id"]])
        return full["saved"]["comparison_id"], full

    versions = [{"id": v.id, "number": v.number,
                 "clauses": [c.dict() for c in segment(v.text)] if len(vs) == 1 else []} for v in vs]
    out = history.build(versions, pair)
    if ran:
        s.commit()
    return {"document": {"id": doc.id, "title": doc.title}, **out}


@router.post("/documents/{doc_id}/compare")
def compare_versions(doc_id: str, v1: str = Body(...), v2: str = Body(...),
                     user: User = Depends(signed_in), s: Session = Depends(session)):
    doc = _doc(s, user, doc_id)
    a, b = _version(s, user, v1), _version(s, user, v2)
    if a.document_id != doc.id or b.document_id != doc.id:
        raise ApiError(422, "Pick two versions of this document", "Both versions must belong to the same document.")
    if a.id == b.id:
        raise ApiError(422, "Pick two different versions", "A version compared with itself has no changes.")
    done = s.scalars(select(db.Comparison).where(db.Comparison.v1_id == a.id, db.Comparison.v2_id == b.id)).first()
    if done:
        return _full(done, a, b, doc)
    out = _compare_versions(s, user, doc, a, b)
    s.commit()
    return out


@router.get("/versions/{version_id}/file")
def version_file(version_id: str, user: User = Depends(signed_in), s: Session = Depends(session)):
    v = _version(s, user, version_id)
    if v.file is None:
        raise ApiError(404, "No original file", "Only PDF uploads keep their original file.")
    return Response(v.file, media_type="application/pdf", headers={"Cache-Control": "private, max-age=3600"})


@router.delete("/versions/{version_id}")
def delete_version(version_id: str, user: User = Depends(signed_in), s: Session = Depends(session)):
    v = _version(s, user, version_id)
    s.query(db.Comparison).filter((db.Comparison.v1_id == v.id) | (db.Comparison.v2_id == v.id)).delete(synchronize_session=False)
    s.delete(v)
    s.commit()
    return {"deleted": version_id}


# ---- history --------------------------------------------------------------------------------

@router.get("/comparisons")
def list_comparisons(user: User = Depends(signed_in), s: Session = Depends(session)):
    comps = s.scalars(select(db.Comparison).where(db.Comparison.user_id == user.id)
                      .order_by(db.Comparison.created_at.desc()).limit(500)).all()
    ids = {i for c in comps for i in (c.v1_id, c.v2_id)}
    versions = {v.id: v for v in s.scalars(select(db.Version).where(db.Version.id.in_(ids)))} if ids else {}
    titles = dict(s.execute(select(db.Document.id, db.Document.title).where(db.Document.user_id == user.id)).all())
    return [_comparison_out(c, versions, titles.get(c.document_id, "")) for c in comps]


@router.get("/comparisons/{comp_id}")
def get_comparison(comp_id: str, user: User = Depends(signed_in), s: Session = Depends(session)):
    c = s.get(db.Comparison, comp_id)
    if c is None or c.user_id != user.id:
        raise ApiError(404, "Comparison not found", "It may have been deleted.")
    return _full(c, s.get(db.Version, c.v1_id), s.get(db.Version, c.v2_id), s.get(db.Document, c.document_id))


@router.delete("/comparisons/{comp_id}")
def delete_comparison(comp_id: str, user: User = Depends(signed_in), s: Session = Depends(session)):
    c = s.get(db.Comparison, comp_id)
    if c is None or c.user_id != user.id:
        raise ApiError(404, "Comparison not found", "It may have been deleted.")
    s.delete(c)
    s.commit()
    return {"deleted": comp_id}
