// Tiny option parser: `--name value`, `--name=value`, and boolean flags. `-h` is `--help`.
import { UsageError } from './traces.js';

export type OptionKind = 'value' | 'flag';
export type Values = Map<string, string | true>;

export function valueOf(values: Values, name: string): string | undefined {
  const found = values.get(name);
  return typeof found === 'string' ? found : undefined;
}

export function parseArgs(
  args: string[],
  options: Record<string, OptionKind>,
): { positionals: string[]; values: Values } {
  const positionals: string[] = [];
  const values: Values = new Map();

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!;
    if (arg === '-h') {
      values.set('--help', true);
      continue;
    }
    if (!arg.startsWith('--')) {
      positionals.push(arg);
      continue;
    }
    const separator = arg.indexOf('=');
    const name = separator === -1 ? arg : arg.slice(0, separator);
    const inline = separator === -1 ? undefined : arg.slice(separator + 1);
    const kind = options[name];
    if (kind === undefined) throw new UsageError(`unknown option ${name}`);
    if (kind === 'flag') {
      if (inline !== undefined) throw new UsageError(`${name} does not take a value`);
      values.set(name, true);
      continue;
    }
    const next = inline ?? args[index + 1];
    if (next === undefined || next.startsWith('--')) {
      // `--out --help` would otherwise write into a directory called "--help".
      throw new UsageError(`${name} needs a value (use ${name}=<value> for a value that starts with --)`);
    }
    if (inline === undefined) index += 1;
    values.set(name, next);
  }
  return { positionals, values };
}
