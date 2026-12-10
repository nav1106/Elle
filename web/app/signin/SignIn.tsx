"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import Logo from "@/components/Logo";
import ScanElephant from "@/components/ScanElephant";
import { AUTH_ON, callbackUrl, supabase, useSession } from "@/lib/supabase";
import styles from "@/components/Library.module.css";

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.8 6.1C12.3 13.6 17.6 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
      <path fill="#FBBC05" d="M10.4 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.3.8-4.7l-7.8-6.1C.9 16.5 0 20.1 0 24s.9 7.5 2.6 10.8l7.8-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.4 0-11.7-4.1-13.6-9.8l-7.8 6.1C6.6 42.6 14.6 48 24 48z" />
    </svg>
  );
}

export default function SignIn() {
  const params = useSearchParams();
  const router = useRouter();
  const session = useSession();
  const next = params.get("next") || "/documents";
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  useEffect(() => { if (session) router.replace(next); }, [session, next, router]);

  const sendLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = supabase();
    if (!sb) return;
    setState("sending");
    const { error } = await sb.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: callbackUrl(next) } });
    if (error) { setError(error.message); setState("error"); } else setState("sent");
  };

  const google = async () => {
    const sb = supabase();
    if (!sb) return;
    const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: callbackUrl(next) } });
    if (error) { setError(error.message); setState("error"); }
  };

  return (
    <div className={styles.signin}>
      <div className={styles.signinCopy}>
        <Logo />
        <h1 className={styles.signinTitle}>KEEP EVERY VERSION.</h1>
        <p className={styles.lede} style={{ marginTop: 0 }}>
          Sign in to save comparisons, add new versions of a contract as they arrive, and come back to any of them later.
          Comparing without an account still works; nothing is kept.
        </p>

        {!AUTH_ON ? (
          <p className={styles.error}>Sign-in isn’t set up on this server. You can still compare documents without an account.</p>
        ) : state === "sent" ? (
          <div className={styles.sent} aria-live="polite">
            <p style={{ fontWeight: 500 }}>Check your inbox</p>
            <p className={styles.note}>We sent a sign-in link to <span style={{ color: "var(--heather)" }}>{email}</span>. It works once and expires in an hour.</p>
            <button type="button" className={styles.link} onClick={() => setState("idle")} style={{ justifySelf: "start" }}>Use a different email</button>
          </div>
        ) : (
          <>
            <form className={styles.form} onSubmit={sendLink}>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Email</span>
                <input className={styles.input} type="email" required autoComplete="email" placeholder="you@firm.com"
                  value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              <button className="btn" type="submit" disabled={state === "sending" || !email.trim()} style={{ justifySelf: "start" }}>
                {state === "sending" ? "Sending…" : "Email me a sign-in link"}
              </button>
            </form>
            <p className={styles.or}>or</p>
            <button type="button" className={styles.google} onClick={google}><GoogleMark /> Continue with Google</button>
            {state === "error" && <p className={styles.error} role="alert"><strong>Couldn’t sign you in.</strong> {error}</p>}
          </>
        )}
        <p className={styles.note}>Saved contracts stay in your account until you delete them. Don’t upload documents you aren’t allowed to share with a hosted service.{" "}
          <Link href="/privacy" className={styles.link}>Privacy</Link></p>
      </div>
      <ScanElephant className={styles.signinEle} mode="still" />
    </div>
  );
}
