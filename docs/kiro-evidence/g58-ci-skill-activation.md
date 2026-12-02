# G-58 — keyboard-trap-ci skill activation

`kiro-cli powers install ./powers/tabquest-keyboard-audit` → `Updated power "tabquest-keyboard-audit"`. Then, from an empty folder, `kiro-cli chat --v3 --no-interactive --model claude-haiku-5.5 --trust-tools=read,kiro_powers` was asked how to make PRs fail on a keyboard trap. Raw output, ANSI codes stripped:

````
[tool] Kiro Powers
[tool] status: InProgress
[tool] status: Completed
**Loaded:** the `tabquest-keyboard-audit` plugin (the skill source is a plugin, not a legacy power), and its skill `keyboard-trap-ci`.

## Workflow

Save this as `.github/workflows/keyboard-audit.yml`:

```yaml
name: Keyboard audit
on: pull_request

jobs:
  keyboard-audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Deploy preview
        id: deploy
        run: echo "url=https://preview.example.test" >> "$GITHUB_OUTPUT"   # replace with your real deploy step

      - uses: Haadesx/Kiroween26@<ref>
        with:
          tasks: 'a11y/*.task.json'
          base-url: ${{ steps.deploy.outputs.url }}
          fail-on: 'trap,blocked'
```

Before you use it:

- Replace `<ref>` with a release tag or a full commit SHA. Don't use a branch.
- Replace the placeholder deploy step so it outputs the real preview URL.
- Commit at least one task file under `a11y/`. Each file describes one checkout journey: a `startUrl`, a `goal` (text that appears only when the order is placed), the keys to press, and `bounds`.
- The runner must be Linux. The action installs Chromium and only supports Chromium.

The gate fails on `trap` and `blocked` findings by default. An unknown kind in `fail-on` is an error, so a typo cannot disable the gate.

## When the audit is inconclusive

A run is inconclusive when it stops at a bound (macro states, Tab ring size, depth, or timeout) or when `tabquest explore` exits with code 3. A truncated run only saw part of the page, so it cannot show that the page has no trap. The action marks that task `inconclusive` and fails the step, even when the explorer found no traps.

The job summary lists each inconclusive task, and the traces are still uploaded as an artifact. To get a result:

- Shorten the journey in the task file so it fits within the bounds, or raise the `bounds` values. Larger bounds make the run slower.
- Don't lower the gate or remove `inconclusive` to get a green run. The check is designed to fail there.

A green run only means the explorer found no `fail-on` finding in the states it reached. It does not mean the site is accessible or WCAG compliant. Only point `base-url` at sites you own or are authorized to test.
````
