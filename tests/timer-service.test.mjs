import { settingsStore } from '../apps/mobile/src/stores/settings-store.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import {
  initialTimeDraftSchema,
  timeDraftSchema,
} from '../packages/shared/src/index.ts';
import { createTimerService } from '../apps/mobile/src/services/timer-service.ts';
import { createTimerRepository } from '../apps/mobile/src/database/repositories/timer-repository.ts';
import { readSettings } from '../apps/mobile/src/database/repositories/bridge-repository.ts';
import { migrate } from '../apps/mobile/src/database/repositories/migration-repository.ts';
import '../scripts/bundle-migration.mjs';
const migration = JSON.parse(
  readFileSync(
    new URL(
      '../apps/mobile/src/database/migrations/001.generated.json',
      import.meta.url,
    ),
    'utf8',
  ),
);

// 메모리 DB에서 지원하지 않는 WAL 모드로 이행을 검증하기 위해 시험별 임시 파일 사용
async function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'm109-'));
  const db = new DatabaseSync(join(dir, 'timer.db'));
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const connection = {
    execAsync: async (sql) => db.exec(sql),
    getFirstAsync: async (sql, ...args) => db.prepare(sql).get(...args) ?? null,
    getAllAsync: async (sql, ...args) => db.prepare(sql).all(...args),
    runAsync: async (sql, ...args) => {
      const { changes, lastInsertRowid } = db.prepare(sql).run(...args);
      return { changes, lastInsertRowId: lastInsertRowid };
    },
  };
  await migrate(connection, migration, randomUUID);
  const config = (await readSettings(connection)).quickTimer;
  const repository = createTimerRepository(connection);
  const clock = { wallMs: 1700000000000, monoMs: 0, epoch: 'test' };
  let alarm;
  const runtime = {
    sample: () => ({ ...clock }),
    digest: async (text) => createHash('sha256').update(text).digest('hex'),
    uuid: randomUUID,
    deadlineId: (id, revision) => id + ':' + revision,
    schedule: (callback, delay) => {
      alarm = { callback, delay };
      return () => {
        alarm = undefined;
      };
    },
  };
  const service = createTimerService(repository, runtime);
  const timer = () => service.store.getState().timer;
  const advance = (ms) => {
    clock.monoMs += ms;
    clock.wallMs += ms;
  };
  const one = (sql) => db.prepare(sql).get();
  const changes = () => one('SELECT total_changes() AS n').n;
  return {
    db,
    one,
    changes,
    config,
    clock,
    service,
    timer,
    advance,
    alarm: () => alarm,
    repository,
    runtime,
  };
}

test('TC-M1-09-01 90초 단일 휴식, 만료 경계와 중복 콜백', async (t) => {
  const { service, timer, config, advance, one, alarm, changes } =
    await setup(t);
  await service.start(config);
  const running = timer();
  const stale = alarm();
  assert.equal(stale.delay, 90000);
  for (const [delta, seconds] of [
    [0, 90],
    [30000, 60],
    [60000, 0],
    [10000, 0],
  ]) {
    advance(delta);
    if (delta === 60000) {
      const changed = new Promise((resolve) => {
        const off = service.store.subscribe(() => {
          off();
          resolve();
        });
      });
      stale.callback();
      await changed;
    }
    assert.equal(service.remaining(running), seconds * 1000);
    assert.equal(timer() === null, seconds === 0);
  }
  assert.equal(alarm(), undefined);
  const before = changes();
  stale.callback();
  await service.refresh();
  assert.equal(changes(), before);
  assert.equal(one('SELECT count(*) AS n FROM timer_intervals').n, 1);
  assert.equal(one('SELECT status FROM timer_sessions').status, 'COMPLETED');
  assert.equal(one('SELECT status FROM timer_intervals').status, 'ELAPSED');
  assert.equal(
    one(
      "SELECT count(*) AS n FROM session_events WHERE command_type='FINISH' AND interval_id IS NULL",
    ).n,
    1,
  );
});

test('TC-M1-09-02 설정 재진입, 시작 원자성, 10초간 표시 갱신과 종료 확인', async (t) => {
  const { db, service, config, timer, one, changes, advance } = await setup(t);
  const before = changes();
  for (let i = 0; i < 2; i++) {
    await service.refresh();
    const draft = initialTimeDraftSchema.parse(config);
    assert.equal(timeDraftSchema.parse(draft).restDurationMs, 90000);
  }
  assert.equal(changes(), before);
  assert.equal(timer(), null);
  // 알림 작업 저장 단계에서 실패를 유도해 앞서 삽입한 세션과 구간까지 롤백되는지 검증
  db.exec(
    "CREATE TRIGGER fail_job BEFORE INSERT ON notification_jobs BEGIN SELECT RAISE(ABORT,'FAIL_JOB'); END",
  );
  const command = randomUUID();
  await assert.rejects(service.start(config, command), /FAIL_JOB/);
  for (const table of [
    'timer_sessions',
    'timer_intervals',
    'session_events',
    'notification_jobs',
  ])
    assert.equal(one('SELECT count(*) AS n FROM ' + table).n, 0);
  assert.equal(timer(), null);
  db.exec('DROP TRIGGER fail_job');
  const id = await service.start(config, command);
  assert.equal(await service.start(config, command), id);
  await assert.rejects(
    service.start({ ...config, restDurationMs: 30000 }, command),
    /CONFLICT/,
  );
  await assert.rejects(service.start(config), /ACTIVE_SESSION_EXISTS/);
  const session = timer();
  assert.equal(
    one(
      'SELECT i.uuid FROM timer_sessions s JOIN timer_intervals i ON s.current_interval_id=i.id AND i.session_id=s.id',
    ).uuid,
    session.intervalId,
  );
  assert.equal(one('SELECT count(*) AS n FROM session_events').n, 1);
  assert.equal(one('SELECT count(*) AS n FROM notification_jobs').n, 1);
  assert.equal(one('PRAGMA foreign_key_check'), undefined);
  const after = changes();
  let events = 0;
  const offSettings = settingsStore.subscribe(() => events++);
  const unsubscribe = service.store.subscribe(() => events++);
  for (let i = 1; i <= 50; i++) {
    advance(200);
    assert.equal(service.remaining(session), 90000 - i * 200);
  }
  unsubscribe();
  offSettings();
  assert.equal(events, 0);
  assert.equal(changes(), after);
  const finishId = randomUUID();
  await service.finish(session, finishId);
  await service.finish(session, finishId);
  assert.equal(timer(), null);
  assert.equal(one('SELECT elapsed_ms FROM timer_intervals').elapsed_ms, 10000);
  assert.equal(one('SELECT desired FROM notification_jobs').desired, 'CANCEL');
  assert.equal(one('SELECT status FROM timer_sessions').status, 'COMPLETED');
  assert.notEqual(await service.start(config), id);
  await assert.rejects(service.finish(session), /CONFLICT/);
});

test('대기·운동·휴식 만료를 지연 처리하고 오래된 종료 확인은 거부한다', async (t) => {
  const { service, config, timer, one, advance, db, clock } = await setup(t);
  const input = {
    ...config,
    prepMode: 'FIRST_ONLY',
    prepDurationMs: 5000,
    workMode: 'COUNTDOWN',
    workDurationMs: 45000,
    targetCount: 3,
  };
  const starting = service.start(input);
  input.workDurationMs = 1000;
  await starting;
  const original = timer();
  assert.equal(original.phase, 'PREP');
  assert.equal(original.config.workDurationMs, 45000);
  clock.wallMs += 3600000;
  advance(70000);
  await assert.rejects(service.finish(original), /CONFLICT/);
  assert.equal(timer().phase, 'REST');
  assert.equal(service.remaining(timer()), 70000);
  advance(70000);
  await service.refresh();
  assert.equal(timer().phase, 'REST_TARGET_REACHED');
  assert.equal(timer().currentSet, 1);
  assert.equal(
    one('SELECT elapsed_count FROM timer_sessions').elapsed_count,
    1,
  );
  assert.deepEqual(
    db
      .prepare('SELECT phase FROM timer_intervals ORDER BY id')
      .all()
      .map((r) => r.phase),
    ['PREP', 'WORK', 'REST'],
  );
  await service.finish(timer());
  assert.equal(timer(), null);
});

test('동시 시작 직렬화, 단조 시계와 마지막 휴식 OFF', async (t) => {
  const { service, timer, clock, config, advance, one } = await setup(t);
  const work = {
    ...config,
    workMode: 'COUNTDOWN',
    workDurationMs: 45000,
    targetCount: 1,
  };
  const results = await Promise.allSettled([
    service.start(work),
    service.start(config),
  ]);
  assert.deepEqual(
    results.map((item) => item.status),
    ['fulfilled', 'rejected'],
  );
  assert.equal(
    one("SELECT count(*) AS n FROM notification_jobs WHERE kind='REST_END'").n,
    0,
  );
  clock.wallMs += 3600000;
  advance(10000);
  assert.equal(service.remaining(timer()), 35000);
  advance(35000);
  await service.refresh();
  assert.equal(timer(), null);
  assert.equal(one('SELECT status FROM timer_sessions').status, 'COMPLETED');
  assert.equal(one('SELECT count(*) AS n FROM timer_intervals').n, 1);
});

test('마지막 휴식까지 지난 복귀는 만료 시각에 종료하고 실패 시 전체 전이를 재시도한다', async (t) => {
  const { service, config, timer, advance, db, one, clock } = await setup(t);
  const start = clock.wallMs;
  await service.start({
    ...config,
    workMode: 'COUNTDOWN',
    workDurationMs: 45000,
    targetCount: 1,
    finalRestEnabled: true,
  });
  advance(45000);
  await service.refresh();
  assert.equal(timer().phase, 'REST');
  advance(100000);
  db.exec(
    "CREATE TRIGGER fail_finish BEFORE INSERT ON session_events WHEN NEW.command_type='FINISH' BEGIN SELECT RAISE(ABORT,'FAIL_FINISH'); END",
  );
  await assert.rejects(service.refresh(), /FAIL_FINISH/);
  assert.equal(one('SELECT phase FROM timer_sessions').phase, 'REST');
  db.exec('DROP TRIGGER fail_finish');
  await service.refresh();
  assert.equal(timer(), null);
  assert.equal(
    one('SELECT completed_at FROM timer_sessions').completed_at,
    new Date(start + 135000).toISOString(),
  );
  await service.start(config);
  assert.equal(timer().phase, 'REST');
});

// 자동 종료 도입 전에 만료만 저장된 세션을 재현하기 위해 저장소에서 직접 구간 종료
test('이전 버전의 휴식 만료 대기는 최초 만료 시각으로 한 번만 종료한다', async (t) => {
  const { service, config, timer, advance, one, clock, repository, runtime } =
    await setup(t);
  await service.start(config);
  const active = timer();
  advance(90000);
  await repository.transaction(() =>
    repository.expire(
      active,
      {
        ...active,
        phase: 'READY_TO_FINISH',
        revision: 2,
        intervalId: null,
        deadlineMs: null,
        clock: runtime.sample(),
      },
      {
        type: 'REST_DEADLINE',
        commandId: randomUUID(),
        hash: 'a'.repeat(64),
        payload: '{}',
        effectiveAtMs: active.deadlineMs,
      },
      null,
      clock.wallMs,
    ),
  );
  advance(10000);
  await service.refresh();
  await service.refresh();
  assert.equal(timer(), null);
  assert.equal(
    one('SELECT completed_at FROM timer_sessions').completed_at,
    new Date(active.deadlineMs).toISOString(),
  );
  assert.equal(
    one("SELECT count(*) AS n FROM session_events WHERE command_type='FINISH'")
      .n,
    1,
  );
});

test('TC-M1-10-01 운동과 휴식 15초 경과 후 60초 정지, 이전 예약과 콜백 무효화', async (t) => {
  const { service, timer, config, one, alarm, advance, clock } = await setup(t);
  await service.start({
    ...config,
    workMode: 'COUNTDOWN',
    workDurationMs: 45000,
    targetCount: 1,
    finalRestEnabled: true,
    notificationSettings: {
      ...config.notificationSettings,
      preAlertSeconds: 5,
    },
  });
  for (const [phase, left, jobCount] of [
    ['WORK', 30000, 4],
    ['REST', 75000, 2],
  ]) {
    const original = timer();
    assert.equal(original.phase, phase);
    const old = alarm();
    advance(15000);
    const id = randomUUID();
    await service.pause(original, id);
    await service.pause(original, id);
    assert.equal(timer().revision, original.revision + 1);
    assert.equal(timer().deadlineMs, null);
    assert.equal(alarm(), undefined);
    assert.equal(
      one("SELECT remaining_ms FROM timer_sessions WHERE status='PAUSED'")
        .remaining_ms,
      left,
    );
    assert.equal(
      one("SELECT elapsed_ms FROM timer_intervals WHERE status='PAUSED'")
        .elapsed_ms,
      15000,
    );
    assert.equal(
      one(
        "SELECT count(*) AS n FROM notification_jobs WHERE desired='SCHEDULE' AND state='PENDING'",
      ).n,
      0,
    );
    advance(60000);
    old.callback();
    await service.refresh();
    assert.equal(service.remaining(timer()), left);
    const paused = timer();
    await service.resume(paused);
    assert.equal(timer().deadlineMs, clock.wallMs + left);
    assert.equal(timer().intervalId, original.intervalId);
    assert.equal(alarm().delay, left);
    assert.equal(
      one(
        "SELECT count(*) AS n FROM notification_jobs WHERE desired='SCHEDULE' AND state='PENDING'",
      ).n,
      jobCount,
    );
    await assert.rejects(service.resume(paused), /CONFLICT/);
    advance(left - 1);
    old.callback();
    await service.refresh();
    assert.equal(timer().phase, phase);
    assert.equal(service.remaining(timer()), 1);
    advance(1);
    await service.refresh();
  }
  assert.equal(timer(), null);
  assert.equal(
    one("SELECT count(*) AS n FROM timer_intervals WHERE status='ELAPSED'").n,
    2,
  );
  assert.equal(
    one(
      "SELECT count(*) AS n FROM notification_jobs WHERE desired='CANCEL' AND state='PENDING'",
    ).n,
    6,
  );
});

test('정지 복원과 반복 재개는 밀리초를 보존하고 정지 중 종료는 실제 경과만 저장한다', async (t) => {
  const { service, config, advance, one, timer, repository, runtime, clock } =
    await setup(t);
  await service.start({
    ...config,
    notificationSettings: {
      ...config.notificationSettings,
      preAlertSeconds: 5,
    },
  });
  // 90초 중 4.445초를 남겨 재개 시 밀리초 보존과 5초 전 사전 알림 제외 검증
  advance(85555);
  await service.pause(timer());
  clock.epoch = 'new';
  clock.monoMs = 0;
  clock.wallMs += 600000;
  const restored = createTimerService(repository, runtime);
  const paused = await restored.refresh();
  assert.equal(restored.remaining(paused), 4445);
  await assert.rejects(restored.start(config), /ACTIVE_SESSION_EXISTS/);
  await restored.resume(paused);
  assert.equal(
    one(
      "SELECT count(*) AS n FROM notification_jobs WHERE desired='SCHEDULE' AND kind='REST_PRE'",
    ).n,
    0,
  );
  advance(445);
  await restored.pause(restored.store.getState().timer);
  advance(90000);
  assert.equal(restored.remaining(restored.store.getState().timer), 4000);
  await restored.finish(restored.store.getState().timer);
  assert.equal(one('SELECT elapsed_ms FROM timer_intervals').elapsed_ms, 86000);
  assert.equal(one('SELECT status FROM timer_sessions').status, 'COMPLETED');
});

test('운동 전 대기 재개 예약 실패는 롤백하고 정확한 만료 시점에는 정지보다 운동 시작이 우선한다', async (t) => {
  const { service, config, advance, timer, one, db, alarm, clock } =
    await setup(t);
  await service.start({
    ...config,
    workMode: 'COUNTDOWN',
    workDurationMs: 45000,
    targetCount: 2,
    prepMode: 'EVERY_SET',
    prepDurationMs: 5000,
  });
  advance(1234);
  await service.pause(timer());
  const paused = timer();
  advance(60000);
  db.exec(
    "CREATE TRIGGER fail_resume BEFORE INSERT ON notification_jobs BEGIN SELECT RAISE(ABORT,'FAIL_RESUME'); END",
  );
  await assert.rejects(service.resume(paused), /FAIL_RESUME/);
  assert.equal(timer(), paused);
  assert.equal(alarm(), undefined);
  assert.equal(
    one("SELECT remaining_ms FROM timer_sessions WHERE status='PAUSED'")
      .remaining_ms,
    3766,
  );
  assert.equal(
    one("SELECT count(*) AS n FROM session_events WHERE command_type='RESUME'")
      .n,
    0,
  );
  db.exec('DROP TRIGGER fail_resume');
  await service.resume(paused);
  assert.equal(
    one(
      "SELECT fire_at_ms FROM notification_jobs WHERE desired='SCHEDULE' AND kind='WORK_END'",
    ).fire_at_ms,
    clock.wallMs + 3766 + 45000,
  );
  advance(3766);
  await assert.rejects(service.pause(timer()), /CONFLICT/);
  assert.equal(timer().phase, 'WORK');
  assert.equal(service.remaining(timer()), 45000);
});
