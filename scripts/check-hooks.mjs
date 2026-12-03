// Validates every .kiro/hooks/*.json against Kiro's hook file shape (https://kiro.dev/docs/hooks/)
// AND checks that the command each hook runs exists in this repo: a pnpm script at the root or in
// a `--filter`ed workspace package, and for `tabquest` a real CLI command with real flags.
// A hook pointing at a missing script is worse than no hook: it fires, does nothing useful, and
// nobody notices until the demo. Only `name`, `trigger` and `action` are required — `description`,
// `matcher`, `timeout` and `enabled` are optional in the reference and are checked when present.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HOOK_DIR = '.kiro/hooks';
const CLI_SOURCE = 'packages/cli/src/cli.ts';

// Documented triggers. A typo here means the hook silently never fires; a missing name rejects a valid
// hook. Both `Stop` and `AgentStop` are accepted because the reference uses both spellings — the
// confirmation-prompt example in https://kiro.dev/docs/hooks/#confirmation-prompts is a `Stop` hook.
const TRIGGERS = new Set([
  'PostFileSave',
  'FileCreate',
  'FileDelete',
  'PreToolUse',
  'PostToolUse',
  'UserPromptSubmit',
  'PreTaskExecution',
  'PostTaskExecution',
  'PreSpecExecution',
  'PostSpecExecution',
  'Stop',
  'AgentStop',
]);
// Only these three are required by the v1 shape; `description`, `matcher`, `timeout`, `enabled` and
// `confirm` are optional in the reference, so a valid hook that omits them is not an error.
const REQUIRED_HOOK_KEYS = ['name', 'trigger', 'action'];
// Reference order, so the "unknown key" error lists fields the way the docs do.
const HOOK_KEYS = ['name', 'description', 'trigger', 'matcher', 'action', 'timeout', 'enabled', 'confirm'];
// Kiro's documented ceiling for a command action, in seconds.
const MAX_TIMEOUT_SECONDS = 300;

// Kiro CLI (verified on 3.8.1, Windows) sends PostFileSave hooks JSON on stdin with an ABSOLUTE
// `file_path`, e.g. D:\Projects\TabQuest\Kiroween26\packages\core\src\scc.ts, and tests `matcher`
// as an UNANCHORED regex against it. A matcher like "^packages/core/src/" therefore never matches:
// the path is absolute and Windows separators are backslashes, so the hook silently never fires.
// Every matcher must accept both separators and must not rely on a leading `^`. This table pins
// that: one sample inside each hook's target folder (POSIX and Windows form) and one outside it.
const MATCHER_SAMPLES = {
  'encoding-guard.json': {
    inside: ['/home/dev/Kiroween26/docs/KIRO_LOG.md', 'D:\\Projects\\TabQuest\\Kiroween26\\.kiro\\specs\\encoding-guard\\tasks.md'],
    outside: 'packages/core/src/scc.ts',
  },
  'contracts.json': {
    inside: ['/home/dev/Kiroween26/packages/core/src/types.ts', 'D:\\Projects\\TabQuest\\Kiroween26\\packages\\core\\src\\types.ts'],
    outside: 'packages/core/src/scc.ts',
  },
  'core-tests.json': {
    inside: ['/home/dev/Kiroween26/packages/core/src/scc.ts', 'D:\\Projects\\TabQuest\\Kiroween26\\packages\\core\\src\\scc.ts'],
    outside: 'apps/web/src/App.tsx',
  },
  'web-a11y.json': {
    inside: ['/home/dev/Kiroween26/apps/web/src/App.tsx', 'D:\\Projects\\TabQuest\\Kiroween26\\apps\\web\\src\\App.tsx'],
    outside: 'packages/core/src/scc.ts',
  },
  'fixture-replay.json': {
    inside: ['/home/dev/Kiroween26/apps/fixtures/src/main.ts', 'D:\\Projects\\TabQuest\\Kiroween26\\apps\\fixtures\\src\\main.ts'],
    outside: 'apps/web/src/App.tsx',
  },
};

function checkMatcherSamples(file, hook, where) {
  const samples = MATCHER_SAMPLES[file];
  if (samples === undefined) return warn(where, `no entry in MATCHER_SAMPLES for ${file}`);
  if (typeof hook.matcher !== 'string') return fail(where, 'matcher is required so the hook is scoped to its folder');
  let re;
  try {
    re = new RegExp(hook.matcher);
  } catch {
    return; // already reported as invalid
  }
  for (const path of samples.inside) {
    if (!re.test(path)) fail(where, `matcher does not match ${path} (Kiro sends absolute paths, Windows uses backslashes)`);
  }
  // The outside sample is checked in POSIX and Windows form too.
  for (const path of [samples.outside, `/home/dev/Kiroween26/${samples.outside}`, `D:\\x\\${samples.outside.replaceAll('/', '\\')}`]) {
    if (re.test(path)) fail(where, `matcher must not match ${path}`);
  }
}

const errors = [];
const warnings = [];
const lines = [];
const fail = (where, message) => errors.push(`${where}: ${message}`);
const warn = (where, message) => warnings.push(`${where}: ${message}`);

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Package name -> its scripts, so `pnpm --filter <pkg> <script>` can be resolved. */
function workspaceScripts() {
  const found = new Map();
  for (const group of ['apps', 'packages']) {
    const dir = join(ROOT, group);
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const path = join(dir, entry.name, 'package.json');
      if (!existsSync(path)) continue;
      const pkg = readJson(path);
      if (typeof pkg.name === 'string') found.set(pkg.name, pkg.scripts ?? {});
    }
  }
  return found;
}

/** `pnpm -s [--filter <pkg>] <script> [args...]` — the only command shape these hooks use. */
function parsePnpm(command) {
  const tokens = command.trim().split(/\s+/);
  if (tokens[0] !== 'pnpm') return { error: `expected a pnpm command, got "${tokens[0] ?? ''}"` };
  const rest = tokens.slice(1);
  let filter;
  let index = 0;
  for (; index < rest.length; index += 1) {
    const token = rest[index];
    if (token === '-s' || token === '--silent') continue;
    if (token === '--filter' || token === '-F') {
      filter = rest[index + 1];
      if (filter === undefined) return { error: `${token} needs a package name` };
      index += 1;
      continue;
    }
    break;
  }
  const script = rest[index] === 'run' ? rest[index + 1] : rest[index];
  const from = rest[index] === 'run' ? index + 2 : index + 1;
  if (script === undefined) return { error: 'no script name after pnpm' };
  return { filter, script, args: rest.slice(from) };
}

/** Flag name -> 'value' | 'flag' from an option literal's text. */
function optionKinds(text) {
  const kinds = new Map();
  for (const match of text.matchAll(/'(--[\w-]+)'\s*:\s*'(\w+)'/g)) kinds.set(match[1], match[2]);
  return kinds;
}

/**
 * One command's options from the CLI: flag name -> 'value' | 'flag'.
 *
 * Reads `COMMAND_OPTIONS` when cli.ts exports it, else the `COMMANDS` registry's per-command
 * `options` literal. The return distinguishes "this CLI has no such command" from "this script can
 * no longer read cli.ts": a refactor of cli.ts must not be reported as four broken hooks.
 */
function cliOptions(cliSource, command) {
  // Stop at the first `}` in column 0: the export may end with `} as const satisfies …;` and a
  // non-greedy `\n};` terminator would run on into the next declaration.
  const exported = /export const COMMAND_OPTIONS[^=]*=\s*\{([\s\S]*?)\n\}/.exec(cliSource);
  if (exported !== null) {
    const entry = new RegExp(`\\n  ${command}: \\{([^}]*)\\}`).exec(exported[1]);
    return entry === null ? { missing: true } : { kinds: optionKinds(entry[1]) };
  }

  const start = cliSource.search(new RegExp(`\\n  ${command}: \\{`));
  if (start === -1) return { missing: true };
  const block = cliSource.slice(start, cliSource.indexOf('\n  },', start) + 1);
  const options = /options:\s*\{([^}]*)\}/.exec(block);
  if (options === null) return { unreadable: true };
  return { kinds: optionKinds(options[1]) };
}

function checkTabquest(args, where) {
  const sub = args.find((arg) => !arg.startsWith('-'));
  if (sub === undefined) return fail(where, 'tabquest needs a subcommand (explore, replay, codegen)');

  const found = cliOptions(readFileSync(join(ROOT, CLI_SOURCE), 'utf8'), sub);
  if (found.unreadable === true) {
    return fail(
      where,
      `cannot read tabquest "${sub}" options from ${CLI_SOURCE} — scripts/check-hooks.mjs is out of date with the CLI`,
    );
  }
  if (found.missing === true) return fail(where, `tabquest has no "${sub}" command in ${CLI_SOURCE}`);
  const options = found.kinds;

  const accepted = Array.from(options.keys()).join(', ');
  const paths = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (!arg.startsWith('-')) {
      if (arg !== sub) paths.push(arg);
      continue;
    }
    const name = arg.split('=')[0];
    if (!options.has(name)) {
      fail(where, `tabquest ${sub} does not accept ${name} (accepts: ${accepted})`);
      continue;
    }
    // `--out <dir>` takes the next token as its value, not as a path this hook reads.
    if (options.get(name) === 'value' && !arg.includes('=')) index += 1;
  }
  // Golden traces are recorded by CI (G-23); before they exist the hook has nothing to replay, so
  // say so without failing a run that is otherwise correct.
  for (const path of paths) {
    if (!existsSync(join(ROOT, path))) warn(where, `"${path}" does not exist — the hook will fail until it does`);
  }
}

function resolveCommand(where, command, packages, rootScripts) {
  const parsed = parsePnpm(command);
  if (parsed.error !== undefined) return fail(where, parsed.error);

  const scripts = parsed.filter === undefined ? rootScripts : packages.get(parsed.filter);
  if (scripts === undefined) return fail(where, `no workspace package named "${parsed.filter}"`);
  if (typeof scripts[parsed.script] !== 'string') {
    const owner = parsed.filter ?? 'the root package';
    return fail(where, `${owner} has no "${parsed.script}" script (has: ${Object.keys(scripts).join(', ')})`);
  }
  const failures = errors.length;
  if (parsed.script === 'tabquest') checkTabquest(parsed.args, where);
  // A command that runs a real script but passes a flag the CLI rejects is not a pass.
  if (errors.length === failures) {
    lines.push(`  ✓ ${command}  [${parsed.filter ?? 'root'} script "${parsed.script}": ${scripts[parsed.script]}]`);
  }
}

function validateHook(where, hook, packages, rootScripts) {
  if (!isObject(hook)) return fail(where, 'must be an object');

  for (const key of REQUIRED_HOOK_KEYS) {
    if (!(key in hook)) fail(where, `missing required key "${key}"`);
  }
  for (const key of Object.keys(hook)) {
    if (!HOOK_KEYS.includes(key)) fail(where, `unknown key "${key}" (allowed: ${HOOK_KEYS.join(', ')})`);
  }

  for (const key of ['name', 'description']) {
    if (key in hook && (typeof hook[key] !== 'string' || hook[key].trim() === '')) {
      fail(where, `${key} must be a non-empty string`);
    }
  }

  if (!TRIGGERS.has(hook.trigger)) fail(where, `trigger ${JSON.stringify(hook.trigger)} is not a Kiro hook trigger`);

  // Optional: a hook with no matcher is scoped to the whole workspace, which is valid but noisy.
  if ('matcher' in hook) {
    if (typeof hook.matcher !== 'string' || hook.matcher === '') {
      fail(where, 'matcher must be a non-empty regular expression');
    } else {
      try {
        new RegExp(hook.matcher);
      } catch (error) {
        fail(where, `matcher is not a valid regular expression: ${error.message}`);
      }
    }
  }

  // Optional: Kiro applies its own default when it is absent.
  if ('timeout' in hook) {
    if (!Number.isInteger(hook.timeout) || hook.timeout < 1 || hook.timeout > MAX_TIMEOUT_SECONDS) {
      fail(where, `timeout must be a whole number of seconds between 1 and ${MAX_TIMEOUT_SECONDS}`);
    }
  }

  if ('enabled' in hook && typeof hook.enabled !== 'boolean') fail(where, 'enabled must be true or false');

  // `confirm` is the documented confirmation prompt (https://kiro.dev/docs/hooks/#confirmation-prompts):
  //   { "question": string, "options": [{ "id": string, "label": string, "run": boolean }] }
  // Extra keys inside `confirm` and its option objects are tolerated on purpose: only the documented
  // fields are ours to judge, and a stricter inner allowlist is how this check got the shape wrong twice.
  if ('confirm' in hook) {
    const confirm = hook.confirm;
    if (!isObject(confirm)) {
      fail(where, 'confirm must be an object: { question, options: [{ id, label, run }] }');
    } else {
      if (typeof confirm.question !== 'string' || confirm.question.trim() === '') {
        fail(where, 'confirm.question must be a non-empty string');
      }
      const options = confirm.options;
      if (!Array.isArray(options) || options.length === 0) {
        fail(where, 'confirm.options must be a non-empty array of { id, label, run } objects');
      } else {
        options.forEach((option, index) => {
          const at = `confirm.options[${index}]`;
          if (!isObject(option)) {
            fail(where, `${at} must be an object: { id, label, run }`);
            return;
          }
          for (const key of ['id', 'label']) {
            if (typeof option[key] !== 'string' || option[key].trim() === '') {
              fail(where, `${at}.${key} must be a non-empty string`);
            }
          }
          if (typeof option.run !== 'boolean') fail(where, `${at}.run must be true or false`);
        });
      }
    }
  }

  if (!isObject(hook.action)) return fail(where, 'action must be an object');
  if (hook.action.type !== 'command') fail(where, 'action.type must be "command"');
  const command = hook.action.command;
  if (typeof command !== 'string' || command.trim() === '') {
    return fail(where, 'action.command must be a non-empty string');
  }
  resolveCommand(where, command, packages, rootScripts);
}

const hooksRoot = join(ROOT, HOOK_DIR);
if (!existsSync(hooksRoot)) {
  console.error(`${HOOK_DIR} is missing — Kiro loads hooks from there`);
  process.exit(1);
}

const packages = workspaceScripts();
const rootScripts = readJson(join(ROOT, 'package.json')).scripts ?? {};
const entries = readdirSync(hooksRoot).sort();
const files = entries.filter((entry) => entry.endsWith('.json'));
for (const other of entries.filter((entry) => !entry.endsWith('.json'))) {
  warn(`${HOOK_DIR}/${other}`, 'not a .json hook file — Kiro will not load it');
}

if (files.length === 0) fail(HOOK_DIR, 'no .json hook files');

let hookCount = 0;
for (const file of files) {
  const path = `${HOOK_DIR}/${file}`;
  let document;
  try {
    document = readJson(join(hooksRoot, file));
  } catch (error) {
    fail(path, `not valid JSON: ${error.message}`);
    continue;
  }
  if (document.version !== 'v1') fail(path, `version must be "v1", got ${JSON.stringify(document.version)}`);
  if (!Array.isArray(document.hooks) || document.hooks.length === 0) {
    fail(path, 'hooks must be a non-empty array');
    continue;
  }
  lines.push(`${path} — ${document.hooks.length} hook${document.hooks.length === 1 ? '' : 's'}`);
  document.hooks.forEach((hook, index) => {
    hookCount += 1;
    validateHook(`${path} hooks[${index}]`, hook, packages, rootScripts);
    // Only file-save hooks match a path; Stop and the like fire without one, so no sample table applies.
    if (isObject(hook) && hook.trigger === 'PostFileSave') checkMatcherSamples(file, hook, `${path} hooks[${index}]`);
  });
}

for (const line of lines) console.log(line);
for (const warning of warnings) console.error(`warning: ${warning}`);
if (errors.length > 0) {
  for (const error of errors) console.error(error);
  console.error(`\n${errors.length} problem${errors.length === 1 ? '' : 's'} in ${files.length} hook file(s)`);
  process.exit(1);
}
console.log(`\n${hookCount} hooks in ${files.length} files: schema valid, every command resolves`);
