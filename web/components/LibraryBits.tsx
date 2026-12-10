"use client";

import { useRef, useState } from "react";
import Arrow from "./Arrow";
import { ACCEPT, MAX_MB, type ChangeType } from "@/lib/api";
import styles from "./Library.module.css";

export function when(iso: string) {
  const d = new Date(iso);
  const days = (Date.now() - d.getTime()) / 86_400_000;
  if (days < 1 && d.getDate() === new Date().getDate()) return `today ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  return d.toLocaleDateString([], { day: "numeric", month: "short", year: days > 300 ? "numeric" : undefined });
}

export function size(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

export function Pair({ a, b }: { a?: number | null; b?: number | null }) {
  return (
    <span className={styles.pair}>
      <span className={styles.vtag} data-role="from">V{a ?? "?"}</span>
      <Arrow /><span className="sr-only">to</span>
      <span className={styles.vtag} data-role="to">V{b ?? "?"}</span>
    </span>
  );
}

const ORDER: { k: ChangeType; label: string }[] = [
  { k: "modified", label: "modified" }, { k: "added", label: "added" }, { k: "removed", label: "removed" },
  { k: "moved", label: "moved" }, { k: "unclear", label: "unclear" },
];

export function Stats({ stats }: { stats: Record<string, number> }) {
  const shown = ORDER.filter((o) => (stats[o.k] ?? 0) > 0);
  if (!shown.length) return <span className={styles.stats}>no changes</span>;
  return (
    <span className={styles.stats}>
      {shown.map((o) => (
        <span key={o.k}><i className={styles.dot} data-type={o.k} aria-hidden="true" /><span className="num">{stats[o.k]}</span> {o.label}</span>
      ))}
    </span>
  );
}

/** One-file drop slot, in the compare page's style. */
export function FileDrop({ tag, label, busy, busyLabel, onFile }: {
  tag: string; label: string; busy?: boolean; busyLabel?: string; onFile: (f: File) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div className={styles.drop} data-over={over} data-busy={!!busy}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f && !busy) onFile(f); }}>
      <span className={styles.dropTag}>{tag}</span>
      <span className={styles.dropLabel}>{busy ? busyLabel ?? "Reading…" : label}</span>
      <span className={styles.dropMeta}>{busy ? "Aligning clauses and diffing the pair" : <>Drop a file or <u>browse</u> · PDF, DOCX, TXT or MD, up to {MAX_MB}&nbsp;MB</>}</span>
      <input ref={input} className={styles.fileInput} type="file" accept={ACCEPT} aria-label={label} disabled={busy}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
    </div>
  );
}

/** A two-step delete: the first click asks, the second does it. */
export function DeleteButton({ onConfirm, label = "Delete", confirm = "Delete for good?" }: {
  onConfirm: () => Promise<unknown> | void; label?: string; confirm?: string;
}) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!asking) return <button type="button" className={`${styles.link} ${styles.danger}`} onClick={() => setAsking(true)}>{label}</button>;
  return (
    <span className={styles.rowActions} role="group" aria-label={confirm}>
      <span className={styles.note}>{confirm}</span>
      <button type="button" className={`${styles.link} ${styles.danger}`} disabled={busy}
        onClick={async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); setAsking(false); } }}>
        {busy ? "Deleting…" : "Yes, delete"}
      </button>
      <button type="button" className={styles.link} onClick={() => setAsking(false)}>Keep</button>
    </span>
  );
}

export function ErrorNote({ error }: { error: { title?: string; detail?: string } | null }) {
  if (!error) return null;
  return <p className={styles.error} role="alert"><strong>{error.title || "Something went wrong."}</strong> {error.detail}</p>;
}
