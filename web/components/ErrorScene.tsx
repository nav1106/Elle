import Link from "next/link";
import { HOSTED } from "@/lib/api";
import Arrow from "@/components/Arrow";
import styles from "./ErrorScene.module.css";

export type Pose = "jump" | "dizzy" | "sleep" | "squash" | "tilt" | "pant";

export const ERRORS: Record<number, { pose: Pose; title: string; line: string; detail: React.ReactNode }> = {
  400: { pose: "tilt", title: "Elle didn’t follow that", line: "The request came in a shape Elle can’t read.", detail: "Try again from the compare page." },
  404: { pose: "jump", title: "Oops! This page wandered off", line: "Elephants never forget, but this address was never here.", detail: "Check the link, or head back and compare something." },
  413: { pose: "squash", title: "That file is too heavy", line: "Even an elephant has a carrying limit.", detail: "Files must be under 10 MB. Split the document or upload the text only." },
  415: { pose: "tilt", title: "Elle can’t read that file", line: "That format isn’t one Elle knows yet.", detail: "Use PDF, DOCX, TXT or MD." },
  422: { pose: "tilt", title: "Elle couldn’t find the words", line: "The file opened, but there was nothing to compare.", detail: "Scanned PDFs need OCR first. Numbered clauses or headings help Elle align versions." },
  429: { pose: "pant", title: "Elle needs a breather", line: "Too many comparisons at once.", detail: "Wait a few seconds, then try again." },
  500: { pose: "dizzy", title: "Elle tripped", line: "Something broke while comparing.", detail: "Nothing was saved. Try again; if it keeps happening, the API log has the details." },
  503: { pose: "sleep", title: "Elle’s engine is napping", line: "The comparison API isn’t answering.", detail: HOSTED
    ? "The free server sleeps when nobody has used it for a while. It takes about a minute to wake up, then try again."
    : <>Start it from <code>backend/</code>: <code>uvicorn app.main:app --port 8000</code></> },
};

export function ElephantSilhouette({ pose }: { pose: Pose }) {
  return (
    <svg className={styles.ele} data-pose={pose} viewBox="0 0 240 200" aria-hidden="true">
      <g className={styles.tail}>
        <path d="M196 96 Q214 104 210 128" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
        <path d="M210 124 l-7 14 l9 -4 l4 9 l2 -16 z" fill="currentColor" />
      </g>
      <g className={`${styles.leg} ${styles.legBack}`}><rect x="166" y="116" width="26" height="60" rx="10" fill="currentColor" /></g>
      <g className={`${styles.leg} ${styles.legFront}`}><rect x="70" y="116" width="26" height="60" rx="10" fill="currentColor" /></g>
      <ellipse cx="136" cy="104" rx="66" ry="48" fill="currentColor" />
      <g className={`${styles.leg} ${styles.legBack2}`}><rect x="140" y="124" width="21" height="54" rx="9" fill="currentColor" /></g>
      <g className={`${styles.leg} ${styles.legFront2}`}><rect x="102" y="124" width="21" height="54" rx="9" fill="currentColor" /></g>
      <g className={styles.head}>
        <g className={styles.trunk}>
          <path d="M46 82 Q22 108 26 140 Q28 160 46 160 Q56 160 54 150" fill="none" stroke="currentColor" strokeWidth="19" strokeLinecap="round" />
        </g>
        <ellipse cx="74" cy="72" rx="46" ry="42" fill="currentColor" />
        <g className={styles.ear}>
          <ellipse cx="114" cy="78" rx="32" ry="40" fill="currentColor" stroke="var(--scene-bg)" strokeWidth="4" transform="rotate(-12 114 78)" />
        </g>
        <g className={styles.eyes}>
          <ellipse cx="56" cy="62" rx="9" ry="12" fill="#fff" />
          <ellipse cx="82" cy="60" rx="9" ry="12" fill="#fff" />
          <ellipse className={styles.pupil} cx="57" cy="64" rx="4.2" ry="6" fill="currentColor" />
          <ellipse className={styles.pupil} cx="83" cy="62" rx="4.2" ry="6" fill="currentColor" />
          <path className={styles.lids} d="M46 62 Q56 70 66 62 M72 60 Q82 68 92 60" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </g>
      </g>
      {pose === "squash" && (
        <g className={styles.crate}>
          {/* a plank crate resting on the back */}
          <rect x="110" y="2" width="92" height="60" fill="var(--scene-bg)" stroke="currentColor" strokeWidth="5" />
          <path d="M110 22 H202 M110 42 H202" stroke="currentColor" strokeWidth="3" />
          <path d="M122 2 V62 M190 2 V62" stroke="currentColor" strokeWidth="4" />
          <rect x="128" y="24" width="56" height="16" fill="var(--scene-ink)" />
          <text x="156" y="36.5" textAnchor="middle" fontFamily="var(--f-pixel)" fontSize="11" fill="var(--scene-bg)">10 MB+</text>
        </g>
      )}
    </svg>
  );
}

export default function ErrorScene({ code, title, detail, inline = false, onRetry }: {
  code: number; title?: string; detail?: React.ReactNode; inline?: boolean; onRetry?: () => void;
}) {
  const e = ERRORS[code] ?? ERRORS[500];
  return (
    <section className={`${styles.scene} ${inline ? styles.inline : ""}`} aria-labelledby="err-title">
      <div className={styles.stage}>
        <div className={styles.jumper} data-pose={e.pose}>
          <ElephantSilhouette pose={e.pose} />
          {e.pose === "sleep" && <span className={styles.zzz} aria-hidden="true"><i>z</i><i>z</i><i>Z</i></span>}
          {e.pose === "dizzy" && <span className={styles.stars} aria-hidden="true"><i /><i /><i /></span>}
          {e.pose === "tilt" && <span className={styles.q} aria-hidden="true">?</span>}
        </div>
        <div className={styles.shadow} data-pose={e.pose} />
      </div>
      <div className={styles.copy}>
        <p className={styles.code} aria-label={`Error ${code}`}>{code}</p>
        <h1 id="err-title" className={styles.title}>{title ?? e.title}</h1>
        <p className={styles.line}>{e.line}</p>
        <p className={styles.detail}>{detail ?? e.detail}</p>
        <div className={styles.actions}>
          {onRetry && <button className={styles.retry} onClick={onRetry}>Try again</button>}
          <Link href="/" className={styles.back}><Arrow dir="left" /> Back to Elle</Link>
        </div>
      </div>
    </section>
  );
}
