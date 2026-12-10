/** [page index, x, y, width, height] as fractions of the page, origin top-left (PDF uploads only). */
export type Rect = [number, number, number, number, number];
export type Span = {
  start: number; end: number; text: string;
  sentence: { start: number; end: number; text: string; rects?: Rect[] };
  rects?: Rect[];
  caret?: boolean; // the rects mark an insertion point, not text
};
export type ClauseRef = { key: string; title: string; start: number; end: number };
export type ChangeType = "modified" | "added" | "removed" | "moved" | "unclear";
export type Change = {
  id: string;
  type: ChangeType;
  clause: { v1: ClauseRef | null; v2: ClauseRef | null };
  v1: Span | null;
  v2: Span | null;
  confidence: number;
  method: string;
  minor?: boolean;
  meta: Record<string, unknown>;
  explanation: { text: string; source: "llm" | "rules" };
};
export type Doc = {
  name: string; text: string;
  clauses: { key: string; title: string; start: number; end: number; body_start: number }[];
  pages?: { w: number; h: number }[]; // present when the upload was a PDF with a text layer
};
export type CompareResult = {
  pair_id: string;
  docs: { v1: Doc; v2: Doc };
  changes: Change[];
  stats: Record<ChangeType | "minor", number>;
  engine: { explainer: string; aligner: string };
  cached: boolean;
};

/** Where the API lives. Empty: same origin, through the Next rewrite (local dev).
 * Hosted: the API's own URL, called directly, so slow comparisons are not cut off by a proxy timeout. */
const API = (process.env.NEXT_PUBLIC_ELLE_API || "").replace(/\/+$/, "");
/** Public hosted demo: shows a "don't upload confidential documents" note. */
export const HOSTED = !!process.env.NEXT_PUBLIC_ELLE_API;

export class ApiError extends Error {
  constructor(public code: number, public title?: string, public detail?: string) {
    super(title || `Error ${code}`);
  }
}

async function handle(res: Response): Promise<CompareResult> {
  let body: unknown = null;
  try { body = await res.json(); } catch { /* non-JSON: proxy could not reach the API */ }
  if (!res.ok) {
    const err = (body as { error?: { code: number; title: string; detail: string } } | null)?.error;
    if (err) throw new ApiError(err.code, err.title, err.detail);
    // Next's proxy answers 500 with HTML when the backend is down
    throw new ApiError(res.status >= 500 ? 503 : res.status);
  }
  return body as CompareResult;
}

export async function compareFiles(input: { v1?: File | null; v2?: File | null; v1Text?: string; v2Text?: string }) {
  const fd = new FormData();
  if (input.v1) fd.append("v1", input.v1);
  else if (input.v1Text) fd.append("v1_text", input.v1Text);
  if (input.v2) fd.append("v2", input.v2);
  else if (input.v2Text) fd.append("v2_text", input.v2Text);
  try {
    return await handle(await fetch(`${API}/api/compare`, { method: "POST", body: fd }));
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(503);
  }
}

export async function compareDemo() {
  try {
    return await handle(await fetch(`${API}/api/demo`));
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(503);
  }
}

/** Hand-off between the landing hero and /compare without re-uploading. */
let pending: { v1: File | null; v2: File | null } | null = null;
export const handoff = {
  set(v: { v1: File | null; v2: File | null }) { pending = v; },
  take() { const p = pending; pending = null; return p; },
};

export const MAX_MB = 10;
export const ACCEPT = ".pdf,.docx,.txt,.md";
