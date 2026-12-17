// Registers Clause Notes' operations with the agent runtime. agent-manifest.json loads this
// module through "actions.module"; only the names in "actions.agentTools" become model tools,
// called website_<name>. Each action wraps the page object the page itself uses (app.js).
import { App } from "./app.js";
import { NOTES } from "./notes.js";

const IDS = NOTES.map((n) => n.id);

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.searchAction());
    actions.register(SiteActions.getAction());
    actions.register(SiteActions.showAction());
    actions.register(SiteActions.stateAction());
  }

  static searchAction() {
    return {
      name: "search_notes",
      description: "Find the notes that match a clause name or a short question, such as \"liability cap\" or \"what does shall to may mean\". Returns up to 5 notes, best first, each with id, title, one-line summary and its link. Shows the results in the page's search box. Call it before website_get_note when you don't know the id.",
      effect: "read",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["query"],
        properties: { query: { type: "string", minLength: 1, maxLength: 200, description: "A clause name or a short question, in plain words." } },
      },
      execute: (args) => App.page.search(args.query),
    };
  }

  static getAction() {
    return {
      name: "get_note",
      description: "Read one whole note: what the clause does, what to check when it changes between versions, questions to ask, related notes and its link. Call it before you explain a clause, and answer only from it. Changes nothing on the page.",
      effect: "read",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["id"],
        properties: { id: { type: "string", enum: IDS, description: "A note id from website_search_notes." } },
      },
      execute: (args) => App.page.note(args.id),
    };
  }

  static showAction() {
    return {
      name: "show_note",
      description: "Open a note on the page and scroll to it, so the visitor can read it. Call it when the visitor asks to see or open a note. The visitor can scroll away again.",
      effect: "write",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["id"],
        properties: { id: { type: "string", enum: IDS, description: "A note id from website_search_notes." } },
      },
      execute: (args) => App.page.show(args.id),
    };
  }

  static stateAction() {
    return {
      name: "get_page_state",
      description: "Read what the page shows now: how many notes, the search the visitor typed, the open note, and the link to Elle, the companion site that compares two versions of a contract. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.state(),
    };
  }
}

export const registerActions = SiteActions.registerActions;
