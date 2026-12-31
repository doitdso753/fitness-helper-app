import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { embedWeb } from '../scripts/embedded-web.mjs';

const entry =
  '<html><head><script defer src="./assets/app.js"></script><link rel="stylesheet" href="./assets/app.css"></head><body><div id="root"></div></body></html>';
const assets = {
  'app.js': 'const text = "$&";\r\n',
  'app.css': 'body{margin:0}',
};

test('내장 HTML에는 로컬 CSS와 JS만 포함하고 두 해시를 CSP에 고정한다', () => {
  const page = embedWeb(entry, (name) => assets[name]);
  assert.doesNotMatch(page, /\b(src|href)=|unsafe-inline|unsafe-eval/);
  for (const type of ['script', 'style']) {
    const code = page.match(
      new RegExp('<' + type + '>([\\s\\S]+?)</' + type + '>'),
    )[1];
    const digest = createHash('sha256').update(code).digest('base64');
    assert.ok(page.includes(type + "-src 'sha256-" + digest + "'"));
  }
  assert.ok(page.includes('const text = "$&";\n'));
  assert.ok(page.indexOf('<script>') > page.indexOf('id="root"'));
  for (const directive of [
    'default-src',
    'connect-src',
    'frame-src',
    'object-src',
    'form-action',
    'base-uri',
  ]) {
    assert.ok(page.includes(directive + " 'none'"));
  }
});

test('경로 이탈, 추가 문서, 개발 코드 또는 잘못된 인라인 자산이 있으면 빌드를 중단한다', () => {
  for (const replacement of [
    '../app.js',
    'https://example.org/app.js',
    './assets/../app.js',
  ]) {
    assert.throws(
      () =>
        embedWeb(entry.replace('./assets/app.js', replacement), assert.fail),
      /WEB_ENTRY_INVALID/,
    );
  }
  assert.throws(
    () => embedWeb(entry + '<iframe></iframe>', assert.fail),
    /WEB_ENTRY_INVALID/,
  );
  for (const invalid of [
    '',
    'http://127.0.0.1:5173/',
    '</SCRIPT>',
    '/@vite/client',
  ]) {
    assert.throws(
      () =>
        embedWeb(entry, (name) =>
          name.endsWith('.js') ? invalid : assets[name],
        ),
      /WEB_ASSET_INVALID/,
    );
  }
  for (const invalid of [
    '@import "remote.css"',
    'a{background:url(https://example.org)}',
    '</style>',
  ]) {
    assert.throws(
      () =>
        embedWeb(entry, (name) =>
          name.endsWith('.css') ? invalid : assets[name],
        ),
      /WEB_ASSET_INVALID/,
    );
  }
});
