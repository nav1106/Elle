# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js (App Router, TypeScript) frontend + FastAPI (Python 3.12) backend, as specified in CLAUDE.md. Postgres/pgvector, Docling and embeddings are planned but deferred (lightweight MVP confirmed by the user, Dec 2026).

## Users

People who review revisions of contracts (legal, procurement, founders, ops) and need to know exactly what changed between version 1 and version 2, and where, without re-reading both documents.

## Product Purpose

Elle compares two versions of one contract and explains each change, citing the exact span in v1 and v2. Success: every reported change is real, every citation points at the right text, and weak evidence is reported honestly instead of guessed.

## Positioning

Citations are reliable by construction: clauses are aligned and diffed deterministically first; the LLM only explains changes it is handed, and is the cheapest, most replaceable part. Low alignment confidence is reported as "changed, unclear how"; missing clauses as "not found".

## Operating Context

Single domain to start: contracts. Two documents in, a list of changes out, each with v1/v2 spans highlighted side by side. Public data only while building (CUAD, SEC EDGAR exhibits). Never send real client documents to free API tiers.

## Capabilities and Constraints

- Upload or paste two versions (PDF, DOCX, TXT/MD in the MVP).
- Deterministic clause alignment by heading/number, fuzzy fallback for moved/renamed clauses.
- Per-pair text diff; change types: added, removed, modified, moved, unclear.
- Explanations via an OpenAI-compatible client (Ollama, Groq, Gemini, OpenRouter, DeepSeek); rule-based fallback when no provider is configured. Results cached per document pair.
- Developer hardware: 8–16 GB RAM, no GPU. Local models must be small; prefer free API tiers for explanations.
- Internal eval set is not a user-facing feature.

## Brand Commitments

- Name: Elle.
- Mascot: an elephant, drawn in a horizontal-scanline pixel style (reference: inspo/animal.jpg).
- Palette (binding, inspo/palette.jpg): Back in Black #16131F, Mountain Heather #F0D9E4, Decanting #C1A0AC, Funkie Friday #4A3F4B, Moonscape #806C79.
- Error pages: large error number beside a bouncing silhouette elephant with a ground shadow (reference: inspo/error.jpg).
- Visual intensity: striking and smooth, explicitly not overdone (user, Dec 2026).

## Evidence on Hand

No customers, testimonials, benchmarks or accuracy figures exist yet. Do not fabricate them. Demo contract pair is synthetic and must be labelled as such.

## Product Principles

1. Never guess: "not found" and "unclear how" are first-class answers.
2. Every claim is traceable to an exact span.
3. Deterministic first, model last.
4. Swappable providers, lowest cost.
