import { useState } from 'react';
import {
  initialTimeDraftSchema,
  timeDraftSchema,
  defaultRestSeconds,
  defaultTargetCount,
  timeInputError,
  targetCountError,
  type TimeDraft,
  type TimerConfig,
} from '@fitness/shared';
import { validateTimerConfig } from '../services/timer-config-service';

export function useTimerTime(config: TimerConfig) {
  const [draft, setDraft] = useState<TimeDraft>(() =>
    initialTimeDraftSchema.parse(config),
  );
  const result = timeDraftSchema.safeParse(draft);
  const issues = result.error?.issues;
  const workError = issues?.some((issue) => issue.path[0] === 'workSeconds')
    ? timeInputError
    : undefined;
  const restError = issues?.some((issue) => issue.path[0] === 'restSeconds')
    ? timeInputError
    : undefined;
  const countError = issues?.some((issue) => issue.path[0] === 'targetCount')
    ? targetCountError
    : undefined;
  const modeError = issues?.find((issue) => !issue.path.length)?.message;
  function toggleRest() {
    setDraft((prev) => ({
      ...prev,
      // 휴식 재활성화 시 이전 선택을 이어받지 않도록 초기화
      finalRestEnabled: undefined,
      restSeconds:
        prev.restSeconds === null ? String(defaultRestSeconds) : null,
    }));
  }
  return {
    workSeconds: draft.workSeconds,
    targetCount: draft.targetCount,
    countError,
    changeTargetCount: (targetCount: string) =>
      setDraft((prev) => ({ ...prev, targetCount })),
    restSeconds: draft.restSeconds,
    workError,
    restError,
    modeError,
    disabled: !result.success,
    // 운동을 다시 켤 때 이전 세트와 대기 설정이 복원되지 않도록 새 초안 생성
    toggle: () =>
      setDraft((prev) => ({
        restSeconds: prev.restSeconds,
        targetCount:
          prev.workSeconds === null ? String(defaultTargetCount) : null,
        workSeconds: prev.workSeconds === null ? '' : null,
      })),
    change: (workSeconds: string) =>
      setDraft((prev) => ({ ...prev, workSeconds })),
    toggleRest,
    finalRest:
      draft.workSeconds !== null && draft.restSeconds !== null
        ? (draft.finalRestEnabled ?? true)
        : null,
    toggleFinalRest: () =>
      setDraft((prev) => ({
        ...prev,
        finalRestEnabled: !(prev.finalRestEnabled ?? true),
      })),
    changeRest: (restSeconds: string) =>
      setDraft((prev) => ({ ...prev, restSeconds })),
    apply: () =>
      result.success
        ? validateTimerConfig({ ...config, ...result.data })
        : null,
  };
}
