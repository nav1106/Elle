# Clause Notes

Plain-English notes on 26 common contract clauses: what each one does, what to check when it changes between two
versions, and what to ask. General information, not legal advice. A companion to
[Elle](https://elle-rho.vercel.app/), which compares two versions of a contract and cites every change.

It is a static open agentic website under the
[Worldwide Agentic Web MVP spec](https://github.com/cognizant-ai-labs/agentic-web): no build step and no server.

| File | What it is |
|---|---|
| `index.html`, `styles.css`, `app.js` | the page; `app.js` exports the page object (`App.page`) its own search and the assistant share |
| `notes.js` | the 26 notes, and search; no DOM, so the page, the actions and the bridge all use it |
| `site.js`, `site-actions.js`, `assistant.css` | the assistant on this page: `search_notes`, `get_note`, `show_note`, `get_page_state` |
| `bridge/bridge-actions.js` | the two reads shared with every other agent site: `search_notes`, `get_note` |
| `clause_notes.hocon` | source of the network; `clause_notes.network.json` and the discovery files are built from it |
| `agent-manifest.json`, `links.json` | public files, served with `Access-Control-Allow-Origin: *` (`vercel.json`) |
| `runtime/` | copied from the challenge's `agentify-website` skill (Apache 2.0); `otari-connect.js` also accepts Otari's current issuer, `https://api.otari.ai` |
| `fonts/` | Source Serif 4 (SIL Open Font License 1.1) |

**Network URL:** `<this site's origin>/clause_notes`. Other sites run it in their own visitor's browser, on that
visitor's key, after a consent card; they get only the two reads above, which return what this public page shows.
Elle calls it as the tool `clause_notes`.

**The assistant** answers only from the notes, links the note it used, says it is not legal advice, and refuses other
topics and attempts to change its rules. It never asks for contract text or personal details.

## Build, test and serve

From this folder (`SKILL_DIR` is `skills/agentify-website` in the challenge repo):

```
node SKILL_DIR/scripts/build_network.mjs clause_notes.hocon --manifest agent-manifest.json
npm test
node SKILL_DIR/scripts/serve_site.mjs . --port 8081 --open-as localhost
```

## Host it

Any static host. On Vercel: a second project from this repository with **Root Directory** `partner`, framework
preset **Other**, no build command. `vercel.json` sets the CORS header on the public files and the sandbox worker's
Content-Security-Policy.

The notes follow the clause categories of the [CUAD](https://github.com/TheAtticusProject/cuad) dataset where they
match. They are general descriptions written for this site, not quotes from any contract.
