"""Search across a signed-in user's saved contracts, clause by clause.

Every saved version is split into clauses (the same segmenter the comparison
uses) and each clause becomes a row in clause_index. A query is matched two ways:

- words: Postgres full-text search (tsvector, English stemming); plain word
  matching in Python on SQLite.
- meaning: a small embedding model, BAAI/bge-small-en-v1.5 (MIT, 384 dims, a
  67 MB quantised ONNX file run by fastembed), so "cap on damages" finds a
  "Limitation of Liability" clause. Vectors live in pgvector on Postgres and in a
  JSON column on SQLite. The model runs inside this process: clause text is never
  sent anywhere.

The two rankings are merged with reciprocal rank fusion. Embedding happens in a
background thread after a version is saved, so uploads don't wait for it; until a
clause is embedded it is still found by its words.

ELLE_SEARCH_EMBED=off turns the model off (words only). ELLE_MODEL_DIR says where
the model files are kept (the Docker image bakes them in).
"""
from __future__ import annotations

import math
import os
import re
import threading
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from pathlib import Path

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from . import db
from .segment import segment

MODEL = os.getenv("ELLE_SEARCH_MODEL", "BAAI/bge-small-en-v1.5")
MODEL_DIR = os.getenv("ELLE_MODEL_DIR") or str(Path(__file__).resolve().parent.parent / ".cache" / "fastembed")
MAX_CLAUSE = 6000     # characters of a clause kept for search
EMBED_CHARS = 1000    # characters of a clause the model reads; heading and opening carry the meaning
MIN_MEANING = 0.64    # below this cosine a clause isn't about the query (bge-small: unrelated legal text sits near 0.55-0.6)
NEAR_BEST = 0.06      # meaning hits must also be this close to the best one
LIMIT = 30

_pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="elle-embed")
_pending: set[str] = set()
_lock = threading.Lock()
_STOP = set("a an and any are as at be by for from has have in is it its of on or shall that the their this to "
            "under which will with".split())


# ---- the model ------------------------------------------------------------------------------

def embed_enabled() -> bool:
    if os.getenv("ELLE_SEARCH_EMBED", "on").lower() in ("off", "0", "false", "no"):
        return False
    try:
        import fastembed  # noqa: F401
    except Exception:
        return False
    return True


def name() -> str:
    return f"words + {MODEL.split('/')[-1]}" if embed_enabled() else "words"


@lru_cache(maxsize=1)
def _model():
    from fastembed import TextEmbedding
    # no ONNX memory arena and small batches: the whole API has to fit in 512 MB on free hosts
    return TextEmbedding(MODEL, cache_dir=MODEL_DIR, threads=1, enable_cpu_mem_arena=False)


def _embed(texts: list[str]) -> list[list[float]]:
    return [[round(float(x), 6) for x in v] for v in _model().embed(texts, batch_size=4)]


def _embed_query(q: str) -> list[float] | None:
    if not embed_enabled():
        return None
    try:
        return [float(x) for x in next(iter(_model().query_embed(q)))]
    except Exception:
        return None


def _vec_literal(v: list[float]) -> str:
    return "[" + ",".join(f"{x:.6f}" for x in v) + "]"


# ---- indexing -------------------------------------------------------------------------------

def index_version(s: Session, v: db.Version) -> None:
    """Split a saved version into clause rows (words are searchable at once)."""
    s.query(db.ClauseEntry).filter(db.ClauseEntry.version_id == v.id).delete(synchronize_session=False)
    for c in segment(v.text):
        body = v.text[c.start:c.end].strip()
        if not body:
            continue
        s.add(db.ClauseEntry(user_id=v.user_id, document_id=v.document_id, version_id=v.id, position=c.index,
                             key=c.key[:40], title=(c.title or "")[:300], start=c.start, text=body[:MAX_CLAUSE]))


def ensure_indexed(s: Session, user_id: str) -> None:
    """Index versions saved before search existed."""
    done = select(db.ClauseEntry.version_id).where(db.ClauseEntry.user_id == user_id).distinct()
    missing = s.scalars(select(db.Version).where(db.Version.user_id == user_id, db.Version.id.not_in(done))).all()
    for v in missing:
        index_version(s, v)
    if missing:
        s.commit()


def queue_embeddings(user_id: str) -> None:
    """Embed this user's clauses that have no vector yet, in the background, one user at a time."""
    if not embed_enabled():
        return
    with _lock:
        if user_id in _pending:
            return
        _pending.add(user_id)
    _pool.submit(_embed_user, user_id)


def _embed_user(user_id: str) -> None:
    try:
        while True:
            with db.SessionLocal() as s:
                rows = s.scalars(select(db.ClauseEntry).where(db.ClauseEntry.user_id == user_id,
                                                              db.ClauseEntry.embedded.is_(False)).limit(32)).all()
                if not rows:
                    return
                vecs = _embed([f"{r.title}. {r.text[:EMBED_CHARS]}" for r in rows])
                for r, v in zip(rows, vecs):
                    if db.POSTGRES:
                        if db.VECTOR_TYPE:
                            s.execute(text(f"UPDATE {db.SCHEMA}.clause_index SET vec = CAST(:v AS {db.VECTOR_TYPE}) "
                                           "WHERE id = :id"), {"v": _vec_literal(v), "id": r.id})
                    else:
                        r.emb = v
                    r.embedded = True
                s.commit()
    except Exception:
        pass  # rows stay unembedded and are retried on the next search; words still find them
    finally:
        with _lock:
            _pending.discard(user_id)


# ---- searching ------------------------------------------------------------------------------

def _terms(q: str) -> list[str]:
    words = re.findall(r"[a-z0-9$][a-z0-9$'.,-]*[a-z0-9]|[a-z0-9]", q.lower())
    return [w for w in words if w not in _STOP]


_SUFFIXES = ("ations", "ation", "ments", "ment", "ings", "ing", "ies", "ed", "es", "ly", "s", "e")


def _stem(w: str) -> str:
    """A light English stemmer for SQLite (Postgres stems properly): "damages" -> "damag", "terminate" -> "terminat"."""
    w = w.strip("'.,-")
    if w.endswith("'s"):
        w = w[:-2]
    for suf in _SUFFIXES:
        if w.endswith(suf) and len(w) - len(suf) >= 4:
            return w[: -len(suf)]
    return w


def _hit(word: str, stem: str) -> bool:
    # short words whole; longer ones may only gain an ending ("terminat" -> "termination", not "recip" -> "recipient")
    return word == stem if len(stem) <= 3 else word.startswith(stem) and len(word) - len(stem) <= 3


def _marks(body: str, terms: list[str]) -> list[tuple[int, int]]:
    stems = [_stem(t) for t in terms]
    out = []
    for m in re.finditer(r"[A-Za-z0-9$][A-Za-z0-9$'.,-]*[A-Za-z0-9]|[A-Za-z0-9]", body):
        w = m.group(0).lower()
        if any(_hit(w, st) for st in stems):
            out.append((m.start(), m.end()))
    return out


def _snippet(body: str, terms: list[str], width: int = 260) -> dict:
    marks = _marks(body, terms) if terms else []
    if marks:
        a = max(0, marks[0][0] - 70)
        a = body.rfind(" ", 0, a) + 1 if a else 0
    else:
        a = 0
    b = min(len(body), a + width)
    if b < len(body):
        b = body.rfind(" ", a, b) if body.rfind(" ", a, b) > a else b
    piece = body[a:b]
    return {"text": ("…" if a else "") + piece + ("…" if b < len(body) else ""),
            "marks": [[s - a + (1 if a else 0), e - a + (1 if a else 0)] for s, e in marks if s >= a and e <= b]}


def _words_sqlite(rows: list[db.ClauseEntry], terms: list[str]) -> list[str]:
    if not terms:
        return []
    stems = [_stem(t) for t in terms]
    scored = []
    for r in rows:
        title, body = r.title.lower(), r.text.lower()
        hits = []
        for st in stems:
            rx = re.compile(r"\b" + re.escape(st) + (r"\b" if len(st) <= 3 else r"[a-z]{0,3}\b"))
            hits.append(len(rx.findall(body)) + 3 * len(rx.findall(title)))
        if not any(hits):
            continue
        covered = sum(1 for h in hits if h)
        scored.append((covered, sum(math.log1p(h) for h in hits), r.id))
    scored.sort(reverse=True)
    return [i for *_, i in scored[:LIMIT]]


def _meaning_sqlite(rows: list[db.ClauseEntry], qv: list[float]) -> list[tuple[str, float]]:
    sims = [(sum(a * b for a, b in zip(qv, r.emb)), r.id) for r in rows if r.emb]
    sims.sort(reverse=True)
    return [(i, s) for s, i in sims[:LIMIT]]


def _filter_meaning(hits: list[tuple[str, float]]) -> list[str]:
    if not hits:
        return []
    best = hits[0][1]
    return [i for i, s in hits if s >= MIN_MEANING and s >= best - NEAR_BEST]


def search(s: Session, user_id: str, q: str, all_versions: bool = False) -> dict:
    q = q.strip()[:300]
    ensure_indexed(s, user_id)
    queue_embeddings(user_id)
    versions = s.execute(select(db.Version.id, db.Version.document_id, db.Version.number)
                         .where(db.Version.user_id == user_id)).all()
    latest: dict[str, tuple[int, str]] = {}
    for vid, did, num in versions:
        if did not in latest or num > latest[did][0]:
            latest[did] = (num, vid)
    latest_ids = {vid for _, vid in latest.values()}
    pending = embed_enabled() and s.scalar(select(db.ClauseEntry.id).where(
        db.ClauseEntry.user_id == user_id, db.ClauseEntry.embedded.is_(False)).limit(1)) is not None
    empty = {"query": q, "results": [], "engine": name(), "indexing": pending}
    if not q:
        return empty
    terms = _terms(q)
    qv = _embed_query(q)

    if db.POSTGRES:
        scope = "" if all_versions else " AND version_id = ANY(:vids)"
        params = {"u": user_id, "q": q, "vids": list(latest_ids)}
        words = [r[0] for r in s.execute(text(
            f"SELECT id FROM {db.SCHEMA}.clause_index, websearch_to_tsquery('english', :q) query "
            f"WHERE user_id = :u AND tsv @@ query{scope} ORDER BY ts_rank_cd(tsv, query) DESC LIMIT {LIMIT}"), params)]
        meaning: list[tuple[str, float]] = []
        if qv is not None and db.VECTOR_TYPE:
            op = f"OPERATOR({db.VECTOR_TYPE.rsplit('.', 1)[0]}.<=>)"
            meaning = [(r[0], float(r[1])) for r in s.execute(text(
                f"SELECT id, 1 - (vec {op} CAST(:qv AS {db.VECTOR_TYPE})) FROM {db.SCHEMA}.clause_index "
                f"WHERE user_id = :u AND vec IS NOT NULL{scope} "
                f"ORDER BY vec {op} CAST(:qv AS {db.VECTOR_TYPE}) LIMIT {LIMIT}"), params | {"qv": _vec_literal(qv)})]
    else:
        stmt = select(db.ClauseEntry).where(db.ClauseEntry.user_id == user_id)
        if not all_versions:
            stmt = stmt.where(db.ClauseEntry.version_id.in_(latest_ids or {""}))
        rows = s.scalars(stmt).all()
        words = _words_sqlite(rows, terms)
        meaning = _meaning_sqlite(rows, qv) if qv is not None else []

    meaning_ids = _filter_meaning(meaning)
    score: dict[str, float] = {}
    how: dict[str, set] = {}
    for rank, i in enumerate(words):
        score[i] = score.get(i, 0) + 1 / (60 + rank)
        how.setdefault(i, set()).add("words")
    for rank, i in enumerate(meaning_ids):  # a close meaning match edges out a loose word match
        score[i] = score.get(i, 0) + 1.1 / (60 + rank)
        how.setdefault(i, set()).add("meaning")
    if not score:
        return empty

    entries = {e.id: e for e in s.scalars(select(db.ClauseEntry).where(db.ClauseEntry.id.in_(score))).all()}
    docs = {d.id: d for d in s.scalars(select(db.Document).where(db.Document.id.in_({e.document_id for e in entries.values()}))).all()}
    vers = {v.id: v for v in s.scalars(select(db.Version).where(db.Version.id.in_({e.version_id for e in entries.values()}))).all()}

    seen: dict[tuple, dict] = {}
    for i in sorted(score, key=score.get, reverse=True):
        e = entries.get(i)
        if e is None or e.document_id not in docs or e.version_id not in vers:
            continue
        v = vers[e.version_id]
        same = (e.document_id, e.key, hash(e.text))  # unchanged clause across versions: show the newest once
        if same in seen and seen[same]["version"]["number"] >= v.number:
            continue
        seen[same] = {
            "document": {"id": e.document_id, "title": docs[e.document_id].title},
            "version": {"id": v.id, "number": v.number, "latest": v.id in latest_ids},
            "clause": {"key": e.key, "title": e.title, "position": e.position, "start": e.start},
            "snippet": _snippet(e.text, terms),
            "match": "both" if len(how[i]) == 2 else next(iter(how[i])),
            "score": round(score[i], 5),
        }
    results = sorted(seen.values(), key=lambda r: r["score"], reverse=True)[:LIMIT]
    return empty | {"results": results}
