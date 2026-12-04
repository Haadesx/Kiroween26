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
        <li>Choose Cursed Checkout from the list.</li>
        <li>
          Press <strong>Play</strong> and watch the steps, or step through with the arrow keys.
        </li>
        <li>
          {trap === null ? (
            <>
              At some step the keyboard enters the <strong>Join the Coven</strong> popup and never gets out. Findings
              names this a keyboard trap and says why.
            </>
          ) : (
            <>
              {trap.enterStep === null ? (
                <>At some step the keyboard enters the </>
              ) : (
                <>At step {trap.enterStep} the keyboard enters the </>
              )}
              <strong>{trap.trapContainer}</strong> popup and never gets out
              {trap.escapeStep !== null && trap.escapeName !== null ? (
                <>
                  ; even Escape at step {trap.escapeStep} leaves it on <strong>{trap.escapeName}</strong>
                </>
              ) : null}
              . Findings names this a keyboard trap.
            </>
          )}
        </li>
        <li>
          {fixedTraceBundled ? (
            <>
              Press <strong>Show fix</strong> to replay the fixed shop, where the same task finishes with the keyboard
              alone.
            </>
          ) : (
            <>
              Press <strong>Show fix</strong> to switch to the fixed checkout. Its recording is not in this build yet,
              so the panel says so; <strong>Try it yourself</strong> opens the fixed page.
            </>
          )}
        </li>
      </ol>
      <p className={styles.links}>
        <a href={repoUrl}>Source on GitHub</a>
        <span aria-hidden="true"> · </span>
        <a href={fixturesUrl}>Test pages</a>
      </p>
    </details>
  );
}
