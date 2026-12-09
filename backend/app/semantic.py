"""Optional semantic matching for clauses that were renamed and moved.

Only the clauses left over after the heading and number passes come here, so
the models see a handful of texts per comparison, not the whole contract.

1. Embeddings (Qwen3-Embedding-0.6B) shortlist likely partners by cosine similarity.
2. A cross-encoder reranker (bge-reranker-v2-m3) reads each shortlisted pair together
   and scores whether it is the same clause; that score becomes the alignment confidence.

Install with `pip install -r requirements-semantic.txt`. Without those packages, or
with ELLE_SEMANTIC=off, `available()` is False and alignment falls back to difflib.
Model ids can be swapped with ELLE_EMBED_MODEL / ELLE_RERANK_MODEL.
Models download from Hugging Face on first use and run on CPU.
"""
from __future__ import annotations

import os
import threading
from functools import lru_cache

EMBED_MODEL = os.environ.get("ELLE_EMBED_MODEL", "Qwen/Qwen3-Embedding-0.6B")
RERANK_MODEL = os.environ.get("ELLE_RERANK_MODEL", "BAAI/bge-reranker-v2-m3")
MAX_CHARS = 2000      # clause text sent to the models; headings + opening carry the identity
SHORTLIST = 3         # reranked candidates per v1 clause
MIN_COSINE = 0.45     # below this an embedding pair is not worth reranking
MAX_PAIRS = 150       # reranker budget per comparison (CPU); best cosine pairs first

_lock = threading.Lock()

# On Windows, the Intel Fortran runtime that ships with PyTorch swallows Ctrl-C, so
# `uvicorn --reload` could never stop a worker that had loaded the models.
os.environ.setdefault("FOR_DISABLE_CONSOLE_CTRL_HANDLER", "1")


def enabled() -> bool:
    return os.environ.get("ELLE_SEMANTIC", "on").lower() not in ("off", "0", "false", "no")


@lru_cache(maxsize=1)
def installed() -> bool:
    try:
        import sentence_transformers  # noqa: F401
        import torch  # noqa: F401
    except Exception:
        return False
    return True


def available() -> bool:
    return enabled() and installed()


def name() -> str:
    if not available():
        return "difflib"
    return f"{EMBED_MODEL.split('/')[-1]} + {RERANK_MODEL.split('/')[-1]}"


@lru_cache(maxsize=1)
def _embedder():
    import torch
    from sentence_transformers import SentenceTransformer
    # float32: the checkpoint's bfloat16 is several times slower on most CPUs
    return SentenceTransformer(EMBED_MODEL, device="cpu", model_kwargs={"dtype": torch.float32})


@lru_cache(maxsize=1)
def _reranker():
    from sentence_transformers import CrossEncoder
    return CrossEncoder(RERANK_MODEL, device="cpu", max_length=512)


def warm_up() -> None:
    """Load both models ahead of the first comparison (call from a background thread)."""
    if not available():
        return
    try:
        with _lock:
            _embedder()
            _reranker()
    except Exception:
        pass  # a failed load surfaces on first use, where the request can report it


def _clip(s: str) -> str:
    return " ".join(s.split())[:MAX_CHARS]


def match_scores(left: list[str], right: list[str]) -> dict[tuple[int, int], float]:
    """Reranker probability (0..1) for shortlisted (left index, right index) pairs."""
    if not left or not right:
        return {}
    with _lock:  # the models are shared; keep CPU use to one comparison at a time
        emb = _embedder()
        a = emb.encode([_clip(t) for t in left], normalize_embeddings=True, convert_to_numpy=True)
        b = emb.encode([_clip(t) for t in right], normalize_embeddings=True, convert_to_numpy=True)
        cos = a @ b.T
        pairs: list[tuple[int, int]] = []
        for i in range(len(left)):
            order = cos[i].argsort()[::-1][:SHORTLIST]
            pairs.extend((i, int(j)) for j in order if cos[i, j] >= MIN_COSINE)
        if not pairs:
            return {}
        pairs = sorted(pairs, key=lambda p: -cos[p])[:MAX_PAIRS]
        scores = _reranker().predict([(_clip(left[i]), _clip(right[j])) for i, j in pairs],
                                     activation_fn=_sigmoid(), convert_to_numpy=True)
    return {p: float(s) for p, s in zip(pairs, scores)}


def _sigmoid():
    import torch
    return torch.nn.Sigmoid()
