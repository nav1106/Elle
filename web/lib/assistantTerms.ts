/**
 * The assistant's terms for signed-in visitors.
 *
 * Signed in, the assistant can reach personal data: saved comparisons on the page and, with
 * library access on, the whole library. So for a signed-in visitor it stays off until they
 * agree to these terms, per account and per browser. Signed-out visitors only ever give it
 * the demo or text they paste, and see the same points as a notice.
 *
 * Bump TERMS_VERSION when the terms change: everyone is asked again.
 */
import { useEffect, useState } from "react";
import { AUTH_ON, useSession } from "./supabase";

export const TERMS_VERSION = "2026-12-17";

export const TERMS_POINTS = [
  "What the assistant reads goes to the AI provider you choose, under that provider’s terms: your messages, the comparison on the page and, only if you turn on library access, your saved documents.",
  "Elle’s servers never receive your AI key or your chat.",
  "Answers can be wrong, and they aren’t legal advice. Elle’s firewall checks each answer against the comparison, but read the cited sentences before you rely on one.",
  "Don’t give it documents you aren’t allowed to share with that provider.",
  "Anything that can’t be undone, such as saving, asks you first.",
  "You can withdraw at any time on the assistant page. The assistant then stops working with your account.",
];

const key = (userId: string) => `elle.assistant.terms:${userId}`;

export function termsAccepted(userId: string | null | undefined) {
  if (!userId) return false;
  try {
    return localStorage.getItem(key(userId)) === TERMS_VERSION;
  } catch {
    return false;
  }
}

function announce(accepted: boolean) {
  window.dispatchEvent(new CustomEvent("elle:terms", { detail: { accepted, at: new Date().toISOString(), version: TERMS_VERSION } }));
}

export function acceptTerms(userId: string) {
  try { localStorage.setItem(key(userId), TERMS_VERSION); } catch { /* private mode: lasts this visit only */ }
  announce(true);
}

/** Withdraw: the assistant stops for this account, and library access goes back to off. */
export function withdrawTerms(userId: string, libraryKey: string) {
  try {
    localStorage.removeItem(key(userId));
    localStorage.removeItem(libraryKey);
  } catch { /* nothing stored */ }
  announce(false);
}

/**
 * The signed-in visitor and whether they agreed. `locked` is true while the session loads
 * and whenever a signed-in visitor has not agreed: the assistant must not run then.
 */
export function useAssistantTerms() {
  const session = useSession();
  const userId = session?.user.id ?? null;
  const [accepted, setAccepted] = useState(false);
  useEffect(() => {
    setAccepted(termsAccepted(userId));
    const on = () => setAccepted(termsAccepted(userId));
    window.addEventListener("elle:terms", on);
    window.addEventListener("storage", on);
    return () => { window.removeEventListener("elle:terms", on); window.removeEventListener("storage", on); };
  }, [userId]);
  const loading = AUTH_ON && session === undefined;
  const signedIn = AUTH_ON && !!session;
  return { userId, signedIn, loading, accepted, locked: loading || (signedIn && !accepted) };
}
