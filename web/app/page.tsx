import Link from "next/link";
import Arrow from "@/components/Arrow";
import Logo from "@/components/Logo";
import ScanElephant from "@/components/ScanElephant";
import HeroActions from "@/components/HeroActions";
import Reveal from "@/components/Reveal";
import AccountLink from "@/components/AccountLink";
import SlideStack from "@/components/SlideStack";
import styles from "./page.module.css";

export default function Home() {
  return (
    <>
      <header className={styles.nav}>
        <Logo />
        <nav aria-label="Primary" className={styles.links}>
          <a href="#how">How it works</a>
          <a href="#honest">Honest answers</a>
          <a href="/assistant">Ask the agent</a>
          <AccountLink className={styles.navAccount} />
          <Link href="/compare" className={styles.navCta}>Compare</Link>
        </nav>
      </header>

      <SlideStack className={styles.stack}>
        <section data-slide className={`${styles.slide} ${styles.hero}`} aria-labelledby="hero-title">
          <div className={styles.heroCopy}>
            <h1 id="hero-title" className={styles.display}>
              <span className={styles.line}><span>EVERY</span></span>
              <span className={styles.line}><span>CHANGE,</span></span>
              <span className={styles.line}><span>CITED.</span></span>
            </h1>
            <p className={styles.lede}>
              Elle compares two versions of a contract and explains what changed, pointing at the exact
              sentence in each. When the evidence is thin, Elle says so instead of guessing.
            </p>
            <HeroActions />
          </div>
          <ScanElephant className={styles.elephant} />
        </section>

        <section data-slide id="how" className={`${styles.slide} ${styles.how}`} aria-labelledby="how-title">
          <div className={styles.howHead}>
            <h2 id="how-title" className={styles.h2}>Elle reads like a clerk, not a chatbot.</h2>
            <p className={styles.sub}>
              Most of the work is deterministic. Clauses are matched and diffed before any model is involved,
              so every citation is exact by construction.
            </p>
          </div>

          <div className={styles.howGrid}>
            <Reveal className={styles.sheet} aria-label="Example: liability cap change, synthetic contract">
              <div className={styles.sheetHead}>
                <span className="num">&sect; 7.2 &rarr; &sect; 8.2</span>
                <span>Limitation of Liability</span>
              </div>
              <p className={styles.sheetLine}>
                <span className={styles.ver} data-v="1">V1</span>
                Each party&rsquo;s total liability under this Agreement shall not exceed <span className={styles.nw}>$<mark className={styles.del}>1,000,000</mark>.</span>
              </p>
              <p className={styles.sheetLine}>
                <span className={styles.ver} data-v="2">V2</span>
                Each party&rsquo;s total liability under this Agreement shall not exceed <span className={styles.nw}>$<mark className={styles.ins}>500,000</mark>.</span>
              </p>
              <div className={styles.verdict}>
                <span className={styles.badge}>MODIFIED</span>
                <p>Amount changed from $1,000,000 to $500,000.</p>
                <p className={styles.cites}><span>cites v1 &sect;7.2, chars 2,035&ndash;2,044</span><span>v2 &sect;8.2, chars 2,483&ndash;2,490</span></p>
              </div>
              <p className={styles.synthetic}>Synthetic demo contract</p>
            </Reveal>

            <ol className={styles.steps}>
              <li>
                <h3>Align</h3>
                <p>Clauses are matched by heading and number. Moved or renamed clauses are found by similarity, and each match carries a confidence score.</p>
              </li>
              <li>
                <h3>Diff</h3>
                <p>Each matched pair is compared word by word. Reflowed lines and renumbered cross-references don&rsquo;t count as changes.</p>
              </li>
              <li>
                <h3>Explain</h3>
                <p>A model only describes what the diff found, using the two cited sentences. Any number it mentions must appear in them, or Elle falls back to plain rules.</p>
              </li>
            </ol>
          </div>
        </section>

        <section data-slide id="honest" className={`${styles.slide} ${styles.honest}`} aria-labelledby="honest-title">
          <h2 id="honest-title" className={styles.h2}>When Elle isn&rsquo;t sure, it says so.</h2>
          <div className={styles.ledger} role="list">
            <div className={styles.entry} role="listitem">
              <span className={styles.badge} data-k="found">CHANGED</span>
              <p className={styles.entryText}>Period changed from thirty (30) days to forty-five (45) days.</p>
              <p className={styles.entryWhy}>Both spans cited. The diff is small and the clause matched by heading.</p>
            </div>
            <div className={styles.entry} role="listitem">
              <span className={styles.badge} data-k="unclear">UNCLEAR HOW</span>
              <p className={styles.entryText}>Intellectual Property changed, but it&rsquo;s unclear how: only 20% of the wording survived.</p>
              <p className={styles.entryWhy}>Too much was rewritten for a word diff to be honest. Elle shows both clauses side by side instead of summarising.</p>
            </div>
            <div className={styles.entry} role="listitem">
              <span className={styles.badge} data-k="missing">NOT FOUND</span>
              <p className={styles.entryText}>Non-Solicitation is in v1 but was not found in v2.</p>
              <p className={styles.entryWhy}>No clause in v2 matches it by heading, number or wording.</p>
            </div>
          </div>
        </section>

        <div data-slide className={`${styles.slide} ${styles.end}`}>
          <section className={styles.close} aria-labelledby="close-title">
            <h2 id="close-title" className={styles.closeTitle}>Two versions in.<br />Every change out.</h2>
            <div className={styles.closeRow}>
              <Link href="/compare" className="btn">Compare versions</Link>
              <Link href="/compare?demo=1" className="btn-ghost">Try the demo pair <Arrow className="arrow" /></Link>
              <a href="/assistant" className="btn-ghost">Ask the agent <Arrow className="arrow" /></a>
            </div>
          </section>
          <footer className={styles.foot}>
            <Logo />
            <p>Built and tested on public contracts only. Don&rsquo;t upload client documents to a free model tier.</p>
            <nav className={styles.footLinks} aria-label="About Elle">
              <Link href="/accuracy" className={styles.footLink}>Accuracy</Link>
              <Link href="/security" className={styles.footLink}>Firewall results</Link>
              <Link href="/privacy" className={styles.footLink}>Privacy</Link>
            </nav>
          </footer>
        </div>
      </SlideStack>
    </>
  );
}
