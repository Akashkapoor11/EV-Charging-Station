import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const directories = ['scripts', 'backend', 'frontend'];
const ignored = new Set(['node_modules', 'dist', 'coverage', 'playwright-report', 'test-results']);
const files = [];
function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && ignored.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(js|mjs|cjs)$/.test(entry.name)) files.push(full);
  }
}
for (const directory of directories) walk(path.join(root, directory));
let failed = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) {
    failed += 1;
    console.error(`FAIL  ${path.relative(root, file)}\n${result.stderr || result.stdout}`);
  }
}
console.log(`JavaScript/config syntax check: ${files.length} files scanned; ${failed} errors.`);
if (failed) process.exitCode = 1;
