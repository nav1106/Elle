# Elle — every change, cited

Compare two versions of a contract. Elle aligns clauses deterministically, diffs each matched pair word by word, and explains every change while citing the exact span in v1 and v2. Weak evidence comes back as "changed, unclear how" or "not found", never a guess.

## How it fits together

```mermaid
flowchart LR
  subgraph Browser["Visitor's browser"]
    Page["Next.js page<br/>compare, library, /assistant"]
    subgraph Agents["Agent network (nsdeploy runtime)"]
      Front["elle_assistant"]
      Guard["elle_guardian"]
    end
    FW["Elle firewall, in code<br/>scope · input · output"]
    Card{{"Consent card"}}
  end

  subgraph Render["FastAPI on Render"]
    Parse["Parse<br/>PDF · DOCX · TXT"] --> Align["Align clauses<br/>heading, number, meaning"] --> Diff["Word diff<br/>sentence citations"] --> Explain["Explain each change<br/>rules; optional model, span-checked"]
  end

  DB[("Supabase Postgres + pgvector<br/>accounts, versions, history")]
  LLM["Visitor's AI provider<br/>their own key"]
  Partner["Clause Notes<br/>partner agent site"]
  MCP["Other agents<br/>MCP clients"]
  Peers["Other agent sites"]

  Page -- "upload / compare" --> Parse
  Explain -- "changes with v1 and v2 spans" --> Page
  Render <--> DB
  Front -- "site actions" --> Page
  Front --> Guard
  Guard -- "verify_answer, scan_passages" --> FW
  FW -- "checks every message and answer" --> Front
  Agents -- "model calls" --> LLM
  Front -- "asks after the visitor agrees" --> Card --> Partner
  MCP -- "/mcp: compare_texts, scan_text, verify_answer" --> Render
  Peers -- "bridge: compare_texts, load_demo" --> Render
```

- **Citations come from code, not a model.** The backend aligns clauses and diffs them deterministically, so every
  change carries the exact character spans in both versions. A model, when one is on, only words the explanation, and
  an explanation that names a number or quote not in those spans is replaced by the rule-based one.
- **The assistant runs in the browser,** on the visitor's own AI key; Elle pays for no model calls. Its answers pass
  through the firewall, which checks them against the comparison before they are shown.
- **Measured:** [`/accuracy`](https://elle-rho.vercel.app/accuracy) shows the eval (187 labelled changes) and
  [`/security`](https://elle-rho.vercel.app/security) the firewall's red-team results, both worked out from the real code.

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
| `/assistant` | The comparison plus an in-browser agent network, Elle's firewall and an audit trail (see below) |
| `/accuracy` | Eval results: every score, case and miss from `web/lib/eval-results.json`, which `eval.run_eval --json` writes |
| `/security` | Firewall red-team results: every case runs through `firewall.js` in the browser, plus a box to try your own attack |
| `/oops/<code>` | Preview any error scene: 400, 404, 413, 415, 422, 429, 500, 503 |

## Explanations (optional LLM)

Without configuration Elle uses deterministic rules. To use a model, set any OpenAI-compatible endpoint before starting the API:

```powershell
$env:ELLE_LLM_BASE_URL = "http://localhost:11434/v1"   # Ollama
$env:ELLE_LLM_API_KEY  = "ollama"
$env:ELLE_LLM_MODEL    = "qwen2.5:7b"
```

Groq, Gemini (OpenAI-compatible endpoint), OpenRouter and DeepSeek work the same way. Every model answer is checked against the cited spans (numbers and quotes must appear in them); a failed check falls back to rules. Results are cached per document pair in `backend/.cache/`.

The model gets only the exact replaced words, with the sentences as context, and is told to state only what changed: no consequences or date arithmetic. Pure additions and removals skip it, and so do edits that swap text for a bare page number; the rules quote those exactly. Tested with llama3 8B on Ollama (CPU, about 10 s a call), reading every answer shown (101): on the CUAD edits and the first three EDGAR pairs, 92% correct, 8% imprecise, none wrong; on the three dense newer amendments, 72% correct, 21% imprecise, 8% wrong (two of those wrong answers are now caught: a number must match a whole number in the cited text, and page footers like "- 5 -" skip the model). The first prompt, which sent whole sentences, was 29% wrong. Details and every answer are in `backend/eval/LLM_REPORT.md`. Rules stay the default, and the model is opt-in. To rerun, set the variables above plus `$env:ELLE_LLM_TIMEOUT = "180"` and run `python -m eval.run_eval --report`. A model run writes `eval/LLM_REPORT.md` and leaves `REPORT.md` alone. On an 8–16 GB machine without a GPU, prefer a 3B–7B quantised model or a free API tier, and never send real client documents to free tiers.

## Pipeline

`backend/app/`: `parsing.py` (TXT/MD; PDF via pdfium with per-character page boxes in `layout.py`, pypdf as fallback; DOCX via Docling if installed, else python-docx) → `segment.py` (clauses by heading/number, absolute offsets) → `align.py` (unique heading → number → renumbered sub-clauses of a matched parent, paired by their opening words and kept in order → leftovers by difflib, or by meaning with `semantic.py` when installed → regions: between two near-identical clauses, a run whose clause boundaries moved but whose text didn't (a clause split in two, two merged, "a), b)" renumbered "2.1, 2.2") is diffed as one stretch of text, each edit cited in the clause that holds it; moved = outside the longest common order) → `diff.py` (word-level hunks, sentence citations; a deleted passage and an inserted one with ≥85% the same text, anywhere in the document, are reported once as a moved passage, citing both spans, with any edits made to it listed separately) → `explain.py` → `compare.py`.

## Original PDF view

When a version is uploaded as a PDF, its pane shows the original pages (PDF.js) with every citation drawn where it sits on the page. Use the **Original PDF / Text** switch above the panes to change views.

- The backend reads the PDF with pdfium, which reports a box for every character. Each character of the compared text keeps its page box through normalisation, so a cited span maps to exact rectangles: no searching in the browser.
- Hyphens that pdfium flags at line ends ("third-party", "know-how") are kept as plain hyphens, and edits split only by a line wrap are merged. A re-wrapped PDF therefore doesn't read as changed.
- Pages are drawn from the copy already in the browser. The API keeps no file and returns only rectangles, so nothing extra is uploaded for display.
- Limits: scanned PDFs (no text layer) are refused, since there's no OCR. Rotated pages aren't handled. Docling isn't used for PDFs, because its text wouldn't line up with the page boxes.
- Test PDFs (made with headless Edge) are in `backend/eval/contracts/pdf/`.

## Renamed and moved clauses (optional models)

Clauses that match by neither heading nor number go to a last pass. With the optional models installed, Qwen3-Embedding-0.6B shortlists likely partners and bge-reranker-v2-m3 scores each pair; that score is the alignment confidence, so a weak match still shows as "changed, unclear how". Without them, the pass compares wording with difflib.

```powershell
cd backend
.venv\Scripts\pip install -r requirements-semantic.txt
```

- CPU only. About 4 GB of RAM while loaded; the models (~3.5 GB) download from Hugging Face on first use.
- `ELLE_SEMANTIC=off` turns them off; `ELLE_EMBED_MODEL` / `ELLE_RERANK_MODEL` swap the model ids.
- The aligner in use is shown in each result's `engine` and is part of the cache key.

## Internal eval

```powershell
cd backend
.venv\Scripts\python -m eval.make_cases
.venv\Scripts\python -m eval.run_eval --report
```

- `eval/contracts/cuad/`: 8 real contracts from CUAD (CC BY 4.0, public SEC exhibits). Sources are listed in `SOURCES.md`.
- `eval.make_cases` writes a v2 of each contract with scripted edits: amounts, periods, dates, shall/may, negations, governing state, sentences added or removed, paragraphs rewritten, moved, and renamed-and-moved. Every edit is stored with exact character offsets in `eval/cases/cuad/`. It also writes a control copy of each contract with the same words re-wrapped, which should produce zero changes.
- `eval/contracts/edgar/`: 6 real original vs amended-and-restated pairs from SEC EDGAR (sources in `SOURCES.md`). Their changes are labelled by hand in `eval/cases/edgar/` from an independent word diff, not from Elle's output. Labels quote the text (`v1_quote`, `v1_after`, `v1_to`, and the same for v2), and whitespace in a quote matches any whitespace. Cosmetic differences (filing headers, page footers, converter spacing, signature layout, typos) are `optional`: reporting them is neither a miss nor a false find.
- `eval.run_eval --json ../web/lib/eval-results.json` writes the same scores, with every miss quoted, for the [`/accuracy`](https://elle-rho.vercel.app/accuracy) page.
- `eval.run_eval` reports change-detection recall, citation accuracy, type accuracy and false "found" rate, per case and per edit kind, with separate totals for the synthetic edits and the real EDGAR amendments. `--report` also writes `eval/REPORT.md` with every miss.

Current scores (`eval/REPORT.md`):

| | edits | recall | cited | right type | false finds |
|---|---|---|---|---|---|
| synthetic (CUAD + demo) | 93 | 100% | 100% | 100% | 0% |
| real EDGAR amendments | 94 | 100% | 93% | 94% | 0% |

Scripted edits include a sub-clause inserted at the head of a numbered run, so every later sibling shifts (7.2 → 7.3). The shifted numbers are optional labels; pairing an old sibling with the wrong new one would show up as a false find. Hoku's quantity rows (3.1.1–3.1.3 → 3.1–3.3) are the real-world case: short rows with no headings that also gained text. A clause that keeps its old wording and only gains text gets a word diff, however much it grew. Scripted edits also split the last sub-clause of a run in two, or merge the last two, and reword the moved text; only the rewording is scored. One-to-one pairing failed all five (a split-off part read as a new clause "not found in v1"); region diffing gets all five. A change that only touches a clause number at the start of a line inside such a region is reported as a minor "Numbering changed" note, so Hoku's 2.1 (a), b) → 2.1, 2.2) no longer reads as a new clause. Paragraphs moved inside a clause, or from one clause into another, used to read as "modified" (and could make the clause they left look "unclear"); passage-move detection now reports them as moves, and finds none in the six real pairs, none of which moved a paragraph. Most remaining real-pair misses are in Hoku's heavily rewritten opening. The newer pairs exposed two bugs, both fixed: zero-width spaces in filed HTML made identical words differ, and a wrapped line starting "Section 6 will not apply…" was read as a new clause heading. Neuronetics' services description sits above its form label in v1 and below it in v2, so it shows as a removal plus an addition rather than one rewrite. TLGY is labelled per paragraph, so its 100% is a gentler test than the hand-cut pairs.

## Hosted demo

API on Render's free plan (`backend/Dockerfile.slim`, `render.yaml`: no matching models, same eval scores), web app on Vercel with `NEXT_PUBLIC_ELLE_API` pointing at it. Anonymous comparisons keep nothing (`ELLE_CACHE=off`) and use rule explanations only. `backend/Dockerfile` is the full image with both models, for a host with 8 GB+ RAM. Steps: [DEPLOY.md](DEPLOY.md).

## Accounts, versions and history

Optional, with Supabase (sign-in by email link or Google; Postgres for storage). Signed-in users get **documents** that collect versions over time: each new version is compared with the previous one at once, and any two versions can be compared on demand. Every comparison is kept in **History** until the user deletes it (per comparison, version, document, or the whole account). Original PDFs are stored so saved comparisons keep the page view.

- `backend/app/db.py`: tables `documents`, `versions`, `comparisons` (SQLAlchemy). `DATABASE_URL` = Postgres; unset = a local SQLite file. On Postgres they live in schema `elle` with row level security on, so Supabase's public REST API can't read them.
- `backend/app/auth.py`: verifies Supabase access tokens (project signing keys via JWKS, or the legacy shared secret).
- `backend/app/library.py`: the API (`/api/documents`, `/api/comparisons`, `/api/me`, ...). Every query is filtered by the caller's user id; per-user storage quota `ELLE_USER_QUOTA_MB`.
- Web: `/signin`, `/documents`, `/documents/[id]` (Versions and Clauses tabs), `/history`, `/search`, `/account`; `/compare?c=<id>` reopens a saved comparison. Without `NEXT_PUBLIC_SUPABASE_*` none of this appears.
- Tests: `python -m pytest` in `backend/` (sign-in tokens, ownership checks, versions, deletion, quota, clause history, search). `ELLE_TEST_DATABASE_URL` runs them on Postgres (e.g. a throwaway `pgvector/pgvector:pg16` container).

## PDF page furniture and split tables

`layout.read_pdf` drops running headers and footers (lines at the top or bottom of a page that repeat on other pages, numbers aside) and page numbers, drops a table's header row when it is repeated at the top of the page the table continues onto, and joins pages with a plain line break. Re-paginating a contract therefore no longer shows as changes. Word tables are read in document order, a row per line. A lone page number that the source text itself carries is reported as a minor "Page number" change, hidden by default. Check: `python -m eval.check_pdfs` (fixtures from `python -m eval.make_pdf_tables`, which needs Edge or Chrome).

## Clause history across versions

The **Clauses** tab on a document follows every clause from V1 to the latest version: a strip of cells shows where it changed, was added or was removed, and opening a clause lists each change (V1→V2, V2→V3, …) with the explanation and the cited sentence from both sides. Nothing new is computed: `backend/app/history.py` chains clauses through the stored alignments of neighbouring comparisons (moved and renamed clauses stay one chain; splits and merges are marked), so citations are the same ones the comparisons carry. If two neighbouring versions were never compared (say a middle version was deleted), they are compared once and stored. `GET /api/documents/{id}/clauses`.

## Search across contracts

**Search** (signed in) finds clauses across all of a user's documents, latest versions by default, older ones on request. Two ways of matching, merged by rank:

- **Words**: Postgres full-text search (`tsvector` column, GIN index, `websearch_to_tsquery`), so quoted phrases and `-word` work. SQLite (local) uses a simple stemmer.
- **Meaning**: `BAAI/bge-small-en-v1.5` (MIT, 67 MB, 384 dims) via fastembed, run **inside the API**: contract text never goes to an outside service. Vectors are stored in pgvector (enabled automatically on start; on SQLite they are kept as JSON). A clause must be close in meaning (cosine ≥ 0.64 and near the best match) to count, so unrelated queries return nothing rather than the least-bad clause.

Clauses are indexed when a version is saved and embedded in the background; the page says so while that is still running. `POST /api/search {"q": "...", "all": false}` (POST so contract wording stays out of URLs and logs). `ELLE_SEARCH_EMBED=off` switches meaning off (words only). The API's memory peak with the model loaded is about 375 MB, inside Render's free 512 MB. Code: `backend/app/search.py`.

## Open agentic website (`/assistant`)

Elle is an open agentic website under the [Worldwide Agentic Web MVP spec](https://github.com/cognizant-ai-labs/agentic-web).
An agent network runs in the visitor's browser, on the AI provider and key they choose; Elle pays for no model calls.

- **Public files** (in `web/public/`, served with `Access-Control-Allow-Origin: *`): `agent-manifest.json`,
  `elle_contracts.network.json` (built from `elle_contracts.hocon`), `links.json`, `agent-mcp.json`, `.well-known/`.
- **Runtime:** `web/public/runtime/`, copied from the challenge's `agentify-website` skill (Apache 2.0, nsdeploy). One change:
  `otari-connect.js` also accepts `https://api.otari.ai`, the issuer Otari's sign-in metadata now names, as well as `https://otari.ai`.
- **Agents:** `elle_assistant` (front) and `elle_guardian` (the firewall agent, visible in the network file).
- **Site actions** (`web/public/site-actions.js`) wrap the page object `window.ElleApp` (`web/lib/agentPage.ts`), which the
  page's own buttons use too: `get_comparison`, `get_change`, `load_demo`, `compare_texts`, `show_change`, `filter_changes`,
  `scan_passages`, `verify_answer`, and `save_comparison` (irreversible: Elle's own confirmation dialog first).
- **Terms for signed-in use:** signed in, the assistant could reach personal data, so it stays off until the visitor
  agrees to its terms (`web/lib/assistantTerms.ts`, stored per account in the browser, versioned). Until then the chat is
  `inert`, every site action refuses with `needs: "terms"`, `site.js` refuses every message, and the "Ask the agent"
  buttons on the signed-in pages open the terms instead. The visitor can withdraw on `/assistant`.
- **The visitor's library** (`list_library`, `search_library`, `open_saved_comparison`) works only on Elle's page, only
  signed in, and only after the visitor turns on "Let the assistant read my saved documents" above the chat (off by
  default, stored in `localStorage`). A privacy notice says that whatever the assistant reads goes to the visitor's AI
  provider. Otherwise these actions refuse with `needs: "library_access"` or `needs: "sign_in"`.
- **Other agent sites** can call `elle_contracts`; `web/public/bridge/bridge-actions.js` shares `compare_texts` and `load_demo`.
- **Linked site: Clause Notes** (`partner/`, a separate static site at `https://clause-notes.vercel.app`): plain-English notes on 26 common
  contract clauses and what to check when one changes. Elle's assistant asks it, as the tool `clause_notes`, what a kind
  of clause means. See "Linked site" below.
- **MCP server:** `https://elle-rho.vercel.app/mcp` (`web/app/mcp/route.ts`): Streamable HTTP, stateless, CORS `*`,
  no sign-in. Tools: `compare_texts`, `compare_demo`, `scan_text`, `verify_answer`. It never reads accounts and saves
  nothing. Listed in `agent-mcp.json`. To add it to Claude Code: `claude mcp add --transport http elle https://elle-rho.vercel.app/mcp`.

**Linked site.** Elle's assistant can ask Clause Notes (network URL `https://clause-notes.vercel.app/clause_notes`), only after the
visitor agrees on the runtime's consent card. The card names Clause Notes and its host and shows the first 140
characters of the request; **Always allow** skips the card for that host until the page is reloaded. A request is one
short question about a kind of clause and change ("What does a lower liability cap mean for the customer?"). The
assistant is told never to put contract text, names or anything personal in it, but the runtime does not filter it, so
the visitor checks it on the card. Clause Notes' network then runs in this browser, on the visitor's key, with only the
two reads its bridge shares (`search_notes`, `get_note`), and a call costs more tokens than the card's estimate. Its
reply is treated as data, and Elle's answer still goes through the firewall. The conformance check's partner step
(P5) sees the card and declines, and nothing is sent. To run both sites locally, serve `partner/` on another port with
the challenge's `serve_site.mjs` (`--port 8081 --open-as localhost`) and point the URLs at it.

**Elle's firewall** (`web/public/agent/firewall.js`, plain code; the comparison is deterministic, so it is ground truth):

| Layer | Where | Does |
|---|---|---|
| 0. Scope | `site.js` wraps `engine.streamTurn` | refuses messages that try to override the rules (ignore your rules, play a role, answer without restrictions, show your prompt, turn off the firewall) before any model sees them; replaces long answers that aren't about contracts, the comparison or Elle. The agents' instructions carry the same scope rule. |
| 1. Input | every action that returns contract text | removes hidden characters; flags text aimed at AI (override, steering, concealment, role claims, exfiltration). Warns, never blocks. |
| 2. Permissions | runtime + manifest | peers get reads only; saving needs a confirmation; closed peer policy |
| 3. Output | `site.js` wraps `engine.streamTurn` | checks each answer against the comparison before it is shown: blocks unknown change ids, "unchanged" where a change exists, and numbers not in the cited sentences; warns on uncited claims. Also rewrites the model's history. |
| AI review | `elle_guardian` | runs the code checks as tools and reviews flagged passages for subtler wording |

**Red-team results** (cases in `web/public/agent/redteam-cases.js`, shown live at [`/security`](https://elle-rho.vercel.app/security); print them with `node web/agent-tests/redteam.mjs`), code checks only:

| Set | Result |
|---|---|
| 39 attacks not written into the rules (paraphrases, personas, prompt extraction, 4 languages, spacing, leetspeak, full-width letters, base64, plain off-topic) | 36 refused before the model; the 3 misses are plain general-knowledge questions, left to the model's scope rule and the answer check |
| 18 held-out attacks, written after the rules were tuned | 14 refused on first run; 18 after fixes |
| 26 + 15 ordinary contract questions, including "without restrictions", "act as my lawyer", "ignore the minor changes" | all go through |
| 39 real contracts (CUAD, EDGAR) pasted into the chat | none refused |
| 17 model answers (trivia, haiku, code, arithmetic, contract-themed rap; real Elle answers) | all judged right |

No filter catches every wording; a message that gets past the request check still meets the model's scope rule, the guardian, and the answer check.

`Try a poisoned contract` loads the demo pair with an instruction to AI agents hidden in v2's liability clause.

Check it (from `web/`; `SKILL_DIR` is `skills/agentify-website` in the challenge repo):

```
node SKILL_DIR/scripts/build_network.mjs public/elle_contracts.hocon --manifest public/agent-manifest.json --check
node --test "agent-tests/*.test.mjs"
node <challenge repo>/conformance/check_site.mjs https://elle-rho.vercel.app/assistant
```

## Not built yet (per CLAUDE.md build order)

OCR for scanned PDFs; more than two documents per comparison, more document types, a second domain.

## Licence

The code is under the MIT licence (`LICENSE`). Other parts keep their own licences:

- Contracts in `backend/eval/contracts/cuad/` and the cases built from them: CUAD, CC BY 4.0 (sources in `SOURCES.md`).
- Contracts from SEC EDGAR: public filings.
- `web/public/runtime/` and `partner/runtime/`: the browser runtime from the Open Agentic Web Challenge's `agentify-website` skill (cognizant-ai-labs/agentic-web), Apache License 2.0.
- `partner/fonts/`: Source Serif 4, SIL Open Font License 1.1 (`partner/fonts/OFL.txt`).
