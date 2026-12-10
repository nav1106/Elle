"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import AppShell from "@/components/AppShell";
import { ErrorNote } from "@/components/LibraryBits";
import { ApiError, library, type SearchHit, type SearchResult } from "@/lib/api";
import { useSession } from "@/lib/supabase";
import styles from "@/components/Library.module.css";

const HOW: Record<SearchHit["match"], string> = { words: "matches your words", meaning: "similar in meaning", both: "matches words and meaning" };

function Snippet({ s }: { s: SearchHit["snippet"] }) {
  const out: React.ReactNode[] = [];
  let at = 0;
  s.marks.forEach(([a, b], i) => {
    if (a < at) return;
    out.push(s.text.slice(at, a), <mark key={i}>{s.text.slice(a, b)}</mark>);
    at = b;
  });
  out.push(s.text.slice(at));
  return <p className={styles.hitSnippet}>{out}</p>;
}

export default function SearchPage() {
  return <AppShell><SearchView /></AppShell>;
}

function SearchView() {
  const session = useSession();
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const [res, setRes] = useState<SearchResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ title?: string; detail?: string } | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    if (!session) return;
    const query = q.trim();
    if (!query) { setRes(null); setError(null); return; }
    const n = ++seq.current;
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const r = await library.search(query, all);
        if (n === seq.current) { setRes(r); setError(null); }
      } catch (e) {
        if (n === seq.current) setError(e instanceof ApiError ? { title: e.title, detail: e.detail } : { title: "Search didn’t work." });
      } finally {
        if (n === seq.current) setBusy(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [q, all, session]);

  return (
    <>
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>Search your contracts</h1>
          <p className={styles.lede}>Find a clause across every saved document, by its words or by what it’s about.</p>
        </div>
      </div>

      <form className={styles.searchBar} role="search" onSubmit={(e) => e.preventDefault()}>
        <input className={`${styles.input} ${styles.searchInput}`} type="search" value={q} autoFocus
          placeholder="cap on damages, governing law, 30 days notice…" aria-label="Search your contracts"
          onChange={(e) => setQ(e.target.value)} />
        <div className={styles.searchOpts}>
          <label className={styles.check}>
            <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
            Include older versions
          </label>
          <span className={styles.note} aria-live="polite">
            {busy ? "Searching…" : res && q.trim() ? `${res.results.length} ${res.results.length === 1 ? "clause" : "clauses"}` : ""}
          </span>
        </div>
      </form>

      <ErrorNote error={error} />

      {res?.indexing && (
        <p className={styles.note}>Some clauses are still being read for meaning. Word matches already cover everything.</p>
      )}

      {res && q.trim() && !busy && res.results.length === 0 && (
        <p className={styles.note}>
          No clause matches “{res.query}”{all ? "" : " in the latest versions"}.
          {!all && " Try including older versions, or describe the clause in other words."}
        </p>
      )}

      {res && res.results.length > 0 && (
        <ul className={styles.list} aria-label="Matching clauses">
          {res.results.map((h) => (
            <li key={`${h.version.id}:${h.clause.position}`} className={styles.hit}>
              <Link className={styles.rowLink}
                href={`/documents/${h.document.id}?tab=clauses&clause=${h.version.number}:${h.clause.position}`}
                aria-label={`${h.clause.title || "Clause"} in ${h.document.title}, version ${h.version.number}`} />
              <div className={styles.hitHead}>
                <span className={styles.hitTitle}>
                  {h.clause.key !== "preamble" && <span className={styles.clauseKey}>§{h.clause.key} </span>}
                  {h.clause.title || "Untitled clause"}
                </span>
                <span className={styles.rowMeta}>
                  <span>{h.document.title}</span>
                  <span>V{h.version.number}{h.version.latest ? "" : ", older version"}</span>
                  <span className={styles.matchTag}>{HOW[h.match]}</span>
                </span>
              </div>
              <Snippet s={h.snippet} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
