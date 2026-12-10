"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ApiError, library, type ClauseChain, type ClauseHistory as History, type ClauseStatus, type HistoryChange } from "@/lib/api";
import { ErrorNote } from "./LibraryBits";
import styles from "./Library.module.css";

const WORD: Record<ClauseStatus, string> = {
  same: "unchanged", minor: "numbering or layout only", moved: "moved", modified: "changed",
  unclear: "changed, unclear how", added: "added", removed: "removed",
};

/** What happened to a clause, in one line. */
function summary(c: ClauseChain, first: number, last: number) {
  const real = c.steps.filter((s) => !["same", "minor"].includes(s.status));
  const parts: string[] = [];
  if (c.first > first) parts.push(c.origin ? `split off §${c.origin.from} in V${c.first}` : `added in V${c.first}`);
  const changed = real.filter((s) => !["added", "removed"].includes(s.status)).map((s) => `V${s.to}`);
  if (changed.length) parts.push(`changed in ${changed.join(", ")}`);
  if (c.last < last) parts.push(c.end ? `merged into §${c.end.into} in V${c.last + 1}` : `removed in V${c.last + 1}`);
  return parts.length ? parts.join(" · ") : first === last ? `in V${first}` : "no changes";
}

/** The cited sentence with the changed words marked. */
function Cited({ side, cls }: { side: { text: string; sentence: string }; cls: string }) {
  const i = side.text ? side.sentence.indexOf(side.text) : -1;
  if (i < 0) return <q className={styles.cite}>{side.sentence || side.text}</q>;
  return (
    <q className={styles.cite}>
      {side.sentence.slice(0, i)}<mark className={cls}>{side.text}</mark>{side.sentence.slice(i + side.text.length)}
    </q>
  );
}

function ChangeLine({ ch }: { ch: HistoryChange }) {
  return (
    <li className={styles.hChange}>
      <p className={styles.hExplain}><i className={styles.dot} data-type={ch.type} aria-hidden="true" />{ch.explanation}</p>
      {(ch.v1 || ch.v2) && (
        <div className={styles.hCites}>
          {ch.v1 && <p><span className={styles.hSide}>before</span><Cited side={ch.v1} cls={styles.del} /></p>}
          {ch.v2 && <p><span className={styles.hSide}>after</span><Cited side={ch.v2} cls={styles.ins} /></p>}
        </div>
      )}
    </li>
  );
}

function Strip({ c, versions }: { c: ClauseChain; versions: number[] }) {
  return (
    <span className={styles.strip} aria-hidden="true">
      {versions.map((n) => {
        const here = String(n) in c.at;
        const step = c.steps.find((s) => s.to === n);
        const state = !here ? (step?.status === "removed" ? "removed" : "absent")
          : step && !["same", "minor"].includes(step.status) ? step.status : "same";
        return <i key={n} className={styles.cell} data-state={state} title={`V${n}`} />;
      })}
    </span>
  );
}

export default function ClauseHistory({ docId, focus }: { docId: string; focus?: string | null }) {
  const [data, setData] = useState<History | null>(null);
  const [error, setError] = useState<{ title?: string; detail?: string } | null>(null);
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const focused = useRef<HTMLLIElement | null>(null);

  useEffect(() => {
    library.clauses(docId).then(setData).catch((e) => setError(e instanceof ApiError ? { title: e.title, detail: e.detail } : { title: "Couldn’t load the clauses." }));
  }, [docId]);

  // ?clause=<version>:<position> from a search result: open that clause and bring it into view
  const target = useMemo(() => {
    if (!data || !focus) return null;
    const [vn, pos] = focus.split(":");
    return data.clauses.find((c) => c.at[vn] === Number(pos))?.id ?? null;
  }, [data, focus]);
  useEffect(() => {
    if (!target) return;
    setOpen((o) => new Set(o).add(target));
    // after the page has settled (route scroll restoration would otherwise cancel a smooth scroll)
    const t = setTimeout(() => {
      const r = focused.current?.getBoundingClientRect();
      if (r) window.scrollTo({ top: window.scrollY + r.top - window.innerHeight / 3, behavior: "smooth" });
    }, 150);
    return () => clearTimeout(t);
  }, [target]);

  if (error) return <ErrorNote error={error} />;
  if (!data) return <p className={styles.quiet} aria-live="polite">Following each clause through the versions…</p>;

  const versions = data.versions.map((v) => v.number);
  const first = versions[0], last = versions[versions.length - 1];
  const changed = (c: ClauseChain) => c.steps.some((s) => !["same", "minor"].includes(s.status));
  const shown = onlyChanged ? data.clauses.filter((c) => changed(c) || c.id === target) : data.clauses;
  const nChanged = data.clauses.filter(changed).length;
  const toggle = (id: string) => setOpen((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <section className={styles.section} aria-labelledby="clauses-title">
      <div className={styles.sectionHead}>
        <h2 id="clauses-title" className={styles.sectionTitle}>Clauses across versions</h2>
        {versions.length > 1 && (
          <label className={styles.check}>
            <input type="checkbox" checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} />
            Only the <span className="num">{nChanged}</span> that changed
          </label>
        )}
      </div>
      {versions.length < 2 && <p className={styles.note}>Add a second version to see how each clause changes over time.</p>}
      {versions.length > 1 && <div className={styles.legend} aria-hidden="true">
        <span><i className={styles.cell} data-state="same" /> in this version</span>
        <span><i className={styles.cell} data-state="modified" /> changed here</span>
        <span><i className={styles.cell} data-state="added" /> added</span>
        <span><i className={styles.cell} data-state="removed" /> removed</span>
        <span className={styles.legendRange}>V{first} → V{last}</span>
      </div>}
      <ul className={styles.list}>
        {shown.map((c) => {
          const isOpen = open.has(c.id);
          const steps = c.steps.filter((s) => s.status !== "same");
          const gone = c.last < last;
          return (
            <li key={c.id} className={styles.clauseRow} data-gone={gone} data-focus={c.id === target}
              ref={c.id === target ? focused : undefined}>
              <button type="button" className={styles.clauseHead} aria-expanded={isOpen} onClick={() => toggle(c.id)}
                disabled={!steps.length}>
                <span className={styles.clauseKey}>{c.key === "preamble" ? "—" : `§${c.key}`}</span>
                <span className={styles.rowMain}>
                  <span className={styles.clauseTitle}>{c.title || "Untitled clause"}</span>
                  <span className={styles.rowMeta}>{summary(c, first, last)}</span>
                </span>
                {versions.length > 1 && <Strip c={c} versions={versions} />}
              </button>
              {isOpen && steps.length > 0 && (
                <ol className={styles.steps}>
                  {steps.map((s) => (
                    <li key={s.to}>
                      <p className={styles.stepHead}>
                        <span className={styles.vtag} data-role="from">V{s.from}</span>
                        <span aria-hidden="true">→</span>
                        <span className={styles.vtag} data-role="to">V{s.to}</span>
                        <span className={styles.stepWord}>{WORD[s.status]}</span>
                        {c.keys[String(s.from)] && c.keys[String(s.to)] && c.keys[String(s.from)] !== c.keys[String(s.to)] &&
                          <span className={styles.note}>§{c.keys[String(s.from)]} → §{c.keys[String(s.to)]}</span>}
                        <Link href={`/compare?c=${s.comparison_id}`} className={styles.link}>Open comparison</Link>
                      </p>
                      {s.changes.length > 0 && (
                        <ul className={styles.hChanges}>
                          {s.changes.filter((ch) => !ch.minor).map((ch) => <ChangeLine key={ch.id} ch={ch} />)}
                          {s.changes.some((ch) => ch.minor) && (
                            <li className={styles.note}>{s.changes.filter((ch) => ch.minor).length} numbering or layout change(s), not contract text.</li>
                          )}
                        </ul>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
