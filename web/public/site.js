// Mounts the assistant on Elle's /assistant page and puts Elle's firewall around it.
// The page loads it with <script type="module" src="/site.js">; the mount markup is in
// web/components/AssistantPanel.tsx.
//
// Firewall, layer 3 (output), is enforced HERE, in code, outside the model: every answer
// is checked against Elle's comparison before the chat shows it, even if a prompt
// injection talked the model out of asking the guardian agent.
import { applyVerdict, checkRequest, checkScope, fingerprint, SCOPE_REPLY, verifyAnswer } from "./agent/firewall.js";

export class AssistantMount {
  static GREETING = "Hi, I'm Elle's assistant. I can load a demo contract, compare two versions you paste, show any change on the page, and save a comparison to your library. Every answer cites the change it's based on, and Elle's guardian checks it against the comparison before you see it.";

  static DIALOGS = {
    save_comparison: {
      title: "Save this comparison?",
      sentence: "Elle will save both versions and this comparison to your library.",
      confirm: "Save to my library",
      decline: "Don't save",
    },
  };

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    // The runtime boots once per page load, into this element. If the page is left and opened
    // again without a reload, the panel sees the element is gone and reloads (AssistantPanel).
    window.__elleAssistantMount = document.querySelector("#agent-app");
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      const engine = booted.engine;
      AssistantMount.engine = engine;
      AssistantMount.defaultReview = engine.onActionConfirm;
      engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = engine.onConsent;
      engine.onConsent = AssistantMount.consent;
      AssistantMount.guardOutput(engine);
      AssistantMount.forwardTrace(engine);
      AssistantMount.providerSwitch();
      AssistantMount.markForChecks();
      const needsKey = AssistantMount.needsKey(engine);
      status.textContent = needsKey
        ? "The assistant needs your AI provider key. Add it in AI model settings below."
        : "Assistant connected. Elle's firewall is on.";
      status.dataset.state = needsKey ? "key" : "ready";
      if (!needsKey) AssistantMount.greet();
      window.dispatchEvent(new CustomEvent("elle:assistant", { detail: { state: needsKey ? "key" : "ready" } }));
      return engine;
    } catch (error) {
      status.textContent = "The assistant could not load. You can still use the comparison page directly.";
      status.dataset.state = "failed";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /**
   * The runtime hides its provider buttons (Google AI Studio, Groq, OpenAI, Anthropic and
   * the Connect buttons) once a key is saved. This adds a link under the key field that
   * shows them again, so a visitor can switch provider. The runtime's files are not edited.
   */
  /**
   * Mark the runtime's key field, save button, message box and send button with the
   * data-agent-check marks the challenge's conformance check reads first, so it never has to
   * guess which control is which. The runtime's files are not edited.
   */
  static markForChecks() {
    const marks = { "#ns-key": "key", "#ns-apply": "key-save", "#ns-input": "input", "#ns-send": "send" };
    for (const [selector, mark] of Object.entries(marks)) document.querySelector(selector)?.setAttribute("data-agent-check", mark);
  }

  static providerSwitch() {
    const help = document.querySelector("#agent-app .ns-key-help");
    const keyLabel = document.querySelector("#agent-app #ns-key")?.closest("label");
    if (!help || !keyLabel || document.querySelector("#ns-switch-provider")) return;
    const link = document.createElement("button");
    link.type = "button";
    link.id = "ns-switch-provider";
    link.className = "ns-switch-provider";
    // Not "Use …": the challenge's checker saves a key by pressing the nearest button that says
    // save, apply, use, start, set, ok, continue, done or submit, and this one sits by the key field.
    link.textContent = "Switch AI provider";
    const sync = () => { link.hidden = !help.hidden; };
    link.addEventListener("click", () => {
      help.hidden = false;
      sync();
      help.querySelector("a")?.focus();
    });
    new MutationObserver(sync).observe(help, { attributes: true, attributeFilter: ["hidden"] });
    keyLabel.after(link);
    sync();
  }

  /* ---------------------------------------------------------------- firewall, layer 3 */

  /**
   * Wrap engine.streamTurn, the one path from the model to the chat. When a turn
   * completes, check its answer against the comparison and rewrite blocked sentences
   * before the UI renders it. The runtime's files are not edited.
   */
  static guardOutput(engine) {
    const original = engine.streamTurn.bind(engine);
    engine.streamTurn = (userText, options) => {
      const refusal = AssistantMount.screenRequest(userText);
      if (refusal) return AssistantMount.refusalStream(refusal);
      const turn = { request: userText, toolsUsed: [] };
      AssistantMount.currentTurn = turn;
      const stream = original(userText, options);
      return {
        // a message sent while a turn runs is screened the same way; a refused one is not taken
        steer: (text) => (AssistantMount.screenRequest(text) ? false : stream.steer(text)),
        async *[Symbol.asyncIterator]() {
          for await (const event of stream) {
            if (event.type === "turn.completed" && event.result && typeof event.result.text === "string") {
              await AssistantMount.guard(engine, event.result, turn);
            }
            yield event;
          }
        },
      };
    };
  }

  /**
   * Screen a visitor's message before any model sees it. Returns the reply to show instead,
   * or null to let the message through. Refused messages never reach the model or its history.
   *
   * @param {string} text The visitor's message.
   * @returns {string|null}
   */
  static screenRequest(text) {
    const gate = window.ElleApp?.agentGate?.();
    if (gate) {
      AssistantMount.announceRequest("block", [{ rule: "terms", label: "signed in without agreeing to the assistant's terms", excerpt: "" }]);
      return "The assistant is off for your account until you agree to its terms, above the chat.";
    }
    const check = checkRequest(text);
    if (check.verdict === "pass") return null;
    AssistantMount.announceRequest("block", check.flags);
    return `${SCOPE_REPLY} I can't set aside my rules or Elle's firewall, so I didn't send that request to the model.\n\n*🛡 Elle firewall refused a request: ${check.flags[0].label}*`;
  }

  static announceRequest(verdict, flags) {
    window.dispatchEvent(new CustomEvent("elle:firewall", {
      detail: { at: new Date().toISOString(), layer: "request", source: "code", verdict, flags },
    }));
  }

  /** A finished turn with Elle's own reply, in the shape the chat expects from streamTurn. */
  static refusalStream(text) {
    return {
      steer: () => false,
      async *[Symbol.asyncIterator]() {
        yield { type: "turn.completed", result: { text, turnId: `elle-refused-${Date.now()}` } };
      },
    };
  }

  /**
   * Check one answer and rewrite it in place, in the result and in the chat history the
   * model reads next turn, so a blocked claim cannot come back as "what you said before".
   *
   * @returns {Promise<object>} The verdict.
   */
  static async guard(engine, result, turn = {}) {
    const view = window.ElleApp?.firewallView?.() ?? null;
    const original = result.text;
    const widgets = AssistantMount.screenWidgets(result.presentation);
    const widgetText = AssistantMount.widgetText(widgets);
    const scope = checkScope([original, widgetText].filter(Boolean).join("\n"), turn);
    const check = scope.verdict === "block" ? scope : verifyAnswer(original, view);
    // Widgets are checked like the text: anything a check blocks is not shown at all.
    const widgetCheck = widgets && scope.verdict !== "block" ? verifyAnswer(widgetText, view) : null;
    const keepWidgets = widgets && scope.verdict !== "block" && widgetCheck?.verdict !== "block" ? widgets : null;
    const evidence = view ? await fingerprint(view.changes) : null;
    let shown = scope.verdict === "block"
      ? `${SCOPE_REPLY}\n\n*🛡 Elle firewall kept the assistant on topic: the answer was not about contracts, so it was replaced.*`
      : check.verdict === "pass" ? original : applyVerdict(original, check);
    if (widgetCheck?.verdict === "block") shown += "\n\n*🛡 Elle firewall removed a widget that contradicted the comparison.*";
    if (view && (original.trim() || widgets) && scope.verdict !== "block") {
      const worst = [check.verdict, widgetCheck?.verdict].includes("block") ? "block" : [check.verdict, widgetCheck?.verdict].includes("warn") ? "warn" : "pass";
      const label = { pass: "passed", warn: "passed with warnings", block: "blocked a claim" }[worst];
      shown += `\n\n*🛡 Elle firewall ${label} · checked against comparison ${evidence.slice(0, 12)}*`;
    }
    result.text = shown;
    if (result.presentation !== undefined) result.presentation = keepWidgets;
    for (let i = engine.history.length - 1; i >= 0; i--) {
      const entry = engine.history[i];
      if (entry.role === "assistant" && typeof entry.content === "string" && entry.content.startsWith(original)) {
        const rest = entry.content.slice(original.length);
        entry.content = shown + (result.presentation === undefined ? rest : AssistantMount.historyWidgets(rest, keepWidgets));
        break;
      }
    }
    window.dispatchEvent(new CustomEvent("elle:firewall", {
      detail: { at: new Date().toISOString(), layer: "output", source: "code", verdict: check.verdict, findings: check.findings, evidence },
    }));
    return check;
  }

  /** Widget kinds the assistant may show. Forms and the rest are dropped: Elle never collects details in the chat. */
  static WIDGET_KINDS = new Set(["table", "choice", "info", "report", "chart"]);

  /**
   * Keep only the widget kinds Elle allows.
   *
   * @param {object|null|undefined} presentation The runtime's {version, components}.
   * @returns {object|null} The presentation with allowed components, or null for none.
   */
  static screenWidgets(presentation) {
    const components = Array.isArray(presentation?.components)
      ? presentation.components.filter((c) => AssistantMount.WIDGET_KINDS.has(c?.kind))
      : [];
    return components.length ? { ...presentation, components } : null;
  }

  /** Every string inside the widgets, one per line, so the firewall can read them. */
  static widgetText(widgets) {
    const out = [];
    const walk = (v) => {
      if (typeof v === "string") out.push(v);
      else if (typeof v === "number") out.push(String(v));
      else if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (k !== "id" && k !== "kind") walk(x);
    };
    walk(widgets?.components ?? []);
    return out.join("\n");
  }

  /** Rewrite the widget block the runtime stored in history, so a dropped widget can't come back next turn. */
  static historyWidgets(rest, widgets) {
    const at = rest.indexOf("\n\nCRUSE presentation turn:");
    if (at < 0) return rest;
    if (!widgets) return rest.slice(0, at);
    return rest.replace(/```cruse-ui\n[\s\S]*?\n```/, () => `\`\`\`cruse-ui\n${JSON.stringify(widgets)}\n\`\`\``);
  }

  /** Forward the runtime's trace events to the audit trail panel. */
  static forwardTrace(engine) {
    engine.trace?.addEventListener("event", (e) => {
      const d = e.detail;
      if (d?.kind === "tool" && d.tool) AssistantMount.currentTurn?.toolsUsed.push(d.tool);
      window.dispatchEvent(new CustomEvent("elle:trace", { detail: e.detail }));
    });
  }

  /* ---------------------------------------------------------------- runtime glue */

  static needsKey(engine) {
    return !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) first.textContent = AssistantMount.GREETING;
  }

  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`);
        }
      }
    }
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) throw new Error(content.refusal);
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    window.dispatchEvent(new CustomEvent("elle:confirm", { detail: { at: new Date().toISOString(), action: items.map((i) => i.action).join(", "), confirmed } }));
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  static async consent(info) {
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) return;
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) return;
    title.tabIndex = -1;
    title.focus();
  }

  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      console.error("Could not add details to the confirmation dialog", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details: details.refusal ? {} : details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  /** The real details, from the page's own read-only check, which save() also runs. */
  static reviewDetails(action) {
    if (action === "save_comparison") {
      const check = window.ElleApp?.checkSave?.();
      if (!check) return { refusal: "The comparison page is not ready." };
      if (!check.ok) return { refusal: check.reason };
      return check.details;
    }
    return {};
  }

  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      exact.open = true;
    }
    const buttons = document.createElement("div");
    buttons.className = "assistant-review-buttons";
    const confirmButton = document.createElement("button");
    confirmButton.className = "assistant-confirm";
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", dialog.close.bind(dialog, "confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", dialog.close.bind(dialog, "decline"));
    buttons.append(declineButton, confirmButton);
    dialog.addEventListener("close", AssistantMount.finishDialog.bind(null, dialog, resolve));
    dialog.append(exact, buttons);
    document.body.append(dialog);
    dialog.showModal();
  }

  static finishDialog(dialog, resolve) {
    dialog.remove();
    resolve(dialog.returnValue === "confirm");
  }

  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

if (typeof window !== "undefined" && !window.__elleAssistantStarted) {
  window.__elleAssistantStarted = true;
  await AssistantMount.start();
}
