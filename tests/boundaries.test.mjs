import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('공유 계약은 허용하고 앱 교차 참조는 차단한다', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'fitness-imports-'));
  for (const root of ['apps/web/src', 'apps/mobile/src', 'packages/shared']) {
    mkdirSync(join(cwd, root), { recursive: true });
  }
  const script = fileURLToPath(
    new URL('../scripts/check-boundaries.mjs', import.meta.url),
  );
  function check(code) {
    writeFileSync(join(cwd, 'apps/web/src/index.ts'), code);
    return spawnSync(process.execPath, [script], { cwd, encoding: 'utf8' });
  }
  assert.equal(check("import { settings } from '@fitness/shared'").status, 0);
  for (const code of [
    "import '../../mobile/src/db'",
    "import('@fitness/mobile')",
    "export * from '../../mobile/src/db'",
  ]) {
    const result = check(code);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /금지된 모듈 참조/);
  }
});
