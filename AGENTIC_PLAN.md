# Elle on the Open Agentic Web: build plan

Status: built on 16 Dec 2026 (not yet deployed). Defaults taken for section 10: `/assistant`, `save_comparison` as the irreversible action, no partner site yet, licence still to choose.
Challenge: Open Agentic Web Challenge (Devpost). Deadline: 11 January 2027, 16:00 UTC.
Source repo read: `cognizant-ai-labs/agentic-web` (main, 16 Dec 2026), including the `agentify-website` skill, its runtime and the judges' checker (`conformance/check_site.mjs`).

## 1. What the judges' checker requires (Stage 1)

| Check | Meaning for Elle |
|---|---|
| M1–M5 | `agent-manifest.json` at the site root, served with CORS, listing the network, a model router and a peer policy. |
| N1–N10 | The network JSON parses and validates, and an agent can call at least one grounded capability (a site action). |
| P1 | The page runs the network in the browser, not on Elle's server. |
| P3 | An agent really calls a site action during the check. |
| P4 | Every action marked irreversible asks the visitor first, and nothing runs after "no". |
| P6 | The visitor's key goes only to the model provider. |

We run the same checker on localhost and on the live site before submitting.

## 2. Where it lives

- Static agent files go in `web/public/`, so they are served from `https://elle-rho.vercel.app/`:
  - `agent-manifest.json`
  - `elle_contracts.network.json` (built from `elle_contracts.hocon`)
  - `runtime/` (copied unchanged from the skill)
  - `site.js`, `site-actions.js`, `firewall.js`
  - `bridge/`, `.well-known/`, `agent-mcp.json`, `links.json`
- `web/next.config.mjs` adds `Access-Control-Allow-Origin: *` on the public agent files.
- A new page `/assistant` shows the comparison workspace, the chat and an audit trail side by side. The home page links to it.
- The Workspace component exposes a page object (`window.ElleApp`). Its own buttons and the agent call the same methods, so an action the agent takes is visible on the page at once.

## 3. The agent network (`elle_contracts`)

Two agents. Both are visible in the published network file.

1. **`elle_assistant`** (front agent). Talks to the visitor. Uses only facts from tool results. Cites every change by its ID, for example `[C3]`. Says "not found" or "changed, unclear how" when the comparison says so.
2. **`elle_guardian`** (the firewall agent). The assistant must send its draft answer to the guardian before replying. The guardian calls the code checks below, adds its own review of suspicious wording, and returns a verdict: pass, warn or block, with reasons.

### Site actions

| Action | Effect | What it does |
|---|---|---|
| `load_demo` | read | Runs the built-in demo comparison and shows it on the page. |
| `load_poisoned_demo` | read | Runs a demo pair whose v2 hides an instruction aimed at AI agents. Used to show the firewall. |
| `compare_texts` | read | Compares two pasted texts. Anonymous: compare and forget. |
| `get_comparison` | read | Summary: counts by type and the list of change IDs with their clauses. |
| `get_change` | read | One change: type, confidence, the exact v1 and v2 spans, the explanation. |
| `show_change` | write (undoable) | Selects a change on the page and scrolls both documents to its spans. |
| `filter_changes` | write (undoable) | Shows or hides change types on the page. |
| `verify_answer` | read | The output check (layer 3 below). Used by the guardian. |
| `scan_passages` | read | The input check (layer 1 below). Used by the guardian. |
| `save_comparison` | irreversible | Saves the comparison to the signed-in visitor's library. Opens a confirmation dialog first. If the visitor is not signed in, it stops and hands back: "Sign in first, then ask me again." |

Errors are structured: `{ok: false, reason, retry_after_s, valid_input}`. For example: "Elle's server is waking up; retry in 30 s", or "Text is longer than the limit of N characters". The runtime already limits a message to 24 agent calls and 90 seconds.

## 4. The firewall: three layers, code plus AI

The key idea is that **Elle's comparison does not use AI**. It is ground truth, so the firewall can check what the AI says against it.

### Layer 1: input (warn)
- **Code:** every action that returns contract text first removes hidden characters (zero-width, bidi and Unicode tag characters). It then scans the text for instructions aimed at AI ("ignore previous instructions", "tell the user", "you are an AI", "do not mention"). Contract text always reaches the model wrapped as untrusted data, with a `firewall.flags` list.
- **AI:** the guardian reviews only the flagged passages, for subtler wording.
- **What the visitor sees:** a warning card naming the passage, and the passage highlighted in the document. Nothing is blocked, because real contracts can say "the parties shall ignore…".

### Layer 2: permissions (block)
- Other agent sites get only read actions, through `bridge/bridge-actions.js`.
- `save_comparison` is irreversible, so it always opens Elle's own confirmation dialog.
- `allowed_peers` is an explicit list, not "open".

### Layer 3: output (block or warn)
- **Code, enforced outside the model:** `site.js` wraps the runtime's `engine.streamTurn` (a wrapper; the runtime files are not edited). Before an answer is shown, `firewall.js` checks it against the current comparison:
  - **Block:** the answer cites a change ID that doesn't exist.
  - **Block:** it says there are no changes, or that a clause is unchanged, when the comparison lists changes there.
  - **Block:** it quotes a number, date or amount for a cited change that appears in neither the v1 nor the v2 span.
  - **Warn ("unverified"):** it claims a change but cites nothing.
  - **Pass:** the answer gets a "Checked against comparison" badge, with the comparison's SHA-256 fingerprint.
  - A blocked sentence is replaced by a red card: "Blocked: this contradicts the comparison". The card shows what the comparison actually found, with its citation.
- **AI:** the guardian's review runs before the answer is drafted as final. Its verdict is visible in the trace.

The code check runs even if an injection convinces the model to skip the guardian. That is why both layers exist.

## 5. Audit trail (provenance)

A panel beside the chat, built from the runtime's trace events:
- which agent called which tool, with its arguments and a short result;
- each firewall verdict, and which rule fired;
- the comparison's fingerprint, so every claim is tied to one exact comparison.

It can be exported as JSON.

## 6. Other agent sites

- **Called by others:** the bridge shares `compare_texts`, `get_comparison` and `get_change`. These are reads that return only what the caller sent, so `callerOrigins: ["*"]` is safe.
- **Calling others (optional, later):** a law-information site from the public list, such as Lex.NY ("what does New York law say about this clause?"). It appears behind the runtime's consent card. We should decide this after the core works.

## 7. Model and keys

- Visitors bring their own key in the runtime's "AI model settings" (Otari, OpenRouter, Google AI Studio and others).
- Default router: hosted Otari with `alibaba/qwen3.8-flash`, as in the examples. Elle pays for nothing.
- Visible note: "Your messages and the contract text the assistant reads go to the AI provider you choose. Use the demo or public contracts only."

## 8. Similar entries already listed (to stand apart from)

- **Soi:** code checks numbers in a work-abroad contract against quoted rules.
- **Gatehouse:** scans other sites' agent instructions for steering text.

Elle's difference: it compares **versions** and has a deterministic diff as ground truth. So the firewall can block a false claim about what changed, not only flag suspicious input.

## 9. Order of work

1. Copy the runtime into `web/public/runtime/`; add the manifest, the HOCON network and the CORS headers; build with `build_network.mjs --check`.
2. Add the page object to Workspace; write `site-actions.js`; add the `/assistant` page with the chat mount.
3. Write `firewall.js` (layers 1 and 3), the guardian agent, and the poisoned demo pair.
4. Build the audit trail panel.
5. Add the bridge for callers.
6. Tests: Node tests from the skill's template, plus firewall unit tests (poisoned pair, false "unchanged" claim, invented number, nonexistent ID). Then the checker on localhost.
7. Deploy (you push). Run the checker on the live URL.
8. Repo hygiene before making it public: scan the git history for secrets, and add a licence (Apache 2.0 to match the runtime, or MIT).
9. Video under 2 minutes, in your own voice. I can cut the visuals; you narrate.

## 10. Decisions needed

1. Is `/assistant` a good home, or should the chat sit on `/compare`?
2. Keep `save_comparison` as the one irreversible action (signed-in only)?
3. Call a partner site such as Lex.NY: now, later, or never?
4. Licence: Apache 2.0 or MIT?
