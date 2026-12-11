import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { builtinModules } from 'node:module';

const root = process.cwd();
const builtins = new Set(builtinModules.flatMap((name) => [name, name.replace(/^node:/, '')]));
const workspaces = [
  { name: 'repository tooling', packageFile: 'package.json', roots: ['scripts'] },
  { name: 'backend', packageFile: 'backend/package.json', roots: ['backend/src', 'backend/prisma'] },
  { name: 'frontend', packageFile: 'frontend/package.json', roots: ['frontend/src', 'frontend/e2e'] },
];
const sourcePatterns = [
  /^\s*import\s+[^\n;]*?\s+from\s+['"]([^'"]+)['"]/gm,
  /^\s*import\s+['"]([^'"]+)['"]/gm,
  /^\s*export\s+[^\n;]*?\s+from\s+['"]([^'"]+)['"]/gm,
  /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
];
const missing = [];
let imports = 0;
function packageName(specifier) {
  if (specifier.startsWith('@')) return specifier.split('/').slice(0, 2).join('/');
  return specifier.split('/')[0];
}
function walk(dir, result = []) {
  if (!fs.existsSync(dir)) return result;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, result);
    else if (/\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/.test(entry.name)) result.push(full);
  }
  return result;
}
for (const workspace of workspaces) {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, workspace.packageFile), 'utf8'));
  const declared = new Set([
    ...Object.keys(manifest.dependencies || {}),
    ...Object.keys(manifest.devDependencies || {}),
    ...Object.keys(manifest.optionalDependencies || {}),
  ]);
  for (const scanRoot of workspace.roots) {
    for (const file of walk(path.join(root, scanRoot))) {
      const source = fs.readFileSync(file, 'utf8');
      for (const sourcePattern of sourcePatterns) {
        sourcePattern.lastIndex = 0;
        let match;
        while ((match = sourcePattern.exec(source))) {
          const specifier = match[1];
          if (!specifier || specifier.startsWith('.') || specifier.startsWith('@/') || specifier.startsWith('~/') || specifier.startsWith('node:')) continue;
          const name = packageName(specifier);
          if (builtins.has(name)) continue;
          imports += 1;
          if (!declared.has(name)) missing.push(`${workspace.name}: ${path.relative(root, file)} imports ${specifier}, but ${name} is not declared in ${workspace.packageFile}`);
        }
      }
    }
  }
}
console.log(`Workspace dependency check: ${imports} package imports scanned; ${missing.length} undeclared dependencies.`);
for (const item of missing) console.error(`MISSING  ${item}`);
if (missing.length) process.exitCode = 1;
