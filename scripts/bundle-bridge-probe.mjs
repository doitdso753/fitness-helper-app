import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { embedWeb } from './embedded-web.mjs';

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
      input: fileURLToPath(new URL('tests/bridge-probe.ts', web)),
      output: { format: 'iife', inlineDynamicImports: true },
    },
  },
});
const js = output.output.find((file) => file.type === 'chunk').code;
const html = embedWeb(
  '<html><head><meta name="viewport" content="width=device-width"><script defer src="./assets/probe.js"></script><link rel="stylesheet" href="./assets/probe.css"></head><body></body></html>',
  (name) =>
    name.endsWith('.js')
      ? js
      : 'body{color:black;background:white;font:16px monospace;line-height:1.4}',
);
const dir = new URL('../apps/mobile/web-build/', import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL('probe.embedded.json', dir), JSON.stringify({ html }));
