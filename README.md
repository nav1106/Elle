# Elle — every change, cited

Compare two versions of a contract. Elle aligns clauses deterministically, diffs each matched pair word by word, and explains every change while citing the exact span in v1 and v2. Weak evidence comes back as "changed, unclear how" or "not found", never a guess.

## Run it locally

Backend (Python 3.12):

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```

Frontend (Node 20+), in a second terminal:

```powershell
cd web
npm install
npm run dev
```

Open http://localhost:3000. The web app proxies `/api/*` to `http://127.0.0.1:8000` (override with `ELLE_API_URL`).

## Pages

| Route | What it is |
|---|---|
| `/` | Landing: scanline elephant hero, working upload slots, demo pair |
| `/compare` | Workspace: change list + side-by-side cited documents (`J`/`K` to step) |
| `/compare?demo=1` | Runs the synthetic services-agreement pair |
| `/oops/<code>` | Preview any error scene: 400, 404, 413, 415, 422, 429, 500, 503 |

## Explanations (optional LLM)

Without configuration Elle uses deterministic rules. To use a model, set any OpenAI-compatible endpoint before starting the API:

```powershell
$env:ELLE_LLM_BASE_URL = "http://localhost:11434/v1"   # Ollama
$env:ELLE_LLM_API_KEY  = "ollama"
$env:ELLE_LLM_MODEL    = "qwen2.5:7b"
```

Groq, Gemini (OpenAI-compatible endpoint), OpenRouter and DeepSeek work the same way. Every model answer is checked against the cited spans (numbers and quotes must appear in them); a failed check falls back to rules. Results are cached per document pair in `backend/.cache/`. On an 8–16 GB machine without a GPU, prefer a 3B–7B quantised model or a free API tier, and never send real client documents to free tiers.

## Pipeline

`backend/app/`: `parsing.py` (TXT/MD, PDF via pypdf, DOCX via python-docx; Docling is used automatically if installed) → `segment.py` (clauses by heading/number, absolute offsets) → `align.py` (unique heading → number → fuzzy; moved = outside the longest common order; `similarity()` is the hook for embeddings + reranker) → `diff.py` (word-level hunks, sentence citations) → `explain.py` → `compare.py`.

## Internal eval

```powershell
cd backend
.venv\Scripts\python -m eval.run_eval
```

Reports change-detection recall, citation accuracy and false "found" rate for every case in `backend/eval/cases/`. Add v1/v2 pairs from CUAD or SEC EDGAR exhibits with their known edits as new cases.

## Not built yet (per CLAUDE.md build order)

Postgres + pgvector, embeddings/reranker for renamed clauses, PDF.js rendering of the original PDF (the workspace shows extracted text), table-merge logic for Docling, more than two documents.
