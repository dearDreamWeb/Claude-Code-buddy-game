import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configPath = path.join(root, 'tsconfig.checkjs.json');
const baselinePath = path.join(root, 'checkjs-baseline.json');
const config = ts.readConfigFile(configPath, ts.sys.readFile);
if (config.error) {
  console.error(ts.flattenDiagnosticMessageText(config.error.messageText, '\n'));
  process.exit(1);
}
const options = ts.parseJsonConfigFileContent(config.config, ts.sys, root, undefined, configPath);
const program = ts.createProgram(options.fileNames, options.options);
const diagnostics = [...options.errors, ...ts.getPreEmitDiagnostics(program)]
  .filter(diagnostic => diagnostic.category === ts.DiagnosticCategory.Error);

function diagnosticKey(diagnostic) {
  const file = diagnostic.file ? path.relative(root, diagnostic.file.fileName).replaceAll('\\', '/') : '(config)';
  const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')
    .replaceAll(root.replaceAll('\\', '/'), '<project>')
    .replaceAll(root, '<project>');
  const hash = createHash('sha256').update(message).digest('hex').slice(0, 16);
  return `${file}|TS${diagnostic.code}|${hash}`;
}

const counts = new Map();
for (const diagnostic of diagnostics) {
  const key = diagnosticKey(diagnostic);
  counts.set(key, (counts.get(key) || 0) + 1);
}

if (process.argv.includes('--write-baseline')) {
  const sorted = Object.fromEntries([...counts.entries()].sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(baselinePath, JSON.stringify(sorted, null, 2) + '\n', 'utf8');
  console.log(`checkJs baseline recorded: ${diagnostics.length} diagnostics`);
} else {
  const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
  const remaining = new Map(Object.entries(baseline));
  const fresh = diagnostics.filter(diagnostic => {
    const key = diagnosticKey(diagnostic);
    const count = remaining.get(key) || 0;
    if (count === 0) return true;
    remaining.set(key, count - 1);
    return false;
  });
  const resolved = [...remaining.values()].reduce((sum, count) => sum + count, 0);
  console.log(`checkJs: ${diagnostics.length - fresh.length} known, ${resolved} resolved, ${fresh.length} new diagnostics`);
  if (fresh.length) {
    const host = {
      getCurrentDirectory: () => root,
      getCanonicalFileName: file => file,
      getNewLine: () => '\n',
    };
    console.error(ts.formatDiagnosticsWithColorAndContext(fresh, host));
    process.exitCode = 1;
  }
}
