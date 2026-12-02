// Validates every traces/**/*.trace.json and tasks/*.task.json against the v1 schema.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import Ajv from 'ajv';

const schema = JSON.parse(readFileSync('packages/core/schema/trace.v1.json', 'utf8'));
const ajv = new Ajv({ allErrors: true });
const trace = ajv.compile(schema);
const task = ajv.compile({ ...schema, $id: undefined, ...schema.definitions.task, definitions: schema.definitions });

const files = (dir, suffix) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && f.name.endsWith(suffix))
    .map((f) => join(f.parentPath, f.name));

let bad = 0;
for (const [validate, dir, suffix] of [[trace, 'traces', '.trace.json'], [task, 'tasks', '.task.json']]) {
  for (const file of files(dir, suffix)) {
    if (validate(JSON.parse(readFileSync(file, 'utf8')))) {
      console.log(`ok   ${file}`);
    } else {
      bad++;
      console.error(`FAIL ${file}\n${ajv.errorsText(validate.errors, { separator: '\n  ' })}`);
    }
  }
}
process.exit(bad ? 1 : 0);
