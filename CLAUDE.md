# Project: Document comparison app (RAG doc)

Handoff from a claude.ai planning chat (Dec 2026). Put this file in the repo root so Claude Code loads it automatically.

## What we're building
An app that compares two versions of a document in ONE domain (start with contracts) and explains what changed, with:
- Sentence-level citations: every claim points to the exact span in v1 and v2.
- Honest uncertainty: return "not found" or "this changed, but it's unclear how" when evidence is weak. Never guess.
- Internal evaluation set used to measure accuracy (not a user-facing feature).

## Why this scope
- Generic "chat with PDF" is crowded; generic parsing and multi-doc reasoning are being solved by big labs.
- Pick problems that get easier for us as models improve: citations, verification, evaluation, domain workflows.

## Build order
1. MVP: compare two documents in one domain, with citations.
2. "Not found" / "changed, unclear how" when evidence is weak.
3. Internal eval set (50–100 labelled changes/questions, incl. no-answer cases). Track: change-detection recall, citation accuracy, false "found" rate.
4. Only then: >2 documents, more doc types, second domain.

## Core design (important)
Do NOT send everything through RAG + LLM.
1. Align deterministically: parse with Docling, match sections/clauses by heading/number. Use embeddings + reranker only for clauses that moved or were renamed. Run a text diff (difflib / diff-match-patch) on each matched pair.
2. LLM only explains each detected change, citing both exact spans. Low alignment confidence → "changed, unclear how".
Citations are reliable by construction; the LLM is the cheapest, most replaceable part.

## Stack (free / lowest cost)
- Parsing: Docling (MIT). Known issue: tables spanning pages come out split; write merge logic. MinerU is an alternative but check its 2026 licence terms before commercial use.
- Embeddings: Qwen3-Embedding-0.6B (Apache 2.0) or harrier-oss-v1-0.6b (MIT).
- Reranker: bge-reranker-v2-m3 or Qwen3-Reranker-0.6B.
- Vector DB: Postgres + pgvector (Docker locally; Supabase/Neon free tier hosted). Qdrant only if outgrown.
- LLM (dev): Ollama with a small Qwen/Gemma 7B–14B. Small model for "does this span support this claim?" check.
- LLM (explanations): free tiers (Gemini API, Groq, OpenRouter free models) → cheapest paid fallback DeepSeek API. Use an OpenAI-compatible client so providers are swappable. Cache results per document pair.
- Backend: FastAPI. Frontend: Next.js + PDF.js highlighting the cited span.
- Heavy jobs: Kaggle / Colab free GPU.
- Hosted demo: Vercel (frontend), HF Spaces / Render free / Oracle Cloud Always Free VM (backend), Supabase/Neon (DB).
- Start paying only with real users: ~$5–10/mo VPS + pay-per-token LLM.

## Data
- Public only while building: CUAD contract dataset, SEC EDGAR contract exhibits.
- Create v1/v2 pairs by editing copies (change caps, dates, move clauses); each edit is a known answer for eval.
- Never send real client documents to free API tiers.

## Open questions
- User's hardware (RAM/GPU) not yet known → decides which local models run.
- Domain confirmed as contracts? (assumed)
