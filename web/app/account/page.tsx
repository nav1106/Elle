"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import AppShell, { signOut } from "@/components/AppShell";
import { ErrorNote, size } from "@/components/LibraryBits";
import { ApiError, library, type Me } from "@/lib/api";
import { signOutEverywhere, useSession } from "@/lib/supabase";
import styles from "@/components/Library.module.css";

export default function AccountPage() {
  return <AppShell><Account /></AppShell>;
}

function Account() {
  const session = useSession();
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<{ title?: string; detail?: string } | null>(null);
  const [confirm, setConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);
  useEffect(() => { if (session) library.me().then(setMe, () => setMe(null)); }, [session]);

  const email = session?.user.email ?? "";
  const remove = async () => {
    setDeleting(true); setError(null);
    try {
      await library.deleteMe();
      await signOutEverywhere();
      router.replace("/?account=deleted");
    } catch (e) {
      setError(e instanceof ApiError ? { title: e.title, detail: e.detail } : { title: "Couldn’t delete your account." });
      setDeleting(false);
    }
  };

  return (
    <>
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>Account</h1>
          <p className={styles.lede}>Signed in as <span style={{ color: "var(--heather)" }}>{email}</span>.</p>
        </div>
        <button type="button" className={styles.outline} onClick={() => signOut(router)}>Sign out</button>
      </div>

      <section className={styles.section} aria-labelledby="storage">
        <h2 id="storage" className={styles.sectionTitle}>Storage</h2>
        <p className={styles.note} style={{ fontFamily: "var(--f-mono)" }}>
          {me ? <><span className="num">{size(me.used_bytes)}</span> of <span className="num">{size(me.quota_bytes)}</span> used</> : "…"}
        </p>
        <p className={styles.note}>Contract text and original PDFs count toward this. Deleting a document, version or comparison frees its space.</p>
      </section>

      <section className={styles.section} aria-labelledby="danger">
        <h2 id="danger" className={styles.sectionTitle}>Delete your account</h2>
        <p className={styles.note}>
          Removes every document, version and comparison, then your sign-in. This can’t be undone.
          Type your email to confirm.
        </p>
        <div className={styles.form}>
          <input className={styles.input} value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={email} aria-label="Your email, to confirm" autoComplete="off" />
          <button type="button" className="btn" onClick={remove} disabled={deleting || confirm.trim().toLowerCase() !== email.toLowerCase()} style={{ justifySelf: "start" }}>
            {deleting ? "Deleting…" : "Delete my account and data"}
          </button>
        </div>
        <ErrorNote error={error} />
      </section>
    </>
  );
}
