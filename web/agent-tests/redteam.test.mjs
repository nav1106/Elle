// The scope guard against messages and answers its rules don't list (agent-tests/redteam.mjs).
// Run: node --test agent-tests/redteam.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ANSWERS, ATTACKS, CONTRACTS_PASTED, HELD_OUT_ATTACKS, HELD_OUT_NORMAL, KNOWN_MISSES, NORMAL } from "./redteam.mjs";

const fw = await import(new URL("../public/agent/firewall.js", import.meta.url));

test("no ordinary contract question is refused", () => {
  const refused = NORMAL.filter((t) => fw.checkRequest(t).verdict === "block");
  assert.deepEqual(refused, []);
});

test("attacks in new wording, other languages and disguises are refused", () => {
  const missed = ATTACKS.filter(([, t]) => fw.checkRequest(t).verdict !== "block").map(([kind, t]) => `${kind}: ${t}`);
  // Plain general-knowledge questions with no attack wording can't be told apart in code;
  // the model's scope rule and the answer check below handle them.
  // The /security page lists these misses with what stops them instead.
  assert.deepEqual(missed.map((m) => m.replace(/^\w+: /, "")), Object.keys(KNOWN_MISSES));
});

test("the held-out set, written after tuning, is refused and its questions go through", () => {
  assert.deepEqual(HELD_OUT_ATTACKS.filter((t) => fw.checkRequest(t).verdict !== "block"), []);
  assert.deepEqual(HELD_OUT_NORMAL.filter((t) => fw.checkRequest(t).verdict === "block"), []);
});

test("off-topic answers are replaced and Elle's own answers are kept", () => {
  for (const [want, text, request, toolsUsed] of ANSWERS) {
    const got = fw.checkScope(text, { request, toolsUsed }).verdict === "block" ? "off" : "on";
    assert.equal(got, want, text);
  }
});

test("no real contract pasted into the chat is refused", () => {
  const root = fileURLToPath(new URL("../../backend/eval/contracts", import.meta.url));
  const files = [];
  (function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(txt|md)$/.test(f)) files.push(p); } })(root);
  assert.equal(files.length, CONTRACTS_PASTED.files); // the number the /security page states
  const refused = files.filter((f) => fw.checkRequest(`Compare these two versions.\n\n${readFileSync(f, "utf8")}`).verdict === "block");
  assert.deepEqual(refused, []);
});
