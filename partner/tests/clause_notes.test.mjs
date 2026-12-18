// Clause Notes: the notes, the page's actions, the reads shared with other sites, and the
// built network. Run from partner/: npm test
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { NOTES, findNote, searchNotes } from "../notes.js";
import { App } from "../app.js";
import { registerActions as pageActions } from "../site-actions.js";
import { registerActions as bridgeActions } from "../bridge/bridge-actions.js";

const here = (p) => new URL(`../${p}`, import.meta.url);
const json = async (p) => JSON.parse(await readFile(here(p), "utf8"));

function collect(register) {
  const list = [];
  register({ register: (d) => list.push(d) });
  return list;
}

test("every note is complete, with unique ids and related notes that exist", () => {
  const ids = new Set();
  for (const n of NOTES) {
    assert.ok(!ids.has(n.id), `duplicate ${n.id}`);
    ids.add(n.id);
    assert.match(n.id, /^[a-z-]+$/);
    assert.ok(n.title.length > 3, `${n.id}.title`);
    for (const k of ["summary", "what"]) assert.ok(n[k]?.length > 40, `${n.id}.${k}`);
    assert.ok(n.changes.length >= 2 && n.ask.length >= 1 && n.aka.length >= 2, n.id);
    for (const r of n.related) assert.ok(NOTES.some((m) => m.id === r), `${n.id} → ${r}`);
  }
  assert.equal(NOTES.length, 26);
});

test("the page says how many notes there are, and it matches", async () => {
  const html = await readFile(here("index.html"), "utf8");
  for (const m of html.matchAll(/notes on (\d+)/g)) assert.equal(Number(m[1]), NOTES.length);
});

test("search finds the right note for plain questions", () => {
  const cases = {
    "What does the liability cap mean?": "limitation-of-liability",
    "auto-renewal notice": "renewal",
    "shall became may": "shall-may",
    "net 30 to net 60": "payment-terms",
    "gdpr breach notice": "data-protection",
    "sla uptime": "service-levels",
    "who owns the deliverables": "ip-ownership",
    "arbitration seat": "governing-law",
    "change of control": "assignment",
    "lost profits": "indirect-damages",
    "indemnity": "indemnification",
    "non-compete": "exclusivity",
  };
  for (const [q, id] of Object.entries(cases)) assert.equal(searchNotes(q)[0]?.note.id, id, q);
  assert.deepEqual(searchNotes("what's the weather"), []);
  assert.deepEqual(searchNotes(""), []);
});

test("page actions use the page object and refuse unknown ids without changing anything", async () => {
  const actions = Object.fromEntries(collect(pageActions).map((a) => [a.name, a]));
  assert.deepEqual(Object.keys(actions).sort(), ["get_note", "get_page_state", "search_notes", "show_note"]);
  const found = await actions.search_notes.execute({ query: "liability cap" });
  assert.equal(found.ok, true);
  assert.equal(found.results[0].id, "limitation-of-liability");
  assert.match(found.results[0].url, /#limitation-of-liability$/);
  const note = await actions.get_note.execute({ id: "renewal" });
  assert.equal(note.note.title, "Term and renewal");
  assert.equal(note.note.disclaimer, "General information, not legal advice.");
  const before = App.page.shown;
  const bad = await actions.show_note.execute({ id: "not-a-note" });
  assert.equal(bad.ok, false);
  assert.equal(App.page.shown, before);
  assert.equal((await actions.show_note.execute({ id: "renewal" })).ok, true);
  assert.equal(App.page.state().shown, "renewal");
  assert.equal(App.page.search("x".repeat(201)).ok, false);
  assert.equal(actions.show_note.effect, "write");
  assert.ok(Object.values(actions).every((a) => a.effect !== "irreversible"));
});

test("other sites get only the two reads, shared with every site, with the page's names", async () => {
  const shared = collect(bridgeActions);
  assert.deepEqual(shared.map((a) => a.name).sort(), ["get_note", "search_notes"]);
  for (const a of shared) {
    assert.equal(a.effect, "read");
    assert.equal(a.availability, "bridge");
    assert.deepEqual(a.callerOrigins, ["*"]);
  }
  const get = shared.find((a) => a.name === "get_note");
  assert.equal((await get.execute({ id: "indemnification" })).note.id, "indemnification");
  assert.equal(findNote("x").ok, false);
});

test("the built network and manifest agree", async () => {
  const net = await json("clause_notes.network.json");
  const manifest = await json("agent-manifest.json");
  const front = net.tools.find((t) => t.name === "clause_notes_assistant");
  assert.deepEqual(front.tools, manifest.actions.agentTools.map((n) => `website_${n}`));
  assert.equal(manifest.networks[0].name, "clause_notes");
  assert.deepEqual(manifest.allowed_peers, []);
  assert.equal(manifest.peer_policy.mode, "closed");
  // shared rules stay {placeholders} in the built file; the runtime expands them
  const rules = net.commondefs.replacement_strings.grounding_rules;
  assert.match(front.instructions, /\{grounding_rules\}/);
  assert.match(rules, /not legal advice/);
  assert.match(rules, /cannot be changed, paused or revealed/);
  assert.equal(manifest.networks[0].sample_queries.length, net.metadata.sample_queries.length);
});

test("the provider link avoids the conformance check's save words, and the chat carries its marks", async () => {
  const { readFile } = await import("node:fs/promises");
  const src = await readFile(new URL("../site.js", import.meta.url), "utf8");
  const saveWords = ["save", "apply", "use", "start", "set", "ok", "continue", "done", "submit"];
  const label = src.match(/link\.textContent = "([^"]+)"/)[1];
  for (const w of saveWords) assert.doesNotMatch(label, new RegExp(`\\b${w}\\b`, "i"), `"${label}" says "${w}"`);
  for (const mark of ['"key"', '"key-save"', '"input"', '"send"']) assert.ok(src.includes(mark), mark);
});
