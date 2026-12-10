"use client";

import Link from "next/link";
import { AUTH_ON, useSession } from "@/lib/supabase";

/** "Sign in" when signed out, "Documents" when signed in; nothing when sign-in is off. */
export default function AccountLink({ className }: { className?: string }) {
  const session = useSession();
  if (!AUTH_ON || session === undefined) return null;
  return session
    ? <Link href="/documents" className={className}>Documents</Link>
    : <Link href="/signin" className={className}>Sign in</Link>;
}
