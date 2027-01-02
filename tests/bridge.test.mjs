import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { appReady, bridgeLimit } from '../packages/shared/src/index.ts';
import { createBridge } from '../apps/web/src/adapters/bridge-client.ts';
import { embeddedHome } from '../apps/mobile/src/navigation/web-home.ts';
import { dispatchBridge } from '../apps/mobile/src/services/bridge-service.ts';
import {
  createMutationRunner,
  readSettings,
} from '../apps/mobile/src/database/repositories/bridge-repository.ts';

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
  const runner = createMutationRunner(connection, async (text) =>
    createHash('sha256').update(text).digest('hex'),
  );
  const update = (payload) =>
    runner(payload, async (command) => {
      db.prepare(
        'UPDATE app_settings SET theme=?,revision=revision+1 WHERE revision=?',
      ).run(command.theme, command.expectedVersion);
      return read();
    });
  return { db, read, update, runner };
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

test('TC-M0-10-03 응답 유실 시 새 요청으로 원래 영수증 재생, 늦은 응답 무시, 변경 충돌', async (t) => {
  const { db, read, update } = fixture(t);
  const { quickTimer } = await read();
  const payload = {
    quickTimer,
    theme: 'DARK',
    expectedVersion: 0,
    commandId: randomUUID(),
  };
  const command = { type: 'SETTINGS_UPDATE', payload };
  const sent = [];
  const client = createBridge((raw) => sent.push(raw), 30);
  const lost = client.request(command);
  const previous = await dispatchBridge(event(sent[0]), read, update);
  await assert.rejects(lost, /TIMEOUT/);
  assert.equal((await read()).revision, 1);
  const retry = client.request(command);
  assert.notEqual(JSON.parse(sent[0]).requestId, JSON.parse(sent[1]).requestId);
  client.receive(previous);
  const replay = await dispatchBridge(event(sent[1]), read, update);
  client.receive(replay);
  assert.deepEqual((await retry).data, JSON.parse(previous).data);
  for (const change of [{ theme: 'LIGHT' }, { commandId: randomUUID() }]) {
    const conflict = client.request({
      ...command,
      payload: { ...payload, ...change },
    });
    client.receive(await dispatchBridge(event(sent.at(-1)), read, update));
    await assert.rejects(conflict, /CONFLICT/);
  }
  assert.equal((await read()).revision, 1);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM session_events').get().n, 1);
  client.dispose();
});

test('TC-M0-10-03 실패는 영수증 없이 롤백하고 동시 재전송은 한 번만 저장한다', async (t) => {
  const { db, runner, read, update } = fixture(t);
  const payload = {
    quickTimer: (await read()).quickTimer,
    theme: 'DARK',
    expectedVersion: 0,
    commandId: randomUUID(),
  };
  await assert.rejects(
    runner(payload, async () => {
      db.exec('UPDATE app_settings SET revision=9');
      throw Error('INJECTED');
    }),
    /INJECTED/,
  );
  assert.equal((await read()).revision, 0);
  const results = await Promise.all([update(payload), update(payload)]);
  assert.deepEqual(results[0], results[1]);
  assert.equal((await read()).revision, 1);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM session_events').get().n, 1);
});

test('TC-M0-10-03 이후 저장과 전송 필드 순서가 바뀌어도 최초 결과를 재생한다', async (t) => {
  const { read, update, db } = fixture(t);
  const { quickTimer } = await read();
  const input = {
    ...request(),
    type: 'SETTINGS_UPDATE',
    payload: {
      quickTimer,
      theme: 'DARK',
      expectedVersion: 0,
      commandId: randomUUID(),
    },
  };
  const send = async (value) =>
    JSON.parse(await dispatchBridge(event(value), read, update));
  const first = await send(input);
  assert.equal(first.ok, true);
  const next = await send({
    ...input,
    requestId: randomUUID(),
    payload: {
      ...input.payload,
      commandId: randomUUID(),
      expectedVersion: 1,
      theme: 'LIGHT',
    },
  });
  assert.equal(next.data.settings.revision, 2);
  const replay = await send({
    ...input,
    requestId: randomUUID(),
    payload: Object.fromEntries(Object.entries(input.payload).reverse()),
  });
  assert.deepEqual(replay.data, first.data);
  assert.equal((await read()).theme, 'LIGHT');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM session_events').get().n, 2);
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

test('TC-M0-13-01 커밋 이후 중복·유실, 오프라인 재연결과 초기화', async (t) => {
  const { QueryObserver, onlineManager, focusManager } =
    await import('../apps/web/tests/query-tools.mjs');
  const { createSettingsQuery } =
    await import('../apps/web/src/services/settings-query.ts');
  const { projectSettings, settingsChanged } =
    await import('../apps/mobile/src/services/settings-service.ts');
  const { settingsStore } =
    await import('../apps/mobile/src/stores/settings-store.ts');
  const { read, update } = fixture(t);
  onlineManager.setOnline(false);
  t.after(() => {
    onlineManager.setOnline(true);
    focusManager.setFocused(undefined);
    settingsStore.setState({ settings: null });
  });
  let count = 0;
  function open() {
    let bridge;
    const { client, options } = createSettingsQuery((change) => {
      bridge = createBridge(
        (raw) => {
          count++;
          dispatchBridge(event(raw), async () =>
            projectSettings(await read()),
          ).then(bridge.receive);
        },
        500,
        change,
      );
      return bridge;
    });
    client.mount();
    const observer = new QueryObserver(client, options);
    const stop = observer.subscribe(() => {});
    return {
      client,
      bridge,
      async current() {
        await t.waitFor(() =>
          assert.ok(
            observer.getCurrentResult().isSuccess &&
              !observer.getCurrentResult().isFetching,
          ),
        );
        return observer.getCurrentResult().data.settings;
      },
      close() {
        stop();
        client.unmount();
        client.clear();
        bridge.dispose();
      },
    };
  }
  async function save(theme) {
    const { quickTimer, revision } = await read();
    return projectSettings(
      await update({
        theme,
        quickTimer,
        expectedVersion: revision,
        commandId: randomUUID(),
      }),
    );
  }
  let web = open();
  const initial = await web.current();
  assert.equal(count, 1);
  const dark = await save('DARK');
  assert.deepEqual(settingsStore.getState().settings, dark);
  const hint = JSON.stringify(settingsChanged(dark));
  web.bridge.receive(hint);
  web.bridge.receive(hint);
  assert.deepEqual(await web.current(), dark);
  assert.deepEqual(projectSettings(initial), dark);
  const sent = count;
  web.bridge.receive(hint);
  web.bridge.receive(
    JSON.stringify({
      ...settingsChanged(dark),
      payload: { entity: 'settings', revision: 7, theme: 'LIGHT' },
    }),
  );
  assert.equal(count, sent);
  const light = await save('LIGHT');
  assert.deepEqual(await web.current(), dark);
  focusManager.setFocused(false);
  focusManager.setFocused(true);
  await t.waitFor(() => assert.ok(count > sent));
  assert.deepEqual(await web.current(), light);
  const latest = await save('SYSTEM');
  web.close();
  web = open();
  assert.deepEqual(await web.current(), latest);
  web.client.setQueryData(['timer', 'state'], { old: true });
  web.bridge.receive(
    JSON.stringify({
      version: 1,
      event: 'DATA_RESET_COMPLETED',
      payload: { entity: 'all' },
    }),
  );
  assert.equal(web.client.getQueryData(['timer', 'state']), undefined);
  assert.deepEqual(await web.current(), latest);
  web.close();
});

test('TC-M0-13-01 최초 조회 도중 커밋된 변경을 이전 응답으로 덮지 않는다', async (t) => {
  const { createSettingsQuery } =
    await import('../apps/web/src/services/settings-query.ts');
  const { read, update } = fixture(t);
  let bridge;
  const requests = [];
  const { client, options } = createSettingsQuery((change) => {
    bridge = createBridge((raw) => requests.push(raw), 500, change);
    return bridge;
  });
  const pending = client.fetchQuery(options);
  const old = await dispatchBridge(event(requests[0]), read);
  const { quickTimer } = await read();
  const latest = await update({
    quickTimer,
    theme: 'LIGHT',
    expectedVersion: 0,
    commandId: randomUUID(),
  });
  bridge.receive(
    JSON.stringify({
      version: 1,
      event: 'SETTINGS_CHANGED',
      payload: { entity: 'settings', revision: 1 },
    }),
  );
  bridge.receive(old);
  await t.waitFor(() => assert.equal(requests.length, 2));
  assert.equal(client.getQueryData(['settings']), undefined);
  bridge.receive(await dispatchBridge(event(requests[1]), read));
  assert.deepEqual((await pending).settings, latest);
  bridge.dispose();
  client.clear();
});

test('TC-M1-04-01 OFF에 운동 시간이 포함된 Bridge 요청은 쓰기 전에 거부한다', async (t) => {
  const { read, db } = fixture(t);
  const settings = await read();
  let calls = 0;
  const response = await dispatchBridge(
    event({
      ...request(),
      type: 'SETTINGS_UPDATE',
      payload: {
        theme: settings.theme,
        quickTimer: {
          ...settings.quickTimer,
          workMode: 'OFF',
          workDurationMs: 45000,
        },
        expectedVersion: 0,
        commandId: randomUUID(),
      },
    }),
    read,
    async () => {
      calls++;
      return settings;
    },
  );
  assert.equal(JSON.parse(response).error.code, 'VALIDATION_ERROR');
  // 잘못된 요청이 저장 단계에 도달하지 않았는지 호출 횟수와 설정 버전으로 검증
  assert.equal(calls, 0);
  assert.equal(
    db.prepare('SELECT revision FROM app_settings').get().revision,
    0,
  );
});

test('TC-M1-05-01 설정 변경 시 양쪽 OFF와 휴식 시간 불일치는 DB 쓰기 전에 차단', async (t) => {
  const { db, read, runner } = fixture(t);
  const original = await read();
  for (const [work, rest] of [
    [false, false],
    [false, true],
    [true, false],
    [true, true],
  ]) {
    const quickTimer = {
      ...original.quickTimer,
      workMode: work ? 'COUNTDOWN' : 'OFF',
      workDurationMs: work ? 45000 : null,
      targetCount: work ? 4 : null,
      restEnabled: rest,
      restDurationMs: rest ? 60000 : null,
      finalRestEnabled: work && rest,
    };
    const before = await read();
    const send = async (value) =>
      JSON.parse(
        await dispatchBridge(
          event({
            ...request(),
            type: 'SETTINGS_UPDATE',
            payload: {
              theme: before.theme,
              quickTimer: value,
              expectedVersion: before.revision,
              commandId: randomUUID(),
            },
          }),
          read,
          (payload) =>
            runner(payload, async ({ quickTimer: q }) => {
              db.prepare(
                'UPDATE app_settings SET work_mode=?, work_duration_ms=?,target_count=?,rest_enabled=?,rest_duration_ms=?,final_rest_enabled=?,revision=revision+1 WHERE singleton=1',
              ).run(
                q.workMode,
                q.workDurationMs,
                q.targetCount,
                Number(q.restEnabled),
                q.restDurationMs,
                Number(q.finalRestEnabled),
              );
              return read();
            }),
        ),
      );
    const changes = () => db.prepare('SELECT total_changes() AS n').get().n;
    const count = changes();
    assert.equal(
      (await send({ ...quickTimer, restDurationMs: rest ? null : 60000 })).error
        .code,
      'VALIDATION_ERROR',
    );
    assert.equal(changes(), count);
    const result = await send(quickTimer);
    if (work || rest) {
      assert.equal(result.ok, true);
      assert.deepEqual((await read()).quickTimer, quickTimer);
    } else {
      assert.equal(result.error.code, 'VALIDATION_ERROR');
      assert.equal(changes(), count);
      assert.deepEqual(await read(), before);
    }
  }
});
