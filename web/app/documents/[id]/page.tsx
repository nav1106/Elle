"use client";

import Link from "next/link";
import { AskAgentLink } from "@/components/AssistantTerms";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import Arrow from "@/components/Arrow";
import ClauseHistory from "@/components/ClauseHistory";
import { DeleteButton, ErrorNote, FileDrop, Pair, Stats, size, when } from "@/components/LibraryBits";
import { ApiError, library, type DocumentDetail } from "@/lib/api";
import { useSession } from "@/lib/supabase";
import styles from "@/components/Library.module.css";

type Err = { title?: string; detail?: string } | null;
const asErr = (e: unknown): Err => (e instanceof ApiError ? { title: e.title, detail: e.detail } : { title: "Something went wrong." });

export default function DocumentPage() {
  return <AppShell><DocumentView /></AppShell>;
}

function DocumentView() {
  const { id } = useParams<{ id: string }>();
  const session = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const tab = params.get("tab") === "clauses" ? "clauses" : "versions";
  const showTab = (t: "versions" | "clauses") => router.replace(t === "clauses" ? "?tab=clauses" : "?", { scroll: false });
  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [error, setError] = useState<Err>(null);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [comparing, setComparing] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await library.document(id);
      setDoc(d);
      setTitle(d.title);
      const vs = d.versions;
      if (vs.length >= 2) { setFrom(vs[vs.length - 2].id); setTo(vs[vs.length - 1].id); }
    } catch (e) { setError(asErr(e)); }
  }, [id]);
  useEffect(() => { if (session) load(); }, [session, load]);

  const next = (doc?.versions.at(-1)?.number ?? 0) + 1;

  const addVersion = async (file: File) => {
    setAdding(true); setError(null);
    try {
      const r = await library.addVersion(id, file);
      if (r.comparison?.saved) router.push(`/compare?c=${r.comparison.saved.comparison_id}`);
      else { await load(); setAdding(false); }
    } catch (e) { setError(asErr(e)); setAdding(false); }
  };

  const comparePair = async () => {
    setComparing(true); setError(null);
    try {
      const r = await library.compare(id, from, to);
      router.push(`/compare?c=${r.saved!.comparison_id}`);
    } catch (e) { setError(asErr(e)); setComparing(false); }
  };

  const rename = async () => {
    const t = title.trim();
    if (!doc || !t || t === doc.title) { setTitle(doc?.title ?? ""); return; }
    try { await library.rename(id, t); setDoc({ ...doc, title: t }); } catch (e) { setError(asErr(e)); setTitle(doc.title); }
  };

  if (!doc) return error ? <ErrorNote error={error} /> : <p className={styles.quiet} aria-live="polite">Loading the document…</p>;

  const label = (vid: string) => {
    const v = doc.versions.find((x) => x.id === vid);
    return v ? `V${v.number} · ${v.filename}` : "";
  };

  return (
    <>
      <div className={styles.head}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <p className={styles.rowMeta} style={{ marginBottom: 10 }}><Link href="/documents" className={styles.link}>All documents</Link></p>
          <input className={styles.titleInput} value={title} aria-label="Document name" maxLength={200}
            onChange={(e) => setTitle(e.target.value)} onBlur={rename}
            onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") { setTitle(doc.title); (e.target as HTMLInputElement).blur(); } }} />
          <p className={styles.rowMeta} style={{ marginTop: 10 }}>
            <span><span className="num">{doc.versions.length}</span> {doc.versions.length === 1 ? "version" : "versions"}</span>
            <span>started {when(doc.created_at)}</span>
          </p>
        </div>
        <DeleteButton label="Delete document" confirm="Delete this document, its versions and comparisons?"
          onConfirm={async () => { await library.deleteDocument(id); router.replace("/documents"); }} />
      </div>

      <ErrorNote error={error} />

      {doc.versions.length > 0 && (
        <div className={styles.tabs} role="tablist" aria-label="Document views">
          <button type="button" role="tab" className={styles.tab} aria-selected={tab === "versions"}
            onClick={() => showTab("versions")}>Versions</button>
          <button type="button" role="tab" className={styles.tab} aria-selected={tab === "clauses"}
            onClick={() => showTab("clauses")}>Clauses</button>
        </div>
      )}

      {tab === "clauses" && doc.versions.length > 0 ? <ClauseHistory docId={id} focus={params.get("clause")} /> : <>
      <section className={styles.section} aria-labelledby="versions">
        <h2 id="versions" className={styles.sectionTitle}>Versions</h2>
        {doc.versions.length > 0 ? (
          <ol className={`${styles.list} ${styles.timeline}`}>
            {doc.versions.map((v) => (
              <li key={v.id} className={styles.row}>
                <span className={styles.vtag}>V{v.number}</span>
                <div className={styles.rowMain}>
                  <span className={styles.rowTitle} style={{ fontSize: 15 }}>{v.filename}</span>
                  <span className={styles.rowMeta}>
                    <span>added {when(v.created_at)}</span>
                    <span>{size(v.size)}</span>
                    {v.pdf && <span>PDF, page view kept</span>}
                  </span>
                </div>
                <div className={styles.rowActions}>
                  <DeleteButton confirm={`Delete V${v.number} and its comparisons?`}
                    onConfirm={async () => { await library.deleteVersion(v.id); await load(); }} />
                </div>
              </li>
            ))}
          </ol>
        ) : <p className={styles.note}>No versions yet. Add the first one below.</p>}
        <FileDrop tag={`V${next}`} label={next === 1 ? "Add the first version" : `Add V${next}`} busy={adding}
          busyLabel={next === 1 ? "Saving" : `Comparing V${next - 1} with V${next}`} onFile={addVersion} />
        {next > 1 && <p className={styles.note}>A new version is compared with V{next - 1} straight away.</p>}
      </section>

      {doc.versions.length >= 2 && (
        <section className={styles.section} aria-labelledby="pick">
          <h2 id="pick" className={styles.sectionTitle}>Compare any two versions</h2>
          <div className={styles.pickRow}>
            <select className={styles.select} value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Older version">
              {doc.versions.map((v) => <option key={v.id} value={v.id}>{label(v.id)}</option>)}
            </select>
            <Arrow />
            <select className={styles.select} value={to} onChange={(e) => setTo(e.target.value)} aria-label="Newer version">
              {doc.versions.map((v) => <option key={v.id} value={v.id}>{label(v.id)}</option>)}
            </select>
            <button type="button" className={styles.outline} onClick={comparePair} disabled={comparing || !from || !to || from === to}>
              {comparing ? "Comparing…" : "Compare"}
            </button>
          </div>
          {from === to && <p className={styles.note}>Pick two different versions.</p>}
        </section>
      )}

      {doc.comparisons.length > 0 && (
        <section className={styles.section} aria-labelledby="comps">
          <h2 id="comps" className={styles.sectionTitle}>Comparisons</h2>
          <ul className={styles.list}>
            {doc.comparisons.map((c) => (
              <li key={c.id} className={styles.row}>
                <div className={styles.rowMain}>
                  <Link href={`/compare?c=${c.id}`} className={styles.rowLink} aria-label={`Open V${c.v1?.number} to V${c.v2?.number}`} />
                  <span className={styles.rowTitle} style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
                    <Pair a={c.v1?.number} b={c.v2?.number} /> <Stats stats={c.stats} />
                  </span>
                  <span className={styles.rowMeta}><span>{when(c.created_at)}</span></span>
                </div>
                <div className={styles.rowActions}>
                  <AskAgentLink href={`/assistant?c=${c.id}`} className={styles.link} title={`Ask the agent about V${c.v1?.number} to V${c.v2?.number}`} />
                  <DeleteButton confirm="Delete this comparison?" onConfirm={async () => { await library.deleteComparison(c.id); await load(); }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      </>}
    </>
  );
}
