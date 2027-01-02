import { useState } from 'react';
import {
  initialTimeDraftSchema,
  timeDraftSchema,
  defaultRestSeconds,
  defaultTargetCount,
  timeInputError,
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
  const modeError = issues?.find((issue) => !issue.path.length)?.message;
  function toggleRest() {
    setDraft((prev) => ({
      ...prev,
      restSeconds:
        prev.restSeconds === null ? String(defaultRestSeconds) : null,
    }));
  }
  return {
    workSeconds: draft.workSeconds,
    targetCount:
      draft.workSeconds === null
        ? null
        : (draft.existing?.targetCount ?? defaultTargetCount),
    restSeconds: draft.restSeconds,
    workError,
    restError,
    modeError,
    disabled: !result.success,
    // 운동을 다시 켤 때 이전 세트와 대기 설정이 복원되지 않도록 새 초안 생성
    toggle: () =>
      setDraft((prev) => ({
        restSeconds: prev.restSeconds,
        workSeconds: prev.workSeconds === null ? '' : null,
      })),
    change: (workSeconds: string) =>
      setDraft((prev) => ({ ...prev, workSeconds })),
    toggleRest,
    changeRest: (restSeconds: string) =>
      setDraft((prev) => ({ ...prev, restSeconds })),
    apply: () =>
      result.success
        ? validateTimerConfig({ ...config, ...result.data })
        : null,
  };
}
