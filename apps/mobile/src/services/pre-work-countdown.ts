type WorkConfig = {
  workDurationMs: number;
  targetCount: number;
} & (
  | { prepMode: 'OFF'; prepDurationMs: null }
  | { prepMode: 'FIRST_ONLY' | 'EVERY_SET'; prepDurationMs: number }
);

// 사용자가 시작한 세트에만 적용하며 휴식 만료로 다음 세트를 생성하지 않음
export function startWorkSet(
  config: WorkConfig,
  setNo: number,
  startedAtMs: number,
) {
  if (!Number.isInteger(setNo) || setNo < 1 || setNo > config.targetCount)
    throw new Error('INVALID_SET_NUMBER');
  const delay =
    config.prepMode === 'EVERY_SET' || setNo === 1
      ? config.prepDurationMs
      : null;
  const workStart = startedAtMs + (delay ?? 0);
  const work = {
    phase: 'WORK' as const,
    setNo,
    startedAtMs: workStart,
    deadlineMs: workStart + config.workDurationMs,
  };
  return delay === null
    ? { current: work, next: null }
    : {
        current: {
          phase: 'PREP' as const,
          setNo,
          startedAtMs,
          deadlineMs: workStart,
        },
        next: work,
      };
}

// 늦은 복귀 시 대기 만료 시각을 운동 시작으로 유지해 운동 시간 연장 방지
export function resolveWorkStart(
  plan: ReturnType<typeof startWorkSet>,
  nowMs: number,
) {
  return plan.next && nowMs >= plan.current.deadlineMs
    ? plan.next
    : plan.current;
}
