import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('TC-M0-06-01 로컬 HTML과 상대 경로 JS·CSS만 배포한다', () => {
  const entry = new URL('../dist/index.html', import.meta.url);
  const html = readFileSync(entry, 'utf8');
  assert.doesNotMatch(
    html,
    /crossorigin|type="module"|@vite|localhost|127\.0\.0\.1/,
  );
  assert.match(html, /<script defer src="/);
  const refs = Array.from(
    html.matchAll(/(?:src|href)="([^"]+)"/g),
    (match) => match[1],
  );
  assert.deepEqual(refs.map((path) => path.split('.').pop()).sort(), [
    'css',
    'js',
  ]);
  for (const path of refs) {
    assert.match(path, /^\.\/assets\/[\w-]+\.(css|js)$/);
    const asset = readFileSync(new URL(path, entry), 'utf8');
    assert.ok(asset.length > 0);
    assert.doesNotMatch(
      asset,
      /@vite\/client|localhost:5173|127\.0\.0\.1:5173/,
    );
    if (path.endsWith('.css')) assert.doesNotMatch(asset, /@import|url\(/i);
  }
});
