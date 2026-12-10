"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Logo from "@/components/Logo";
import { supabase } from "@/lib/supabase";
import styles from "@/components/Library.module.css";

/** Where the email link and Google send people back: the Supabase client reads the
 * tokens from the address, then we continue to where they were going. */
export default function AuthCallback() {
  const router = useRouter();
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    const sb = supabase();
    if (!sb) { router.replace("/"); return; }
    const url = new URL(window.location.href);
    const hash = new URLSearchParams(url.hash.slice(1));
    const problem = url.searchParams.get("error_description") || hash.get("error_description");
    if (problem) { setFailed(problem); return; }
    const raw = url.searchParams.get("next") || "/documents";
    const next = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/documents"; // only our own pages
    let done = false;
    const go = () => { if (!done) { done = true; router.replace(next); } };
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => { if (s) go(); });
    sb.auth.getSession().then(({ data }) => { if (data.session) go(); });
    const t = setTimeout(() => { if (!done) setFailed("The sign-in link didn’t carry a session. It may have expired or been used already."); }, 8000);
    return () => { sub.subscription.unsubscribe(); clearTimeout(t); };
  }, [router]);

  return (
    <div className={styles.page}>
      <header className={styles.bar}><Logo /></header>
      <main className={styles.main}>
        {failed ? (
          <div className={styles.section}>
            <h1 className={styles.title}>That link didn’t work</h1>
            <p className={styles.lede}>{failed}</p>
            <a className="btn" href="/signin" style={{ justifySelf: "start" }}>Get a new link</a>
          </div>
        ) : <p className={styles.quiet} aria-live="polite">Signing you in…</p>}
      </main>
    </div>
  );
}
