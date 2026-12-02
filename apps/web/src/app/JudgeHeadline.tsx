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
 * The one line a judge reads in the first ten seconds, above the controls.
 *
 * The verdict half is derived from the bundled trace (`recordedOutcome`): a `completed` finding
 * means the keyboard finishes the task, a trap or blocked goal means it does not. The axe half is
 * a property of the fixture itself — both fixtures pass axe with zero violations on load, which
 * their own e2e suite re-checks — so it is stated, not derived from a trace that never recorded it.
 */
export function JudgeHeadline({ cursed, fixed, showingFixed }: JudgeHeadlineProps) {
  const stuck = cursed.keys === null ? null : `stuck after ${cursed.keys} keys`;
  const fixedLine =
    showingFixed && fixed !== null && fixed.canOrder && fixed.keys !== null
      ? `✓ Fixed: Task completed in ${fixed.keys} keys`
      : null;

  return (
    <p className={styles.hero} data-testid="judge-headline">
      <span>
        This checkout: axe ✓ 0 violations · Keyboard user {cursed.canOrder ? '✓' : '✗'}{' '}
        {cursed.canOrder ? 'the order completes' : "can't place an order"}
      </span>
      {stuck === null ? null : (
        <span className={styles.stuck} data-testid="judge-headline-stuck">
          {' '}
          — {stuck}
        </span>
      )}
      {fixedLine === null ? null : (
        <span className={styles.fixed} data-testid="judge-headline-fixed">
          {' '}
          · {fixedLine}
        </span>
      )}
    </p>
  );
}
