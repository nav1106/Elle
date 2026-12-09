"use client";

import { forwardRef, useMemo } from "react";
import type { Change, Doc } from "@/lib/api";
import styles from "./Workspace.module.css";

type Range = { s: number; e: number; id: string; kind: "span" | "sent"; type: Change["type"] };

/** Renders one version's text with every cited span and sentence marked. */
const DocPane = forwardRef<HTMLDivElement, {
  side: "v1" | "v2"; doc: Doc; changes: Change[]; active: string | null; onPick: (id: string) => void; hidden?: boolean;
}>(function DocPane({ side, doc, changes, active, onPick, hidden }, ref) {
  const parts = useMemo(() => {
    const text = doc.text;
    const ranges: Range[] = [];
    const carets = new Map<number, string[]>();
    for (const c of changes) {
      const sp = c[side];
      if (!sp) continue;
      if (sp.end > sp.start) ranges.push({ s: sp.start, e: sp.end, id: c.id, kind: "span", type: c.type });
      else carets.set(sp.start, [...(carets.get(sp.start) ?? []), c.id]);
      if (sp.sentence.end > sp.sentence.start && (c.type === "modified" || c.type === "moved"))
        ranges.push({ s: sp.sentence.start, e: sp.sentence.end, id: c.id, kind: "sent", type: c.type });
    }
    const heads = doc.clauses.filter((c) => c.key !== "preamble").map((c) => {
      const titled = text.startsWith(c.title, c.body_start);
      return [c.start, Math.min(c.end, titled ? c.body_start + c.title.length + 1 : c.body_start)] as const;
    });
    const cuts = new Set<number>([0, text.length, ...carets.keys()]);
    ranges.forEach((r) => { cuts.add(r.s); cuts.add(r.e); });
    heads.forEach(([s, e]) => { cuts.add(s); cuts.add(e); });
    const pts = [...cuts].filter((n) => n >= 0 && n <= text.length).sort((a, b) => a - b);
    const out: { s: number; e: number; spans: Range[]; sents: Range[]; head: boolean; caret?: string[] }[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const s = pts[i], e = pts[i + 1];
      const caret = carets.get(s);
      if (caret) out.push({ s, e: s, spans: [], sents: [], head: false, caret });
      if (e <= s) continue;
      out.push({
        s, e,
        spans: ranges.filter((r) => r.kind === "span" && r.s <= s && r.e >= e),
        sents: ranges.filter((r) => r.kind === "sent" && r.s <= s && r.e >= e),
        head: heads.some(([hs, he]) => hs <= s && he >= e),
      });
    }
    const end = carets.get(text.length);
    if (end) out.push({ s: text.length, e: text.length, spans: [], sents: [], head: false, caret: end });
    return out;
  }, [doc, changes, side]);

  return (
    <div className={styles.pane} data-side={side} hidden={hidden}>
      <div className={styles.paneHead}>
        <span className={styles.paneTag}>{side.toUpperCase()}</span>
        <span className={styles.paneName} title={doc.name}>{doc.name}</span>
        <span className={`${styles.paneLen} num`}>{doc.clauses.length} clauses</span>
      </div>
      <div
        ref={ref}
        className={styles.paper}
        onClick={(e) => {
          const el = (e.target as HTMLElement).closest<HTMLElement>("[data-c]");
          if (el?.dataset.c) onPick(el.dataset.c.split(" ")[0]);
        }}
      >
        <div className={styles.text}>
          {parts.map((p, i) => {
            if (p.caret) {
              const on = active !== null && p.caret.includes(active);
              return <span key={`c${i}`} className={styles.caret} data-c={p.caret.join(" ")} data-on={on} title="Text was inserted here in the other version" />;
            }
            const str = doc.text.slice(p.s, p.e);
            const ids = [...new Set([...p.spans, ...p.sents].map((r) => r.id))];
            if (!ids.length) return p.head ? <strong key={i} className={styles.head}>{str}</strong> : <span key={i}>{str}</span>;
            const span = p.spans[0];
            const on = active !== null && ids.includes(active);
            return (
              <span
                key={i}
                data-c={ids.join(" ")}
                data-on={on}
                data-type={span ? span.type : undefined}
                className={`${span ? styles.mark : styles.sent} ${p.head ? styles.head : ""}`}
              >
                {str}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
});

export default DocPane;
