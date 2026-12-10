"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { DeleteButton, ErrorNote, Pair, Stats, when } from "@/components/LibraryBits";
import { ApiError, library, type ComparisonInfo } from "@/lib/api";
import { useSession } from "@/lib/supabase";
import styles from "@/components/Library.module.css";

export default function HistoryPage() {
  return <AppShell><History /></AppShell>;
}

function History() {
  const session = useSession();
  const [items, setItems] = useState<ComparisonInfo[] | null>(null);
  const [error, setError] = useState<{ title?: string; detail?: string } | null>(null);
  const load = useCallback(() => library.comparisons().then(setItems,
    (e) => setError(e instanceof ApiError ? { title: e.title, detail: e.detail } : { title: "Something went wrong." })), []);
  useEffect(() => { if (session) load(); }, [session, load]);

  return (
    <>
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>History</h1>
          <p className={styles.lede}>Every comparison you’ve run while signed in, newest first.</p>
        </div>
      </div>
      <ErrorNote error={error} />
      {items === null && !error && <p className={styles.quiet} aria-live="polite">Loading your history…</p>}
      {items?.length === 0 && (
        <div className={styles.section}>
          <p className={styles.note}>Nothing yet. Compare two versions, or add a version to a document, and it will be listed here.</p>
          <Link href="/compare" className="btn" style={{ justifySelf: "start" }}>Compare two versions</Link>
        </div>
      )}
      {items && items.length > 0 && (
        <ul className={styles.list}>
          {items.map((c) => (
            <li key={c.id} className={styles.row}>
              <div className={styles.rowMain}>
                <Link href={`/compare?c=${c.id}`} className={styles.rowLink} aria-label={`Open ${c.document.title}, V${c.v1?.number} to V${c.v2?.number}`} />
                <span className={styles.rowTitle}>{c.document.title}</span>
                <span className={styles.rowMeta} style={{ alignItems: "center" }}>
                  <Pair a={c.v1?.number} b={c.v2?.number} />
                  <Stats stats={c.stats} />
                  <span>{when(c.created_at)}</span>
                </span>
              </div>
              <div className={styles.rowActions}>
                <Link href={`/documents/${c.document.id}`} className={styles.link}>Document</Link>
                <DeleteButton confirm="Delete this comparison?" onConfirm={async () => { await library.deleteComparison(c.id); await load(); }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
