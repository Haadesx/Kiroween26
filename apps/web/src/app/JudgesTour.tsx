import styles from './JudgesTour.module.css';

interface JudgesTourProps {
  repoUrl: string;
  fixturesUrl: string;
  /** False until a fixed-task trace is bundled, so the tour never promises a replay that is absent. */
  fixedTraceBundled: boolean;
}

/**
 * A disclosure, not a modal: closed by default so it never pushes the replay below the fold,
 * and native <details> gives keyboard and screen-reader behaviour for free.
 */
export function JudgesTour({ repoUrl, fixturesUrl, fixedTraceBundled }: JudgesTourProps) {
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
          {fixedTraceBundled ? (
            <>
              Press <strong>Show fix</strong> to replay the fixed recording, where the same journey finishes with the
              keyboard alone.
            </>
          ) : (
            <>
              Press <strong>Show fix</strong> to switch to the fixed checkout. Its recording is not bundled in this
              build yet, so the panel says so; <strong>Try it yourself</strong> opens the fixed fixture.
            </>
          )}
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
