import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  startWorkSet,
  resolveWorkStart,
} from '../apps/mobile/src/services/pre-work-countdown.ts';

for (const prepMode of ['OFF', 'FIRST_ONLY', 'EVERY_SET']) {
  test('운동 전 대기 ' + prepMode, () => {
    const config = {
      prepMode,
      prepDurationMs: prepMode === 'OFF' ? null : 5000,
      targetCount: 3,
      workDurationMs: 30000,
    };
    for (const n of [1, 2, 3]) {
      const plan = startWorkSet(config, n, 1000);
      const wait =
        prepMode === 'EVERY_SET' || (prepMode === 'FIRST_ONLY' && n === 1);
      assert.equal(resolveWorkStart(plan, 5999).phase, wait ? 'PREP' : 'WORK');
      for (const now of [6000, 10000, 40000])
        assert.deepEqual(resolveWorkStart(plan, now), {
          phase: 'WORK',
          setNo: n,
          startedAtMs: wait ? 6000 : 1000,
          deadlineMs: wait ? 36000 : 31000,
        });
    }
    assert.throws(() => startWorkSet(config, 4, 0), /INVALID_SET_NUMBER/);
  });
}
