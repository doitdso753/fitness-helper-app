import { requestIdSchema, type TimerConfig } from '@fitness/shared';
import { createStore } from 'zustand/vanilla';
import type { createTimerRepository } from '../database/repositories/timer-repository.ts';
import type {
  ActiveTimer,
  ClockSample,
  TimerEvent,
  TimerJob,
} from '../types/timer.ts';
import { validateTimerConfig } from './timer-config-service.ts';
import { afterRest, afterWork, startTimerSession } from './timer-session.ts';

type Runtime = {
  sample: () => ClockSample;
  uuid: () => string;
  deadlineId: (intervalId: string, revision: number) => string;
  digest: (json: string) => Promise<string>;
  schedule: (callback: () => void, delay: number) => () => void;
};

// 동일 프로세스에서는 시스템 시각 변경에도 단조 시계로 경과 시간 계산
export function remainingMs(timer: ActiveTimer, now: ClockSample) {
  // 일시정지 중에는 저장된 잔여 시간을 유지하고 다음 세트 대기 중에는 0 반환
  if (timer.deadlineMs === null) return timer.pausedRemainingMs ?? 0;
  const saved = timer.clock;
  const elapsed =
    saved.epoch === now.epoch
      ? now.monoMs - saved.monoMs
      : now.wallMs - saved.wallMs;
  if (elapsed < 0) throw new Error('CLOCK_UNCERTAIN');
  return Math.max(0, timer.deadlineMs - saved.wallMs - elapsed);
}

// 재개 시 현재 구간의 남은 시간과 아직 시작하지 않은 후속 구간만 예약
function notificationPlan(timer: ActiveTimer) {
  const { config, phase, deadlineMs, currentSet } = timer;
  if (deadlineMs === null) return [];
  const jobs: TimerJob[] = [];
  const pre = config.notificationSettings.preAlertSeconds * 1000;
  function add(phase: 'WORK' | 'REST', end: number, duration: number) {
    // 구간 시작 전이나 시작과 동시에 울리는 사전 알림 제외
    if (pre > 0 && pre < duration)
      jobs.push({ kind: `${phase}_PRE`, fireAtMs: end - pre });
    jobs.push({ kind: `${phase}_END`, fireAtMs: end });
  }
  const left = deadlineMs - timer.clock.wallMs;
  if (phase === 'REST') add('REST', deadlineMs, left);
  else if (currentSet !== null && config.workDurationMs !== null) {
    const end =
      phase === 'PREP' ? deadlineMs + config.workDurationMs : deadlineMs;
    add('WORK', end, phase === 'PREP' ? config.workDurationMs : left);
    const rest = afterWork(config, currentSet, end);
    if (rest.deadlineMs !== null)
      add('REST', rest.deadlineMs, rest.deadlineMs - end);
  }
  return jobs;
}

export function createTimerService(
  repository: ReturnType<typeof createTimerRepository>,
  runtime: Runtime,
) {
  const store = createStore<{ timer: ActiveTimer | null; failed: boolean }>(
    () => ({ timer: null, failed: false }),
  );
  let tail = Promise.resolve();
  let cancel: (() => void) | undefined;
  // 명령을 순서대로 실행하되 실패는 해당 호출자에게만 전달해 후속 명령의 실행 보장
  function enqueue<T>(task: () => Promise<T>) {
    const job = tail.then(task);
    tail = job.then(
      () => {},
      () => {},
    );
    return job;
  }
  // 재시도마다 달라지는 처리 시각을 제외하고 명령 종류와 입력값으로 중복 여부 판별용 해시 생성
  function event(
    type: TimerEvent['type'],
    commandId: string,
    payload: unknown,
    effectiveAtMs: number,
  ): Promise<TimerEvent> {
    const json = JSON.stringify(payload);
    return runtime.digest(JSON.stringify({ type, payload })).then((hash) => ({
      type,
      commandId,
      hash,
      payload: json,
      effectiveAtMs,
    }));
  }
  // 단일 예약은 화면 생명주기와 분리하고 과거 예약의 지연 콜백 무시
  function publish(timer: ActiveTimer | null) {
    cancel?.();
    cancel = undefined;
    if (timer) {
      Object.freeze(timer.config.notificationSettings);
      Object.freeze(timer.config);
      Object.freeze(timer.clock);
      Object.freeze(timer);
    }
    store.setState({ timer, failed: false });
    if (timer && timer.deadlineMs !== null) {
      cancel = runtime.schedule(
        () => {
          if (store.getState().timer !== timer) return;
          void refresh().catch(() => store.setState({ failed: true }));
        },
        remainingMs(timer, runtime.sample()),
      );
    }
  }

  // 늦은 복귀 시 원래 구간 경계부터 처리하고 다음 세트 수동 대기 또는 최종 만료에서 중단
  async function catchUp(current: ActiveTimer | null, now: ClockSample) {
    let timer = current;
    let expiredAt: number | undefined;
    // 새 프로세스에서 복구한 뒤에는 화면 갱신에도 새 단조 시계 사용
    if (timer && timer.clock.epoch !== now.epoch) {
      remainingMs(timer, now);
      timer = { ...timer, clock: now };
    }
    while (
      timer &&
      timer.deadlineMs !== null &&
      remainingMs(timer, now) === 0
    ) {
      const {
        phase,
        intervalId,
        sessionId,
        revision,
        deadlineMs,
        config,
        currentSet,
      } = timer;
      if (
        !intervalId ||
        (phase !== 'PREP' && phase !== 'WORK' && phase !== 'REST')
      )
        throw new Error('INVALID_INTERVAL');
      const type = `${phase}_DEADLINE` as const;
      const receipt = await event(
        type,
        runtime.deadlineId(intervalId, revision),
        { sessionId, intervalId, expectedVersion: revision },
        deadlineMs,
      );
      const after =
        phase === 'PREP' && config.workDurationMs !== null
          ? {
              phase: 'WORK' as const,
              deadlineMs: deadlineMs + config.workDurationMs,
            }
          : phase === 'WORK' && currentSet !== null
            ? afterWork(config, currentSet, deadlineMs)
            : phase === 'REST'
              ? {
                  phase: afterRest(currentSet, config.targetCount),
                  deadlineMs: null,
                }
              : null;
      if (!after) throw new Error('INVALID_INTERVAL');
      const next: ActiveTimer = {
        ...timer,
        ...after,
        revision: revision + 1,
        intervalId: after.deadlineMs === null ? null : runtime.uuid(),
        // 시스템 시각 변경이 다음 구간의 길이에 반영되지 않도록 시작 기준 유지
        clock: {
          ...now,
          wallMs: timer.clock.wallMs + (now.monoMs - timer.clock.monoMs),
        },
      };
      await repository.expire(
        timer,
        next,
        receipt,
        after.deadlineMs === null ? null : after.deadlineMs - deadlineMs,
        now.wallMs,
      );
      expiredAt = deadlineMs;
      timer = next;
    }
    // 최종 만료와 종료를 한 트랜잭션으로 처리해 종료 준비 화면 노출과 중복 종료 차단
    if (timer?.phase === 'READY_TO_FINISH') {
      const end = expiredAt ?? (await repository.terminalDeadline(timer));
      if (end !== undefined) {
        const receipt = await event(
          'FINISH',
          runtime.deadlineId(timer.sessionId, timer.revision),
          {
            sessionId: timer.sessionId,
            expectedVersion: timer.revision,
            reason: 'DEADLINE',
          },
          end,
        );
        await repository.finish(timer, receipt, 0, now.wallMs);
        return null;
      }
    }
    return timer;
  }

  // 복귀 시 밀린 전이를 한 트랜잭션에서 처리하고 커밋된 최종 상태만 화면에 반영
  function refresh() {
    return enqueue(async () => {
      const timer = await repository.transaction(async () =>
        catchUp(await repository.active(), runtime.sample()),
      );
      publish(timer);
      return timer;
    });
  }

  function start(input: TimerConfig, commandId = runtime.uuid()) {
    // 큐 대기 중 호출자가 초안을 수정해도 접수 당시 설정 유지
    const config = validateTimerConfig(input);
    requestIdSchema.parse(commandId);
    return enqueue(async () => {
      const result = await repository.transaction(async () => {
        const now = runtime.sample();
        const receipt = await event(
          'START_SESSION',
          commandId,
          config,
          now.wallMs,
        );
        const replay = await repository.replay(receipt);
        const active = await repository.active();
        // 시작 명령 재시도 시 기존 세션 ID를 반환하되 화면에는 현재 활성 세션 반영
        if (replay) return { timer: active, id: replay };
        if (active) return { timer: active, id: null };
        const plan = startTimerSession(config, now.wallMs);
        const timer: ActiveTimer = {
          sessionId: runtime.uuid(),
          revision: 1,
          pausedRemainingMs: null,
          config,
          phase: plan.phase,
          currentSet: plan.currentSet,
          intervalId: runtime.uuid(),
          deadlineMs: plan.deadlineMs,
          clock: now,
        };
        await repository.start(
          timer,
          plan.interval.plannedMs,
          receipt,
          notificationPlan(timer),
        );
        return { timer, id: timer.sessionId };
      });
      publish(result.timer);
      if (!result.id) throw new Error('ACTIVE_SESSION_EXISTS');
      return result.id;
    });
  }

  // 정지·재개·종료 모두 만료 우선 처리 후 화면에서 본 세션과 구간 버전 대조
  function control(
    type: 'PAUSE' | 'RESUME' | 'FINISH',
    expected: ActiveTimer,
    commandId = runtime.uuid(),
  ) {
    requestIdSchema.parse(commandId);
    return enqueue(async () => {
      const result = await repository.transaction(async () => {
        const now = runtime.sample();
        const receipt = await event(
          type,
          commandId,
          {
            sessionId: expected.sessionId,
            expectedVersion: expected.revision,
            intervalId: expected.intervalId,
          },
          now.wallMs,
        );
        const replay = await repository.replay(receipt);
        const active = await repository.active();
        if (replay) return { timer: active, conflict: false };
        const timer = await catchUp(active, now);
        // 명령을 처리하기 전에 만료된 경우 만료 전이만 커밋하고 최신 상태에서 재확인
        if (
          !timer ||
          timer.sessionId !== expected.sessionId ||
          timer.revision !== expected.revision ||
          timer.intervalId !== expected.intervalId
        )
          return { timer, conflict: true };
        const duration =
          timer.phase === 'WORK'
            ? timer.config.workDurationMs
            : timer.phase === 'REST'
              ? timer.config.restDurationMs
              : timer.phase === 'PREP'
                ? timer.config.prepDurationMs
                : 0;
        const left = remainingMs(timer, now);
        // 여러 번 정지해도 정지 시간이 누적되지 않도록 구간 전체 시간에서 잔여 시간을 빼서 경과 시간 계산
        const elapsed = Math.max(0, (duration ?? 0) - left);
        if (type === 'FINISH') {
          await repository.finish(timer, receipt, elapsed);
          return { timer: null, conflict: false };
        }
        const pause = type === 'PAUSE';
        if (
          !timer.intervalId ||
          left <= 0 ||
          pause !== (timer.deadlineMs !== null)
        )
          throw new Error('INVALID_STATE');
        // 재개할 때마다 새 기준 시각을 잡아 반복 정지 시간도 경과에서 제외
        const next: ActiveTimer = {
          ...timer,
          revision: timer.revision + 1,
          clock: now,
          deadlineMs: pause ? null : now.wallMs + left,
          pausedRemainingMs: pause ? left : null,
        };
        await repository.checkpoint(
          next,
          receipt,
          elapsed,
          notificationPlan(next),
        );
        return { timer: next, conflict: false };
      });
      publish(result.timer);
      if (result.conflict) throw new Error('CONFLICT');
    });
  }
  return {
    store,
    start,
    pause: (timer: ActiveTimer, id?: string) => control('PAUSE', timer, id),
    resume: (timer: ActiveTimer, id?: string) => control('RESUME', timer, id),
    finish: (timer: ActiveTimer, id?: string) => control('FINISH', timer, id),
    refresh,
    remaining: (timer: ActiveTimer) => remainingMs(timer, runtime.sample()),
  };
}
