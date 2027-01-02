import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  settingsSchema,
  settingsRequestSchema,
} from '../packages/shared/src/index.ts';

const config = {
  prepMode: 'OFF',
  prepDurationMs: null,
  workMode: 'OFF',
  workDurationMs: null,
  restEnabled: true,
  restDurationMs: 90000,
  targetCount: null,
  finalRestEnabled: false,
  notificationSettings: {
    soundEnabled: true,
    vibrationEnabled: true,
    voiceEnabled: false,
    notificationVolumePercent: 100,
    preAlertSeconds: 0,
  },
};
test('TC-M0-08-01 설정 JSON 왕복과 잘못된 입력 거부', () => {
  const settings = { revision: 0, theme: 'SYSTEM', quickTimer: config };
  assert.deepEqual(
    settingsSchema.parse(JSON.parse(JSON.stringify(settings))),
    settings,
  );
  for (const patch of [
    { extra: 1 },
    { prepMode: 'FIRST_ONLY', prepDurationMs: 1000 },
    { prepDurationMs: 1000 },
    { restDurationMs: 1500 },
    { restDurationMs: undefined },
    { targetCount: 1 },
    { finalRestEnabled: true },
    { restDurationMs: '90000' },
    { notificationSettings: { ...config.notificationSettings, extra: true } },
  ]) {
    assert.equal(
      settingsSchema.safeParse({
        ...settings,
        quickTimer: { ...config, ...patch },
      }).success,
      false,
    );
  }
  const request = {
    version: 1,
    type: 'SETTINGS_GET',
    requestId: crypto.randomUUID(),
    payload: {},
  };
  assert.deepEqual(settingsRequestSchema.parse(request), request);
  assert.equal(
    settingsRequestSchema.safeParse({ ...request, requestId: 'bad' }).success,
    false,
  );
});

test('TC-M1-04-01 운동 45초와 OFF 초안 정규화 및 Native 원본 DTO 검사', async () => {
  const { initialWorkDraftSchema, workDraftSchema } =
    await import('../packages/shared/src/index.ts');
  const { validateTimerConfig } =
    await import('../apps/mobile/src/services/timer-config-service.ts');
  const initial = initialWorkDraftSchema.parse(config);
  assert.equal(initial.seconds, null);
  const on = validateTimerConfig({
    ...config,
    ...workDraftSchema.parse({ ...initial, seconds: '45' }),
  });
  assert.equal(on.workMode, 'COUNTDOWN');
  assert.equal(on.workDurationMs, 45000);
  assert.equal(on.targetCount, 4);
  assert.equal(on.finalRestEnabled, true);
  const custom = {
    ...on,
    prepMode: 'EVERY_SET',
    prepDurationMs: 3000,
    targetCount: 8,
    finalRestEnabled: false,
  };
  const edit = initialWorkDraftSchema.parse(custom);
  assert.equal(edit.seconds, '45');
  assert.deepEqual({ ...custom, ...workDraftSchema.parse(edit) }, custom);
  const off = validateTimerConfig({
    ...custom,
    ...workDraftSchema.parse({ ...edit, seconds: null }),
  });
  assert.deepEqual(off, config);
  for (const patch of [
    { workDurationMs: 45000 },
    { targetCount: 4 },
    { finalRestEnabled: true },
    { prepMode: 'EVERY_SET', prepDurationMs: 3000 },
    { restEnabled: false, restDurationMs: null },
    { workMode: 'COUNTDOWN' },
    { other: true },
  ]) {
    assert.throws(
      () => validateTimerConfig({ ...off, ...patch }),
      /VALIDATION_ERROR/,
    );
  }
  for (const seconds of [
    '',
    ' ',
    '0',
    '-1',
    '1.5',
    '1e2',
    '+1',
    ' 45',
    '86401',
    '0x10',
    45,
    undefined,
  ]) {
    assert.equal(
      workDraftSchema.safeParse({ ...initial, seconds }).success,
      false,
    );
  }
  for (const seconds of ['1', '86400'])
    assert.equal(
      workDraftSchema.parse({ ...initial, seconds }).workDurationMs,
      Number(seconds) * 1000,
    );
  for (const workDurationMs of [0, 1500, 86401000, '45000', null])
    assert.throws(
      () => validateTimerConfig({ ...on, workDurationMs }),
      /VALIDATION_ERROR/,
    );
});

test('TC-M1-04-01 휴식 OFF에서는 운동을 끈 초안을 적용할 수 없다', async () => {
  const { initialWorkDraftSchema, workDraftSchema } =
    await import('../packages/shared/src/index.ts');
  const { validateTimerConfig } =
    await import('../apps/mobile/src/services/timer-config-service.ts');
  const workOnly = {
    ...config,
    restEnabled: false,
    restDurationMs: null,
    ...workDraftSchema.parse({ seconds: '45', restEnabled: false }),
  };
  assert.equal(workOnly.finalRestEnabled, false);
  const draft = initialWorkDraftSchema.parse(workOnly);
  // 운동 OFF 초안 변환과 휴식까지 꺼진 최종 설정의 거부를 구분해 검증
  const off = workDraftSchema.parse({ ...draft, seconds: null });
  assert.throws(
    () => validateTimerConfig({ ...workOnly, ...off }),
    /VALIDATION_ERROR/,
  );
  assert.equal(workOnly.workDurationMs, 45000);
});
