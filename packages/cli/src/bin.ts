#!/usr/bin/env node
// tabquest explore | replay | codegen — see `tabquest --help`.
// Exit codes: 0 no trap/blocked findings, 1 there are, 2 usage error or crash, 3 truncated without a verdict.
import { runCli } from './cli.js';
import { createEngine } from './engine.js';

const code = await runCli(process.argv.slice(2), {
  engine: createEngine(),
  io: {
    out: (text) => process.stdout.write(text),
    err: (text) => process.stderr.write(text),
  },
  cwd: process.cwd(),
  env: process.env,
});
process.exit(code);
