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
  timerConfigSchema,
} from '@fitness/shared';
import { Button, Field } from './Controls';

// TIMER-06 편집 중인 값만 상위 폼에 전달하고 저장 요청은 보내지 않음
export function TimerTimeForm({
  config,
  onApply,
}: {
  config: TimerConfig;
  onApply: (next: TimerConfig) => void;
}) {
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
      restSeconds:
        prev.restSeconds === null ? String(defaultRestSeconds) : null,
    }));
  }
  const next = result.success
    ? timerConfigSchema.safeParse({ ...config, ...result.data })
    : null;
  return (
    <div style={{ display: 'grid', gap: 'var(--space)' }}>
      <Button
        checked={draft.workSeconds !== null}
        onClick={() =>
          setDraft((prev) => ({
            restSeconds: prev.restSeconds,
            targetCount:
              prev.workSeconds === null ? String(defaultTargetCount) : null,
            workSeconds: prev.workSeconds === null ? '' : null,
          }))
        }
      >
        운동 타이머
      </Button>
      {draft.workSeconds !== null && (
        <Field
          inputMode="numeric"
          label="운동 시간(초)"
          value={draft.workSeconds}
          error={workError}
          onChange={(event) =>
            setDraft({ ...draft, workSeconds: event.currentTarget.value })
          }
        />
      )}
      <Button checked={draft.restSeconds !== null} onClick={toggleRest}>
        휴식 타이머
      </Button>
      {draft.restSeconds !== null && (
        <Field
          inputMode="numeric"
          label="휴식 시간(초)"
          value={draft.restSeconds}
          error={restError}
          onChange={(event) =>
            setDraft({ ...draft, restSeconds: event.currentTarget.value })
          }
        />
      )}
      {draft.targetCount !== null && (
        <Field
          inputMode="numeric"
          label="목표 세트 수"
          value={draft.targetCount}
          error={countError}
          onChange={(event) =>
            setDraft({ ...draft, targetCount: event.currentTarget.value })
          }
        />
      )}
      {modeError && <div role="alert">{modeError}</div>}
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
