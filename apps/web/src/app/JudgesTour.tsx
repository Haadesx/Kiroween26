import styles from './JudgesTour.module.css';

/**
 * A disclosure, not a modal: closed by default so it never pushes the replay below the fold,
 * and native <details> gives keyboard and screen-reader behaviour for free.
 */
export function JudgesTour({ repoUrl, fixturesUrl }: { repoUrl: string; fixturesUrl: string }) {
  return (
    <details className={styles.tour} data-testid="judges-tour">
      <summary className={styles.summary}>For judges: 60-second tour</summary>
      <ol className={styles.steps}>
        <li>
          Pick <strong>Cursed Checkout</strong> in the task picker. Nothing loads: the recording is bundled.
        </li>
        <li>
          Press <strong>Summon</strong> and watch the trace list advance one keystroke at a time, or step by hand with
          the arrow keys.
        </li>
        <li>
          Around step 6 focus enters the <strong>Join the Coven</strong> dialog and never comes back out. The findings
          panel names it a keyboard trap and explains why.
        </li>
        <li>
          Press <strong>Show fix</strong> to replay the fixed recording, where the same journey finishes with the
          keyboard alone.
        </li>
      </ol>
      <p className={styles.links}>
        <a href={repoUrl}>Source on GitHub</a>
        <span aria-hidden="true"> · </span>
        <a href={fixturesUrl}>Live fixtures</a>
      </p>
    </details>
  );
}
