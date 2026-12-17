// Clause Notes: plain-English notes on common contract clauses, and what to check when one
// changes between two versions. General information, not legal advice.
//
// One data module, used three ways: the page (app.js), the page's assistant actions
// (site-actions.js), and the reads shared with other agent sites (bridge/bridge-actions.js),
// which run in a hidden frame with no page. So nothing here touches the DOM.
//
// "cuad" names the matching category in the CUAD contract dataset (CC BY 4.0), where one exists.

export const NOTES = [
  {
    id: "limitation-of-liability",
    title: "Limitation of liability",
    aka: ["liability cap", "cap on liability", "cap", "maximum liability", "aggregate liability", "super-cap"],
    cuad: "Cap On Liability",
    summary: "Sets the most one party can be made to pay the other if things go wrong.",
    what: "The cap is often a fixed amount or a multiple of the fees paid over a period, such as the last 12 months. It usually sits next to a list of exceptions (carve-outs) that the cap does not cover, such as breach of confidentiality, the indemnities, fraud or wilful misconduct.",
    changes: [
      "A lower cap helps the party more likely to owe damages, usually the supplier; a higher cap helps the other side.",
      "A cap that moves from a fixed amount to “fees paid in the last 12 months” can shrink a lot early in the contract or after fees fall.",
      "Check the carve-outs as closely as the number: removing one brings that kind of loss under the cap; adding one takes it out.",
      "“Per claim”, “per year” and “in aggregate” caps are very different; a change of one word here changes the total exposure.",
      "A separate, higher cap for one kind of loss (a super-cap), such as data breaches, may be added or removed.",
    ],
    ask: ["Which losses are outside the cap?", "Is the cap per claim, per year or for the whole contract?", "Does the cap apply to both parties equally?"],
    related: ["indirect-damages", "indemnification", "insurance"],
  },
  {
    id: "indirect-damages",
    title: "Exclusion of indirect and consequential damages",
    aka: ["consequential damages", "lost profits", "indirect loss", "special damages", "waiver of consequential damages"],
    cuad: "Uncapped Liability",
    summary: "Rules out claims for knock-on losses, such as lost profits, whatever the cap says.",
    what: "Most commercial contracts let a party recover direct losses up to the cap, and exclude indirect or consequential ones. What counts as indirect is often spelled out, and the list matters more than the label.",
    changes: [
      "Adding “lost profits”, “lost revenue” or “loss of data” to the excluded list can remove most of what a customer would actually lose.",
      "Removing the exclusion for one party only makes it one-sided.",
      "Exceptions to the exclusion (for example confidentiality breaches or the indemnities) work like carve-outs from the cap; check both lists together.",
    ],
    ask: ["Is loss of data or lost profit excluded?", "Does the exclusion apply to both parties?", "Which claims are exceptions to it?"],
    related: ["limitation-of-liability", "indemnification"],
  },
  {
    id: "indemnification",
    title: "Indemnification",
    aka: ["indemnity", "indemnify", "hold harmless", "defend", "third-party claims", "ip indemnity"],
    cuad: null,
    summary: "One party agrees to cover the other’s losses from certain claims, usually claims brought by third parties.",
    what: "An indemnity says which events trigger it (for example infringing someone’s intellectual property, breaking the law, or causing injury), what is covered (damages, settlements, legal fees), and the procedure: prompt notice, who controls the defence, and who may settle.",
    changes: [
      "New triggers widen what the indemnifying party must pay for; removed triggers narrow it.",
      "Moving from “third-party claims” to any “losses” can turn an indemnity into a general compensation promise.",
      "Check whether the indemnity is inside or outside the liability cap.",
      "Changes to notice deadlines or control of the defence can make it harder to rely on the indemnity in practice.",
    ],
    ask: ["Does it cover only third-party claims?", "Is it capped?", "Who controls the defence and settlement?"],
    related: ["limitation-of-liability", "insurance", "ip-ownership"],
  },
  {
    id: "termination-for-convenience",
    title: "Termination for convenience",
    aka: ["terminate without cause", "termination at will", "walk away", "early termination"],
    cuad: "Termination For Convenience",
    summary: "Lets a party end the contract without giving a reason, after a period of notice.",
    what: "The clause says who can terminate this way, how much notice they must give, and what is owed on exit, such as fees for work already done, committed costs or an early termination fee.",
    changes: [
      "A longer notice period makes it slower and costlier to leave; a shorter one makes the contract easier to exit.",
      "A right given to one party only, or taken away from one, changes the balance of the whole deal.",
      "A new early termination fee, or a change to how it is worked out, can make the right expensive to use.",
    ],
    ask: ["Who can terminate without cause?", "How much notice, and from when?", "What has to be paid on exit?"],
    related: ["termination-for-cause", "renewal", "post-termination"],
  },
  {
    id: "termination-for-cause",
    title: "Termination for cause",
    aka: ["material breach", "cure period", "termination for breach", "insolvency termination", "right to terminate"],
    cuad: null,
    summary: "Lets a party end the contract when the other side breaks it, usually after a chance to fix the breach.",
    what: "Typical triggers are a material breach not fixed within a cure period (often 30 days after notice), insolvency, or a change of control. Some contracts list specific breaches that allow immediate termination.",
    changes: [
      "A longer cure period gives the breaching party more time; a shorter one, or none, makes termination quicker.",
      "“Material breach” versus “any breach” sets how serious a problem must be before the contract can end.",
      "New immediate-termination triggers, such as missed service levels or a change of control, give one party an easier exit.",
    ],
    ask: ["How long is the cure period?", "Which breaches allow immediate termination?", "What happens to prepaid fees?"],
    related: ["termination-for-convenience", "service-levels", "assignment"],
  },
  {
    id: "renewal",
    title: "Term and renewal",
    aka: ["auto-renewal", "automatic renewal", "evergreen", "renewal term", "initial term", "non-renewal notice", "expiration date"],
    cuad: "Renewal Term",
    summary: "Sets how long the contract runs and whether it renews by itself.",
    what: "Many contracts have an initial term and then renew automatically for set periods unless a party gives notice of non-renewal within a window before the end. Prices may change on renewal.",
    changes: [
      "A longer initial or renewal term locks both parties in for longer.",
      "A longer non-renewal notice window (for example 90 days instead of 30) makes it easier to miss the date and renew by accident.",
      "Moving from automatic renewal to renewal by agreement, or the reverse, changes who has to act.",
      "Check for a new right to raise prices on renewal, and any cap on the increase.",
    ],
    ask: ["When is the last day to give notice of non-renewal?", "Can prices rise on renewal, and by how much?"],
    related: ["termination-for-convenience", "payment-terms"],
  },
  {
    id: "governing-law",
    title: "Governing law and jurisdiction",
    aka: ["choice of law", "jurisdiction", "venue", "courts", "forum", "dispute resolution", "arbitration"],
    cuad: "Governing Law",
    summary: "Says which country’s or state’s law applies, and where disputes are decided.",
    what: "Governing law decides how the contract is read. A separate jurisdiction or venue clause says which courts hear disputes, or replaces courts with arbitration, often naming the rules, the seat and the number of arbitrators.",
    changes: [
      "A new governing law can change how terms such as liability caps or non-competes are treated.",
      "A move to the other party’s home courts makes disputes costlier and less convenient for you.",
      "Moving from courts to arbitration, or the reverse, changes cost, speed, privacy and the right to appeal.",
      "Check thresholds, such as one arbitrator below an amount and three above it.",
    ],
    ask: ["Which law applies?", "Where are disputes heard?", "Is there arbitration, and under which rules?"],
    related: ["notices"],
  },
  {
    id: "assignment",
    title: "Assignment and change of control",
    aka: ["anti-assignment", "transfer of rights", "change of control", "novation", "successors and assigns", "merger"],
    cuad: "Anti-Assignment",
    summary: "Controls whether a party can hand the contract to someone else, including through a sale of the company.",
    what: "Many contracts need the other party’s consent before assignment, with exceptions for affiliates or a buyer of the business. A change of control clause treats a takeover like an assignment, or gives the other party a right to terminate.",
    changes: [
      "Removing the need for consent lets the contract pass to a party you did not choose.",
      "A new exception for “a successor to all or substantially all of the business” allows assignment on a sale.",
      "A new change of control trigger gives the other party an exit, or a veto, if the company is sold.",
      "Consent “not to be unreasonably withheld” is weaker than consent in the party’s sole discretion.",
    ],
    ask: ["Is consent needed, and can it be withheld for any reason?", "What happens if either company is sold?"],
    related: ["termination-for-cause"],
  },
  {
    id: "confidentiality",
    title: "Confidentiality",
    aka: ["confidential information", "non-disclosure", "nda", "trade secrets", "permitted disclosure"],
    cuad: null,
    summary: "Says what information must be kept secret, by whom, for how long and with which exceptions.",
    what: "It defines confidential information, lists exclusions (already public, already known, independently developed, received from a third party), allows disclosures required by law, and sets how long the duty lasts and what happens to the information at the end.",
    changes: [
      "A narrower definition, or more exclusions, means less information is protected.",
      "A shorter duration ends the duty sooner; trade secrets are often protected for as long as they stay secret.",
      "Check who else may receive the information, such as affiliates, advisers or subcontractors.",
      "A new duty to return or destroy information, or an exception letting it be kept in backups, changes what happens at the end.",
    ],
    ask: ["How long does the duty last?", "Who else may see the information?", "Is breach outside the liability cap?"],
    related: ["data-protection", "limitation-of-liability"],
  },
  {
    id: "ip-ownership",
    title: "Intellectual property ownership",
    aka: ["ip", "work product", "deliverables", "background ip", "foreground ip", "ip assignment", "joint ip", "work made for hire"],
    cuad: "Ip Ownership Assignment",
    summary: "Says who owns what is created under the contract, and what each side already owned.",
    what: "Contracts usually separate background IP (what each party brings) from foreground IP (what is created). Foreground IP may be assigned to the customer, kept by the supplier with a licence to the customer, or owned jointly.",
    changes: [
      "A move from assignment to licence leaves ownership with the supplier; the reverse moves it to the customer.",
      "“Joint ownership” can be hard to use in practice: check whether either owner can license or enforce it alone.",
      "Check that the supplier still gets to use its own tools and know-how, and that the customer gets a licence to any background IP built into the deliverables.",
    ],
    ask: ["Who owns the deliverables?", "Does the customer get a licence to the supplier’s background IP?"],
    related: ["license-grant", "indemnification"],
  },
  {
    id: "license-grant",
    title: "Licence grant",
    aka: ["license", "licence", "exclusive license", "non-exclusive", "sublicense", "territory", "field of use", "perpetual", "irrevocable"],
    cuad: "License Grant",
    summary: "Gives one party permission to use the other’s intellectual property, within set limits.",
    what: "The grant sets the scope: exclusive or non-exclusive, the territory and field of use, whether it can be sublicensed or transferred, whether affiliates are covered, and how long it lasts (a term, perpetual, irrevocable).",
    changes: [
      "Exclusive versus non-exclusive decides whether the licensor can license anyone else.",
      "A wider territory or field of use gives the licensee more; a narrower one takes rights away.",
      "Adding “perpetual” or “irrevocable” means the licence survives termination or cannot be withdrawn.",
      "A new right to sublicense lets the licensee pass the rights on.",
    ],
    ask: ["Is it exclusive?", "Where and for what may it be used?", "Can it be sublicensed?", "Does it end with the contract?"],
    related: ["ip-ownership", "exclusivity"],
  },
  {
    id: "exclusivity",
    title: "Exclusivity and non-compete",
    aka: ["non-compete", "noncompete", "exclusive dealing", "competitive restriction", "restrictive covenant"],
    cuad: "Non-Compete",
    summary: "Stops a party from working with competitors, or competing itself, for a time and within an area.",
    what: "These clauses limit who a party may deal with or what it may do. They usually have a scope (products, services), a territory and a duration, sometimes lasting after the contract ends. Some laws limit or refuse to enforce them.",
    changes: [
      "A wider scope, territory or duration restricts the bound party more.",
      "A restriction that now continues after termination lasts longer than the contract itself.",
      "New exceptions, such as for existing customers or acquisitions, loosen the restriction.",
    ],
    ask: ["What exactly is restricted, where and for how long?", "Does it last after the contract ends?"],
    related: ["non-solicitation", "license-grant", "governing-law"],
  },
  {
    id: "non-solicitation",
    title: "Non-solicitation",
    aka: ["no-poach", "no hire", "non-solicit", "solicitation of employees", "solicitation of customers"],
    cuad: "No-Solicit Of Employees",
    summary: "Stops a party from recruiting the other’s staff, or approaching its customers, for a time.",
    what: "A non-solicitation clause can cover employees, contractors or customers. Many exclude hiring through general job adverts that were not aimed at the other party’s people.",
    changes: [
      "A longer period, or covering customers as well as staff, makes the restriction broader.",
      "Removing the general-advert exception can make ordinary hiring a breach.",
    ],
    ask: ["Who is covered, and for how long after the contract ends?"],
    related: ["exclusivity"],
  },
  {
    id: "payment-terms",
    title: "Fees and payment terms",
    aka: ["fees", "price", "pricing", "invoice", "payment", "net 30", "late payment", "interest", "price increase", "set-off"],
    cuad: "Revenue/Profit Sharing",
    summary: "Sets what is paid, when, and what happens if payment is late.",
    what: "Payment terms cover the price or rate, invoicing, how many days the customer has to pay, interest or suspension for late payment, taxes, disputes over invoices, and whether one party may set off amounts it is owed.",
    changes: [
      "A change in a rate, fee or currency changes the cost directly; check whether it applies from now or from a later date.",
      "Fewer days to pay (for example 30 instead of 60) tightens cash flow for the customer.",
      "New late-payment interest, or a new right to suspend service, gives the supplier more leverage.",
      "A new right to raise prices, by index or at will, adds uncertainty; look for a cap.",
    ],
    ask: ["When is each invoice due?", "Can prices change during the term?", "What happens if payment is late?"],
    related: ["most-favoured-nation", "minimum-commitment", "audit-rights"],
  },
  {
    id: "most-favoured-nation",
    title: "Most-favoured-nation pricing",
    aka: ["mfn", "most favored nation", "best price", "price parity"],
    cuad: "Most Favored Nation",
    summary: "Promises a customer prices or terms at least as good as those given to other customers.",
    what: "An MFN clause usually compares like with like (similar volumes and terms) and says what happens when a better deal is found: a price cut, a refund, or a right to the better terms.",
    changes: [
      "Adding an MFN gives the customer protection; removing it takes that away.",
      "A narrower comparison group (for example only customers in the same region) weakens it.",
      "Check whether a better deal must be offered automatically or only on request, and whether it is backdated.",
    ],
    ask: ["Compared with which customers?", "Is the better price applied automatically?"],
    related: ["payment-terms"],
  },
  {
    id: "minimum-commitment",
    title: "Minimum purchase commitment",
    aka: ["minimum commitment", "minimum volume", "take or pay", "shortfall", "volume restriction", "purchase obligation"],
    cuad: "Minimum Commitment",
    summary: "Requires a customer to buy at least a set amount, or pay for the shortfall.",
    what: "The commitment may be a quantity, a spend or a share of the customer’s needs, measured over a period. A shortfall clause says what is owed if the minimum is missed.",
    changes: [
      "A higher minimum, or a shorter measuring period, makes the commitment harder to meet.",
      "A new shortfall payment turns a target into a debt.",
      "Check whether unused amounts roll over, and whether the minimum falls if the supplier fails to deliver.",
    ],
    ask: ["What is the minimum, and over what period?", "What is owed if it is missed?"],
    related: ["payment-terms", "liquidated-damages"],
  },
  {
    id: "liquidated-damages",
    title: "Liquidated damages",
    aka: ["agreed damages", "delay damages", "penalty", "fixed damages"],
    cuad: "Liquidated Damages",
    summary: "Fixes in advance the amount payable for a particular breach, such as a late delivery.",
    what: "Liquidated damages are usually a set amount per day or week of delay, often with a cap. They may be the only remedy for that breach. Courts in some places will not enforce an amount that works as a penalty rather than a genuine estimate of loss.",
    changes: [
      "A higher daily rate, or a higher cap, raises the cost of the breach.",
      "Making them the “sole and exclusive remedy” stops other claims for the same breach.",
    ],
    ask: ["How much, per what period, and up to what cap?", "Are they the only remedy?"],
    related: ["service-levels", "limitation-of-liability"],
  },
  {
    id: "service-levels",
    title: "Service levels and service credits",
    aka: ["sla", "service level agreement", "uptime", "availability", "service credits", "response time", "kpi"],
    cuad: null,
    summary: "Sets measurable performance targets, and what the customer gets when they are missed.",
    what: "Service levels define targets such as availability or response time, how they are measured and reported, and remedies such as service credits. Credits are often capped and may be the customer’s only remedy.",
    changes: [
      "A lower target, such as 99.5% instead of 99.9% availability, allows much more downtime.",
      "New exclusions from the measurement, such as planned maintenance, make the target easier to meet.",
      "Check whether repeated failures give a right to terminate, and whether credits are the sole remedy.",
    ],
    ask: ["How is the target measured?", "What is excluded?", "Can repeated failures end the contract?"],
    related: ["liquidated-damages", "termination-for-cause"],
  },
  {
    id: "warranties",
    title: "Warranties and disclaimers",
    aka: ["warranty", "warranty period", "as is", "disclaimer", "fitness for purpose", "merchantability", "representations"],
    cuad: "Warranty Duration",
    summary: "Promises about the quality of what is supplied, and what the remedy is if it falls short.",
    what: "A warranty states what is promised (for example that goods match their specification), for how long, and the remedy, often repair, replacement or a refund. A disclaimer excludes the promises the law would otherwise imply.",
    changes: [
      "A shorter warranty period, or a narrower promise, gives the buyer less protection.",
      "A remedy limited to repair or replacement can rule out a refund or damages.",
      "A new “as is” disclaimer removes implied promises such as fitness for a particular purpose.",
    ],
    ask: ["What exactly is warranted, and for how long?", "What is the remedy?"],
    related: ["limitation-of-liability", "service-levels"],
  },
  {
    id: "insurance",
    title: "Insurance",
    aka: ["insurance coverage", "general liability insurance", "professional indemnity", "cyber insurance", "additional insured", "certificate of insurance"],
    cuad: "Insurance",
    summary: "Requires a party to carry certain insurance, at set minimum amounts.",
    what: "The clause lists the kinds of cover (such as general liability, professional liability, cyber), the minimum amount per claim or in total, and may require naming the other party as an additional insured or giving certificates of cover.",
    changes: [
      "A lower minimum, or a removed kind of cover, leaves less money behind the indemnities.",
      "“Per occurrence” and “in the aggregate” amounts are not the same; check which one changed.",
    ],
    ask: ["Which kinds of cover, and at what amounts?", "Is the other party an additional insured?"],
    related: ["indemnification", "limitation-of-liability"],
  },
  {
    id: "audit-rights",
    title: "Audit rights and records",
    aka: ["audit", "inspection", "records", "books and records", "record retention"],
    cuad: "Audit Rights",
    summary: "Lets one party check the other’s records, to confirm fees, usage or compliance.",
    what: "An audit clause says what may be checked, how often, with how much notice, who may do it, who pays (often the audited party if a large error is found), and how long records must be kept.",
    changes: [
      "More frequent audits, shorter notice or a longer record-keeping period put more burden on the audited party.",
      "A lower threshold for shifting the audit cost (for example 5% instead of 10% underpayment) favours the auditor.",
    ],
    ask: ["How often, with how much notice?", "Who pays for the audit?", "How long must records be kept?"],
    related: ["payment-terms"],
  },
  {
    id: "force-majeure",
    title: "Force majeure",
    aka: ["act of god", "events beyond control", "pandemic", "epidemic", "supervening event"],
    cuad: null,
    summary: "Excuses a party from performing when events outside its control prevent it.",
    what: "The clause lists qualifying events, says what the affected party must do (give notice, try to reduce the effect), and often lets either party terminate if the event lasts too long. Payment obligations are often excluded.",
    changes: [
      "Adding events, such as pandemics, supplier failure or cyber attacks, excuses more failures.",
      "A shorter period before termination is allowed lets either party leave sooner during a long disruption.",
      "Check whether paying money is ever excused.",
    ],
    ask: ["Which events count?", "After how long can the contract be ended?"],
    related: ["termination-for-cause", "service-levels"],
  },
  {
    id: "data-protection",
    title: "Data protection",
    aka: ["personal data", "privacy", "gdpr", "data processing", "dpa", "security", "data breach", "subprocessor"],
    cuad: null,
    summary: "Sets how personal data is handled, secured and reported if something goes wrong.",
    what: "Data protection terms cover what data is processed and why, security measures, use of subprocessors, international transfers, deadlines for reporting a breach, and deleting or returning data at the end. They often sit in a separate data processing agreement.",
    changes: [
      "A longer breach-notification deadline (for example 72 hours instead of 24) delays what the customer learns.",
      "New rights to use subprocessors, or to transfer data abroad, widen where the data goes.",
      "Check whether data-breach losses are inside or outside the liability cap.",
    ],
    ask: ["How fast must a breach be reported?", "Who else may process the data, and where?"],
    related: ["confidentiality", "limitation-of-liability"],
  },
  {
    id: "notices",
    title: "Notices",
    aka: ["notice", "notice address", "email notice", "written notice", "deemed delivery"],
    cuad: null,
    summary: "Says how formal notices must be sent and when they count as received.",
    what: "A notices clause gives each party’s address and contact, the allowed methods (post, courier, email) and when a notice is deemed received, for example two days after posting.",
    changes: [
      "A new address or contact must be used for notices to count; an old one may no longer work.",
      "Allowing or removing email changes how quickly and easily a notice can be given.",
      "A longer deemed-delivery period pushes back the start of any notice period, such as a cure period.",
    ],
    ask: ["Where, and how, must notices be sent?", "When does a notice count as received?"],
    related: ["termination-for-cause", "renewal"],
  },
  {
    id: "shall-may",
    title: "Shall, will, must and may",
    aka: ["shall", "may", "must", "will", "obligation", "discretion", "best efforts", "reasonable efforts", "commercially reasonable"],
    cuad: null,
    summary: "Small words that decide whether something is a duty or a choice.",
    what: "“Shall” and “must” create a duty. “May” gives a choice. “Will” is often read as a duty but can be ambiguous. Effort standards, from “best efforts” to “commercially reasonable efforts” to “reasonable efforts”, set how hard a party must try, and courts read them differently.",
    changes: [
      "“Shall” to “may” turns an obligation into an option; the reverse creates a new duty.",
      "A move from “best efforts” to “reasonable efforts” usually lowers the standard.",
      "Adding “not” or “unless” can reverse a sentence: read the whole sentence in both versions.",
    ],
    ask: ["Who must do what, and what happens if they don’t?"],
    related: ["warranties"],
  },
  {
    id: "post-termination",
    title: "Effects of termination",
    aka: ["survival", "transition", "exit assistance", "post-termination services", "wind down", "return of materials"],
    cuad: "Post-Termination Services",
    summary: "Says what happens when the contract ends: what survives, what is paid and how the work is handed over.",
    what: "This clause lists the terms that survive termination (such as confidentiality and liability), final payments and refunds, return of materials and data, and any transition help the supplier must give, often for a fee.",
    changes: [
      "Removing a term from the survival list ends it with the contract.",
      "Shorter or removed transition assistance makes it harder to move to another supplier.",
      "Check refunds of prepaid fees, and whether termination fees apply.",
    ],
    ask: ["Which terms survive?", "What help is given to move to another supplier?"],
    related: ["termination-for-convenience", "data-protection"],
  },
];

const WORD = /[a-z0-9$%]+/g;
const STOP = new Set(["a", "an", "the", "of", "to", "and", "or", "in", "on", "for", "what", "is", "does", "do", "how", "when", "this", "that", "it", "my", "with", "clause", "clauses", "contract", "mean", "means", "changed", "change", "changes", "about", "check"]);

function words(text) {
  return (String(text).toLowerCase().match(WORD) ?? []).filter((w) => !STOP.has(w));
}

/** The page URL of one note, from a base URL such as the site's root. */
export function noteUrl(id, base) {
  return new URL(`./#${id}`, base).href;
}

/** A short form of a note, for search results. */
export function brief(note, base) {
  return { id: note.id, title: note.title, summary: note.summary, url: noteUrl(note.id, base) };
}

/** The whole note, as plain data. */
export function full(note, base) {
  return {
    id: note.id, title: note.title, also_called: note.aka, summary: note.summary, what_it_does: note.what,
    when_it_changes: note.changes, questions_to_ask: note.ask,
    related: note.related.map((id) => NOTES.find((n) => n.id === id)).filter(Boolean).map((n) => ({ id: n.id, title: n.title })),
    cuad_category: note.cuad, url: noteUrl(note.id, base),
    disclaimer: "General information, not legal advice.",
  };
}

/**
 * Find notes for a question or a clause name. Titles and other names count most.
 *
 * :return: Up to `limit` notes, best first, each with its score.
 */
export function searchNotes(query, limit = 5) {
  const q = String(query ?? "").toLowerCase().trim();
  const terms = words(q);
  if (!terms.length) return [];
  const scored = NOTES.map((note) => {
    let score = 0;
    const title = note.title.toLowerCase();
    if (q.includes(title) || title.includes(q)) score += 12;
    for (const name of note.aka) {
      if (q.includes(name)) score += 8 + name.split(" ").length;
    }
    const head = new Set(words(`${note.title} ${note.aka.join(" ")} ${note.cuad ?? ""}`));
    const body = new Set(words(`${note.summary} ${note.what} ${note.changes.join(" ")}`));
    for (const t of terms) {
      if (head.has(t)) score += 3;
      else if (body.has(t)) score += 1;
    }
    return { note, score };
  }).filter((s) => s.score >= 3);
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

/** Check a note id the way every action does. */
export function findNote(id) {
  const note = NOTES.find((n) => n.id === id);
  return note
    ? { ok: true, note }
    : { ok: false, reason: `There is no note "${String(id).slice(0, 60)}". Search first, and use an id from the results.`, valid_ids: NOTES.map((n) => n.id) };
}
