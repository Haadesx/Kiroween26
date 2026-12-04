interface HowStep {
  title: string;
  body: string;
}

const HOW_STEPS: readonly HowStep[] = [
  {
    title: 'Set a goal',
    body: 'A goal is a page address and what success looks like, such as “Order placed appears”. You write it once, in a small file, and anyone can read it.',
  },
  {
    title: 'Explore',
    body: 'TabQuest opens the page in a real browser and tries Tab, Shift+Tab, Enter, Space and Escape from every place it reaches, within set limits.',
  },
  {
    title: 'Map',
    body: 'It draws where each key leads. Where the keyboard goes round in a loop, it checks whether any key gets out, so a real trap is told apart from a popup that works.',
  },
  {
    title: 'Fix',
    body: 'Replay the run, see where the keyboard gets stuck, then run it again on the fixed page to prove the task can be finished.',
  },
];

const DIFFERENTIATORS: readonly string[] = [
  'Tasks, not code: it checks whether a keyboard user can finish the job, which automated checkers don’t.',
  'Real key presses in a real browser, so it sees what a user sees.',
  'Fair to good popups: a popup you can close with a key is not reported as a trap.',
  'Honest: when a run is cut short, it says the result is unknown instead of guessing.',
  'Works without the picture: every step and finding is also written out for screen-reader users.',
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
