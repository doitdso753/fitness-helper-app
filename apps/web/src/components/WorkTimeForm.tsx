import { useState } from 'react';
import {
  initialWorkDraftSchema,
  workDraftSchema,
  workTimeError,
  timerConfigSchema,
  type WorkDraft,
  type TimerConfig,
} from '@fitness/shared';
import { Button, Field } from './Controls';

// TIMER-06 편집 중인 값만 상위 폼에 전달하고 저장 요청은 보내지 않음
export function WorkTimeForm({
  config,
  onApply,
}: {
  config: TimerConfig;
  onApply: (next: TimerConfig) => void;
}) {
  const [draft, setDraft] = useState<WorkDraft>(() =>
    initialWorkDraftSchema.parse(config),
  );
  const result = workDraftSchema.safeParse(draft);
  // 운동과 휴식이 모두 꺼진 조합의 적용을 막기 위해 기존 설정과 합쳐 재검증
  const next = result.success
    ? timerConfigSchema.safeParse({ ...config, ...result.data })
    : null;
  return (
    <div style={{ display: 'grid', gap: 'var(--space)' }}>
      <Button
        checked={draft.seconds !== null}
        onClick={() =>
          setDraft((prev) => ({
            restEnabled: config.restEnabled,
            seconds: prev.seconds === null ? '' : null,
          }))
        }
      >
        운동 타이머
      </Button>
      {draft.seconds !== null ? (
        <Field
          inputMode="numeric"
          label="운동 시간(초)"
          value={draft.seconds}
          error={!result.success ? workTimeError : undefined}
          onChange={(event) =>
            setDraft({ ...draft, seconds: event.currentTarget.value })
          }
        />
      ) : !next?.success ? (
        <div role="alert">운동 또는 휴식을 켜 주세요.</div>
      ) : null}
      <Button
        disabled={!next?.success}
        onClick={() => {
          if (next?.success) onApply(next.data);
        }}
      >
        설정 적용
      </Button>
    </div>
  );
}
