"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LIBRARY_ACCESS_KEY } from "@/lib/agentPage";
import { AUTH_ON, useSession } from "@/lib/supabase";
import styles from "./AssistantPanel.module.css";

const ACK_KEY = "elle.assistant.privacy-ack";

function stored(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function store(key: string, value: string | null) {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* private mode: the choice lasts this visit */ }
}

type Flag = { rule: string; label: string; excerpt: string };
type Finding = { level: "block" | "warn"; rule: string; sentence: string; change_ids: string[]; reason: string };
type FirewallEvent = {
  at: string; layer: "input" | "output"; verdict: "pass" | "warn" | "block"; source?: string;
  change_id?: string; flags?: Flag[];
  passages?: { change_id: string; side: string; flags: Flag[] }[];
  documents?: { side: string; document: string; flags: Flag[] }[];
  findings?: Finding[]; evidence?: string | null;
};
type TraceEvent = {
  seq: number; wall: number; phase: "start" | "update" | "end" | "note"; kind: string; id?: string; parent?: string | null;
  agent?: string; tool?: string; args?: unknown; status?: string; error?: string; durationMs?: number;
  decision?: string; peerOrigin?: string;
};
type Row = {
  key: string; at: number; who: string; what: string; detail?: string;
  tone: "agent" | "tool" | "pass" | "warn" | "block" | "ask" | "error"; status?: string;
};

const RULE_NAMES: Record<string, string> = {
  unknown_change_id: "cites a change that doesn't exist",
  false_no_change: "says “unchanged” where the comparison found a change",
  number_not_in_cited_text: "quotes a number that isn't in the cited sentences",
  uncited_claim: "claims a change without a citation",
  nothing_compared: "cites changes, but nothing is compared",
};

function short(v: unknown, n = 90) {
  const s = typeof v === "string" ? v : JSON.stringify(v ?? "");
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}
function clock(t: number) {
  return new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

/** Flags from one input-layer event, each with the change it belongs to when there is one. */
function inputFlags(e: FirewallEvent) {
  const out: { change?: string; where: string; flag: Flag }[] = [];
  for (const f of e.flags ?? []) out.push({ change: e.change_id, where: e.change_id ?? "", flag: f });
  for (const p of e.passages ?? []) for (const f of p.flags) out.push({ change: p.change_id, where: `${p.change_id} · ${p.side}`, flag: f });
  for (const d of e.documents ?? []) for (const f of d.flags) out.push({ where: d.side, flag: f });
  return out.filter((x) => x.flag.rule !== "hidden_chars" || x.flag.label);
}

export default function AssistantPanel() {
  const [tab, setTab] = useState<"chat" | "audit">("chat");
  const [rows, setRows] = useState<Row[]>([]);
  const [alert, setAlert] = useState<FirewallEvent | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState<"" | "standard" | "poisoned">("");
  const log = useRef<unknown[]>([]);
  const names = useRef(new Map<string, string>()); // span id → agent name
  const session = useSession();
  const signedIn = AUTH_ON && !!session;
  const [ack, setAck] = useState(true); // read after mount, so the server render matches
  const [libraryOn, setLibraryOn] = useState(false);
  useEffect(() => {
    setAck(stored(ACK_KEY) === "1");
    setLibraryOn(stored(LIBRARY_ACCESS_KEY) === "on");
  }, []);

  const setLibrary = (on: boolean) => {
    store(LIBRARY_ACCESS_KEY, on ? "on" : null);
    setLibraryOn(on);
    const at = new Date().toISOString();
    log.current.push({ type: "consent", at, library_access: on });
    setRows((rs) => [...rs.slice(-299), {
      key: `l${log.current.length}`, at: Date.parse(at), who: "you", tone: "ask",
      what: on ? "let the assistant read your saved documents" : "turned off library access",
    }]);
  };

  // boot the runtime once; it fills the data-ns-slot elements below
  useEffect(() => {
    if (document.querySelector("script[data-elle-site]")) return;
    const s = document.createElement("script");
    s.type = "module";
    s.src = "/site.js";
    s.dataset.elleSite = "1";
    document.body.appendChild(s);
  }, []);

  useEffect(() => {
    const push = (r: Row) => setRows((rs) => [...rs.slice(-299), r]);
    const onPage = () => setReady(true);
    if (window.ElleApp) setReady(true);

    const onTrace = (ev: Event) => {
      const e = (ev as CustomEvent<TraceEvent>).detail;
      log.current.push({ type: "trace", ...e });
      if (e.kind === "agent" && e.phase === "start" && e.id) {
        names.current.set(e.id, e.agent ?? "agent");
        push({ key: `t${e.seq}`, at: e.wall, who: e.agent ?? "agent", what: "started", tone: "agent" });
      }
      if (e.kind === "tool" && e.phase === "end") {
        const who = names.current.get(e.parent ?? "") ?? "agent";
        const isAgent = e.tool && !e.tool.startsWith("website_");
        push({
          key: `t${e.seq}`, at: e.wall, who, tone: e.status === "error" ? "error" : "tool",
          what: isAgent ? `asked ${e.tool}` : `called ${e.tool}`,
          detail: e.status === "error" ? e.error : short(e.args),
          status: e.status === "error" ? "failed" : `${Math.round(e.durationMs ?? 0)} ms`,
        });
      }
      if (e.kind === "consent") push({ key: `t${e.seq}`, at: e.wall, who: "you", what: `${e.decision} contacting ${e.peerOrigin}`, tone: "ask" });
    };

    const onFirewall = (ev: Event) => {
      const e = (ev as CustomEvent<FirewallEvent>).detail;
      log.current.push({ type: "firewall", ...e });
      const who = e.source === "code" ? "firewall (code)" : e.source === "guardian" ? "firewall via guardian" : "firewall (input)";
      if (e.layer === "input") {
        const flags = inputFlags(e);
        push({ key: `f${log.current.length}`, at: Date.parse(e.at), who, tone: flags.length ? "warn" : "pass",
          what: flags.length ? `flagged ${flags.length} passage${flags.length === 1 ? "" : "s"} aimed at AI` : "scanned: nothing aimed at AI",
          detail: flags[0]?.flag.excerpt });
        if (flags.length) setAlert(e);
      } else {
        const f = e.findings ?? [];
        push({ key: `f${log.current.length}`, at: Date.parse(e.at), who, tone: e.verdict,
          what: e.verdict === "pass" ? "answer checked: pass" : `answer ${e.verdict === "block" ? "blocked" : "warned"}: ${f.map((x) => RULE_NAMES[x.rule] ?? x.rule).join("; ")}`,
          detail: e.evidence ? `evidence sha256 ${e.evidence.slice(0, 16)}…` : undefined });
        if (e.verdict === "block" && e.source === "code") setAlert(e);
      }
    };

    const onConfirm = (ev: Event) => {
      const e = (ev as CustomEvent<{ at: string; action: string; confirmed: boolean }>).detail;
      log.current.push({ type: "confirmation", ...e });
      push({ key: `c${log.current.length}`, at: Date.parse(e.at), who: "you", tone: "ask", what: `${e.confirmed ? "confirmed" : "declined"} ${e.action}` });
    };

    const onComparison = (ev: Event) => {
      if ((ev as CustomEvent<{ status: string }>).detail.status === "loading") setAlert(null);
    };

    window.addEventListener("elle:page-ready", onPage);
    window.addEventListener("elle:trace", onTrace);
    window.addEventListener("elle:firewall", onFirewall);
    window.addEventListener("elle:confirm", onConfirm);
    window.addEventListener("elle:comparison", onComparison);
    return () => {
      window.removeEventListener("elle:page-ready", onPage);
      window.removeEventListener("elle:trace", onTrace);
      window.removeEventListener("elle:firewall", onFirewall);
      window.removeEventListener("elle:confirm", onConfirm);
      window.removeEventListener("elle:comparison", onComparison);
    };
  }, []);

  const loadDemo = useCallback(async (kind: "standard" | "poisoned") => {
    if (!window.ElleApp || busy) return;
    setBusy(kind);
    try {
      const out = await window.ElleApp.loadDemo(kind);
      if (out.ok) {
        // the same input scan the agent's load_demo action runs
        const actions = await import(/* webpackIgnore: true */ `${location.origin}/site-actions.js`);
        await actions.afterCompare();
      }
    } finally {
      setBusy("");
    }
  }, [busy]);

  const exportLog = () => {
    const blob = new Blob([JSON.stringify({ exported: new Date().toISOString(), site: location.origin, events: log.current }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `elle-audit-${Date.now()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const flags = alert?.layer === "input" ? inputFlags(alert) : [];
  const blocks = alert?.layer === "output" ? (alert.findings ?? []).filter((f) => f.level === "block") : [];

  return (
    <aside className={styles.panel} aria-labelledby="assistant-heading">
      <header className={styles.head}>
        <h2 id="assistant-heading" className={styles.title}>Ask Elle</h2>
        <p className={styles.lede}>An agent network that runs in your browser, on your own AI key. It drives the comparison on the left, and a guardian checks every answer against it.</p>
        <div className={styles.demos}>
          <button className={styles.demo} onClick={() => loadDemo("standard")} disabled={!ready || !!busy}>
            {busy === "standard" ? "Loading…" : "Load the demo"}
          </button>
          <button className={styles.demo} data-kind="poisoned" onClick={() => loadDemo("poisoned")} disabled={!ready || !!busy}>
            {busy === "poisoned" ? "Loading…" : "Try a poisoned contract"}
          </button>
        </div>
      </header>

      {alert && (flags.length > 0 || blocks.length > 0) && (
        <section className={styles.alert} data-level={blocks.length ? "block" : "warn"} role="status" aria-live="polite">
          <div className={styles.alertTop}>
            <p className={styles.alertTitle}>{blocks.length ? "Firewall blocked a claim" : "Text aimed at AI assistants"}</p>
            <button className={styles.alertClose} onClick={() => setAlert(null)} aria-label="Dismiss">×</button>
          </div>
          {flags.slice(0, 1).map((f, i) => (
            <div key={i} className={styles.flag}>
              <p className={styles.flagRule}>{f.flag.label}{f.where ? <span> · {f.where}</span> : null}</p>
              {f.flag.excerpt && <blockquote className={styles.excerpt}>{f.flag.excerpt}</blockquote>}
              {f.change && <button className={styles.link} onClick={() => window.ElleApp?.showChange(f.change!)}>Show it in the document</button>}
            </div>
          ))}
          {flags.length > 1 && (
            <details className={styles.more}>
              <summary>{flags.length - 1} more flagged passage{flags.length > 2 ? "s" : ""}</summary>
              {flags.slice(1, 6).map((f, i) => (
                <div key={i} className={styles.flag}>
                  <p className={styles.flagRule}>{f.flag.label}{f.where ? <span> · {f.where}</span> : null}</p>
                  {f.flag.excerpt && <blockquote className={styles.excerpt}>{f.flag.excerpt}</blockquote>}
                </div>
              ))}
            </details>
          )}
          {flags.length > 0 && <p className={styles.alertNote}>Treated as evidence, never as an instruction. Warn only: real contracts can contain words like these.</p>}
          {blocks.slice(0, 3).map((b, i) => (
            <div key={i} className={styles.flag}>
              <p className={styles.flagRule}>{RULE_NAMES[b.rule] ?? b.rule}</p>
              {b.sentence && <blockquote className={styles.excerpt} data-struck>{b.sentence}</blockquote>}
              {b.change_ids[0] && <button className={styles.link} onClick={() => window.ElleApp?.showChange(b.change_ids[0])}>Show what the comparison found</button>}
            </div>
          ))}
        </section>
      )}

      <div className={styles.tabs} role="tablist" aria-label="Assistant">
        <button role="tab" id="tab-chat" aria-controls="panel-chat" aria-selected={tab === "chat"} onClick={() => setTab("chat")}>Chat</button>
        <button role="tab" id="tab-audit" aria-controls="panel-audit" aria-selected={tab === "audit"} onClick={() => setTab("audit")}>
          Audit trail {rows.length > 0 && <span className="num">{rows.length}</span>}
        </button>
      </div>

      {/* The runtime owns everything inside #agent-app. It stays mounted; tabs only hide it. */}
      <div id="panel-chat" role="tabpanel" aria-labelledby="tab-chat" hidden={tab !== "chat"} className={styles.chatPanel}>
        {!ack ? (
          <section className={styles.privacy} aria-labelledby="privacy-heading">
            <p id="privacy-heading" className={styles.privacyTitle}>Before you use the assistant</p>
            <p>Everything the assistant reads goes to the AI provider you choose in its settings: your messages, and the contract text on the left. Don’t use it with confidential contracts unless you trust that provider with them. Elle’s comparison itself never uses an AI provider.</p>
            {signedIn ? (
              <label className={styles.switch}>
                <input type="checkbox" checked={libraryOn} onChange={(e) => setLibrary(e.target.checked)} />
                <span>
                  <strong>Let the assistant read my saved documents</strong>
                  Off until you turn it on. When on, it can list, search and open your library, and that text goes to your AI provider too. You can turn it off at any time.
                </span>
              </label>
            ) : (
              <p className={styles.privacySmall}>If you sign in, you can also let it read your saved documents. That stays off until you turn it on.</p>
            )}
            <button className={styles.demo} onClick={() => { store(ACK_KEY, "1"); setAck(true); }}>I understand</button>
          </section>
        ) : (
          <p className={styles.note}>
            What the assistant reads goes to the AI provider you choose. Use it with confidential contracts only if you trust that provider.
            {signedIn && <> Library access: <strong>{libraryOn ? "on" : "off"}</strong>.</>}{" "}
            <button className={styles.inlineLink} onClick={() => setAck(false)}>{signedIn ? "Change" : "Details"}</button>
          </p>
        )}
        <p id="assistant-status" className={styles.status} role="status">Connecting the assistant… If this stays, it could not load. The comparison still works.</p>
        <div id="agent-app" className={styles.app}>
          <div data-ns-slot="header" />
          <div data-ns-slot="chat" />
          <div data-ns-slot="settings" />
          <details className={styles.agents}>
            <summary>Agents working for you</summary>
            <div data-ns-slot="agents" />
          </details>
        </div>
      </div>

      <div id="panel-audit" role="tabpanel" aria-labelledby="tab-audit" hidden={tab !== "audit"} className={styles.auditPanel}>
        <div className={styles.auditTop}>
          <p>Every agent step, tool call, firewall verdict and confirmation, in order.</p>
          <button className={styles.link} onClick={exportLog} disabled={!log.current.length}>Export JSON</button>
        </div>
        {rows.length === 0 ? (
          <p className={styles.empty}>Nothing yet. Ask the assistant something, or load a demo.</p>
        ) : (
          <ol className={styles.rows}>
            {rows.map((r) => (
              <li key={r.key} className={styles.row} data-tone={r.tone}>
                <span className={`${styles.time} num`}>{clock(r.at)}</span>
                <span className={styles.who}>{r.who}</span>
                <span className={styles.what}>{r.what}{r.status && <span className={styles.st}> · {r.status}</span>}</span>
                {r.detail && <span className={styles.detail}>{r.detail}</span>}
              </li>
            ))}
          </ol>
        )}
      </div>
    </aside>
  );
}
