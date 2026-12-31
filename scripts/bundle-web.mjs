import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { embedWeb } from './embedded-web.mjs';

const web = fileURLToPath(new URL('../apps/web/', import.meta.url));
const output = fileURLToPath(
  new URL('../apps/mobile/web-build/', import.meta.url),
);
const resolveWeb = createRequire(join(web, 'package.json'));
const vite = join(
  dirname(resolveWeb.resolve('vite/package.json')),
  'bin/vite.js',
);
// Xcode와 Gradle의 실행 경로에 pnpm이 없어도 빌드할 수 있도록 Node로 Vite 직접 실행
execFileSync(process.execPath, [vite, 'build', '--logLevel', 'error'], {
  cwd: web,
  env: { ...process.env, NODE_ENV: 'production' },
});
const read = (path) => readFileSync(join(web, 'dist', path), 'utf8');
const html = embedWeb(read('index.html'), (name) => read(join('assets', name)));
mkdirSync(output, { recursive: true });
const target = join(output, 'home.embedded.json');
// Metro가 작성 중인 파일을 읽지 않도록 임시 파일 작성 완료 후 교체
const temp = target + '.' + process.pid;
writeFileSync(temp, JSON.stringify({ html }));
renameSync(temp, target);
