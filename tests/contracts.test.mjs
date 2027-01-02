import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultRestSeconds,
  defaultTargetCount,
  initialTimeDraftSchema,
  timeDraftSchema,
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
  const { validateTimerConfig } =
    await import('../apps/mobile/src/services/timer-config-service.ts');
  const initial = initialTimeDraftSchema.parse(config);
  assert.equal(initial.workSeconds, null);
  const on = validateTimerConfig({
    ...config,
    ...timeDraftSchema.parse({
      ...initial,
      targetCount: '4',
      workSeconds: '45',
    }),
  });
  assert.equal(on.workMode, 'COUNTDOWN');
  assert.equal(on.workDurationMs, 45000);
  assert.equal(defaultTargetCount, 4);
  assert.equal(on.targetCount, defaultTargetCount);
  assert.equal(on.finalRestEnabled, true);
  const custom = {
    ...on,
    prepMode: 'EVERY_SET',
    prepDurationMs: 3000,
    targetCount: 8,
    finalRestEnabled: false,
  };
  const edit = initialTimeDraftSchema.parse(custom);
  assert.equal(edit.workSeconds, '45');
  assert.deepEqual({ ...custom, ...timeDraftSchema.parse(edit) }, custom);
  const off = validateTimerConfig({
    ...custom,
    ...timeDraftSchema.parse({ ...edit, workSeconds: null }),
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
  for (const workSeconds of [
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
      timeDraftSchema.safeParse({ ...initial, targetCount: '4', workSeconds })
        .success,
      false,
    );
  }
  for (const workSeconds of ['1', '86400'])
    assert.equal(
      timeDraftSchema.parse({ ...initial, targetCount: '4', workSeconds })
        .workDurationMs,
      Number(workSeconds) * 1000,
    );
  for (const workDurationMs of [0, 1500, 86401000, '45000', null])
    assert.throws(
      () => validateTimerConfig({ ...on, workDurationMs }),
      /VALIDATION_ERROR/,
    );
});

test('TC-M1-04-01 휴식 OFF에서는 운동을 끈 초안을 적용할 수 없다', async () => {
  const { validateTimerConfig } =
    await import('../apps/mobile/src/services/timer-config-service.ts');
  const workOnly = {
    ...config,
    restEnabled: false,
    restDurationMs: null,
    ...timeDraftSchema.parse({
      workSeconds: '45',
      restSeconds: null,
      targetCount: '4',
    }),
  };
  assert.equal(workOnly.finalRestEnabled, false);
  const draft = initialTimeDraftSchema.parse(workOnly);
  assert.equal(
    timeDraftSchema.safeParse({ ...draft, workSeconds: null }).success,
    false,
  );
  const off = { ...config, restEnabled: false, restDurationMs: null };
  assert.throws(
    () => validateTimerConfig({ ...workOnly, ...off }),
    /VALIDATION_ERROR/,
  );
  assert.equal(workOnly.workDurationMs, 45000);
});

test('TC-M1-05-01 휴식 초 입력 범위와 세 조합의 Native 재검증', async () => {
  const { validateTimerConfig } =
    await import('../apps/mobile/src/services/timer-config-service.ts');
  const initial = initialTimeDraftSchema.parse(config);
  assert.equal(initial.restSeconds, '90');
  assert.equal(defaultRestSeconds, 90);
  for (const restSeconds of [
    '',
    ' ',
    '0',
    '1.5',
    '-1',
    '1e2',
    '86401',
    90,
    undefined,
  ]) {
    assert.equal(
      timeDraftSchema.safeParse({
        ...initial,
        targetCount: '4',
        workSeconds: '45',
        restSeconds,
      }).success,
      false,
    );
  }
  for (const workSeconds of [null, '45']) {
    for (const restSeconds of [null, '1', '60', '86400']) {
      const draft = {
        workSeconds,
        restSeconds,
        targetCount: workSeconds === null ? null : '4',
      };
      if (workSeconds === null && restSeconds === null) {
        assert.equal(timeDraftSchema.safeParse(draft).success, false);
        continue;
      }
      const next = validateTimerConfig({
        ...config,
        ...timeDraftSchema.parse(draft),
      });
      assert.equal(next.workDurationMs, workSeconds ? 45000 : null);
      assert.equal(
        next.restDurationMs,
        restSeconds ? Number(restSeconds) * 1000 : null,
      );
      assert.equal(next.restEnabled, restSeconds !== null);
      assert.equal(next.finalRestEnabled, !!workSeconds && !!restSeconds);
      assert.deepEqual(
        timeDraftSchema.parse(initialTimeDraftSchema.parse(next)),
        timeDraftSchema.parse(draft),
      );
      assert.throws(
        () => validateTimerConfig({ ...next, restEnabled: !next.restEnabled }),
        /VALIDATION_ERROR/,
      );
    }
  }
});

test('TC-M1-07-01 목표 세트 수 입력과 시작 시 설정 고정', async () => {
  const { startTimerSession } =
    await import('../apps/mobile/src/services/timer-session.ts');
  const { startWorkSet } =
    await import('../apps/mobile/src/services/pre-work-countdown.ts');
  const draft = {
    workSeconds: '45',
    restSeconds: '90',
    targetCount: String(defaultTargetCount),
  };
  assert.equal(timeDraftSchema.parse(draft).targetCount, 4);
  for (const targetCount of [
    '',
    ' ',
    '0',
    '-1',
    '101',
    '1.5',
    '1e1',
    '+4',
    ' 4',
    '0x10',
    null,
    undefined,
  ]) {
    const result = timeDraftSchema.safeParse({ ...draft, targetCount });
    assert.equal(result.success, false);
    assert.ok(
      result.error.issues.some((issue) => issue.path[0] === 'targetCount'),
    );
  }
  const work = { ...config, ...timeDraftSchema.parse(draft) };
  for (const targetCount of [0, 101, 1.5, null, undefined, '4']) {
    assert.throws(
      () => startTimerSession({ ...work, targetCount }, 1000),
      /VALIDATION_ERROR/,
    );
  }
  for (const targetCount of [1, 4, 100]) {
    const input = {
      ...config,
      ...timeDraftSchema.parse({ ...draft, targetCount: String(targetCount) }),
      notificationSettings: { ...config.notificationSettings },
      prepMode: 'EVERY_SET',
      prepDurationMs: 3000,
    };
    assert.equal(
      initialTimeDraftSchema.parse(input).targetCount,
      String(targetCount),
    );
    const session = startTimerSession(input, 1000);
    // 시작 후 원본 편집과 실행 상태 직접 변경을 각각 검증
    input.targetCount = 2;
    input.workDurationMs = 5000;
    input.restDurationMs = 10000;
    input.prepDurationMs = 1000;
    input.notificationSettings.soundEnabled = false;
    assert.equal(session.targetCount, targetCount);
    assert.equal(session.restDurationMs, 90000);
    assert.equal(session.notificationSettings.soundEnabled, true);
    assert.throws(() => {
      session.targetCount = 2;
    }, TypeError);
    assert.throws(() => {
      session.interval.plannedMs = 1;
    }, TypeError);
    const last = startWorkSet(session, targetCount, 2000);
    assert.equal(last.current.deadlineMs, 5000);
    assert.equal(last.next.deadlineMs, 50000);
    assert.throws(
      () => startWorkSet(session, targetCount + 1, 2000),
      /INVALID_SET_NUMBER/,
    );
  }
});

test('TC-M1-08-01 마지막 휴식 선택과 모드별 예정 합계', async () => {
  const { plannedDurationMs, validateTimerConfig } =
    await import('../apps/mobile/src/services/timer-config-service.ts');
  const draft = { workSeconds: '45', restSeconds: '90', targetCount: '3' };
  const apply = (patch = {}) =>
    validateTimerConfig({
      ...config,
      ...timeDraftSchema.parse({ ...draft, ...patch }),
    });
  assert.equal(apply().finalRestEnabled, true);
  for (const finalRestEnabled of [true, false]) {
    const next = apply({ finalRestEnabled });
    const total = finalRestEnabled ? 405000 : 315000;
    assert.equal(plannedDurationMs(next), total);
    assert.equal(
      initialTimeDraftSchema.parse(next).finalRestEnabled,
      finalRestEnabled,
    );
    for (const [prepMode, extra] of [
      ['FIRST_ONLY', 5000],
      ['EVERY_SET', 15000],
    ]) {
      assert.equal(
        plannedDurationMs({ ...next, prepMode, prepDurationMs: 5000 }),
        total + extra,
      );
    }
  }
  for (const [patch, total] of [
    [{ restSeconds: null }, 135000],
    [{ workSeconds: null, targetCount: null }, 90000],
  ]) {
    const next = apply({ ...patch, finalRestEnabled: true });
    assert.equal(next.finalRestEnabled, false);
    assert.equal(plannedDurationMs(next), total);
    assert.throws(
      () => validateTimerConfig({ ...next, finalRestEnabled: true }),
      /VALIDATION_ERROR/,
    );
  }
  assert.equal(
    timeDraftSchema.safeParse({ ...draft, finalRestEnabled: 'false' }).success,
    false,
  );
});

test('TC-M1-08-02 1세트 수동 완료와 자동 만료의 마지막 휴식 및 예약 시각', async () => {
  const { startTimerSession, transitionWorkEnd, expireSetRest } =
    await import('../apps/mobile/src/services/timer-session.ts');
  const work = {
    ...config,
    workMode: 'COUNTDOWN',
    targetCount: 1,
    workDurationMs: 45000,
  };
  for (const finalRestEnabled of [true, false]) {
    for (const command of ['COMPLETE_SET', 'WORK_DEADLINE']) {
      const manual = command === 'COMPLETE_SET';
      const session = startTimerSession({ ...work, finalRestEnabled }, 0);
      assert.equal(session.restDeadlineMs, finalRestEnabled ? 135000 : null);
      const result = transitionWorkEnd(
        session,
        command,
        manual ? 20000 : 46000,
      );
      assert.equal(result.confirmedCount, manual ? 1 : 0);
      assert.equal(result.elapsedCount, manual ? 0 : 1);
      assert.equal(
        result.completedWork.status,
        manual ? 'CONFIRMED' : 'ELAPSED',
      );
      if (!finalRestEnabled) {
        assert.equal(result.phase, 'READY_TO_FINISH');
        assert.equal(result.restDeadlineMs, null);
        assert.equal(result.deadlineMs, null);
        assert.equal(result.interval, null);
        continue;
      }
      const end = manual ? 110000 : 135000;
      assert.equal(result.phase, 'REST');
      assert.equal(result.interval.plannedMs, 90000);
      assert.equal(result.restDeadlineMs, end);
      assert.equal(expireSetRest(result, end - 1), result);
      const ready = expireSetRest(result, end);
      assert.equal(ready.phase, 'READY_TO_FINISH');
      assert.equal(ready.status, 'ACTIVE');
      assert.equal(ready.restDeadlineMs, null);
      assert.equal(ready.interval.endedAtMs, end);
    }
  }
  const withoutRest = startTimerSession(
    { ...work, restEnabled: false, restDurationMs: null },
    0,
  );
  assert.equal(withoutRest.restDeadlineMs, null);
  assert.equal(
    transitionWorkEnd(withoutRest, 'COMPLETE_SET', 20000).phase,
    'READY_TO_FINISH',
  );
  const delayed = startTimerSession({ ...work, finalRestEnabled: true }, 0);
  assert.throws(
    () => transitionWorkEnd(delayed, 'COMPLETE_SET', 45000),
    /CONFLICT/,
  );
  const lateRest = transitionWorkEnd(delayed, 'WORK_DEADLINE', 150000);
  const lateReady = expireSetRest(lateRest, 150000);
  assert.equal(lateReady.phase, 'READY_TO_FINISH');
  assert.equal(lateReady.interval.endedAtMs, 135000);
  assert.equal(lateReady.restDeadlineMs, null);
  assert.throws(() => {
    lateRest.finalRestEnabled = false;
  }, TypeError);
  // 마지막 휴식 생략은 앞 세트의 휴식에 영향이 없어야 함
  for (const targetCount of [3, 100]) {
    const first = startTimerSession({ ...work, targetCount }, 0);
    const rest = transitionWorkEnd(first, 'WORK_DEADLINE', 45000);
    assert.equal(rest.phase, 'REST');
    assert.equal(expireSetRest(rest, 135000).phase, 'REST_TARGET_REACHED');
    const last = transitionWorkEnd(
      {
        ...first,
        currentSet: targetCount,
        interval: { ...first.interval, setNo: targetCount },
      },
      'WORK_DEADLINE',
      45000,
    );
    assert.equal(last.phase, 'READY_TO_FINISH');
    assert.equal(last.restDeadlineMs, null);
  }
});
