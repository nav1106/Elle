// Clause Notes page. The page's own search box and links, and its assistant, use the same
// page object (App.page), so they follow one set of rules.
import { NOTES, brief, findNote, full, searchNotes } from "./notes.js";

const BASE = new URL("./", import.meta.url).href;
const HAS_PAGE = typeof document !== "undefined" && typeof document.querySelector === "function";

class ClausePage {
  constructor() {
    this.query = "";
    this.shown = null;
  }

  /** What the page shows now. */
  state() {
    return {
      ok: true,
      notes: NOTES.length,
      query: this.query,
      shown: this.shown,
      elle_url: HAS_PAGE ? document.querySelector("a[data-elle]")?.href ?? null : null,
    };
  }

  /** Search the notes, and show the results on the page as the search box does. */
  search(query) {
    const q = String(query ?? "").trim();
    if (q.length > 200) return { ok: false, reason: "Keep the search under 200 characters: a clause name or a short question." };
    this.query = q;
    const results = q ? searchNotes(q).map(({ note }) => brief(note, BASE)) : [];
    View.renderResults(q, results);
    return { ok: true, query: q, results, note: results.length ? undefined : "No note matches. Try a clause name, such as “liability cap” or “auto-renewal”." };
  }

  /** One whole note, without changing the page. */
  note(id) {
    const found = findNote(id);
    return found.ok ? { ok: true, note: full(found.note, BASE) } : found;
  }

  /** Open a note on the page and scroll to it. */
  show(id) {
    const found = findNote(id);
    if (!found.ok) return found;
    this.shown = id;
    View.open(id);
    return { ok: true, shown: id, title: found.note.title };
  }
}

/** Drawing the page. Kept apart so the page object stays plain data and rules. */
class View {
  static mount() {
    const list = document.querySelector("#notes");
    if (!list) return;
    list.replaceChildren(...NOTES.map(View.article));
    const index = document.querySelector("#index");
    index.replaceChildren(...NOTES.map((n) => {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = `#${n.id}`;
      a.textContent = n.title;
      li.append(a);
      return li;
    }));
    const form = document.querySelector("#search");
    form.addEventListener("submit", (e) => { e.preventDefault(); App.page.search(form.q.value); });
    form.q.addEventListener("input", () => App.page.search(form.q.value));
    window.addEventListener("hashchange", View.fromHash);
    View.fromHash();
  }

  static fromHash() {
    const id = decodeURIComponent(location.hash.slice(1));
    if (id && findNote(id).ok) {
      App.page.shown = id;
      View.open(id, false);
    }
  }

  static article(n) {
    const el = document.createElement("article");
    el.className = "note";
    el.id = n.id;
    const h = document.createElement("h3");
    const a = document.createElement("a");
    a.href = `#${n.id}`;
    a.textContent = n.title;
    h.append(a);
    const summary = document.createElement("p");
    summary.className = "summary";
    summary.textContent = n.summary;
    const what = document.createElement("p");
    what.textContent = n.what;
    const changesHead = document.createElement("h4");
    changesHead.textContent = "When it changes between versions";
    const changes = View.list(n.changes);
    const askHead = document.createElement("h4");
    askHead.textContent = "Questions to ask";
    const ask = View.list(n.ask);
    const meta = document.createElement("p");
    meta.className = "meta";
    meta.textContent = `Also called: ${n.aka.slice(0, 5).join(", ")}${n.cuad ? ` · CUAD: ${n.cuad}` : ""}`;
    el.append(h, summary, what, changesHead, changes, askHead, ask, meta);
    return el;
  }

  static list(items) {
    const ul = document.createElement("ul");
    for (const t of items) {
      const li = document.createElement("li");
      li.textContent = t;
      ul.append(li);
    }
    return ul;
  }

  static renderResults(query, results) {
    if (!HAS_PAGE) return;
    const out = document.querySelector("#results");
    if (!out) return;
    if (!query) { out.replaceChildren(); return; }
    if (!results.length) {
      const p = document.createElement("p");
      p.className = "empty";
      p.textContent = "No note matches. Try a clause name, such as “liability cap” or “auto-renewal”.";
      out.replaceChildren(p);
      return;
    }
    const ul = document.createElement("ul");
    for (const r of results) {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = `#${r.id}`;
      a.textContent = r.title;
      const s = document.createElement("span");
      s.textContent = r.summary;
      li.append(a, s);
      ul.append(li);
    }
    out.replaceChildren(ul);
  }

  static open(id, scroll = true) {
    if (!HAS_PAGE) return;
    document.querySelectorAll(".note[data-open]").forEach((n) => n.removeAttribute("data-open"));
    const el = document.getElementById(id);
    if (!el) return;
    el.setAttribute("data-open", "");
    if (scroll) {
      el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      if (location.hash !== `#${id}`) history.replaceState(null, "", `#${id}`);
    }
  }
}

export class App {
  static page = new ClausePage();
}

if (HAS_PAGE) View.mount();
