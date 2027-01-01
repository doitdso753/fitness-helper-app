import type { SQLiteDatabase } from 'expo-sqlite';

type Connection = Pick<
  SQLiteDatabase,
  'getFirstAsync' | 'getAllAsync' | 'execAsync' | 'runAsync'
>;
type Migration = { ddl: string; schema: readonly string[] };

export class MigrationError extends Error {
  constructor(
    code:
      | 'DB_MIGRATION_REQUIRED'
      | 'DB_VERSION_NEWER'
      | 'DB_CAPABILITY_FAILED'
      | 'DB_INTEGRITY_FAILED',
  ) {
    super(code);
  }
}

async function inspect(db: Connection, migration: Migration) {
  const version = (
    await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version')
  )?.user_version;
  if (version !== undefined && version > 1)
    throw new MigrationError('DB_VERSION_NEWER');
  const objects = await db.getAllAsync<{ sql: string }>(
    "SELECT sql FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*' ORDER BY name",
  );
  if (version === 0 && objects.length === 0) return 0;
  // 버전만 같은 다른 DB와 일부 테이블이 누락된 DB의 자동 초기화 차단
  if (
    version !== 1 ||
    objects.length !== migration.schema.length ||
    objects.some((item, i) => item.sql !== migration.schema[i])
  ) {
    throw new MigrationError('DB_MIGRATION_REQUIRED');
  }
  return version;
}

async function verify(db: Connection) {
  const check = await db.getFirstAsync<{ integrity_check: string }>(
    'PRAGMA integrity_check',
  );
  const settings = await db.getFirstAsync<{ count: number }>(
    'SELECT count(*) AS count FROM app_settings WHERE singleton=1 AND deleted_at IS NULL',
  );
  if (
    check?.integrity_check !== 'ok' ||
    settings?.count !== 1 ||
    (await db.getFirstAsync('PRAGMA foreign_key_check'))
  ) {
    throw new MigrationError('DB_INTEGRITY_FAILED');
  }
}

export async function migrate(
  db: Connection,
  migration: Migration,
  createUuid: () => string,
) {
  // 미확인 DB는 영구 설정인 WAL을 변경하기 전 보존
  await inspect(db, migration);
  // REPLACE의 암묵적 삭제에도 물리 삭제 방지 트리거 적용
  await db.execAsync(
    'PRAGMA foreign_keys=ON; PRAGMA recursive_triggers=ON; PRAGMA busy_timeout=3000;',
  );
  const mode = await db.getFirstAsync<{ journal_mode: string }>(
    'PRAGMA journal_mode=WAL',
  );
  const fk = await db.getFirstAsync<{ foreign_keys: number }>(
    'PRAGMA foreign_keys',
  );
  const timeout = await db.getFirstAsync<{ timeout: number }>(
    'PRAGMA busy_timeout',
  );
  const json = await db.getFirstAsync<{ valid: number }>(
    `SELECT json_valid('{}') AS valid`,
  );
  if (
    mode?.journal_mode !== 'wal' ||
    fk?.foreign_keys !== 1 ||
    timeout?.timeout !== 3000 ||
    json?.valid !== 1
  )
    throw new MigrationError('DB_CAPABILITY_FAILED');

  // 동일 연결에서 쓰기 잠금 획득 후 다른 초기화 작업의 선행 커밋 여부 재확인
  await db.execAsync('BEGIN IMMEDIATE');
  try {
    const version = await inspect(db, migration);
    if (version === 0) {
      await db.execAsync(migration.ddl);
      const now = new Date().toISOString();
      await db.runAsync(
        `INSERT INTO app_settings
 (uuid, singleton, revision, theme, work_mode, work_duration_ms, rest_enabled, rest_duration_ms, target_count, final_rest_enabled, notification_settings_json, created_at, updated_at)
 VALUES (?, 1, 0, 'SYSTEM', 'OFF', NULL, 1, 90000, NULL, 0, ?, ?, ?)`,
        createUuid(),
        JSON.stringify({
          soundEnabled: true,
          vibrationEnabled: true,
          voiceEnabled: false,
          notificationVolumePercent: 100,
          preAlertSeconds: 0,
        }),
        now,
        now,
      );
      await db.execAsync('PRAGMA user_version=1');
      if ((await inspect(db, migration)) !== 1)
        throw new MigrationError('DB_INTEGRITY_FAILED');
      await verify(db);
    }
    await db.execAsync('COMMIT');
  } catch (error) {
    await db.execAsync('ROLLBACK');
    throw error;
  }
  await verify(db);
}
