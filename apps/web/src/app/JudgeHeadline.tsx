import styles from './JudgeHeadline.module.css';
import type { RecordedOutcome } from '../trace/judgeOutcome';

interface JudgeHeadlineProps {
  /** Verdict for the cursed recording: the page the judge is being asked to care about. */
  cursed: RecordedOutcome;
  /** Verdict for the fixed recording, when one is bundled. */
  fixed: RecordedOutcome | null;
  /** True while the fixed task is selected, so the fixed result sits next to the cursed one. */
  showingFixed: boolean;
  /** The noun the automated-check line names: our test shop, or any other page. Null when no automated check is recorded for this page. */
  automatedOn: 'checkout' | 'page' | null;
}

/**
 * One sentence per outcome, in words a customer would use. A completion says the order finishes
 * (and in how many key presses); a trap or a blocked goal says it does not, quoting the keys only
 * when the recording actually has a replay; an empty finding list says nothing conclusive rather
 * than inventing a verdict.
 */
function keyboardVerdict(outcome: RecordedOutcome): string {
  if (outcome.kind === 'completed') {
    return outcome.keys === null
      ? 'A keyboard user can place an order.'
      : `A keyboard user can place an order: it takes ${outcome.keys} key presses.`;
  }
  if (outcome.kind === 'trap' || outcome.kind === 'blocked') {
    const stuck =
      outcome.kind === 'trap' && outcome.keys !== null ? `: they are stuck after ${outcome.keys} key presses` : '';
    return `A keyboard user still can't place an order${stuck}.`;
  }
  return 'No recorded result for this task yet.';
}

/**
 * The one line a judge reads in the first ten seconds, above the controls.
 *
 * The keyboard sentence is derived from the bundled trace (`recordedOutcome`). The automated-check
 * sentence is scoped to what the test-page gate actually checks: no **serious** problems that an
 * automated accessibility checker can find — not "no problems of any kind", which nothing in this
 * repo measures.
 */
export function JudgeHeadline({ cursed, fixed, showingFixed, automatedOn }: JudgeHeadlineProps) {
  const fixedLine =
    showingFixed && fixed !== null && fixed.kind === 'completed' && fixed.keys !== null
      ? `With the fix, the same task finishes in ${fixed.keys} key presses.`
      : null;

  return (
    // Two plain sentences, each its own line: the automated check first, the keyboard result under
    // it. The paper card around them is decoration; the words carry the verdict.
    <div className={styles.hero} data-testid="judge-headline">
      {automatedOn === null ? null : (
        <p className={styles.pass}>
          An automated accessibility checker finds no serious problems on this{' '}
          {automatedOn === 'checkout' ? 'checkout' : 'page'}.
        </p>
      )}
      <p className={styles.fail}>{keyboardVerdict(cursed)}</p>
      {fixedLine === null ? null : (
        <p className={styles.fixed} data-testid="judge-headline-fixed">
          {fixedLine}
        </p>
      )}
    </div>
  );
}

/** Exported for the tests that pin each verdict branch. */
export { keyboardVerdict };
