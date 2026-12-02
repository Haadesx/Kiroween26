interface HowStep {
  title: string;
  body: string;
}

const HOW_STEPS: readonly HowStep[] = [
  {
    title: 'Define task',
    body: 'A task is a start URL plus a goal predicate, for example “the text Order placed is visible”. It is JSON, not a script, so anyone can write one without knowing the explorer.',
  },
  {
    title: 'Explore',
    body: 'The explorer drives a real browser with real keystrokes — Tab, Shift+Tab, Enter, Space and Escape — and records every focus position it reaches inside explicit bounds.',
  },
  {
    title: 'Map the maze',
    body: 'Each macro state becomes a room and each Tab ring a corridor. Loops are found as strongly connected components, then each one is tested for an exit, so a real trap is told apart from a correct modal you can leave.',
  },
  {
    title: 'Replay and fix',
    body: 'Step through the recorded trace and watch where the keyboard gets stuck. The fixed shop is the same task after the change, and the same trace proves it can be finished with the keyboard alone.',
  },
];

const DIFFERENTIATORS: readonly string[] = [
  'Journeys, not markup: it answers “can a keyboard user finish this task”, which static scanners do not check.',
  'Real keystrokes: every step is a key the browser actually received, so CSS, focus order and dialogs all count.',
  'Loops vs traps: a focus loop that some key exits is reported as intentional, not as a trap.',
  'Bounded and honest: explicit budgets are printed with each trace, and the banner says plainly that this is not a WCAG certification.',
  'Text first: the trace list, findings and replay announcements are the primary output, so the result is usable without seeing the maze.',
];

export function HowItWorks() {
  return (
    <section className="how" aria-labelledby="how-heading">
      <h2 id="how-heading">How it works</h2>
      <ol className="how-steps">
        {HOW_STEPS.map((step) => (
          <li key={step.title}>
            <h3>{step.title}</h3>
            <p>{step.body}</p>
          </li>
        ))}
      </ol>
      <h3>What makes TabQuest different</h3>
      <ul className="how-different">
        {DIFFERENTIATORS.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}
