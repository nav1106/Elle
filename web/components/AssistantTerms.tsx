"use client";

import { useId, useRef, useState } from "react";
import { acceptTerms, TERMS_POINTS, useAssistantTerms } from "@/lib/assistantTerms";
import styles from "./AssistantTerms.module.css";

/** Where the visitor opened the assistant from, for its Close button. */
function rememberFrom() {
  try { sessionStorage.setItem("elle.assistant.from", window.location.pathname + window.location.search); } catch { /* none */ }
}

export function TermsList() {
  return (
    <ul className={styles.points}>
      {TERMS_POINTS.map((p) => <li key={p}>{p}</li>)}
    </ul>
  );
}

/** "I agree" checkbox plus the button that records the agreement. */
export function AgreeForm({ userId, cta, onAgreed, onCancel }: {
  userId: string; cta: string; onAgreed: () => void; onCancel?: () => void;
}) {
  const [checked, setChecked] = useState(false);
  const id = useId();
  return (
    <div className={styles.agree}>
      <label htmlFor={id} className={styles.check}>
        <input id={id} type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
        <span>I’ve read these terms and agree to them</span>
      </label>
      <div className={styles.buttons}>
        {onCancel && <button type="button" className={styles.secondary} onClick={onCancel}>Not now</button>}
        <button type="button" className={styles.primary} disabled={!checked} onClick={() => { acceptTerms(userId); onAgreed(); }}>{cta}</button>
      </div>
    </div>
  );
}

/**
 * A link to the assistant from the signed-in pages. Until the visitor agrees to the
 * assistant's terms it opens the terms instead, and the assistant stays off.
 */
export function AskAgentLink({ href, className, label = "Ask the agent", title }: {
  href: string; className?: string; label?: string; title?: string;
}) {
  const { signedIn, accepted, userId } = useAssistantTerms();
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId();

  // A full page load, not an in-app route: the assistant's runtime boots once per page load.
  if (!signedIn || accepted) return <a href={href} className={className} title={title} onClick={rememberFrom}>{label}</a>;

  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" title="Agree to the assistant’s terms to use it with your account"
        onClick={() => dialog.current?.showModal()}>
        <span aria-hidden="true" className={styles.lock}>⊘</span> {label}
      </button>
      <dialog ref={dialog} className={styles.dialog} aria-labelledby={headingId}>
        <h2 id={headingId} className={styles.title}>Before you use the assistant with your account</h2>
        <p className={styles.lede}>The assistant stays off for your account until you agree.</p>
        <TermsList />
        <AgreeForm userId={userId!} cta="Agree and open the assistant"
          onCancel={() => dialog.current?.close()}
          onAgreed={() => { dialog.current?.close(); rememberFrom(); window.location.assign(href); }} />
      </dialog>
    </>
  );
}
