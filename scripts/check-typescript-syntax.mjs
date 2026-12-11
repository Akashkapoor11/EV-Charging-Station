import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import process from 'node:process';

const root = process.cwd();
const require = createRequire(import.meta.url);
let ts;
try {
  ts = require('typescript');
} catch {
  const candidates = [
    '/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript/lib/typescript.js',
    '/usr/local/lib/node_modules/typescript/lib/typescript.js',
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) { ts = await import(candidate).then((m) => m.default || m); break; }
  }
}
if (!ts) {
  console.error('TypeScript compiler is not available. Install workspace dependencies with npm install, then rerun.');
  process.exit(2);
}

const roots = ['backend/src', 'backend/prisma', 'frontend/src', 'frontend/e2e', 'scripts'];
const standaloneFiles = ['frontend/vite.config.ts', 'frontend/playwright.config.ts'];
const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx|mts|cts)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) files.push(full);
  }
}
for (const relative of roots) if (fs.existsSync(path.join(root, relative))) walk(path.join(root, relative));
for (const relative of standaloneFiles) if (fs.existsSync(path.join(root, relative))) files.push(path.join(root, relative));

let errors = 0;
for (const file of files) {
  const source = fs.readFileSync(file, 'utf8');
  const isTsx = file.endsWith('.tsx');
  const result = ts.transpileModule(source, {
    fileName: file,
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.ReactJSX,
      experimentalDecorators: true,
      emitDecoratorMetadata: true,
      esModuleInterop: true,
    },
  });
  const diagnostics = result.diagnostics || [];
  for (const diagnostic of diagnostics) {
    if (diagnostic.category !== ts.DiagnosticCategory.Error) continue;
    errors += 1;
    const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n');
    const position = diagnostic.file && diagnostic.start != null ? diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start) : null;
    console.error(`${path.relative(root, file)}${position ? `:${position.line + 1}:${position.character + 1}` : ''}: ${message}`);
  }
}
console.log(`TypeScript syntax/transpile check: ${files.length} files scanned, ${errors} syntax errors.`);
if (errors) process.exitCode = 1;
console.log('Note: transpile-only check; it does not replace full project type-checking or framework builds.');
