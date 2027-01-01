import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const dir = new URL('../apps/mobile/src/database/migrations/', import.meta.url);
const ddl = readFileSync(new URL('001_initial_p0.sql', dir), 'utf8').replace(
  /\r\n/g,
  '\n',
);
const target = fileURLToPath(new URL('001.generated.json', dir));
// 원본 DDL에서 비교 기준을 추출해 기존 설치 DB에서의 시험 실행 방지
const db = new DatabaseSync(':memory:');
try {
  db.exec(ddl);
  const schema = db
    .prepare(
      "SELECT sql FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*' ORDER BY name",
    )
    .all()
    .map((row) => row.sql);
  const temporary = target + '.' + process.pid;
  writeFileSync(temporary, JSON.stringify({ ddl, schema }));
  renameSync(temporary, target);
} finally {
  db.close();
}
