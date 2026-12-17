// The reads Clause Notes shares with other agent sites, through its action bridge.
// When another site's assistant calls clause_notes, the bridge loads this module in a
// hidden frame on this origin, with no page, so the reads use the notes data directly.
//
// Both return only what this public page already shows, so they are shared with every site.
// Same names and inputs as the page's own actions, so one set of instructions fits both.
import { NOTES, brief, findNote, full, searchNotes } from "../notes.js";

const EVERY_SITE = ["*"];
const BASE = new URL("../", import.meta.url).href;
const IDS = NOTES.map((n) => n.id);

class BridgeActions {
  static registerActions(actions) {
    actions.register(BridgeActions.searchAction());
    actions.register(BridgeActions.getAction());
  }

  static searchAction() {
    return {
      name: "search_notes",
      description: "Find the Clause Notes that match a clause name or a short question, such as \"liability cap\". Returns up to 5 notes, best first, each with id, title, one-line summary and its link on Clause Notes. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: EVERY_SITE,
      inputSchema: {
        type: "object", additionalProperties: false, required: ["query"],
        properties: { query: { type: "string", minLength: 1, maxLength: 200, description: "A clause name or a short question, in plain words." } },
      },
      execute: ({ query }) => {
        const results = searchNotes(query).map(({ note }) => brief(note, BASE));
        return { ok: true, query, results, note: results.length ? undefined : "No note matches. Try a clause name." };
      },
    };
  }

  static getAction() {
    return {
      name: "get_note",
      description: "Read one whole Clause Note: what the clause does, what to check when it changes between versions, questions to ask, and its link on Clause Notes. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: EVERY_SITE,
      inputSchema: {
        type: "object", additionalProperties: false, required: ["id"],
        properties: { id: { type: "string", enum: IDS, description: "A note id from website_search_notes." } },
      },
      execute: ({ id }) => {
        const found = findNote(id);
        return found.ok ? { ok: true, note: full(found.note, BASE) } : found;
      },
    };
  }
}

export const registerActions = BridgeActions.registerActions;
