import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { appReady, bridgeLimit } from '../packages/shared/src/index.ts';
import { createBridge } from '../apps/web/src/adapters/bridge-client.ts';
import { embeddedHome } from '../apps/mobile/src/navigation/web-home.ts';
import { dispatchBridge } from '../apps/mobile/src/services/bridge-service.ts';
import { readSettings } from '../apps/mobile/src/database/repositories/bridge-repository.ts';

const request = () => ({
  version: 1,
  requestId: randomUUID(),
  type: 'SETTINGS_GET',
  payload: {},
});
const get = { type: 'SETTINGS_GET', payload: {} };
const event = (data) => ({
  url: embeddedHome,
  data: typeof data === 'string' ? data : JSON.stringify(data),
});
function fixture(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(
    readFileSync(
      new URL(
        '../apps/mobile/src/database/migrations/001_initial_p0.sql',
        import.meta.url,
      ),
      'utf8',
    ),
  );
  db.prepare(
    `INSERT INTO app_settings(uuid,work_mode,rest_enabled,rest_duration_ms,final_rest_enabled,notification_settings_json,created_at,updated_at) VALUES (?,'OFF',1,90000,0,?,?,?)`,
  ).run(
    randomUUID(),
    JSON.stringify({
      soundEnabled: true,
      vibrationEnabled: true,
      voiceEnabled: false,
      notificationVolumePercent: 100,
      preAlertSeconds: 0,
    }),
    new Date().toISOString(),
    new Date().toISOString(),
  );
  const connection = {
    getFirstAsync: async (sql, ...params) =>
      db.prepare(sql).get(...params) ?? null,
    execAsync: async (sql) => db.exec(sql),
    runAsync: async (sql, ...params) => db.prepare(sql).run(...params),
  };
  const read = () => readSettings(connection);
  return { db, read };
}

test('TC-M0-10-01 준비 이벤트 유실·중복·BUSY에도 하나의 설정 조회로 연결한다', async (t) => {
  const { read } = fixture(t);
  const ids = [];
  const client = createBridge((raw) => {
    ids.push(JSON.parse(raw).requestId);
    dispatchBridge(event(raw), ids.length === 1 ? null : read).then(
      (response) => {
        client.receive(response);
        client.receive(response);
        if (ids.length === 1)
          setTimeout(() => {
            client.receive(JSON.stringify(appReady));
            client.receive(JSON.stringify(appReady));
          }, 0);
      },
    );
  });
  const first = client.start();
  assert.equal(client.start(), first);
  const result = await first;
  assert.deepEqual(result.settings, await read());
  assert.equal(result.settings.quickTimer.prepMode, 'OFF');
  assert.equal(new Set(ids).size, 2);
  const missed = createBridge((raw) => {
    void dispatchBridge(event(raw), read).then(missed.receive);
  });
  assert.deepEqual(await missed.start(), result);
  client.dispose();
  missed.dispose();
});

test('TC-M0-10-01 BUSY가 계속되면 최초 요청과 세 번의 재시도 후 중단한다', async () => {
  let count = 0;
  const client = createBridge((raw) => {
    count++;
    void dispatchBridge(event(raw), null).then(client.receive);
  });
  await assert.rejects(client.start(), /BUSY/);
  assert.equal(count, 4);
  client.dispose();
});

test('TC-M0-10-02 잘못된 요청·권한 없는 프레임을 처리하지 않는다', async (t) => {
  const { db, read } = fixture(t);
  const before = db.prepare('SELECT total_changes() AS n').get().n;
  for (const bad of [
    event('{'),
    event({}),
    event({ ...request(), requestId: 'broken' }),
    { ...event(request()), isTopFrame: false },
    ...[
      'https://example.org/',
      'http://127.0.0.1:5173/',
      embeddedHome + 'a',
    ].map((url) => ({ ...event(request()), url })),
  ]) {
    assert.equal(await dispatchBridge(bad, assert.fail), undefined);
  }
  for (const [patch, code] of [
    [{ version: 2 }, 'UNSUPPORTED_VERSION'],
    [{ type: 'START_SET' }, 'UNKNOWN_TYPE'],
    [{ type: 'TIMER_OPEN' }, 'UNKNOWN_TYPE'],
    [{ type: 'SETTINGS_UPDATE' }, 'UNKNOWN_TYPE'],
    [{ payload: { sql: 'invalid' } }, 'VALIDATION_ERROR'],
    [{ origin: embeddedHome }, 'VALIDATION_ERROR'],
    [{ version: '1' }, 'VALIDATION_ERROR'],
  ]) {
    const input = { ...request(), ...patch };
    const out = JSON.parse(await dispatchBridge(event(input), assert.fail));
    assert.equal(out.error.code, code);
    assert.equal(out.requestId, input.requestId);
  }
  const raw = JSON.stringify(request()).padEnd(bridgeLimit);
  assert.equal(JSON.parse(await dispatchBridge(event(raw), read)).ok, true);
  assert.equal(
    JSON.parse(await dispatchBridge(event(raw + ' '), assert.fail)).error.code,
    'VALIDATION_ERROR',
  );
  const invalid = JSON.parse(
    await dispatchBridge(event(request()), async () => ({
      ...(await read()),
      extra: true,
    })),
  );
  assert.equal(invalid.error.code, 'INTERNAL_ERROR');
  const exception = await dispatchBridge(event(request()), async () => {
    throw Error('PRIVATE_SQL');
  });
  assert.doesNotMatch(exception, /PRIVATE_SQL/);
  assert.equal(db.prepare('SELECT total_changes() AS n').get().n, before);
});

test('TC-M0-10-02 응답 스키마·버전·UTF-8 크기와 리스너 정리를 검증한다', async (t) => {
  const { read } = fixture(t);
  let raw;
  const client = createBridge((value) => {
    raw = value;
  }, 100);
  for (const patch of [
    { data: { settings: await read() } },
    { version: 3 },
    { ok: 'true' },
    { extra: true },
  ]) {
    const promise = client.request(get);
    const correct = JSON.parse(await dispatchBridge(event(raw), read));
    client.receive(JSON.stringify({ ...correct, ...patch }));
    await assert.rejects(promise, /VALIDATION_ERROR|UNSUPPORTED_VERSION/);
  }
  const pending = client.request(get);
  const correct = JSON.parse(await dispatchBridge(event(raw), read));
  client.receive(JSON.stringify({ ...correct, requestId: randomUUID() }));
  client.receive(
    JSON.stringify({
      version: 1,
      requestId: correct.requestId,
      ok: false,
      error: { message: '가'.repeat(22000), code: 'BUSY', retryable: true },
    }),
  );
  client.receive('{');
  client.receive(JSON.stringify(correct));
  assert.deepEqual(await pending, correct);
  const cancelled = client.request(get);
  client.dispose();
  await assert.rejects(cancelled, /INVALID_STATE/);
});

test('TC-M0-10-02 초기 조회 오류는 저장소 원문을 노출하지 않고 재시도 조건을 제한한다', async () => {
  for (const code of [
    'UNKNOWN_TYPE',
    'UNSUPPORTED_VERSION',
    'VALIDATION_ERROR',
  ]) {
    let calls = 0;
    const client = createBridge((raw) => {
      calls++;
      client.receive(
        JSON.stringify({
          version: 1,
          requestId: JSON.parse(raw).requestId,
          ok: false,
          error: { code, message: '요청 오류', retryable: false },
        }),
      );
    });
    await assert.rejects(client.start(), new RegExp(code));
    assert.equal(calls, 1);
    client.dispose();
  }
});
