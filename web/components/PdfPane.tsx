"use client";

import { forwardRef, useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Change, Doc, Rect } from "@/lib/api";
import styles from "./Workspace.module.css";
import pdf from "./PdfPane.module.css";

type Hit = { r: Rect; id: string; type: Change["type"]; kind: "span" | "sent" | "caret" };

let pdfjs: Promise<typeof import("pdfjs-dist")> | null = null;
function loadPdfjs() {
  pdfjs ??= import("pdfjs-dist").then((m) => {
    if (!m.GlobalWorkerOptions.workerPort) {
      m.GlobalWorkerOptions.workerPort = new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
    }
    return m;
  });
  return pdfjs;
}

/** The original PDF, page by page, with every cited span drawn where it sits on the page.
 *  Rectangles come from the API (pdfium character boxes), so nothing is searched for here. */
const PdfPane = forwardRef<HTMLDivElement, {
  side: "v1" | "v2"; doc: Doc; file: File; changes: Change[]; active: string | null; onPick: (id: string) => void;
}>(function PdfPane({ side, doc, file, changes, active, onPick }, ref) {
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let gone = false;
    let task: { destroy(): Promise<void> } | null = null;
    setPdfDoc(null);
    setFailed(false);
    (async () => {
      try {
        const m = await loadPdfjs();
        const t = m.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
        task = t;
        const d = await t.promise;
        if (!gone) setPdfDoc(d);
      } catch {
        if (!gone) setFailed(true);
      }
    })();
    return () => { gone = true; task?.destroy(); };
  }, [file]);

  const byPage = useMemo(() => {
    const m = new Map<number, Hit[]>();
    const add = (h: Hit) => m.set(h.r[0], [...(m.get(h.r[0]) ?? []), h]);
    for (const c of changes) {
      const sp = c[side];
      if (!sp?.rects) continue;
      if (sp.caret) { sp.rects.forEach((r) => add({ r, id: c.id, type: c.type, kind: "caret" })); continue; }
      if (c.type === "modified" || c.type === "moved")
        sp.sentence.rects?.forEach((r) => add({ r, id: c.id, type: c.type, kind: "sent" }));
      sp.rects.forEach((r) => add({ r, id: c.id, type: c.type, kind: "span" }));
    }
    return m;
  }, [changes, side]);

  const pages = doc.pages ?? [];
  return (
    <div className={styles.pane} data-side={side}>
      <div className={styles.paneHead}>
        <span className={styles.paneTag}>{side.toUpperCase()}</span>
        <span className={styles.paneName} title={doc.name}>{doc.name}</span>
        <span className={`${styles.paneLen} num`}>{pages.length} {pages.length === 1 ? "page" : "pages"}</span>
      </div>
      <div
        ref={ref}
        className={pdf.desk}
        onClick={(e) => {
          const el = (e.target as HTMLElement).closest<HTMLElement>("[data-c]");
          if (el?.dataset.c) onPick(el.dataset.c);
        }}
      >
        {failed && <p className={pdf.fail}>This PDF could not be drawn. The Text view still shows every citation.</p>}
        {pages.map((p, i) => (
          <Page key={i} n={i} w={p.w} h={p.h} pdfDoc={pdfDoc} hits={byPage.get(i) ?? []} active={active} />
        ))}
      </div>
    </div>
  );
});

function Page({ n, w, h, pdfDoc, hits, active }: {
  n: number; w: number; h: number; pdfDoc: PDFDocumentProxy | null; hits: Hit[]; active: string | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  const [width, setWidth] = useState(0);
  const [drawn, setDrawn] = useState(false);

  // draw only pages near the viewport, and redraw when the pane is resized
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true); }, { rootMargin: "800px 0px" });
    const ro = new ResizeObserver(([e]) => setWidth((old) => {
      const nw = Math.round(e.contentRect.width);
      return Math.abs(nw - old) > 24 ? nw : old;
    }));
    io.observe(el);
    ro.observe(el);
    return () => { io.disconnect(); ro.disconnect(); };
  }, []);

  useEffect(() => {
    if (!pdfDoc || !near || !width || !canvas.current) return;
    let task: { cancel(): void; promise: Promise<void> } | null = null;
    let gone = false;
    (async () => {
      const page = await pdfDoc.getPage(n + 1);
      if (gone || !canvas.current) return;
      const base = page.getViewport({ scale: 1 });
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const vp = page.getViewport({ scale: (width / base.width) * dpr });
      const c = canvas.current;
      c.width = Math.floor(vp.width);
      c.height = Math.floor(vp.height);
      task = page.render({ canvas: c, viewport: vp });
      try { await task.promise; if (!gone) setDrawn(true); } catch { /* cancelled by a newer draw */ }
    })();
    return () => { gone = true; task?.cancel(); };
  }, [pdfDoc, near, width, n]);

  return (
    <div ref={box} className={pdf.page} style={{ aspectRatio: `${w} / ${h}` }} data-drawn={drawn}>
      <canvas ref={canvas} className={pdf.canvas} aria-hidden="true" />
      {!drawn && <span className={`${pdf.pageNo} num`}>Page {n + 1}</span>}
      {hits.map((x, i) => {
        const [, l, t, rw, rh] = x.r;
        return (
          <span
            key={`${x.id}-${x.kind}-${i}`}
            className={pdf[x.kind]}
            data-c={x.id}
            data-type={x.type}
            data-on={active === x.id}
            style={{ left: `${l * 100}%`, top: `${t * 100}%`, width: `${rw * 100}%`, height: `${rh * 100}%` }}
          />
        );
      })}
    </div>
  );
}

export default PdfPane;
