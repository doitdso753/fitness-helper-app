import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, readFileSync, rmSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import '../scripts/bundle-migration.mjs';
import { migrate } from '../apps/mobile/src/database/repositories/migration-repository.ts';

const migration = JSON.parse(
  readFileSync(
    new URL(
      '../apps/mobile/src/database/migrations/001.generated.json',
      import.meta.url,
    ),
    'utf8',
  ),
);

// Expo 연결과 같은 트랜잭션 경계에서 실제 SQLite 파일 사용
function fixture(t) {
  const folder = mkdtempSync(join(tmpdir(), 'fitness-m12-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  return (name = 'app.db') => {
    const file = join(folder, name);
    const db = new DatabaseSync(file);
    t.after(() => {
      if (db.isOpen) db.close();
    });
    const connection = {
      execAsync: async (sql) => db.exec(sql),
      getFirstAsync: async (sql) => db.prepare(sql).get() ?? null,
      getAllAsync: async (sql) => db.prepare(sql).all(),
      runAsync: async (sql, ...values) => db.prepare(sql).run(...values),
    };
    return { file, db, connection };
  };
}

test('TC-M0-12-01 신규 설정은 한 번만 생성하고 재실행 시 변경값을 보존한다', async (t) => {
  const open = fixture(t);
  const first = open();
  const uuid = randomUUID();
  await migrate(first.connection, migration, () => uuid);
  const row = first.db.prepare('SELECT * FROM app_settings').get();
  assert.deepEqual(
    { ...row },
    {
      id: 1,
      uuid,
      prep_mode: 'OFF',
      prep_duration_ms: null,
      singleton: 1,
      revision: 0,
      theme: 'SYSTEM',
      work_mode: 'OFF',
      work_duration_ms: null,
      rest_enabled: 1,
      rest_duration_ms: 90000,
      target_count: null,
      final_rest_enabled: 0,
      notification_settings_json: JSON.stringify({
        soundEnabled: true,
        vibrationEnabled: true,
        voiceEnabled: false,
        notificationVolumePercent: 100,
        preAlertSeconds: 0,
      }),
      created_at: row.created_at,
      updated_at: row.created_at,
      deleted_at: null,
    },
  );
  assert.equal(new Date(row.created_at).toISOString(), row.created_at);
  assert.equal(
    first.db.prepare('SELECT COUNT(*) n FROM timer_presets').get().n,
    0,
  );
  first.db.exec("UPDATE app_settings SET theme='DARK',revision=1");
  first.db.close();
  const second = open();
  await migrate(second.connection, migration, assert.fail);
  assert.deepEqual(
    {
      ...second.db
        .prepare('SELECT count(*) n,id,uuid,theme,revision FROM app_settings')
        .get(),
    },
    { n: 1, id: 1, uuid, theme: 'DARK', revision: 1 },
  );
  for (const [key, value] of Object.entries({
    foreign_keys: 1,
    recursive_triggers: 1,
    journal_mode: 'wal',
    user_version: 1,
    busy_timeout: 3000,
  })) {
    assert.equal(
      Object.values(second.db.prepare('PRAGMA ' + key).get())[0],
      value,
    );
  }
});

test('TC-M0-12-02 DDL·설정·버전 기록 중 실패를 전부 롤백하고 재시도한다', async (t) => {
  const open = fixture(t);
  for (const stage of ['ddl', 'seed', 'version']) {
    const { db, connection } = open(stage + '.db');
    const exec = connection.execAsync;
    connection.execAsync = async (sql) => {
      await exec(sql);
      if (stage === 'ddl' && sql === migration.ddl)
        await exec('INSERT INTO missing_table VALUES(1)');
      if (stage === 'version' && sql === 'PRAGMA user_version=1')
        throw new Error('INJECTED');
    };
    await assert.rejects(
      migrate(connection, migration, () => {
        if (stage === 'seed') throw new Error('INJECTED');
        return randomUUID();
      }),
      /missing_table|INJECTED/,
    );
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, 0);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM sqlite_schema').get().n, 0);
    assert.equal(db.isTransaction, false);
    connection.execAsync = exec;
    await migrate(connection, migration, randomUUID);
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, 1);
  }
});

test('TC-M0-12-02 미확인 DB 사본과 상위 버전은 원본 바이트를 변경하지 않는다', async (t) => {
  const open = fixture(t);
  for (const version of [0, 1, 2]) {
    const original = open('source' + version);
    original.db.exec(
      "CREATE TABLE legacy(v TEXT); INSERT INTO legacy VALUES('keep'); PRAGMA user_version=" +
        version,
    );
    original.db.close();
    const name = 'copy' + version;
    copyFileSync(original.file, join(original.file, '..', name));
    const copy = open(name);
    await assert.rejects(
      migrate(copy.connection, migration, assert.fail),
      version === 2 ? /DB_VERSION_NEWER/ : /DB_MIGRATION_REQUIRED/,
    );
    copy.db.close();
    assert.deepEqual(readFileSync(copy.file), readFileSync(original.file));
  }
});

test('버전 1의 누락된 설정을 임의로 다시 만들지 않는다', async (t) => {
  const { db, connection } = fixture(t)();
  await migrate(connection, migration, randomUUID);
  assert.throws(
    () =>
      db.exec('INSERT OR REPLACE INTO app_settings SELECT * FROM app_settings'),
    /DB_SOFT_DELETE_REQUIRED/,
  );
  db.exec('UPDATE app_settings SET deleted_at=updated_at');
  await assert.rejects(
    migrate(connection, migration, assert.fail),
    /DB_INTEGRITY_FAILED/,
  );
  assert.equal(
    db
      .prepare('SELECT count(*) n FROM app_settings WHERE deleted_at IS NULL')
      .get().n,
    0,
  );
});

test('001 운동 전 대기 모드 제약과 재실행 시 진행 상태 보존', async (t) => {
  const { db, connection } = fixture(t)();
  await migrate(connection, migration, randomUUID);
  db.exec(`BEGIN;
 UPDATE app_settings SET theme='DARK';
 INSERT INTO timer_presets(uuid,name,sort_order,work_mode,work_duration_ms,rest_enabled,target_count,final_rest_enabled,notification_settings_json,created_at,updated_at)
 VALUES('00000000-0000-4000-8000-000000000001','운동',1,'COUNTDOWN',30000,0,3,0,'{}','a','a');
 INSERT INTO timer_sessions(uuid,preset_id,work_mode,work_duration_ms,rest_enabled,target_count,final_rest_enabled,notification_settings_json,status,phase,current_set,current_interval_id,started_at,deadline_ms,clock_wall_ms,created_at,updated_at)
 VALUES('00000000-0000-4000-8000-000000000002',1,'COUNTDOWN',30000,0,3,0,'{}','ACTIVE','WORK',2,1,'a',30000,0,'a','a');
 INSERT INTO timer_intervals(uuid,session_id,set_no,phase,attempt,status,planned_ms,started_at,created_at,updated_at)
 VALUES('00000000-0000-4000-8000-000000000003',1,2,'WORK',1,'RUNNING',30000,'a','a','a');
 INSERT INTO session_events(session_id,interval_id,command_id,command_type,payload_hash,session_revision,effective_at_ms,payload_json,result_json,created_at) VALUES(1,1,'c','START_SET','h',1,0,'{}','{}','a');
 INSERT INTO notification_jobs(session_id,logical_key,generation,kind,fire_at_ms,desired,state,created_at,updated_at)
 VALUES(1,'k',1,'WORK_END',30000,'SCHEDULE','PENDING','a','a');
 COMMIT;`);
  assert.throws(
    () =>
      db.exec(
        "UPDATE app_settings SET prep_mode='EVERY_SET',prep_duration_ms=5000",
      ),
    /CHECK/,
  );
  assert.throws(
    () =>
      db.exec(
        "UPDATE timer_presets SET prep_mode='FIRST_ONLY',prep_duration_ms=1500",
      ),
    /CHECK/,
  );
  db.exec(
    "UPDATE timer_presets SET prep_mode='FIRST_ONLY',prep_duration_ms=5000",
  );
  assert.throws(
    () =>
      db.exec(
        "UPDATE timer_sessions SET prep_mode='FIRST_ONLY',prep_duration_ms=5000,phase='PREP'",
      ),
    /CHECK/,
  );
  db.exec(
    "UPDATE timer_sessions SET prep_mode='EVERY_SET',prep_duration_ms=5000,phase='PREP';UPDATE timer_intervals SET phase='PREP',planned_ms=5000",
  );
  await migrate(connection, migration, assert.fail);
  assert.equal(
    db.prepare('SELECT phase FROM timer_sessions').get().phase,
    'PREP',
  );
});

test('TC-M1-06-01 신규 설정으로 휴식 한 번만 실행하고 세트 요청을 거부한다', async (t) => {
  const { readSettings } =
    await import('../apps/mobile/src/database/repositories/bridge-repository.ts');
  const { startTimerSession, transitionSingleRest, timerSummary } =
    await import('../apps/mobile/src/services/timer-session.ts');
  const { db, connection } = fixture(t)();
  await migrate(connection, migration, randomUUID);
  const { quickTimer } = await readSettings(connection);
  let now = 1000;
  const active = startTimerSession(quickTimer, now);
  assert.equal(active.status, 'ACTIVE');
  assert.equal(active.phase, 'REST');
  assert.equal(active.currentSet, null);
  assert.equal(active.targetCount, null);
  assert.equal(active.finalRestEnabled, false);
  assert.equal(active.deadlineMs, 91000);
  assert.deepEqual(active.interval, {
    phase: 'REST',
    setNo: null,
    plannedMs: 90000,
    status: 'RUNNING',
  });
  function rejectSetCommands(state) {
    const before = structuredClone(state);
    const changes = () => db.prepare('SELECT total_changes() AS n').get().n;
    const count = changes();
    for (const command of [
      'GET_SETS',
      'COMPLETE_SET',
      'START_SET',
      'UNDO_SET',
    ]) {
      assert.throws(
        () => transitionSingleRest(state, command, now),
        /INVALID_STATE/,
      );
      assert.deepEqual(state, before);
    }
    assert.equal(changes(), count);
  }
  rejectSetCommands(active);
  now += 89999;
  assert.equal(transitionSingleRest(active, 'REST_DEADLINE', now), active);
  now++;
  const ready = transitionSingleRest(active, 'REST_DEADLINE', now);
  assert.equal(ready.phase, 'READY_TO_FINISH');
  assert.equal(ready.status, 'ACTIVE');
  assert.equal(ready.deadlineMs, null);
  assert.equal(ready.interval.status, 'ELAPSED');
  assert.equal(ready.interval.endedAtMs, 91000);
  assert.equal(ready.confirmedCount, 0);
  assert.equal(ready.elapsedCount, 0);
  assert.deepEqual(timerSummary(ready, now), { totalMs: 90000 });
  rejectSetCommands(ready);
  now += 20000;
  assert.equal(transitionSingleRest(ready, 'REST_DEADLINE', now), ready);
  assert.deepEqual(transitionSingleRest(active, 'REST_DEADLINE', now), ready);
  assert.throws(
    () => startTimerSession({ ...quickTimer, targetCount: 1 }, now),
    /VALIDATION_ERROR/,
  );
  const work = {
    ...quickTimer,
    workMode: 'COUNTDOWN',
    workDurationMs: 45000,
    targetCount: 4,
    finalRestEnabled: true,
  };
  for (const prepMode of ['OFF', 'FIRST_ONLY', 'EVERY_SET']) {
    const session = startTimerSession(
      { ...work, prepMode, prepDurationMs: prepMode === 'OFF' ? null : 3000 },
      now,
    );
    assert.equal(session.currentSet, 1);
    assert.equal(session.targetCount, 4);
    assert.equal(session.interval.setNo, 1);
    assert.equal(session.phase, prepMode === 'OFF' ? 'WORK' : 'PREP');
    assert.throws(
      () => transitionSingleRest(session, 'REST_DEADLINE', now),
      /INVALID_STATE/,
    );
    assert.deepEqual(timerSummary(session, now + 1000), {
      totalMs: 1000,
      confirmedCount: 0,
      elapsedCount: 0,
    });
  }
});
