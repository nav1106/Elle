"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Logo from "./Logo";
import Arrow from "./Arrow";
import DropSlots from "./DropSlots";
import DocPane from "./DocPane";
import PdfPane from "./PdfPane";
import ErrorScene from "./ErrorScene";
import ScanElephant from "./ScanElephant";
import Link from "next/link";
import AccountLink from "./AccountLink";
import { AskAgentLink } from "./AssistantTerms";
import { ApiError, compareDemo, compareFiles, handoff, library, MAX_MB, type Change, type ChangeType, type CompareResult } from "@/lib/api";
import { createAgentPage, type RunOutcome } from "@/lib/agentPage";
import { AUTH_ON, useSession } from "@/lib/supabase";
import styles from "./Workspace.module.css";

type State =
  | { s: "idle" }
  | { s: "loading"; label: string }
  | { s: "done"; r: CompareResult }
  | { s: "error"; code: number; title?: string; detail?: string };

const TYPES: { k: ChangeType; label: string }[] = [
  { k: "modified", label: "Modified" },
  { k: "added", label: "Added" },
  { k: "removed", label: "Removed" },
  { k: "moved", label: "Moved" },
  { k: "unclear", label: "Unclear how" },
];
const BADGE: Record<ChangeType, string> = { modified: "MODIFIED", added: "ADDED", removed: "NOT IN V2", moved: "MOVED", unclear: "UNCLEAR HOW" };
const OK_EXT = /\.(pdf|docx|txt|md)$/i;

function where(c: Change) {
  const a = c.clause.v1, b = c.clause.v2;
  if (c.type === "moved" && a && b) return `§${a.key} → §${b.key}`;
  const k = (b ?? a)!;
  return k.key === "preamble" ? "Preamble" : `§${k.key}`;
}

/** agent: register the page object the in-browser assistant drives (window.ElleApp). */
export default function Workspace({ agent = false }: { agent?: boolean } = {}) {
  const params = useSearchParams();
  const router = useRouter();
  const home = agent ? "/assistant" : "/compare";
  const [state, setState] = useState<State>({ s: "idle" });
  const [active, setActive] = useState<string | null>(null);
  const [hide, setHide] = useState<Set<ChangeType>>(new Set());
  const [showMinor, setShowMinor] = useState(false);
  const [mobilePane, setMobilePane] = useState<"v1" | "v2">("v2");
  const [view, setView] = useState<"pdf" | "text">("pdf");
  const files = useRef<{ v1: File | null; v2: File | null }>({ v1: null, v2: null });
  const last = useRef<() => Promise<CompareResult>>(null);
  const p1 = useRef<HTMLDivElement>(null);
  const p2 = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const started = useRef(false);
  const picked = useRef(false); // true when the user chose a change (vs. the initial selection)

  const run = useCallback(async (job: () => Promise<CompareResult>, label: string): Promise<RunOutcome> => {
    last.current = job;
    setState({ s: "loading", label });
    setActive(null);
    const t = performance.now();
    try {
      const r = await job();
      const wait = 700 - (performance.now() - t); // let the reading scan finish one pass
      if (wait > 0) await new Promise((res) => setTimeout(res, wait));
      setState({ s: "done", r });
      // deep link: /compare?demo=1&change=c10 opens on that change
      const wanted = new URLSearchParams(window.location.search).get("change");
      const first = r.changes.find((c) => c.id === wanted) ?? r.changes.find((c) => !c.minor);
      setActive(first?.id ?? null);
      return { ok: true, r };
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError(500);
      setState({ s: "error", code: err.code, title: err.title, detail: err.detail });
      return { ok: false, err };
    }
  }, []);

  const runFiles = useCallback((chosen: { v1: File | null; v2: File | null }) => {
    files.current = chosen;
    return run(async () => {
      for (const [k, f] of [["Version 1", chosen.v1], ["Version 2", chosen.v2]] as const) {
        if (!f) throw new ApiError(422, "One version is missing", `Add ${k}.`);
        if (!OK_EXT.test(f.name)) throw new ApiError(415, undefined, `${k} is “${f.name}”. Use PDF, DOCX, TXT or MD.`);
        if (f.size > MAX_MB * 1024 * 1024) throw new ApiError(413, undefined, `${k} is ${(f.size / 1048576).toFixed(1)} MB. Files must be under ${MAX_MB} MB.`);
      }
      return compareFiles(chosen);
    }, `${chosen.v1?.name} → ${chosen.v2?.name}`);
  }, [run]);

  // a saved comparison: the stored result, plus the original PDFs for the page view
  const runSaved = useCallback((id: string) => run(async () => {
    const r = await library.comparison(id);
    const s = r.saved!;
    const [f1, f2] = await Promise.all([
      s.v1.pdf ? library.file(s.v1.id, r.docs.v1.name).catch(() => null) : null,
      s.v2.pdf ? library.file(s.v2.id, r.docs.v2.name).catch(() => null) : null,
    ]);
    files.current = { v1: f1, v2: f2 };
    return r;
  }, "Opening a saved comparison"), [run]);

  const runDemo = useCallback(() => { files.current = { v1: null, v2: null }; return run(compareDemo, "Synthetic services agreement, v1 → v2"); }, [run]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (params.get("c")) runSaved(params.get("c")!);
    else if (params.get("demo")) runDemo();
    else if (params.get("from") === "hero") {
      const f = handoff.take();
      if (f) runFiles(f);
      else router.replace(home);
    }
  }, [params, runDemo, runFiles, runSaved, router, home]);

  const result = state.s === "done" ? state.r : null;
  const visible = useMemo(
    () => (result ? result.changes.filter((c) => !hide.has(c.type) && (showMinor || !c.minor)) : []),
    [result, hide, showMinor],
  );

  // a side shows its original PDF when the upload was a PDF the API could map
  const hasPdf = (side: "v1" | "v2") =>
    !!(result?.docs[side].pages?.length && files.current[side] && /\.pdf$/i.test(files.current[side]!.name));
  const anyPdf = !!result && (hasPdf("v1") || hasPdf("v2"));
  const showPdf = (side: "v1" | "v2") => view === "pdf" && hasPdf(side);

  // scroll both documents to the active change
  useEffect(() => {
    if (!active) return;
    for (const pane of [p1.current, p2.current]) {
      const el = pane?.querySelector<HTMLElement>(`[data-c~="${active}"]`);
      if (el && pane) {
        const top = pane.scrollTop + el.getBoundingClientRect().top - pane.getBoundingClientRect().top - pane.clientHeight * 0.32;
        pane.scrollTo({ top: Math.max(0, top), behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      }
    }
    list.current?.querySelector<HTMLElement>(`[data-id="${active}"]`)?.scrollIntoView({ block: "nearest" });
    // on a phone the panes sit below the list: bring the cited span on screen after a tap
    if (picked.current && window.matchMedia("(max-width: 900px)").matches) {
      const pane = (mobilePane === "v1" ? p1 : p2).current?.parentElement;
      pane?.scrollIntoView({ block: "start", behavior: "smooth" });
    }
    picked.current = false;
  }, [active, mobilePane, view]);
  const pick = useCallback((id: string) => { picked.current = true; setActive(id); }, []);

  // j / k and arrows step through changes
  useEffect(() => {
    if (!result) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea")) return;
      const step = e.key === "j" || e.key === "ArrowDown" ? 1 : e.key === "k" || e.key === "ArrowUp" ? -1 : 0;
      if (!step || !visible.length) return;
      e.preventDefault();
      const i = visible.findIndex((c) => c.id === active);
      const n = visible[Math.min(visible.length - 1, Math.max(0, i + step))];
      setActive(n.id);
      list.current?.querySelector<HTMLElement>(`[data-id="${n.id}"]`)?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [result, visible, active]);

  const reset = () => { setState({ s: "idle" }); router.replace(home); };
  const session = useSession();

  // the assistant's page object: same state, same setters as the buttons below
  const live = useRef({ state, active, hide, showMinor, session });
  live.current = { state, active, hide, showMinor, session };
  useEffect(() => {
    if (!agent) return;
    const page = createAgentPage({
      read: () => {
        const { state: st, active: a, hide: h, showMinor: m, session: ses } = live.current;
        return {
          status: st.s,
          label: st.s === "loading" ? st.label : undefined,
          error: st.s === "error" ? { code: st.code, title: st.title, detail: st.detail } : undefined,
          result: st.s === "done" ? st.r : null,
          active: a, hidden: [...h], showMinor: m, signedIn: AUTH_ON && !!ses, userId: ses?.user.id ?? null,
        };
      },
      run: (job, label) => { files.current = { v1: null, v2: null }; return run(job, label); },
      setActive: (id) => { picked.current = true; setActive(id); live.current.active = id; },
      setHidden: (types) => { const n = new Set(types); setHide(n); live.current.hide = n; },
      setShowMinor: (on) => { setShowMinor(on); live.current.showMinor = on; },
      show: (r) => { setState({ s: "done", r }); live.current.state = { s: "done", r }; },
      openSaved: (id) => runSaved(id),
    });
    window.ElleApp = page;
    window.dispatchEvent(new CustomEvent("elle:page-ready"));
    return () => { if (window.ElleApp === page) delete window.ElleApp; };
  }, [agent, run, runSaved]);
  // tell the assistant panel when the comparison on the page changes
  useEffect(() => {
    if (agent) window.dispatchEvent(new CustomEvent("elle:comparison", { detail: { status: state.s } }));
  }, [agent, state]);
  // after a signed-in comparison, put its id in the address so a reload or a shared tab reopens it
  useEffect(() => {
    const id = result?.saved?.comparison_id;
    if (id && params.get("c") !== id) router.replace(`${home}?c=${id}`, { scroll: false });
  }, [result, params, router, home]);

  return (
    <div className={styles.shell}>
      <header className={styles.bar}>
        <Logo />
        {result ? (
          <p className={styles.pair}>
            <span title={result.docs.v1.name}>{result.docs.v1.name}</span>
            <Arrow /><span className="sr-only">compared with</span>
            <span title={result.docs.v2.name}>{result.docs.v2.name}</span>
          </p>
        ) : <span />}
        <div className={styles.barRight}>
          {result?.saved ? (
            <Link href={`/documents/${result.saved.document_id}`} className={styles.saved} title="Open the document">
              Saved to <span>{result.saved.document_title}</span> · V{result.saved.v1.number} → V{result.saved.v2.number}
            </Link>
          ) : result && AUTH_ON && session === null && !params.get("demo") ? (
            <Link href="/signin?next=/documents" className={styles.saved}>Not saved · sign in to keep comparisons</Link>
          ) : null}
          <AccountLink className={styles.account} />
          {result && <span className={styles.engine}>Explanations: {result.engine.explainer === "rules" ? "rules (no model set)" : result.engine.explainer}</span>}
          {!agent && result?.saved && (
            <AskAgentLink href={`/assistant?c=${result.saved.comparison_id}`} className={styles.newBtn} title="Open this comparison with the assistant" />
          )}
          {state.s !== "idle" && <button className={styles.newBtn} onClick={reset}>New comparison</button>}
        </div>
      </header>

      {state.s === "idle" && (
        <main className={styles.empty}>
          <div className={styles.emptyCopy}>
            <h1 className={styles.emptyTitle}>Compare two versions</h1>
            <p className={styles.emptyLede}>Add the original and the revised contract. Elle aligns the clauses, finds each change and cites the exact sentence in both.</p>
            <DropSlots compact onCompare={runFiles} onDemo={runDemo} />
          </div>
          <ScanElephant className={styles.emptyEle} mode="still" ghost={false} />
        </main>
      )}

      {state.s === "loading" && (
        <main className={styles.loading} aria-live="polite" aria-busy="true">
          <ScanElephant className={styles.loadEle} mode="reading" ghost={false} label="Elle is reading" />
          <p className={styles.loadTitle}>Reading both versions</p>
          <p className={styles.loadSub}>{state.label}</p>
          <ol className={styles.loadSteps}>
            <li>Aligning clauses</li><li>Diffing matched pairs</li><li>Writing cited explanations</li>
          </ol>
        </main>
      )}

      {state.s === "error" && (
        <main className={styles.errorWrap}>
          <ErrorScene inline code={state.code} title={state.title} detail={state.detail}
            onRetry={state.code >= 500 || state.code === 429 ? () => last.current && run(last.current, "Trying again") : undefined} />
        </main>
      )}

      {result && (
        <>
          <div className={styles.filters} role="toolbar" aria-label="Filter changes">
            <p className={styles.total}><span className="num">{visible.length}</span> of <span className="num">{result.changes.length}</span> changes</p>
            {TYPES.map(({ k, label }) => (
              <button key={k} className={styles.chip} data-type={k} aria-pressed={!hide.has(k)} disabled={!result.stats[k]}
                onClick={() => setHide((h) => { const n = new Set(h); if (n.has(k)) n.delete(k); else n.add(k); return n; })}>
                <span className={styles.dot} data-type={k} aria-hidden="true" />{label} <span className="num">{result.stats[k]}</span>
              </button>
            ))}
            {anyPdf && (
              <div className={styles.view} role="group" aria-label="Document view">
                <button aria-pressed={view === "pdf"} onClick={() => setView("pdf")}>Original PDF</button>
                <button aria-pressed={view === "text"} onClick={() => setView("text")}>Text</button>
              </div>
            )}
            {result.stats.minor > 0 && (
              <label className={styles.minor}>
                <input type="checkbox" checked={showMinor} onChange={(e) => setShowMinor(e.target.checked)} />
                Show renumbering <span className="num">({result.stats.minor})</span>
              </label>
            )}
          </div>

          <main className={styles.grid} data-agent={agent || undefined} data-pane={mobilePane}>
            <aside className={styles.listWrap} aria-label="Changes">
              {visible.length === 0 ? (
                <div className={styles.none}>
                  <p className={styles.noneTitle}>{result.changes.length ? "Nothing matches these filters" : "No changes found"}</p>
                  <p>{result.changes.length ? "Turn a filter back on to see its changes." : "Both versions say the same thing, clause for clause."}</p>
                </div>
              ) : (
                <ol ref={list} className={styles.list}>
                  {visible.map((c, i) => (
                    <li key={c.id} style={{ "--i": Math.min(i, 14) } as React.CSSProperties}>
                      <button data-id={c.id} className={styles.item} data-type={c.type} data-minor={!!c.minor} aria-current={active === c.id} onClick={() => pick(c.id)}>
                        <span className={styles.itemTop}>
                          <span className={styles.badge} data-type={c.type}>{BADGE[c.type]}</span>
                          <span className={`${styles.where} num`}>{where(c)}</span>
                          {where(c) !== "Preamble" && <span className={styles.title}>{String(c.meta.title ?? "")}</span>}
                        </span>
                        <span className={styles.expl}>{c.explanation.text}</span>
                        <span className={styles.cites}>
                          <span data-has={!!c.v1}>{c.v1 ? `v1 ${c.clause.v1?.key === "preamble" ? "preamble" : "§" + c.clause.v1?.key}` : "v1: not found"}</span>
                          <span data-has={!!c.v2}>{c.v2 ? `v2 ${c.clause.v2?.key === "preamble" ? "preamble" : "§" + c.clause.v2?.key}` : "v2: not found"}</span>
                          {c.confidence < 1 && <span title="Alignment confidence">align {Math.round(c.confidence * 100)}%</span>}
                          <span className={styles.src}>{c.explanation.source === "llm" ? "model, checked" : "rule"}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
              )}
              <p className={styles.keys}><kbd>J</kbd> <kbd>K</kbd> to step through</p>
            </aside>

            <div className={styles.paneTabs} role="tablist" aria-label="Version">
              {(["v1", "v2"] as const).map((v) => (
                <button key={v} role="tab" aria-selected={mobilePane === v} onClick={() => setMobilePane(v)}>{v.toUpperCase()}</button>
              ))}
            </div>
            {(["v1", "v2"] as const).map((side) => showPdf(side)
              ? <PdfPane key={`${side}-pdf`} ref={side === "v1" ? p1 : p2} side={side} doc={result.docs[side]} file={files.current[side]!}
                  changes={visible} active={active} onPick={setActive} />
              : <DocPane key={`${side}-text`} ref={side === "v1" ? p1 : p2} side={side} doc={result.docs[side]} changes={visible}
                  active={active} onPick={setActive} hidden={false} />)}
            <style>{`@media (max-width: 900px){ [data-side="${mobilePane === "v1" ? "v2" : "v1"}"]{ display:none !important; } }`}</style>
          </main>
        </>
      )}
    </div>
  );
}
