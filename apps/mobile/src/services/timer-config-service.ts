import { timerConfigSchema, type TimerConfig } from '@fitness/shared';

// 외부에서 받은 DTO는 초안 변환을 거치지 않고 원본 그대로 검사
export function validateTimerConfig(input: unknown): TimerConfig {
  const result = timerConfigSchema.safeParse(input);
  if (!result.success) throw new Error('VALIDATION_ERROR');
  return result.data;
}
