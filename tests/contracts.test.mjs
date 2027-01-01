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
