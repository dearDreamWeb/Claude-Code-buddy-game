import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const testDirectory = fileURLToPath(new URL('../tests/', import.meta.url));
const files = readdirSync(testDirectory)
  .filter(name => name.endsWith('.test.ts'))
  .sort()
  .map(name => join(testDirectory, name));

if (files.length === 0) {
  console.error('No TypeScript tests found.');
  process.exitCode = 1;
} else {
  const result = spawnSync(process.execPath, [...process.execArgv, '--test', ...files], { stdio: 'inherit' });
  if (result.error) console.error(result.error);
  process.exitCode = result.status ?? 1;
}
