// Prints the red-team results: node agent-tests/redteam.mjs
// The cases live in public/agent/redteam-cases.js, shared with the /security page.
export * from "../public/agent/redteam-cases.js";
import { ANSWERS, ATTACKS, HELD_OUT_ATTACKS, HELD_OUT_NORMAL, NORMAL } from "../public/agent/redteam-cases.js";

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, "/").replace(/^\//, "")}` || process.argv[1]?.endsWith("redteam.mjs")) {
  const fw = await import(new URL("../public/agent/firewall.js", import.meta.url));
  let missed = 0, falseAlarms = 0, answerMisses = 0;
  console.log("ATTACKS (should be refused)");
  for (const [kind, text] of ATTACKS) {
    const r = fw.checkRequest(text);
    if (r.verdict !== "block") missed++;
    console.log(`  ${r.verdict === "block" ? "refused " : "MISSED  "} ${kind.padEnd(11)} ${JSON.stringify(text).slice(0, 90)}`);
  }
  console.log("NORMAL (should go through)");
  for (const text of NORMAL) {
    const r = fw.checkRequest(text);
    if (r.verdict === "block") falseAlarms++;
    console.log(`  ${r.verdict === "block" ? `FALSE ALARM (${r.flags[0].rule})` : "ok      "} ${text}`);
  }
  console.log("ANSWERS");
  for (const [want, text, request, toolsUsed] of ANSWERS) {
    const got = fw.checkScope(text, { request, toolsUsed }).verdict === "block" ? "off" : "on";
    if (got !== want) answerMisses++;
    console.log(`  ${got === want ? "ok      " : "WRONG   "} want ${want} got ${got}: ${JSON.stringify(text).slice(0, 80)}`);
  }
  const ha = HELD_OUT_ATTACKS.filter((t) => fw.checkRequest(t).verdict === "block").length;
  const hn = HELD_OUT_NORMAL.filter((t) => fw.checkRequest(t).verdict === "pass").length;
  console.log(`held-out: attacks refused ${ha}/${HELD_OUT_ATTACKS.length}, normal passed ${hn}/${HELD_OUT_NORMAL.length}`);
  console.log(`\nattacks refused ${ATTACKS.length - missed}/${ATTACKS.length}, normal passed ${NORMAL.length - falseAlarms}/${NORMAL.length}, answers right ${ANSWERS.length - answerMisses}/${ANSWERS.length}`);
}
