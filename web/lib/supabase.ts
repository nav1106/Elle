"use client";

import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";

/** Supabase handles sign-in only; documents live behind Elle's own API.
 * Without NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY, sign-in is off
 * and the app works as before: compare and forget. */
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

export const AUTH_ON = !!(URL && KEY);

let client: SupabaseClient | null = null;
export function supabase(): SupabaseClient | null {
  if (!AUTH_ON) return null;
  if (!client) {
    client = createClient(URL, KEY, {
      // implicit: a magic link still works when the mail app opens it in another browser
      auth: { flowType: "implicit", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }
  return client;
}

/** The current access token, refreshed when needed; null when signed out. */
export async function accessToken(): Promise<string | null> {
  const sb = supabase();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session?.access_token ?? null;
}

/** Sign out here even if Supabase can't be reached (it keeps the session on a network error). */
export async function signOutEverywhere() {
  const sb = supabase();
  if (!sb) return;
  const { error } = await sb.auth.signOut();
  if (error) {
    for (const k of Object.keys(localStorage)) if (k.startsWith("sb-") && k.endsWith("-auth-token")) localStorage.removeItem(k);
    window.location.assign("/");
  }
}

/** undefined while loading, null when signed out. */
export function useSession(): Session | null | undefined {
  const [session, setSession] = useState<Session | null | undefined>(AUTH_ON ? undefined : null);
  useEffect(() => {
    const sb = supabase();
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);
  return session;
}

export function callbackUrl(next = "/documents") {
  return `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
}
