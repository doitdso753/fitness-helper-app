import { useState } from 'react';
import {
  initialWorkDraftSchema,
  workDraftSchema,
  workTimeError,
  type WorkDraft,
  type TimerConfig,
} from '@fitness/shared';
import { validateTimerConfig } from '../services/timer-config-service';

export function useWorkTime(config: TimerConfig) {
  const [draft, setDraft] = useState<WorkDraft>(() =>
    initialWorkDraftSchema.parse(config),
  );
  const result = workDraftSchema.safeParse(draft);
  const error = !result.success
    ? workTimeError
    : draft.seconds === null && !config.restEnabled
      ? '운동 또는 휴식을 켜 주세요.'
      : undefined;
  return {
    seconds: draft.seconds,
    error,
    // 운동을 다시 켤 때 이전 세트와 대기 설정이 복원되지 않도록 새 초안 생성
    toggle: () =>
      setDraft((prev) => ({
        restEnabled: config.restEnabled,
        seconds: prev.seconds === null ? '' : null,
      })),
    change: (seconds: string) => setDraft((prev) => ({ ...prev, seconds })),
    apply: () =>
      result.success && !error
        ? validateTimerConfig({ ...config, ...result.data })
        : null,
  };
}
