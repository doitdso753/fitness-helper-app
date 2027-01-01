import { uuid } from 'expo';
import { openDatabaseAsync } from 'expo-sqlite';
import { useState, useEffect } from 'react';
import { Text, View } from 'react-native';
import migration from '../src/database/migrations/001.generated.json';
import { migrate } from '../src/database/repositories/migration-repository';

async function probe() {
  const db = await openDatabaseAsync(
    `tc-m0-12-${process.env.EXPO_PUBLIC_MIGRATION_RUN?.replace(/[^a-zA-Z0-9-]/g, '') || 'local'}.db`,
    {
      useNewConnection: true,
    },
  );
  try {
    const before = await db.getFirstAsync<{ user_version: number }>(
      'PRAGMA user_version',
    );
    let applied = 0;
    await migrate(db, migration, () => {
      applied++;
      return uuid.v4();
    });
    const result = await db.getFirstAsync<{
      n: number;
      created_at: string;
      defaults: number;
    }>(
      `SELECT COUNT(*) AS n,created_at,theme='SYSTEM' AND work_mode='OFF' AND rest_duration_ms=90000 AND revision=0 AS defaults FROM app_settings`,
    );
    const version = await db.getFirstAsync<{ user_version: number }>(
      'PRAGMA user_version',
    );
    const fk = await db.getFirstAsync<{ foreign_keys: number }>(
      'PRAGMA foreign_keys',
    );
    const mode = await db.getFirstAsync<{ journal_mode: string }>(
      'PRAGMA journal_mode',
    );
    const status = [
      `v${before?.user_version} -> v${version?.user_version} seed=${applied}`,
      `rows=${result?.n} defaults=${result?.defaults}`,
      result?.created_at,
      `FK=${fk?.foreign_keys} journal=${mode?.journal_mode}`,
    ];
    const trial = await openDatabaseAsync('tc-m0-12-' + uuid.v4() + '.db', {
      useNewConnection: true,
    });
    try {
      let failure = false;
      try {
        await migrate(trial, migration, () => {
          throw new Error('INJECTED');
        });
      } catch (error) {
        failure = error instanceof Error && error.message === 'INJECTED';
      }
      const objects = await trial.getFirstAsync<{ n: number }>(
        'SELECT count(*) AS n FROM sqlite_schema',
      );
      const after = await trial.getFirstAsync<{ user_version: number }>(
        'PRAGMA user_version',
      );
      if (!failure || objects?.n !== 0 || after?.user_version !== 0)
        throw new Error('ROLLBACK_FAILED');
      status.push('rollback v0 objects=0');
      await trial.execAsync(
        "CREATE TABLE legacy(v TEXT); INSERT INTO legacy VALUES ('keep');",
      );
      try {
        await migrate(trial, migration, () => uuid.v4());
        throw new Error('LEGACY_RESET');
      } catch (error) {
        if (!(
          error instanceof Error && error.message === 'DB_MIGRATION_REQUIRED'
        ))
          throw error;
      }
      const legacy = await trial.getFirstAsync<{ v: string }>(
        'SELECT v FROM legacy',
      );
      if (legacy?.v !== 'keep') throw new Error('DATA_LOST');
      status.push('DB_MIGRATION_REQUIRED', 'legacy preserved');
    } finally {
      await trial.closeAsync();
    }
    return status.join('\n');
  } finally {
    await db.closeAsync();
  }
}
// 라우터가 화면을 다시 마운트해도 프로세스의 첫 이행 결과 유지
let firstRun: Promise<string> | undefined;
export default function MigrationProbe() {
  const [report, setReport] = useState('M0-12');
  useEffect(() => {
    firstRun ??= probe();
    firstRun.then(setReport, (error: unknown) =>
      setReport(error instanceof Error ? error.message.slice(0, 190) : 'ERROR'),
    );
  }, []);
  return (
    <View
      style={{
        flex: 1,
        justifyContent: 'center',
        padding: 22,
        backgroundColor: 'white',
      }}
    >
      <Text style={{ fontSize: 18, color: 'black' }}>{report}</Text>
    </View>
  );
}
