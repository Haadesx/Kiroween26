// Argument parsing, help text and dispatch. Nothing here touches the browser or the filesystem.
import { parseArgs, valueOf, type Values } from './args.js';
import { codegenCommand, exploreCommand, replayCommand, type CommandContext } from './commands.js';
import { UsageError } from './traces.js';
import { baseUrlFrom, DEFAULT_BASE_URL } from './url.js';

export const GLOBAL_HELP = `tabquest — a bounded keyboard audit for the web

Usage:
  tabquest explore <task.json> [--base <url>] [--out <trace.json>] [--headed]
  tabquest replay <trace.json|dir> [--base <url>] [--fail-on-diff] [--diff-only]
  tabquest codegen <trace.json> --out <dir>
  tabquest --help | <command> --help

Exit codes: 0 no trap/blocked findings · 1 trap or blocked findings · 2 usage error or crash · 3 truncated without a verdict.
`;

const EXPLORE_HELP = `tabquest explore — audit one task with a real browser

Usage:
  tabquest explore <task.json> [--base <url>] [--out <trace.json>] [--headed]

The task's repo-relative startUrl is resolved under the base path, so one task works
locally, in CI and under a deployed prefix such as /Kiroween26/fixtures/.

Options:
  --base <url>       Base URL for the fixtures. Default: $TABQUEST_BASE_URL or ${DEFAULT_BASE_URL}
                     (--base-url is accepted as an alias)
  --out <trace.json> Write the trace here (parents are created). Default: print it to stdout.
  --headed           Show the browser window.
  -h, --help         Show this help.

Exit codes: 0 no trap/blocked findings · 1 trap or blocked findings · 2 usage error or crash · 3 truncated without a verdict.
`;

const REPLAY_HELP = `tabquest replay — re-explore each trace's task and compare (determinism check)

Usage:
  tabquest replay <trace.json|dir> [--base <url>] [--fail-on-diff] [--diff-only]

Compares the node set, the edge set, the findings and the step order. Timing only is
ignored: recordedAt, stats.ms and steps[].t.

Options:
  --base <url>     Base URL for the fixtures. Default: $TABQUEST_BASE_URL or ${DEFAULT_BASE_URL}
                   (--base-url is accepted as an alias)
  --fail-on-diff   Also exit 1 when any trace differs from its fresh run.
  --diff-only      Judge drift only: exit 1 when any trace differs from its fresh run, 3 when none
                   differs and a fresh run was truncated, else 0. A trap or blocked finding that
                   matches the recording no longer changes the exit code, so a golden trace of a
                   deliberately cursed page can pass. Wins over --fail-on-diff.
  -h, --help       Show this help.

Exit codes: 0 no trap/blocked findings and no differences · 1 differences or trap/blocked findings · 2 usage error or crash · 3 a fresh run was truncated without a verdict.
With --diff-only: 0 no differences · 1 differences · 2 usage error or crash · 3 no differences but a fresh run was truncated.
`;

const CODEGEN_HELP = `tabquest codegen — turn a trace's findings into a @playwright/test file

Usage:
  tabquest codegen <trace.json> --out <dir>

Writes <dir>/<task-id>.spec.ts. The tests assert the desired behaviour — the trap test
requires a keyboard exit — so the spec is red on a broken page and green once it is fixed.
Generated code is deterministic and reads TABQUEST_BASE_URL (default ${DEFAULT_BASE_URL});
TABQUEST_TASK_URL overrides the whole task URL, which is how one spec runs against both
the cursed page and ?fixed=1.

Options:
  --out <dir>  Directory for the generated spec (created if missing). Required.
  -h, --help   Show this help.

Exit codes: 0 written · 2 usage error or crash.
`;

type OptionKind = 'value' | 'flag';
type CommandOptions = Record<string, OptionKind>;

type Command = {
  help: string;
  options: CommandOptions;
  run(positionals: string[], values: Values, context: CommandContext): Promise<number>;
};

/**
 * The machine-readable option registry: one entry per command, `--flag` -> whether it takes a value.
 * Exported because scripts/check-hooks.mjs resolves hook commands against it — keep this the single
 * source so a hook can never point at a flag this CLI no longer accepts.
 */
export const COMMAND_OPTIONS = {
  explore: { '--base': 'value', '--base-url': 'value', '--out': 'value', '--headed': 'flag', '--help': 'flag' },
  replay: { '--base': 'value', '--base-url': 'value', '--fail-on-diff': 'flag', '--diff-only': 'flag', '--help': 'flag' },
  codegen: { '--out': 'value', '--help': 'flag' },
} as const satisfies Record<string, CommandOptions>;

const COMMANDS: Record<string, Command> = {
  explore: {
    help: EXPLORE_HELP,
    options: COMMAND_OPTIONS.explore,
    run: exploreCommand,
  },
  replay: {
    help: REPLAY_HELP,
    options: COMMAND_OPTIONS.replay,
    run: replayCommand,
  },
  codegen: {
    help: CODEGEN_HELP,
    options: COMMAND_OPTIONS.codegen,
    run: codegenCommand,
  },
};

/** Run one command line and return its exit code. Never throws: crashes become exit code 2. */
export async function runCli(argv: string[], context: CommandContext): Promise<number> {
  const [name, ...rest] = argv;
  if (name === undefined) {
    context.io.err(GLOBAL_HELP);
    return 2;
  }
  if (name === '--help' || name === '-h' || name === 'help') {
    context.io.out(GLOBAL_HELP);
    return 0;
  }

  const command = COMMANDS[name];
  if (command === undefined) {
    context.io.err(`tabquest: unknown command "${name}"\n\n${GLOBAL_HELP}`);
    return 2;
  }

  try {
    const { positionals, values } = parseArgs(rest, command.options);
    if (values.get('--help') === true) {
      context.io.out(command.help);
      return 0;
    }
    const env = context.env;
    // `--base` is the name the docs use; `--base-url` stays accepted so earlier notes keep working.
    const cliValue = valueOf(values, '--base') ?? valueOf(values, '--base-url');
    const withBase: CommandContext = { ...context, baseUrl: baseUrlFrom({ cliValue, env }) };
    return await command.run(positionals, values, withBase);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    context.io.err(`${error instanceof UsageError ? 'tabquest' : `tabquest: ${name} failed`}: ${message}\n`);
    return 2;
  }
}
