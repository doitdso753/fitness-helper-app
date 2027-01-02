import type { TimerConfig } from '@fitness/shared';
import { startWorkSet } from './pre-work-countdown.ts';
import {
  plannedRestCount,
  validateTimerConfig,
} from './timer-config-service.ts';

function restDeadline(config: TimerConfig, setNo: number, workEndMs: number) {
  if (setNo > plannedRestCount(config) || config.restDurationMs === null)
    return null;
  return workEndMs + config.restDurationMs;
}

// 수동 완료와 스케줄러 만료에 동일한 휴식 생략 규칙 적용
export function afterWork(
  config: TimerConfig,
  setNo: number,
  endedAtMs: number,
) {
  const deadlineMs = restDeadline(config, setNo, endedAtMs);
  if (deadlineMs !== null) return { phase: 'REST' as const, deadlineMs };
  return {
    phase:
      setNo === config.targetCount
        ? ('READY_TO_FINISH' as const)
        : ('READY' as const),
    deadlineMs: null,
  };
}

// 휴식 전용은 현재·목표 세트가 모두 null이므로 마지막 세트와 동일하게 종료 준비로 전환
export function afterRest(
  currentSet: number | null,
  targetCount: number | null,
) {
  return currentSet === targetCount
    ? ('READY_TO_FINISH' as const)
    : ('REST_TARGET_REACHED' as const);
}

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
  const { current, next } = startWorkSet(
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
    // 운동 전 대기가 있으면 대기 종료가 아닌 운동 종료를 기준으로 휴식 알림 계획
    restDeadlineMs: restDeadline(config, 1, (next ?? current).deadlineMs),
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
type WorkSession = Extract<Started, { workMode: 'COUNTDOWN' }>;

// 운동 구간 종료 후 휴식 설정과 남은 세트에 따라 휴식·다음 세트 대기·종료 준비로 전환
export function transitionWorkEnd(
  state: WorkSession,
  command: 'COMPLETE_SET' | 'WORK_DEADLINE',
  nowMs: number,
) {
  // 잘못된 시각이나 이미 종료된 운동 구간에 대한 후속 명령 차단
  if (!Number.isSafeInteger(nowMs) || nowMs < state.startedAtMs)
    throw new Error('INVALID_TIME');
  if (state.status !== 'ACTIVE' || state.phase !== 'WORK')
    throw new Error('INVALID_STATE');
  if (command !== 'COMPLETE_SET' && command !== 'WORK_DEADLINE')
    throw new Error('INVALID_STATE');
  const manual = command === 'COMPLETE_SET';
  // 만료 시각부터 자동 만료가 우선하므로 뒤늦은 수동 완료와 이른 만료 콜백 차단
  if (manual && nowMs >= state.deadlineMs) throw new Error('CONFLICT');
  if (!manual && nowMs < state.deadlineMs) throw new Error('INVALID_STATE');
  // 수동 완료는 수신 시각, 지연된 자동 만료는 원래 운동 종료 시각에서 휴식 계산
  const endedAtMs = manual ? nowMs : state.deadlineMs;
  const { phase, deadlineMs } = afterWork(state, state.currentSet, endedAtMs);
  // 자동 경과를 사용자가 확인한 완료 횟수에 포함하지 않도록 구분 집계
  const completed = {
    ...state,
    confirmedCount: state.confirmedCount + Number(manual),
    elapsedCount: state.elapsedCount + Number(!manual),
    completedWork: Object.freeze({
      ...state.interval,
      status: manual ? ('CONFIRMED' as const) : ('ELAPSED' as const),
      endedAtMs,
    }),
  };
  // 휴식 생략 시 마지막 세트와 다음 세트가 남은 경우를 구분해 후속 상태 반환
  if (deadlineMs === null) {
    return Object.freeze({
      ...completed,
      phase,
      deadlineMs: null,
      restDeadlineMs: null,
      interval: null,
    });
  }
  // 휴식 만료 시 마지막 세트 여부를 판단할 수 있도록 운동 구간의 세트 번호 유지
  return Object.freeze({
    ...completed,
    phase: 'REST' as const,
    deadlineMs,
    restDeadlineMs: deadlineMs,
    interval: Object.freeze({
      phase: 'REST' as const,
      status: 'RUNNING' as const,
      setNo: state.currentSet,
      plannedMs: deadlineMs - endedAtMs,
      startedAtMs: endedAtMs,
    }),
  });
}

type AfterWork = ReturnType<typeof transitionWorkEnd>;
// 늦게 도착한 콜백도 원래 만료 시각을 기준으로 휴식 종료 처리
export function expireSetRest(state: AfterWork, nowMs: number) {
  if (!Number.isSafeInteger(nowMs)) throw new Error('INVALID_TIME');
  if (
    state.status !== 'ACTIVE' ||
    state.phase !== 'REST' ||
    nowMs < state.deadlineMs
  )
    return state;
  return Object.freeze({
    ...state,
    phase: afterRest(state.currentSet, state.targetCount),
    interval: Object.freeze({
      ...state.interval,
      status: 'ELAPSED' as const,
      endedAtMs: state.deadlineMs,
    }),
    deadlineMs: null,
    restDeadlineMs: null,
  });
}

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
export function timerSummary(
  state: Started | Ready | ReturnType<typeof expireSetRest>,
  finishedAtMs: number,
) {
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
