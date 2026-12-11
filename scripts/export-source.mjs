import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import archiver from 'archiver';

const root = process.cwd();
const outputPath = path.join(root, 'frontend', 'public', 'greenhub-source.zip');
const outputRelative = 'frontend/public/greenhub-source.zip';
const excludedDirectories = new Set([
  '.git',
  'node_modules',
  'dist',
  'coverage',
  'playwright-report',
  'test-results',
]);
const allowedEnvironmentExamples = new Set([
  '.env.example',
  'infra/.env.production.example',
]);

function shouldInclude(relativePath, entry) {
  const normalized = relativePath.split(path.sep).join('/');
  const segments = normalized.split('/');

  if (segments.some((segment) => excludedDirectories.has(segment))) return false;
  if (normalized === outputRelative) return false;
  if (entry.isSymbolicLink()) return false;

  const basename = segments.at(-1) || '';
  if ((basename === '.env' || basename.startsWith('.env.')) && !allowedEnvironmentExamples.has(normalized)) {
    return false;
  }

  return entry.isFile();
}

function collectFiles(directory, relativeDirectory = '') {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const absolutePath = path.join(directory, entry.name);
    const relativePath = path.join(relativeDirectory, entry.name);

    if (entry.isDirectory()) {
      if (excludedDirectories.has(entry.name)) continue;
      files.push(...collectFiles(absolutePath, relativePath));
      continue;
    }

    if (shouldInclude(relativePath, entry)) {
      files.push({ absolutePath, relativePath: relativePath.split(path.sep).join('/') });
    }
  }
  return files;
}

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
const files = collectFiles(root).sort((a, b) => a.relativePath.localeCompare(b.relativePath));

await new Promise((resolve, reject) => {
  const output = fs.createWriteStream(outputPath);
  const archive = archiver('zip', { zlib: { level: 9 } });

  output.on('close', resolve);
  output.on('error', reject);
  archive.on('warning', (error) => {
    if (error.code === 'ENOENT') process.stderr.write(`${error.message}\n`);
    else reject(error);
  });
  archive.on('error', reject);
  archive.pipe(output);

  for (const file of files) {
    archive.file(file.absolutePath, { name: file.relativePath });
  }
  archive.finalize().catch(reject);
});

process.stdout.write(
  `Source export created: ${path.relative(root, outputPath)} (${files.length} files, ${fs.statSync(outputPath).size} bytes)\n`,
);
