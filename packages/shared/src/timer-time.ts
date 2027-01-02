import { z } from 'zod';

export const defaultTargetCount = 4;
export const timeInputError = '1~86,400 사이의 정수 초를 입력해 주세요.';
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
    // 최초 편집 시에만 원본 설정 사용. OFF 이후 다시 켤 때는 기본값으로 시작
    existing: z
      .strictObject({
        targetCount: z.int().min(1).max(100),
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
  .transform(({ workSeconds, restSeconds, existing }) => {
    const workEnabled = workSeconds !== null;
    const restEnabled = restSeconds !== null;
    // 비활성 구간의 시간과 종속 설정을 제거하고 활성 구간만 밀리초로 변환
    return {
      workMode: workEnabled ? ('COUNTDOWN' as const) : ('OFF' as const),
      workDurationMs: workEnabled ? workSeconds * 1000 : null,
      restEnabled,
      restDurationMs: restEnabled ? restSeconds * 1000 : null,
      targetCount: workEnabled
        ? (existing?.targetCount ?? defaultTargetCount)
        : null,
      finalRestEnabled:
        workEnabled && restEnabled && (existing?.finalRestEnabled ?? true),
      prepMode: workEnabled ? (existing?.prepMode ?? 'OFF') : 'OFF',
      prepDurationMs: workEnabled ? (existing?.prepDurationMs ?? null) : null,
    };
  });
export type TimeDraft = z.input<typeof timeDraftSchema>;
export const defaultRestSeconds = 90;
