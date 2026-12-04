import type { Trace } from '@tabquest/core';
import styles from './CaseStory.module.css';
import { getTrace, type TaskId } from '../trace/loadTraces';
import { invisibleFocusNodes } from '../trace/invisibleFocus';
import trapOpen from '../assets/story/trap-1-open.webp';
import trapTab from '../assets/story/trap-2-tab.webp';
import trapEscape from '../assets/story/trap-3-escape.webp';
import focusCursed from '../assets/story/focus-cursed.webp';
import focusFixed from '../assets/story/focus-fixed.webp';
import hauntedOpen from '../assets/story/haunted-open.webp';
import fixedDone from '../assets/story/fixed-done.webp';

/**
 * Everything the story claims, read from the bundled recordings, so the words can never describe a
 * different run than the one the replay below shows. Exported for the unit test that pins each fact
 * to its trace.
 */
export function storyFacts(cursed: Trace | null, fixed: Trace | null, haunted: Trace | null) {
  const trap = cursed?.findings.find((finding) => finding.kind === 'trap') ?? null;
  const blocked = cursed?.findings.find((finding) => finding.kind === 'blocked') ?? null;
  const loop = haunted?.findings.find((finding) => finding.kind === 'intentional-loop') ?? null;
  const done = fixed?.findings.find((finding) => finding.kind === 'completed') ?? null;
  return {
    trapContainer: trap?.container ?? null,
    trapKeys: trap === null ? null : trap.replay.length,
    reachable: blocked === null || cursed === null ? null : Object.keys(cursed.nodes).length,
    invisibleName: cursed === null ? null : (invisibleFocusNodes(cursed)[0]?.name ?? null),
    fixedInvisible: fixed === null ? null : invisibleFocusNodes(fixed).length,
    loopContainer: loop?.container ?? null,
    fixedKeys: done?.replay ?? null,
  };
}

/**
 * The problem before the product: a judge who knows nothing about keyboard access reads, in order,
 * the scan that passes the shop, the person who cannot buy, what TabQuest does, what it found, the
 * fix proven, and the same bugs in real libraries. Pictures are real captures of the bundled fixtures; every picture's
 * point is also in its text, so nothing here depends on seeing it.
 *
 * Rendered by App right under the verdict and above the live tool, which it hands over to at the end.
 */
export function CaseStory({ repoUrl, onReplay }: { repoUrl: string; onReplay?: (taskId: TaskId) => void }) {
  const facts = storyFacts(
    getTrace('cursed-checkout')?.trace ?? null,
    getTrace('cursed-checkout-fixed')?.trace ?? null,
    getTrace('haunted-settings')?.trace ?? null,
  );
  // The story is the recorded run told in words: without the cursed trap and the fixed completion
  // there is nothing true to tell, so it steps aside and the live tool speaks for itself.
  if (facts.trapContainer === null || facts.trapKeys === null || facts.fixedKeys === null) return null;
  const trapIn = facts.trapContainer;
  const examples = `${repoUrl}/tree/main/examples/real-world`;
  // Loads that library's recording into the live tool below (App parks focus on the task picker).
  const replay = (taskId: TaskId, name: string) =>
    onReplay === undefined ? null : (
      <p>
        <button type="button" className={styles.replay} onClick={() => onReplay(taskId)}>
          Replay {name} in TabQuest
        </button>
      </p>
    );
  return (
    <section className={styles.story} aria-labelledby="story-heading" data-testid="case-story">
      <h2 id="story-heading">The case</h2>

      <ol className={styles.chapters}>
        <li className={styles.chapter}>
          <div className={styles.text}>
            <p className={styles.number}>1</p>
            <h3>The shop passes the automated scan</h3>
            <p>
              axe, a standard automated accessibility checker, finds no serious problems in Potions &amp; Peril, our
              test shop. None of its 105 rules checks whether a keyboard user can get out of a popup: a checker reads
              the page's code and never tries to use the page.
            </p>
          </div>
          <div className={styles.scan} aria-hidden="true">
            <span className={styles.scanTool}>Automated check</span>
            <span className={styles.scanCount}>0</span>
            <span className={styles.scanLabel}>serious problems found</span>
          </div>
        </li>

        <li className={`${styles.chapter} ${styles.wide}`}>
          <div className={styles.text}>
            <p className={styles.number}>2</p>
            <h3>A keyboard user can't buy anything</h3>
            <p>
              Many people can't use a mouse. They move with <kbd>Tab</kbd> and act with <kbd>Enter</kbd>.
            </p>
          </div>
          <ol className={styles.frames}>
            <li>
              <img src={trapOpen} width={720} height={461} alt="" />
              <p>
                <kbd>Shift+Tab</kbd> <kbd>Enter</kbd> on Checkout. The “{trapIn}” popup opens and takes the keyboard.
              </p>
            </li>
            <li>
              <img src={trapTab} width={720} height={461} alt="" />
              <p>
                <kbd>Tab</kbd> moves to Join, and the next <kbd>Tab</kbd> goes straight back to Email. The × is never
                reached.
              </p>
            </li>
            <li>
              <img src={trapEscape} width={720} height={461} alt="" />
              <p>
                <kbd>Escape</kbd> does nothing. The keyboard is still on Email.
              </p>
            </li>
          </ol>
          <p className={styles.verdict}>
            After {facts.trapKeys} keys they are stuck for good, and the order can never be placed.
          </p>
        </li>

        <li className={`${styles.chapter} ${styles.wide}`}>
          <div className={styles.text}>
            <p className={styles.number}>3</p>
            <h3>What TabQuest does</h3>
            <p>
              You give it a task, such as “reach Order placed”. It opens the page in a real browser and uses only the
              keyboard: <kbd>Tab</kbd>, <kbd>Shift+Tab</kbd>, <kbd>Enter</kbd>, <kbd>Space</kbd> and <kbd>Escape</kbd>.
              From every place the keyboard reaches it tries each key, within set limits, and draws a map of where each
              one leads.
            </p>
          </div>
        </li>

        <li className={`${styles.chapter} ${styles.wide}`}>
          <div className={styles.text}>
            <p className={styles.number}>4</p>
            <h3>What it found in this shop</h3>
          </div>
          <ul className={styles.found}>
            <li>
              <h4>A keyboard trap</h4>
              <p>
                In the “{trapIn}” popup, <kbd>Tab</kbd> only cycles between Email and Join, and <kbd>Escape</kbd> does
                nothing. None of the tested keys leads out.
              </p>
            </li>
            {facts.reachable === null ? null : (
              <li>
                <h4>A task that can't be finished</h4>
                <p>
                  “Order placed” never appears. TabQuest reached {facts.reachable} places on the page, and from none of
                  them do the five keys lead there.
                </p>
              </li>
            )}
            {facts.invisibleName === null ? null : (
              <li>
                <h4>Focus you can't see</h4>
                <p>
                  On “{facts.invisibleName}” no outline shows where the keyboard is, so the user can't tell where they
                  are.
                </p>
                <div className={styles.compare}>
                  <figure>
                    <img
                      src={focusCursed}
                      width={420}
                      height={78}
                      alt="The gift-wrap checkbox with the keyboard on it, and no outline."
                    />
                    <figcaption>Before: no outline</figcaption>
                  </figure>
                  {facts.fixedInvisible === 0 ? (
                    <figure>
                      <img
                        src={focusFixed}
                        width={420}
                        height={78}
                        alt="The same checkbox with the keyboard on it, and a clear outline."
                      />
                      <figcaption>After the fix: a clear outline</figcaption>
                    </figure>
                  ) : null}
                </div>
              </li>
            )}
            {facts.loopContainer === null ? null : (
              <li>
                <h4>And what it does not call a trap</h4>
                <p>
                  Haunted Settings has a popup, “{facts.loopContainer}”, that keeps the keyboard inside on purpose.{' '}
                  <kbd>Escape</kbd> closes it, so TabQuest reports it as working correctly, not as a trap.
                </p>
                <img
                  className={styles.inline}
                  src={hauntedOpen}
                  width={720}
                  height={461}
                  alt="The “Choose your familiar” popup open on the Haunted Settings page, with the keyboard on the Familiar list."
                />
              </li>
            )}
          </ul>
        </li>

        <li className={styles.chapter}>
          <div className={styles.text}>
            <p className={styles.number}>5</p>
            <h3>The fix, proven</h3>
            <p>
              In the fixed shop <kbd>Escape</kbd> closes the popup
              {facts.fixedInvisible === 0 ? ' and the checkbox gets its outline back' : ''}. TabQuest replays the same
              task with the keyboard alone, and the order goes through:
            </p>
            <p className={styles.keys}>
              <span className="visually-hidden">
                {facts.fixedKeys.length} keys: {facts.fixedKeys.join(', ')}.
              </span>
              {facts.fixedKeys.map((key, index) => (
                <kbd key={index} aria-hidden="true">
                  {key}
                </kbd>
              ))}
            </p>
            <p>
              TabQuest also writes an automated test that fails while the trap is there and passes once it is fixed, so
              the bug can't quietly come back.
            </p>
          </div>
          <figure className={styles.figure}>
            <img
              src={fixedDone}
              width={720}
              height={461}
              alt="The fixed shop's confirmation page after the run with the keyboard alone: Order placed."
            />
          </figure>
        </li>

        <li className={`${styles.chapter} ${styles.wide}`}>
          <div className={styles.text}>
            <p className={styles.number}>6</p>
            <h3>Not just our test shop</h3>
            <p>
              The same bugs ship in widely used code. We loaded four libraries exactly as published, ran each through
              TabQuest, then ran it again with the fix.
            </p>
          </div>
          <ul className={styles.found}>
            <li>
              <h4>Monaco Editor, the editor inside VS Code</h4>
              <p>
                By default <kbd>Tab</kbd> types a tab character, so a keyboard user who lands in the editor can't Tab
                out. On version 0.52.2 TabQuest finds the trap; with the editor's own setting that makes Tab move on,
                the trap is gone.
              </p>
              <p>
                <a href={`${examples}/monaco-tab-trapping`}>How we tested it</a>
              </p>
              {replay('monaco-tab-trapping', 'Monaco')}
            </li>
            <li>
              <h4>CodeMirror 5</h4>
              <p>
                A popular code editor. By default <kbd>Tab</kbd> and <kbd>Shift+Tab</kbd> indent text, so the keyboard
                can't leave. On version 5.65.21 TabQuest finds the trap; with both keys set to move on instead, the task
                completes.
              </p>
              <p>
                <a href={`${examples}/codemirror5-tab-trapping`}>How we tested it</a>
              </p>
              {replay('codemirror5-tab-trapping', 'CodeMirror 5')}
            </li>
            <li>
              <h4>Ace editor</h4>
              <p>
                The code editor behind Cloud9 and many settings pages. By default <kbd>Tab</kbd> indents, so the
                keyboard can't leave. On version 1.32.7 TabQuest finds the trap; with the editor's own
                keyboard-accessibility setting on, the trap is gone.
              </p>
              <p>
                <a href={`${examples}/ace-tab-trapping`}>How we tested it</a>
              </p>
              {replay('ace-tab-trapping', 'Ace')}
            </li>
            <li>
              <h4>tingle.js modal</h4>
              <p>
                A popup library. When the popup opens, the keyboard is left behind it, and when it closes, the keyboard
                is dropped on the page itself, so the next Tab starts from the top. On version 0.16.0 TabQuest reports
                that the keyboard is lost; with a few lines of page code that move it in and back, the problem is gone.
              </p>
              <p>
                <a href={`${examples}/tingle-modal-focus-lost`}>How we tested it</a>
              </p>
              {replay('tingle-modal-focus-lost', 'tingle.js')}
            </li>
            <li>
              <h4>GOV.UK One Login reports a keyboard-access failure</h4>
              <p>
                The app's own accessibility statement says it fails the “No Keyboard Trap” rule: keyboard users with an
                external keyboard can't scroll through a document preview. We have not reproduced this one.
              </p>
              <p>
                <a href="https://www.gov.uk/guidance/govuk-one-login-app-accessibility-statement">
                  GOV.UK One Login app accessibility statement
                </a>
              </p>
            </li>
            <li>
              <h4>Keyboard failures are common</h4>
              <p>
                When the UK government checked 1,151 public-sector websites from 2022 to 2024, a missing keyboard
                outline was the most common problem it found (13.3% of all issues) and keyboard access the third
                (10.8%). 64% of those sites failed on keyboard access. Its checkers test by hand, because automated
                tools rarely catch this.
              </p>
              <p>
                <a href="https://www.gov.uk/government/publications/accessibility-monitoring-of-public-sector-websites-and-mobile-apps-from-2022-to-2024/accessibility-monitoring-of-public-sector-websites-and-mobile-apps-from-2022-to-2024">
                  GDS accessibility monitoring report, 2022 to 2024
                </a>
              </p>
              <p>
                <a href={`${examples}/EVIDENCE.md`}>Every source we used, with dates and quotes</a>
              </p>
            </li>
          </ul>
        </li>
      </ol>

      <p className={styles.handover}>
        <a href="#replay-heading">Watch the recorded run</a>
      </p>
    </section>
  );
}
