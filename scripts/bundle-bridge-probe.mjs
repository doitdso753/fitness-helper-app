import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { embedWeb } from './embedded-web.mjs';

const work = process.argv.includes('--work');
const web = new URL('../apps/web/', import.meta.url);
const { build } = await import(
  createRequire(new URL('package.json', web)).resolve('vite')
);
// 배포용 웹 파일을 덮어쓰지 않도록 검증용 스크립트를 메모리에서만 빌드
const output = await build({
  configFile: false,
  root: fileURLToPath(web),
  build: {
    write: false,
    rollupOptions: {
      input: fileURLToPath(
        new URL(work ? 'tests/work-probe.tsx' : 'tests/bridge-probe.ts', web),
      ),
      output: { format: 'iife', inlineDynamicImports: true },
    },
  },
});
const js = output.output.find((file) => file.type === 'chunk').code;
// 운동 시간 시험에서 실제 포커스와 글자 확대 스타일을 확인하도록 앱 CSS 포함
const html = embedWeb(
  '<html lang="ko"><head><meta name="viewport" content="width=device-width"><script defer src="./assets/probe.js"></script><link rel="stylesheet" href="./assets/probe.css"></head><body></body></html>',
  (name) =>
    name.endsWith('.js')
      ? js
      : work
        ? readFileSync(new URL('src/styles.css', web), 'utf8')
        : 'body{color:black;background:white;font:16px monospace;line-height:1.4}',
);
const dir = new URL('../apps/mobile/web-build/', import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(
  new URL(work ? 'work.embedded.json' : 'probe.embedded.json', dir),
  JSON.stringify({ html }),
);
