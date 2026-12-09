"use client";

import { useRouter } from "next/navigation";
import DropSlots from "./DropSlots";
import { handoff } from "@/lib/api";

export default function HeroActions() {
  const router = useRouter();
  return (
    <DropSlots
      onCompare={(files) => { handoff.set(files); router.push("/compare?from=hero"); }}
      onDemo={() => router.push("/compare?demo=1")}
    />
  );
}
