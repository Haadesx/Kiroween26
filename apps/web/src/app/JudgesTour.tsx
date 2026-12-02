import styles from './JudgesTour.module.css';
import type { TourFacts } from '../trace/tourFacts';

interface JudgesTourProps {
  repoUrl: string;
  fixturesUrl: string;
  /** False until a fixed-task trace is bundled, so the tour never promises a replay that is absent. */
  fixedTraceBundled: boolean;
  /**
   * Step numbers read out of the bundled cursed trace. Null when that trace has no trap finding,
   * in which case the tour quotes no numbers rather than numbers that describe a different
   * recording.
   */
  trap: TourFacts | null;
}

/**
 * A disclosure, not a modal: closed by default so it never pushes the replay below the fold,
 * and native <details> gives keyboard and screen-reader behaviour for free.
 *
 * The trap step is described from the trace, not from memory: the golden cursed recording has
 * five steps and enters the dialog at step 2, so a hard-coded "step 6" would be a promise the
 * shipped trace cannot keep.
 */
export function JudgesTour({ repoUrl, fixturesUrl, fixedTraceBundled, trap }: JudgesTourProps) {
  return (
    // Open on load: the tour is the first thing a judge should read, and a closed disclosure is
    // invisible to someone who does not know it is there. Native <details> still lets them close it.
    <details className={styles.tour} data-testid="judges-tour" open>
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
          {trap === null ? (
            <>
              Somewhere in the replay focus enters the <strong>Join the Coven</strong> dialog and never comes back out.
              The findings panel names it a keyboard trap and explains why.
            </>
          ) : (
            <>
              {trap.enterStep === null ? (
                <>At some point focus enters the </>
              ) : (
                <>At step {trap.enterStep} focus enters the </>
              )}
              <strong>{trap.trapContainer}</strong> dialog and never comes back out
              {trap.escapeStep !== null && trap.escapeName !== null ? (
                <>
                  : the Escape at step {trap.escapeStep} leaves focus on <strong>{trap.escapeName}</strong> inside it
                </>
              ) : null}
              . The findings panel names it a keyboard trap and explains why.
            </>
          )}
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
