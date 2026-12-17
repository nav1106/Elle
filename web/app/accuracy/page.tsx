import Link from "next/link";
import Logo from "@/components/Logo";
import results from "@/lib/eval-results.json";
import styles from "@/components/SecurityReport.module.css";

export const metadata = {
  title: "Accuracy — Elle",
  description: "How often Elle finds a change, cites the right sentence and names the change correctly, on 187 labelled edits in 16 contract pairs, 14 of them real contracts.",
};

type Totals = (typeof results)["summary"]["synthetic_edits"];

/** Cases built on Elle's own synthetic demo agreement, not on a real contract. */
const DEMO = new Set(["demo_msa", "msa_paraphrase"]);

const pct = (x: number) => `${Math.round(x * 1000) / 10}%`.replace(".0%", "%");
const share = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "n/a");

/** Plain names for the eval's case ids. */
const CASES: Record<string, string> = {
  demo_msa: "Elle’s demo services agreement (synthetic)",
  consulting: "Consulting agreement",
  distributor: "Distributor agreement",
  hosting: "Web hosting agreement",
  license: "Licence agreement",
  manufacturing: "Manufacturing agreement",
  msa_paraphrase: "Demo agreement, reworded clauses",
  outsourcing: "Outsourcing agreement",
  services: "Services agreement",
  supply: "Supply agreement",
  edentify_marketing: "Edentify marketing agreement",
  fhlb_services: "FHLB services agreement",
  hoku_supply: "Hoku supply agreement",
  neuronetics_consulting: "Neuronetics consulting agreement",
  tactical_agency: "Tactical agency agreement",
  tlgy_collaboration: "TLGY collaboration agreement",
};

function Verdict({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return <span className={styles.verdict} data-tone={ok ? "good" : "bad"}>{children}</span>;
}

function Row({ label, t, note }: { label: string; t: Totals; note: string }) {
  return (
    <tr>
      <th scope="row">{label}<span className={styles.sub}>{note}</span></th>
      <td className="num">{t.labelled_edits}</td>
      <td className="num">{pct(t.change_detection_recall)}</td>
      <td className="num">{pct(t.citation_accuracy)}</td>
      <td className="num">{pct(t.type_accuracy)}</td>
      <td className="num">{pct(t.false_found_rate)}</td>
    </tr>
  );
}

export default function Accuracy() {
  const s = results.summary;
  const reported = results.cases.reduce((a, c) => a + c.reported, 0);
  const falseFinds = results.cases.reduce((a, c) => a + c.false_finds, 0);
  const realCases = results.cases.filter((c) => c.real);
  const scripted = results.cases.filter((c) => !c.real);
  const demos = scripted.filter((c) => DEMO.has(c.name)).length;

  return (
    <div className={styles.page}>
      <header className={styles.nav}>
        <Logo />
        <nav className={styles.navLinks} aria-label="Elle">
          <Link href="/security">Firewall results</Link>
          <Link href="/compare">Compare documents</Link>
        </nav>
      </header>

      <main className={styles.main}>
        <div className={styles.prose}>
          <h1 className={styles.title}>How often Elle gets a change right.</h1>
          <p className={styles.lede}>
            We labelled {s.labelled_edits} changes in {results.cases.length} pairs of contracts, {results.cases.length - demos} of
            them real, then checked Elle
            against every one: did it find the change, did it point at the right sentence in both versions, and did it
            say what kind of change it is. Every miss is listed below. The numbers come from the last run of the eval
            ({results.generated}), written to this page by the eval itself.
          </p>
        </div>

        <section className={styles.section} aria-labelledby="score">
          <h2 id="score">The results</h2>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Contracts</th><th scope="col">Changes</th><th scope="col">Found</th>
                  <th scope="col">Cited right</th><th scope="col">Right type</th><th scope="col">False finds</th>
                </tr>
              </thead>
              <tbody>
                <Row label="Real amendments (SEC EDGAR)" t={s.real_edgar_amendments}
                  note={`${realCases.length} original and amended-and-restated pairs, labelled by hand from an independent word diff, not from Elle’s output.`} />
                <Row label="Scripted edits (CUAD contracts and Elle’s demo)" t={s.synthetic_edits}
                  note={`${scripted.length - demos} real CUAD contracts and ${demos} versions of Elle’s synthetic demo: amounts, dates, “shall” to “may”, negations, clauses moved, renamed, split and merged.`} />
                <Row label="All" t={s} note={`${falseFinds} of the ${reported} changes Elle reported matched no labelled edit.`} />
              </tbody>
            </table>
          </div>
          <div className={`${styles.prose} ${styles.after}`}>
            <ul>
              <li><strong>Found:</strong> one of Elle’s changes overlaps the labelled edit.</li>
              <li><strong>Cited right:</strong> the highlighted sentence in both versions is the edit itself, not the whole clause around it (at most three times the edit’s length, plus 80 characters).</li>
              <li><strong>Right type:</strong> Elle called it what it is, such as moved, added or modified, and paired the right clauses.</li>
              <li><strong>False finds:</strong> changes Elle reported that match no labelled edit. Cosmetic noise, such as filing headers and page footers, is labelled as optional: reporting it is neither a miss nor a false find.</li>
              <li><strong>Control:</strong> each scripted contract is also compared with a copy of itself with the lines re-wrapped. Elle reported {s.control_false_finds} changes there.</li>
            </ul>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="misses">
          <h2 id="misses">Every miss</h2>
          <div className={styles.prose}>
            <p>
              Elle found every labelled change. These {results.misses.length} it found but cited too broadly, or named
              wrongly. Most are in Hoku’s heavily rewritten opening, where one long paragraph in version 1 became several
              in version 2. When Elle can’t pair a change confidently it says “changed, unclear how” instead of guessing.
            </p>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr><th scope="col">Contract and edit</th><th scope="col">Version 1</th><th scope="col">Version 2</th><th scope="col">Elle</th></tr></thead>
              <tbody>
                {results.misses.map((m, i) => (
                  <tr key={i}>
                    <th scope="row">{CASES[m.case] ?? m.case}<span className={styles.sub}>{m.note ?? m.kind.replace(/_/g, " ")}</span></th>
                    <td className={styles.msg}>{m.v1 || "—"}</td>
                    <td className={styles.msg}>{m.v2 || "—"}</td>
                    <td>
                      <Verdict ok={m.detected}>Found</Verdict>{" "}
                      <span className={styles.sub}>
                        {!m.cited && "Cited too broadly. "}{!m.typed && `Called it ${m.got.join(" and ")}.`}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="cases">
          <h2 id="cases">By contract</h2>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr><th scope="col">Contract</th><th scope="col">Clauses</th><th scope="col">Changes</th><th scope="col">Found</th><th scope="col">Cited right</th><th scope="col">Right type</th><th scope="col">False finds</th></tr>
              </thead>
              <tbody>
                {results.cases.map((c) => (
                  <tr key={c.name}>
                    <th scope="row">{CASES[c.name] ?? c.name}<span className={styles.sub}>{c.real ? "Real amendment, SEC EDGAR" : DEMO.has(c.name) ? "Synthetic demo" : "Scripted edits, CUAD"}</span></th>
                    <td className="num">{c.clauses_v1}</td>
                    <td className="num">{c.edits}</td>
                    <td className="num">{share(c.detected, c.edits)}</td>
                    <td className="num">{share(c.cited, c.edits)}</td>
                    <td className="num">{share(c.typed, c.edits)}</td>
                    <td className="num">{c.false_finds} of {c.reported}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <details className={styles.more}>
            <summary>By kind of edit ({results.kinds.length} kinds)</summary>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead><tr><th scope="col">Edit</th><th scope="col">Changes</th><th scope="col">Found</th><th scope="col">Cited right</th><th scope="col">Right type</th></tr></thead>
                <tbody>
                  {results.kinds.map((k) => (
                    <tr key={k.kind}>
                      <th scope="row">{k.kind.replace(/_/g, " ")}</th>
                      <td className="num">{k.n}</td>
                      <td className="num">{share(k.detected, k.n)}</td>
                      <td className="num">{share(k.cited, k.n)}</td>
                      <td className="num">{share(k.typed, k.n)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </section>

        <section className={styles.section} aria-labelledby="model">
          <h2 id="model">Where the AI model comes in</h2>
          <div className={styles.prose}>
            <p>
              The scores above come from code alone: Elle lines up the clauses, diffs each pair and cites the spans
              without any AI model. A model, when one is turned on, only words the explanation of a change, so it can’t
              change what is found or cited. Before an explanation is shown, code checks that every number and quote in
              it appears in the cited sentences; if not, Elle shows its own rule-based wording instead.
            </p>
            <p>
              In a recorded run with a small local model (Llama 3, 8B, December 2026), the check rejected 13 of 162
              explanations. We then read all 101 distinct explanations shown on labelled changes: 81% correct, 15% partly
              right and 4% wrong, with the wrong ones in dense real amendments. Two of the four were fixed afterwards.
              Those figures are recorded, not recomputed on this page: the full table is in <code>backend/eval/LLM_REPORT.md</code>.
            </p>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="limits">
          <h2 id="limits">What this doesn’t prove</h2>
          <div className={styles.prose}>
            <ul>
              <li>{results.cases.length} contract pairs is a small set, all in English, read as text. Scanned PDFs and complex tables add parsing errors these numbers don’t include.</li>
              <li>We wrote the labels and the edit script ourselves. The real amendments were labelled from an independent word diff, before looking at Elle’s output, but not by an outside reviewer.</li>
              <li>The TLGY pair is labelled per paragraph, so its 100% is a gentler test than the hand-cut pairs.</li>
              <li>Elle’s rules were improved on these contracts, so new contracts will probably score lower. New pairs added later have found real bugs; each was fixed and the pair kept in the set.</li>
            </ul>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="run">
          <h2 id="run">Run it yourself</h2>
          <div className={styles.prose}>
            <p>The contracts and labels are in <code>backend/eval/</code>, with their sources. From the repository’s <code>backend</code> folder:</p>
          </div>
          <pre className={styles.code}>{`python -m eval.run_eval --report
python -m eval.run_eval --json ../web/lib/eval-results.json`}</pre>
        </section>
      </main>
    </div>
  );
}
