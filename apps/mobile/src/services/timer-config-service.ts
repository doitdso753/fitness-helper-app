import { timerConfigSchema, type TimerConfig } from '@fitness/shared';

// 외부에서 받은 DTO는 초안 변환을 거치지 않고 원본 그대로 검사
export function validateTimerConfig(input: unknown): TimerConfig {
  const result = timerConfigSchema.safeParse(input);
  if (!result.success) throw new Error('VALIDATION_ERROR');
  return result.data;
}

// 마지막 휴식을 생략해도 비마지막 세트의 휴식은 유지
export function plannedRestCount(config: TimerConfig) {
  if (config.workMode === 'OFF') return 1;
  if (!config.restEnabled) return 0;
  if (config.targetCount === null) throw new Error('VALIDATION_ERROR');
  return config.targetCount - (config.finalRestEnabled ? 0 : 1);
}

// 세트 사이 수동 대기와 일시정지는 설정 시간에서 제외
export function plannedDurationMs(config: TimerConfig) {
  const count = config.targetCount ?? 0;
  const prepCount = config.prepMode === 'EVERY_SET' ? count : 1;
  return (
    (config.prepDurationMs ?? 0) * prepCount +
    (config.workDurationMs ?? 0) * count +
    (config.restDurationMs ?? 0) * plannedRestCount(config)
  );
}
