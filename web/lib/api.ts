import { accessToken } from "./supabase";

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
  /** present when a signed-in comparison was saved */
  saved?: {
    comparison_id: string; document_id: string; document_title: string;
    v1: { id: string; number: number; pdf: boolean }; v2: { id: string; number: number; pdf: boolean };
  };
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

async function handle<T = CompareResult>(res: Response): Promise<T> {
  let body: unknown = null;
  try { body = await res.json(); } catch { /* non-JSON: proxy could not reach the API */ }
  if (!res.ok) {
    const err = (body as { error?: { code: number; title: string; detail: string } } | null)?.error;
    if (err) throw new ApiError(err.code, err.title, err.detail);
    // Next's proxy answers 500 with HTML when the backend is down
    throw new ApiError(res.status >= 500 ? 503 : res.status);
  }
  return body as T;
}

/** fetch against the API, signed in when there is a session; network failures become 503. */
async function call<T = CompareResult>(path: string, init: RequestInit = {}, json?: unknown): Promise<T> {
  const headers = new Headers(init.headers);
  const token = await accessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (json !== undefined) headers.set("Content-Type", "application/json");
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, { ...init, headers, body: json !== undefined ? JSON.stringify(json) : init.body });
  } catch {
    throw new ApiError(503);
  }
  return handle<T>(res);
}

function form(entries: Record<string, File | string | null | undefined>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) if (v) fd.append(k, v);
  return fd;
}

export function compareFiles(input: { v1?: File | null; v2?: File | null; v1Text?: string; v2Text?: string }) {
  return call("/api/compare", {
    method: "POST",
    body: form({ v1: input.v1, v1_text: input.v1 ? null : input.v1Text, v2: input.v2, v2_text: input.v2 ? null : input.v2Text }),
  });
}

/** Compare pasted texts without signing in, so nothing is saved: used by the assistant. */
export function compareTextsAnon(v1: { text: string; name: string }, v2: { text: string; name: string }) {
  const fd = new FormData();
  fd.append("v1", new File([v1.text], v1.name, { type: "text/plain" }));
  fd.append("v2", new File([v2.text], v2.name, { type: "text/plain" }));
  return fetch(`${API}/api/compare`, { method: "POST", body: fd }).then((r) => handle(r), () => { throw new ApiError(503); });
}

export function compareDemo() {
  return fetch(`${API}/api/demo`).then((r) => handle(r), () => { throw new ApiError(503); });
}

/* ---- saved documents, versions and history (signed in) ---- */

export type VersionInfo = { id: string; number: number; filename: string; pdf: boolean; size: number; created_at: string };
export type ComparisonInfo = {
  id: string;
  document: { id: string; title: string };
  v1: { id: string; number: number; filename: string } | null;
  v2: { id: string; number: number; filename: string } | null;
  stats: Record<ChangeType | "minor", number>;
  created_at: string;
};
export type DocumentSummary = { id: string; title: string; versions: number; created_at: string; updated_at: string };
export type DocumentDetail = Omit<DocumentSummary, "versions"> & { versions: VersionInfo[]; comparisons: ComparisonInfo[] };
export type Me = { auth: boolean; user: { id: string; email: string | null } | null; used_bytes: number; quota_bytes: number };

export type HistoryChange = {
  id: string; type: ChangeType; minor: boolean; explanation: string;
  v1: { text: string; sentence: string } | null; v2: { text: string; sentence: string } | null;
};
export type ClauseStatus = "same" | "minor" | "moved" | "modified" | "unclear" | "added" | "removed";
export type ClauseStep = { from: number; to: number; comparison_id: string; status: ClauseStatus; changes: HistoryChange[] };
export type ClauseChain = {
  id: string; key: string; title: string; first: number; last: number;
  at: Record<string, number>; keys: Record<string, string>;
  origin: { kind: "split"; from: string } | null; end: { kind: "merged"; into: string } | null;
  changed_in: number[]; steps: ClauseStep[];
};
export type ClauseHistory = {
  document: { id: string; title: string };
  versions: { id: string; number: number }[];
  steps: { from: number; to: number; comparison_id: string }[];
  clauses: ClauseChain[];
};
export type SearchHit = {
  document: { id: string; title: string };
  version: { id: string; number: number; latest: boolean };
  clause: { key: string; title: string; position: number; start: number };
  snippet: { text: string; marks: [number, number][] };
  match: "words" | "meaning" | "both";
  score: number;
};
export type SearchResult = { query: string; results: SearchHit[]; engine: string; indexing: boolean };

export const library = {
  me: () => call<Me>("/api/me"),
  deleteMe: () => call<{ deleted: boolean; account_deleted: boolean }>("/api/me", { method: "DELETE" }),
  documents: () => call<DocumentSummary[]>("/api/documents"),
  document: (id: string) => call<DocumentDetail>(`/api/documents/${id}`),
  createDocument: (title: string, file?: File | null) =>
    call<DocumentDetail>("/api/documents", { method: "POST", body: form({ title, file }) }),
  rename: (id: string, title: string) => call<{ id: string; title: string }>(`/api/documents/${id}`, { method: "PATCH" }, { title }),
  deleteDocument: (id: string) => call(`/api/documents/${id}`, { method: "DELETE" }),
  addVersion: (id: string, file: File) =>
    call<{ version: VersionInfo; comparison: CompareResult | null }>(`/api/documents/${id}/versions`, { method: "POST", body: form({ file }) }),
  compare: (id: string, v1: string, v2: string) => call(`/api/documents/${id}/compare`, { method: "POST" }, { v1, v2 }),
  deleteVersion: (id: string) => call(`/api/versions/${id}`, { method: "DELETE" }),
  comparisons: () => call<ComparisonInfo[]>("/api/comparisons"),
  comparison: (id: string) => call(`/api/comparisons/${id}`),
  deleteComparison: (id: string) => call(`/api/comparisons/${id}`, { method: "DELETE" }),
  clauses: (id: string) => call<ClauseHistory>(`/api/documents/${id}/clauses`),
  search: (q: string, all = false) => call<SearchResult>("/api/search", { method: "POST" }, { q, all }),
  /** the original PDF of a saved version, for the page view */
  async file(versionId: string, name: string): Promise<File> {
    const token = await accessToken();
    const res = await fetch(`${API}/api/versions/${versionId}/file`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .catch(() => { throw new ApiError(503); });
    if (!res.ok) await handle(res);
    return new File([await res.blob()], name, { type: "application/pdf" });
  },
};

/** Hand-off between the landing hero and /compare without re-uploading. */
let pending: { v1: File | null; v2: File | null } | null = null;
export const handoff = {
  set(v: { v1: File | null; v2: File | null }) { pending = v; },
  take() { const p = pending; pending = null; return p; },
};

export const MAX_MB = 10;
export const ACCEPT = ".pdf,.docx,.txt,.md";
