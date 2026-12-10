"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import ScanElephant from "@/components/ScanElephant";
import { ErrorNote, FileDrop, when } from "@/components/LibraryBits";
import { ApiError, library, type DocumentSummary } from "@/lib/api";
import { useSession } from "@/lib/supabase";
import styles from "@/components/Library.module.css";

type Err = { title?: string; detail?: string } | null;
const asErr = (e: unknown): Err => (e instanceof ApiError ? { title: e.title, detail: e.detail } : { title: "Something went wrong." });

export default function DocumentsPage() {
  return <AppShell><Documents /></AppShell>;
}

function Documents() {
  const session = useSession();
  const router = useRouter();
  const [docs, setDocs] = useState<DocumentSummary[] | null>(null);
  const [error, setError] = useState<Err>(null);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => library.documents().then(setDocs, (e) => setError(asErr(e))), []);
  useEffect(() => { if (session) load(); }, [session, load]);

  const create = async (file: File) => {
    setBusy(true); setError(null);
    try {
      const d = await library.createDocument(title, file);
      router.push(`/documents/${d.id}`);
    } catch (e) { setError(asErr(e)); setBusy(false); }
  };

  return (
    <>
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>Documents</h1>
          <p className={styles.lede}>Each document keeps its versions in order. Add the next version when it arrives and Elle compares it with the one before.</p>
        </div>
      </div>

      <ErrorNote error={error} />

      {docs && docs.length > 0 && (
        <section className={styles.section} aria-label="Your documents">
          <ul className={styles.list}>
            {docs.map((d) => (
              <li key={d.id} className={styles.row}>
                <div className={styles.rowMain}>
                  <Link href={`/documents/${d.id}`} className={styles.rowLink} aria-label={d.title} />
                  <span className={styles.rowTitle}>{d.title}</span>
                  <span className={styles.rowMeta}>
                    <span><span className="num">{d.versions}</span> {d.versions === 1 ? "version" : "versions"}</span>
                    <span>updated {when(d.updated_at)}</span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={docs?.length === 0 ? styles.empty : styles.section} aria-labelledby="new-doc">
        <div className={styles.form}>
          <h2 id="new-doc" className={styles.sectionTitle}>{docs?.length === 0 ? "Start your first document" : "New document"}</h2>
          {docs?.length === 0 && <p className={styles.note}>Name it after the agreement (for example “Acme master services agreement”), then add the first version. Comparisons you run from the Compare page are saved here too.</p>}
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Name <span className={styles.quiet}>(optional, defaults to the file name)</span></span>
            <input className={styles.input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Acme master services agreement" maxLength={200} />
          </label>
          <FileDrop tag="V1" label="Add the first version" busy={busy} busyLabel="Saving the first version" onFile={create} />
        </div>
        {docs?.length === 0 && <ScanElephant className={styles.emptyEle} mode="still" />}
      </section>
      {docs === null && !error && <p className={styles.quiet} aria-live="polite">Loading your documents…</p>}
    </>
  );
}
