"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import Logo from "./Logo";
import { AskAgentLink } from "./AssistantTerms";
import { AUTH_ON, signOutEverywhere, useSession } from "@/lib/supabase";
import styles from "./Library.module.css";

const NAV = [
  { href: "/documents", label: "Documents" },
  { href: "/history", label: "History" },
  { href: "/search", label: "Search" },
  { href: "/account", label: "Account" },
];

/** Frame for the signed-in pages: logo, section links, compare button; sends signed-out visitors to /signin. */
export default function AppShell({ children, guard = true }: { children: React.ReactNode; guard?: boolean }) {
  const session = useSession();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    if (guard && (!AUTH_ON || session === null)) router.replace(`/signin?next=${encodeURIComponent(path)}`);
  }, [guard, session, router, path]);

  const signedIn = !!session;
  return (
    <div className={styles.page}>
      <header className={styles.bar}>
        <Logo />
        {signedIn && (
          <nav aria-label="Your work" className={styles.nav}>
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} aria-current={path.startsWith(n.href) ? "page" : undefined}>{n.label}</Link>
            ))}
          </nav>
        )}
        <div className={styles.barRight}>
          {signedIn && <span className={styles.who} title={session.user.email ?? ""}>{session.user.email}</span>}
          {signedIn && <button type="button" className={styles.link} onClick={() => signOut(router)}>Sign out</button>}
          <AskAgentLink href="/assistant" className={styles.outline} />
          <Link href="/compare" className={styles.outline}>Compare</Link>
        </div>
      </header>
      <main className={styles.main}>{!guard || signedIn ? children : <p className={styles.quiet} aria-live="polite">Checking your sign-in…</p>}</main>
    </div>
  );
}

export async function signOut(router: ReturnType<typeof useRouter>) {
  await signOutEverywhere();
  router.replace("/");
}
