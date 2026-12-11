import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const root = process.cwd();
const scanRoots = ['backend/src', 'backend/prisma', 'frontend/src', 'frontend/e2e', 'scripts'];
const files = [];
const ignored = new Set(['node_modules', 'dist', 'coverage', 'playwright-report', 'test-results']);
function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && ignored.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/.test(entry.name)) files.push(full);
  }
}
for (const dir of scanRoots) walk(path.join(root, dir));
for (const file of ['backend/jest.config.js', 'backend/nest-cli.json', 'frontend/vite.config.ts', 'frontend/playwright.config.ts']) {
  const full = path.join(root, file);
  if (fs.existsSync(full) && !files.includes(full)) files.push(full);
}

const candidatesFor = (base) => [
  base, `${base}.ts`, `${base}.tsx`, `${base}.mts`, `${base}.cts`,
  `${base}.js`, `${base}.jsx`, `${base}.mjs`, `${base}.cjs`,
  path.join(base, 'index.ts'), path.join(base, 'index.tsx'), path.join(base, 'index.js'), path.join(base, 'index.jsx'),
];
let imports = 0;
const missing = [];
const importPattern = /(?:\bfrom\s*|\bimport\s*\()\s*['"]([^'"]+)['"]|\bimport\s*['"]([^'"]+)['"]/g;
for (const file of files) {
  const source = fs.readFileSync(file, 'utf8');
  importPattern.lastIndex = 0;
  let match;
  while ((match = importPattern.exec(source))) {
    const specifier = match[1] || match[2];
    if (!specifier?.startsWith('.')) continue;
    imports += 1;
    const base = path.resolve(path.dirname(file), specifier);
    if (!candidatesFor(base).some((candidate) => fs.existsSync(candidate))) {
      missing.push(`${path.relative(root, file)} -> ${specifier}`);
    }
  }
}
console.log(`Relative import check: ${imports} relative imports scanned across ${files.length} files; ${missing.length} missing.`);
for (const item of missing) console.error(`MISSING  ${item}`);
if (missing.length) process.exitCode = 1;
