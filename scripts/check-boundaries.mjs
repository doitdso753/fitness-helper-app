import { readdirSync, readFileSync } from 'node:fs';
import { resolve, relative, sep } from 'node:path';

const roots = ['apps/mobile', 'apps/web', 'packages/shared'];
const ignored = new Set(['node_modules', 'dist', '.expo', 'android', 'ios']);
function inspect(directory, root) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      if (!ignored.has(entry.name)) inspect(file, root);
      continue;
    }
    if (!/\.[cm]?[jt]sx?$/.test(file)) continue;
    const source = readFileSync(file, 'utf8');
    const imports =
      /\b(?:from\s*|import\s*(?:\(\s*)?|require\s*\(\s*)['"`]([^'"`]+)['"`]/g;
    for (const [, specifier] of source.matchAll(imports)) {
      const target = resolve(directory, specifier);
      const outside = relative(resolve(root), target).split(sep)[0] === '..';
      if (
        (specifier.startsWith('.') && outside) ||
        specifier.startsWith('/') ||
        /^@fitness\/(mobile|web)(\/|$)/.test(specifier) ||
        /^apps\/(mobile|web)\//.test(specifier)
      ) {
        console.error('금지된 모듈 참조', relative('.', file), specifier);
        process.exitCode = 1;
      }
    }
  }
}
for (const root of roots) inspect(root, root);
