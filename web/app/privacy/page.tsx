import Link from "next/link";
import Logo from "@/components/Logo";
import styles from "./privacy.module.css";

export const metadata = {
  title: "Privacy — Elle",
  description: "What Elle keeps, for how long, and how to delete it.",
};

const UPDATED = "10 December 2026";

export default function Privacy() {
  return (
    <div className={styles.page}>
      <header className={styles.nav}>
        <Logo />
        <Link href="/compare" className={styles.back}>Compare documents</Link>
      </header>

      <main className={styles.main}>
        <p className={styles.kicker}>PRIVACY</p>
        <h1 className={styles.title}>What Elle keeps, and for how long.</h1>
        <p className={styles.lede}>
          Elle compares two versions of a contract and explains what changed. This page says what that
          involves for your data, in plain words. Last updated {UPDATED}.
        </p>

        <section className={styles.section} aria-labelledby="anon">
          <h2 id="anon">Comparing without an account</h2>
          <p>
            The two files you upload are read on our server, compared, and the result is sent back to your
            browser. Nothing is saved: no copy of the files, the text or the result is kept once the
            comparison is done.
          </p>
        </section>

        <section className={styles.section} aria-labelledby="account">
          <h2 id="account">When you sign in</h2>
          <p>Signing in is optional. If you do, Elle keeps:</p>
          <ul>
            <li><strong>Your account:</strong> your email address and a user ID. If you sign in with Google, Google also shares your name and profile picture; Elle doesn’t use them.</li>
            <li><strong>Your documents:</strong> each version you add, its file name, the original file and the text read from it, so you can see it again later.</li>
            <li><strong>Your comparisons:</strong> the list of changes between two versions, with the cited sentences, so your history stays available.</li>
          </ul>
          <p>
            Only you can see them. Each account has a storage limit; Elle doesn’t read your documents for any
            other purpose, sell them, or use them to train models.
          </p>
        </section>

        <section className={styles.section} aria-labelledby="explain">
          <h2 id="explain">How changes are explained</h2>
          <p>
            Changes are found and explained by fixed rules running on Elle’s server. The comparison page
            does not send your documents to an AI model provider.
          </p>
        </section>

        <section className={styles.section} aria-labelledby="assistant">
          <h2 id="assistant">If you use the assistant</h2>
          <p>
            The assistant on <strong>/assistant</strong> runs in your browser with the AI provider and key you
            choose in its settings. Your messages, and the contract text the assistant reads to answer you,
            go from your browser to that provider, under its own privacy policy. Elle never sees your key and
            does not pay for or log these calls. Your key is saved in your browser until you delete it in the
            assistant’s settings. Don’t use it with confidential contracts unless you trust that provider
            with them.
          </p>
          <p>
            Signed in, the assistant stays off for your account until you agree to its terms. You can withdraw
            on the assistant page at any time; the agreement is stored in your browser. Even then, the
            assistant can’t read your saved documents unless you turn on <strong>Let the assistant read my
            saved documents</strong> above its chat. That switch is off until you turn it on. While it’s on, the
            assistant can list, search and open your library when you ask, and the text it reads goes to your AI
            provider too. Turn it off at any time; the choice is stored in your browser.
          </p>
        </section>

        <section className={styles.section} aria-labelledby="mcp">
          <h2 id="mcp">Elle’s MCP server</h2>
          <p>
            Other AI tools can use Elle’s comparison and firewall through its MCP server at{" "}
            <strong>/mcp</strong>. It has no sign-in and never reads anyone’s account. Text sent to it is
            compared by Elle’s server and returned; it isn’t saved and isn’t sent to an AI model provider.
          </p>
        </section>

        <section className={styles.section} aria-labelledby="keep">
          <h2 id="keep">How long it’s kept, and deleting it</h2>
          <p>
            Saved documents and comparisons stay until you delete them. You can delete a single comparison,
            a version or a whole document at any time. <strong>Account → Delete account</strong> removes
            everything, including your sign-in, straight away; it can’t be undone.
          </p>
        </section>

        <section className={styles.section} aria-labelledby="who">
          <h2 id="who">Who runs the parts</h2>
          <ul>
            <li><strong>Vercel</strong> serves the website.</li>
            <li><strong>Render</strong> runs the server that reads and compares documents.</li>
            <li><strong>Supabase</strong> handles sign-in and stores your account, documents and comparisons.</li>
            <li><strong>Google</strong> confirms who you are, only if you choose “Continue with Google”.</li>
          </ul>
          <p>
            Each of them may keep short-term technical logs, such as IP addresses and request times, under
            its own privacy policy.
          </p>
        </section>

        <section className={styles.section} aria-labelledby="cookies">
          <h2 id="cookies">Cookies and tracking</h2>
          <p>
            Elle has no ads, analytics or tracking. When you sign in, your browser stores a sign-in token so
            you stay signed in; signing out removes it. If you give the assistant an AI provider key, your
            browser stores it too, until you delete it in the assistant’s settings.
          </p>
        </section>

        <section className={styles.section} aria-labelledby="care">
          <h2 id="care">Before you upload</h2>
          <p>
            Elle is a demo built and tested on public contracts. Don’t upload documents you aren’t allowed
            to share with a hosted service.
          </p>
        </section>
      </main>
    </div>
  );
}
