"use client";

import Arrow from "@/components/Arrow";
import { useRef, useState } from "react";
import { ACCEPT, HOSTED } from "@/lib/api";
import { useSession } from "@/lib/supabase";
import styles from "./DropSlots.module.css";

type Files = { v1: File | null; v2: File | null };

function fmt(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function Slot({ side, label, file, onFile }: { side: "v1" | "v2"; label: string; file: File | null; onFile: (f: File | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div
      className={styles.slot}
      data-side={side}
      data-filled={!!file}
      data-over={over}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f) onFile(f); }}
    >
      <span className={styles.tag}>{side.toUpperCase()}</span>
      {file ? (
        <>
          <span className={styles.name} title={file.name}>{file.name}</span>
          <span className={styles.meta}>
            <span className="num">{fmt(file.size)}</span>
            <button type="button" className={styles.clear} onClick={() => { onFile(null); if (input.current) input.current.value = ""; }}>
              Remove<span className="sr-only"> {label}</span>
            </button>
          </span>
        </>
      ) : (
        <>
          <span className={styles.label}>{label}</span>
          <span className={styles.meta}>Drop a file or <u>browse</u></span>
        </>
      )}
      <input
        ref={input}
        className={styles.input}
        type="file"
        id={`slot-${side}`}
        accept={ACCEPT}
        aria-label={`${label} (${side})`}
        onChange={(e) => onFile(e.target.files?.[0] ?? null)}
        tabIndex={file ? -1 : 0}
      />
    </div>
  );
}

export default function DropSlots({ onCompare, onDemo, busy = false, compact = false }: {
  onCompare: (files: Files) => void; onDemo: () => void; busy?: boolean; compact?: boolean;
}) {
  const [files, setFiles] = useState<Files>({ v1: null, v2: null });
  const session = useSession();
  const ready = !!files.v1 && !!files.v2;
  return (
    <form
      className={`${styles.wrap} ${compact ? styles.compact : ""}`}
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) return onCompare(files);
        // a missing version: open its file picker instead of a dead button
        document.getElementById(files.v1 ? "slot-v2" : "slot-v1")?.click();
      }}
    >
      <div className={styles.slots}>
        <Slot side="v1" label="Original" file={files.v1} onFile={(f) => setFiles((s) => ({ ...s, v1: f }))} />
        <span className={styles.arrow} aria-hidden="true">
          <svg width="22" height="12" viewBox="0 0 22 12"><path d="M0 6h19M14 1l6 5-6 5" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
        </span>
        <Slot side="v2" label="Revised" file={files.v2} onFile={(f) => setFiles((s) => ({ ...s, v2: f }))} />
      </div>
      <div className={styles.row}>
        <button className="btn" type="submit" disabled={busy}>
          {busy ? "Reading…" : ready ? "Compare versions" : files.v1 ? "Add the revised version" : "Choose the original"}
        </button>
        <button type="button" className="btn-ghost" onClick={onDemo} disabled={busy}>
          Try the demo pair <Arrow className="arrow" />
        </button>
      </div>
      <p className={styles.hint}>
        PDF, DOCX, TXT or MD, up to 10&nbsp;MB each. Demo contracts are synthetic.
        {session
          ? <> Signed in: both files and the result are saved to your documents until you delete them.</>
          : HOSTED && <> This is a public demo: don’t upload confidential contracts. Without signing in, uploads are compared in memory and not kept.</>}
      </p>
    </form>
  );
}
