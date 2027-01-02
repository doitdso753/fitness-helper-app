import { startWorkSet } from './pre-work-countdown.ts';
import { validateTimerConfig } from './timer-config-service.ts';

// 실행 시각은 호출자가 같은 Clock 기준으로 전달하고 설정은 검증된 복사본만 사용
export function startTimerSession(input: unknown, startedAtMs: number) {
  const config = validateTimerConfig(input);
  if (!Number.isSafeInteger(startedAtMs)) throw new Error('INVALID_TIME');
  // 실행 중 원본 설정 변경이 이후 세트에 반영되지 않도록 검증된 사본의 중첩 설정까지 고정
  Object.freeze(config.notificationSettings);
  const initial = {
    ...config,
    status: 'ACTIVE' as const,
    confirmedCount: 0,
    elapsedCount: 0,
    startedAtMs,
  };
  if (config.workMode === 'OFF') {
    const duration = config.restDurationMs;
    if (duration === null) throw new Error('VALIDATION_ERROR');
    // 휴식 전용은 첫 세트를 만들지 않고 단일 휴식으로 바로 진입
    return Object.freeze({
      ...initial,
      workMode: config.workMode,
      currentSet: null,
      targetCount: null,
      phase: 'REST' as const,
      deadlineMs: startedAtMs + duration,
      interval: Object.freeze({
        phase: 'REST' as const,
        setNo: null,
        plannedMs: duration,
        status: 'RUNNING' as const,
      }),
    });
  }
  const { workDurationMs, targetCount, prepMode, prepDurationMs } = config;
  if (workDurationMs === null || targetCount === null)
    throw new Error('VALIDATION_ERROR');
  const prep =
    prepMode === 'OFF'
      ? { prepMode, prepDurationMs: null }
      : prepDurationMs === null
        ? null
        : { prepMode, prepDurationMs };
  if (prep === null) throw new Error('VALIDATION_ERROR');
  const { current } = startWorkSet(
    { workDurationMs, targetCount, ...prep },
    1,
    startedAtMs,
  );
  return Object.freeze({
    ...initial,
    workMode: config.workMode,
    ...prep,
    workDurationMs,
    currentSet: 1,
    targetCount,
    phase: current.phase,
    deadlineMs: current.deadlineMs,
    interval: Object.freeze({
      phase: current.phase,
      setNo: current.setNo,
      plannedMs: current.deadlineMs - startedAtMs,
      status: 'RUNNING' as const,
    }),
  });
}

type Started = ReturnType<typeof startTimerSession>;
type SingleRest = Extract<Started, { workMode: 'OFF' }>;
type Ready = Omit<SingleRest, 'phase' | 'deadlineMs' | 'interval'> & {
  phase: 'READY_TO_FINISH';
  deadlineMs: null;
  interval: Omit<SingleRest['interval'], 'status'> & {
    status: 'ELAPSED';
    endedAtMs: number;
  };
};

export function transitionSingleRest(
  state: SingleRest | Ready,
  command:
    'REST_DEADLINE' | 'GET_SETS' | 'START_SET' | 'COMPLETE_SET' | 'UNDO_SET',
  nowMs: number,
): SingleRest | Ready {
  // 휴식 전용에서는 종료 준비 이후에도 세트 조회와 변경을 모두 차단
  if (state.workMode !== 'OFF' || command !== 'REST_DEADLINE')
    throw new Error('INVALID_STATE');
  if (!Number.isSafeInteger(nowMs)) throw new Error('INVALID_TIME');
  if (state.phase === 'READY_TO_FINISH' || nowMs < state.deadlineMs)
    return state;
  // 지연 콜백도 원래 만료 시각에 한 번만 닫고 운동 경과 횟수는 유지
  return {
    ...state,
    phase: 'READY_TO_FINISH',
    deadlineMs: null,
    interval: {
      ...state.interval,
      status: 'ELAPSED',
      endedAtMs: state.deadlineMs,
    },
  };
}

// 휴식 전용 요약에서는 0회로 표시하는 대신 세트 지표 자체를 제외
export function timerSummary(state: Started | Ready, finishedAtMs: number) {
  if (!Number.isSafeInteger(finishedAtMs) || finishedAtMs < state.startedAtMs)
    throw new Error('INVALID_TIME');
  const totalMs = finishedAtMs - state.startedAtMs;
  return state.workMode === 'OFF'
    ? { totalMs }
    : {
        totalMs,
        confirmedCount: state.confirmedCount,
        elapsedCount: state.elapsedCount,
      };
}
