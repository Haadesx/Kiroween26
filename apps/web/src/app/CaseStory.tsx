import type { Trace } from '@tabquest/core';
import styles from './CaseStory.module.css';
import { getTrace, type TaskId } from '../trace/loadTraces';
import { invisibleFocusNodes } from '../trace/invisibleFocus';
import shop from '../assets/story/shop.webp';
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
 * the shop, the scan that passes it, the person who cannot buy, what TabQuest does about it, what it
 * found, and the fix proven. Pictures are real captures of the bundled fixtures; every picture's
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
      <p className={styles.lede}>
        Seven short pages: the problem first, what TabQuest does about it, then the same bug in real code. The live
        replay is right after.
      </p>

      <ol className={styles.chapters}>
        <li className={styles.chapter}>
          <div className={styles.text}>
            <p className={styles.number}>1</p>
            <h3>A shop that works fine with a mouse</h3>
            <p>
              Potions &amp; Peril is a small test shop. With a mouse you tick gift-wrap, press Checkout, close the
              newsletter popup with its × and place the order. Nothing on the page looks broken.
            </p>
          </div>
          <figure className={styles.figure}>
            <img
              src={shop}
              width={1000}
              height={640}
              alt="The Potions & Peril cart: Ghost Lantern and Spirit Board, a gift-wrap checkbox and the total."
            />
          </figure>
        </li>

        <li className={styles.chapter}>
          <div className={styles.text}>
            <p className={styles.number}>2</p>
            <h3>The automated scan passes it</h3>
            <p>
              axe, a standard accessibility scanner, finds no serious or critical WCAG A/AA problems on this page.
              Scanners read a page's code one rule at a time; none of them tries to finish a task with the keyboard.
              axe-core 4.14.1 has 105 rules, and not one of them checks for a keyboard trap (WCAG 2.1.2).
            </p>
          </div>
          <div className={styles.scan} aria-hidden="true">
            <span className={styles.scanTool}>axe scan</span>
            <span className={styles.scanCount}>0</span>
            <span className={styles.scanLabel}>serious or critical issues</span>
          </div>
        </li>

        <li className={`${styles.chapter} ${styles.wide}`}>
          <div className={styles.text}>
            <p className={styles.number}>3</p>
            <h3>A keyboard user can't buy anything</h3>
            <p>
              Many people never use a mouse: people with tremors or paralysis, blind people using a screen reader,
              people whose trackpad has died. They move with <kbd>Tab</kbd> and press <kbd>Enter</kbd> to act. Here is
              what happens to them, from the recorded run:
            </p>
          </div>
          <ol className={styles.frames}>
            <li>
              <img src={trapOpen} width={720} height={461} alt="" />
              <p>
                <kbd>Shift+Tab</kbd> <kbd>Enter</kbd> on Checkout. The “{trapIn}” popup opens and takes focus.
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
                <kbd>Escape</kbd> does nothing. Focus is still on Email.
              </p>
            </li>
          </ol>
          <p className={styles.verdict}>
            After {facts.trapKeys} keys they are stuck for good, and the order can never be placed.
          </p>
        </li>

        <li className={styles.chapter}>
          <div className={styles.text}>
            <p className={styles.number}>4</p>
            <h3>What TabQuest does</h3>
            <p>
              TabQuest opens the page in a real browser and uses only the keyboard: <kbd>Tab</kbd>, <kbd>Shift+Tab</kbd>
              , <kbd>Enter</kbd>, <kbd>Space</kbd> and <kbd>Escape</kbd>. From every place focus lands it presses each
              of those keys, within set limits, and draws the result as a map: each state of the screen is a room, each
              focus stop a tile.
            </p>
            <p>It answers the one question scanners skip: can a keyboard user finish this task?</p>
          </div>
          <ol className={styles.flow} aria-label="TabQuest in four steps">
            <li>Give it a task: “reach Order placed”</li>
            <li>It presses real keys in a real browser</li>
            <li>It maps every focus stop it reaches, and where each key leads</li>
            <li>It names what blocks the task, and proves the fix</li>
          </ol>
        </li>

        <li className={`${styles.chapter} ${styles.wide}`}>
          <div className={styles.text}>
            <p className={styles.number}>5</p>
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
                  “Order placed” never appears. TabQuest reached {facts.reachable} focus positions, and from none of
                  them do the five keys lead there.
                </p>
              </li>
            )}
            {facts.invisibleName === null ? null : (
              <li>
                <h4>Focus you can't see</h4>
                <p>
                  On “{facts.invisibleName}” the focus ring is missing, so a keyboard user can't tell where they are
                  (WCAG 2.4.7).
                </p>
                <div className={styles.compare}>
                  <figure>
                    <img
                      src={focusCursed}
                      width={420}
                      height={78}
                      alt="The gift-wrap checkbox focused, with no ring."
                    />
                    <figcaption>Before: focused, but nothing shows</figcaption>
                  </figure>
                  {facts.fixedInvisible === 0 ? (
                    <figure>
                      <img
                        src={focusFixed}
                        width={420}
                        height={78}
                        alt="The same checkbox focused, with a yellow ring."
                      />
                      <figcaption>After the fix: a clear ring</figcaption>
                    </figure>
                  ) : null}
                </div>
              </li>
            )}
            {facts.loopContainer === null ? null : (
              <li>
                <h4>And what it does not call a trap</h4>
                <p>
                  Haunted Settings has a popup, “{facts.loopContainer}”, that keeps focus inside on purpose.{' '}
                  <kbd>Escape</kbd> closes it, so TabQuest files it as an intentional loop with a tested exit, not as a
                  trap. Telling a real trap from a correct popup is the hard part.
                </p>
                <img
                  className={styles.inline}
                  src={hauntedOpen}
                  width={720}
                  height={461}
                  alt="The Choose your familiar popup open on the Haunted Settings page, focus on the Familiar list."
                />
              </li>
            )}
          </ul>
          <p className={styles.also}>
            It also checks for focus that jumps backwards across the page and focus that falls off the page entirely.
            None of these three recordings has either.
          </p>
        </li>

        <li className={styles.chapter}>
          <div className={styles.text}>
            <p className={styles.number}>6</p>
            <h3>The fix, proven</h3>
            <p>
              In the fixed shop <kbd>Escape</kbd> closes the popup
              {facts.fixedInvisible === 0 ? ' and the checkbox gets its focus ring' : ''}. TabQuest replays the same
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
              The trap also exports as a Playwright regression test, so it can't quietly come back once it is fixed.
            </p>
          </div>
          <figure className={styles.figure}>
            <img
              src={fixedDone}
              width={720}
              height={461}
              alt="The fixed shop's confirmation page after the keyboard-only run: Order placed."
            />
          </figure>
        </li>

        <li className={`${styles.chapter} ${styles.wide}`}>
          <div className={styles.text}>
            <p className={styles.number}>7</p>
            <h3>Not just our test shop</h3>
            <p>
              The same bugs ship in widely used code. We loaded four libraries exactly as published, ran each through
              TabQuest, then ran it again with the fix. Each one replays in the tool below, under “Real libraries, as
              published”, and Show fix plays the fixed run. Public reports, after them, show that keyboard failures are
              common in live services.
            </p>
          </div>
          <ul className={styles.found}>
            <li>
              <h4>Monaco Editor, the editor inside VS Code</h4>
              <p>
                By default <kbd>Tab</kbd> types a tab character, so a keyboard user who lands in the editor cannot Tab
                out; the VS Code docs call this “Tab trapping”. On version 0.52.2 TabQuest reports a keyboard trap. With
                the editor's documented tab-moves-focus mode switched on, the trap is gone.
              </p>
              <p>
                <a href={`${examples}/monaco-tab-trapping`}>The reproduction, task and both traces</a>
              </p>
              {replay('monaco-tab-trapping', 'Monaco')}
            </li>
            <li>
              <h4>CodeMirror 5</h4>
              <p>
                Its default keymap binds <kbd>Tab</kbd> and <kbd>Shift+Tab</kbd> to indentation. On 5.65.21 TabQuest
                reports a keyboard trap in the editor; with both keys rebound through the documented{' '}
                <code>extraKeys</code> option, the task completes.
              </p>
              <p>
                <a href={`${examples}/codemirror5-tab-trapping`}>The reproduction, task and both traces</a>
              </p>
              {replay('codemirror5-tab-trapping', 'CodeMirror 5')}
            </li>
            <li>
              <h4>Ace editor</h4>
              <p>
                The editor behind Cloud9 and many config pages indents on <kbd>Tab</kbd> by default. On 1.32.7 TabQuest
                reports a keyboard trap; with the editor's own keyboard-accessibility mode switched on, the trap is
                gone.
              </p>
              <p>
                <a href={`${examples}/ace-tab-trapping`}>The reproduction, task and both traces</a>
              </p>
              {replay('ace-tab-trapping', 'Ace')}
            </li>
            <li>
              <h4>tingle.js modal</h4>
              <p>
                A different bug: opening the popup leaves focus behind it, and closing it leaves focus on the page body,
                so the next <kbd>Tab</kbd> starts from the top. On 0.16.0 TabQuest reports focus lost. With focus moved
                in and handed back through the library's documented callbacks (page code, since it has no focus option),
                the focus-lost finding is gone.
              </p>
              <p>
                <a href={`${examples}/tingle-modal-focus-lost`}>The reproduction, task and both traces</a>
              </p>
              {replay('tingle-modal-focus-lost', 'tingle.js')}
            </li>
            <li>
              <h4>A public service reports a failure of the rule</h4>
              <p>
                The accessibility statement for the GOV.UK One Login app lists a failure of “2.1.2 No Keyboard Trap
                (Level A)”: keyboard users cannot scroll to see a whole document preview. We have not reproduced this
                one.
              </p>
              <p>
                <a href="https://www.gov.uk/guidance/govuk-one-login-app-accessibility-statement">
                  GOV.UK One Login app accessibility statement
                </a>
              </p>
            </li>
            <li>
              <h4>And it is common</h4>
              <p>
                In UK government checks of public-sector websites from 2022 to 2024, a missing focus indicator was the
                most common issue found and keyboard access the third; 64% of the sites checked failed on keyboard
                access. The checkers tab through each page by hand, because automated tests are not likely to find it.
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
        <a href="#replay-heading">Now replay the cursed run yourself</a>
      </p>
    </section>
  );
}
