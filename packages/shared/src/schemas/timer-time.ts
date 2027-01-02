import { z } from 'zod';
import { targetCountError } from '../constants/timer.ts';
import { timerConfigSchema } from './timer.ts';

// 편집 초기에만 기존 시간 설정을 복사해 원본과 초안 분리
export const initialTimeDraftSchema = timerConfigSchema.transform((config) => ({
  workSeconds:
    config.workDurationMs === null
      ? null
      : String(config.workDurationMs / 1000),
  restSeconds:
    config.restDurationMs === null
      ? null
      : String(config.restDurationMs / 1000),
  targetCount: config.targetCount === null ? null : String(config.targetCount),
  existing:
    config.targetCount === null
      ? undefined
      : {
          // 휴식 OFF의 강제 false가 재활성화 시 마지막 휴식 기본값을 덮지 않도록 분리
          finalRestEnabled: config.restEnabled ? config.finalRestEnabled : true,
          prepMode: config.prepMode,
          prepDurationMs: config.prepDurationMs,
        },
}));

// UI의 빈 문자열과 타이머를 끈 상태(null)를 구분하고 숫자 표기 외 입력 차단
const secondsSchema = z
  .string()
  .regex(/^[0-9]+$/)
  .transform(Number)
  .pipe(z.int().min(1).max(86400));
export const timeDraftSchema = z
  .strictObject({
    workSeconds: secondsSchema.nullable(),
    restSeconds: secondsSchema.nullable(),
    targetCount: z
      .string()
      .regex(/^[0-9]+$/)
      .transform(Number)
      .pipe(timerConfigSchema.shape.targetCount.unwrap())
      .nullable(),
    // 최초 편집 시에만 원본 설정 사용. OFF 이후 다시 켤 때는 기본값으로 시작
    existing: z
      .strictObject({
        finalRestEnabled: z.boolean(),
        prepMode: z.enum(['OFF', 'FIRST_ONLY', 'EVERY_SET']),
        prepDurationMs: z.int().nullable(),
      })
      .optional(),
  })
  .refine(
    ({ workSeconds, restSeconds }) =>
      workSeconds !== null || restSeconds !== null,
    {
      message: '운동 또는 휴식을 켜 주세요.',
    },
  )
  .refine(
    ({ workSeconds, targetCount }) =>
      workSeconds === null || targetCount !== null,
    {
      path: ['targetCount'],
      message: targetCountError,
    },
  )
  .transform(({ workSeconds, restSeconds, targetCount, existing }) => {
    const workEnabled = workSeconds !== null;
    const restEnabled = restSeconds !== null;
    // 비활성 구간의 시간과 종속 설정을 제거하고 활성 구간만 밀리초로 변환
    return {
      workMode: workEnabled ? ('COUNTDOWN' as const) : ('OFF' as const),
      workDurationMs: workEnabled ? workSeconds * 1000 : null,
      restEnabled,
      restDurationMs: restEnabled ? restSeconds * 1000 : null,
      targetCount: workEnabled ? targetCount : null,
      finalRestEnabled:
        workEnabled && restEnabled && (existing?.finalRestEnabled ?? true),
      prepMode: workEnabled ? (existing?.prepMode ?? 'OFF') : 'OFF',
      prepDurationMs: workEnabled ? (existing?.prepDurationMs ?? null) : null,
    };
  });
export type TimeDraft = z.input<typeof timeDraftSchema>;
