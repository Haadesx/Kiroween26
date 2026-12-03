import styles from './JudgeHeadline.module.css';
import type { RecordedOutcome } from '../trace/judgeOutcome';

interface JudgeHeadlineProps {
  /** Verdict for the cursed recording: the page the judge is being asked to care about. */
  cursed: RecordedOutcome;
  /** Verdict for the fixed recording, when one is bundled. */
  fixed: RecordedOutcome | null;
  /** True while the fixed task is selected, so the fixed result sits next to the cursed one. */
  showingFixed: boolean;
}

/**
 * One sentence per outcome, so the strip can never claim two things at once. A completion says
 * the order finishes (and in how many keys); a trap or a blocked goal says it does not, quoting
 * the keys only when the recording actually has a replay; an empty finding list says nothing
 * conclusive rather than inventing a verdict.
 */
function keyboardVerdict(outcome: RecordedOutcome): string {
  if (outcome.kind === 'completed') {
    return outcome.keys === null ? '✓ the order completes' : `✓ the order completes in ${outcome.keys} keys`;
  }
  if (outcome.kind === 'trap' || outcome.kind === 'blocked') {
    const keys = outcome.kind === 'trap' && outcome.keys !== null ? ` — stuck after ${outcome.keys} keys` : '';
    return `✗ can't place an order${keys}`;
  }
  return '? no recorded outcome captured for this task';
}

/**
 * The one line a judge reads in the first ten seconds, above the controls.
 *
 * The verdict half is derived from the bundled trace (`recordedOutcome`). The axe half is
 * deliberately scoped to what the fixture gate actually checks: zero **serious or critical**
 * WCAG A/AA violations, which their own suite re-runs — not "zero violations of everything",
 * which nothing in this repo measures.
 */
export function JudgeHeadline({ cursed, fixed, showingFixed }: JudgeHeadlineProps) {
  const fixedLine =
    showingFixed && fixed !== null && fixed.kind === 'completed' && fixed.keys !== null
      ? `✓ Fixed: Task completed in ${fixed.keys} keys`
      : null;

  return (
    // Same words as before, split into spans so each half can be set: the eyebrow in small caps
    // over the big serif line. `textContent` is unchanged, which is what the tests pin.
    <p className={styles.hero} data-testid="judge-headline">
      <span className={styles.eyebrow}>This checkout:</span>{' '}
      <span className={styles.pass}>axe ✓ 0 serious/critical WCAG A/AA violations</span>
      <span className={styles.sep}> · </span>
      <span className={styles.fail}>Keyboard user {keyboardVerdict(cursed)}</span>
      {fixedLine === null ? null : (
        <>
          {/* The separator sits outside the stamp, like the one above: inside it, it drew a stray
              leading dot in the box ("· ✓ Fixed: …"). */}
          <span className={styles.sep}> · </span>
          <span className={styles.fixed} data-testid="judge-headline-fixed">
            {fixedLine}
          </span>
        </>
      )}
    </p>
  );
}

/** Exported for the tests that pin each verdict branch. */
export { keyboardVerdict };
