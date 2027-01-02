import { z } from 'zod';

export const workTimeError = '1~86,400 사이의 정수 초를 입력해 주세요.';
// UI의 빈 문자열과 운동을 끈 상태(null)를 구분하고 숫자 표기 외 입력 차단
const secondsSchema = z
  .string()
  .regex(/^[0-9]+$/)
  .transform(Number)
  .pipe(z.int().min(1).max(86400));
export const workDraftSchema = z
  .strictObject({
    seconds: secondsSchema.nullable(),
    restEnabled: z.boolean(),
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
  .transform(({ seconds, restEnabled, existing }) =>
    // 휴식 전용 설정에 운동 시간·세트·마지막 휴식·운동 전 대기 값이 남지 않도록 초기화
    seconds === null
      ? {
          workMode: 'OFF' as const,
          workDurationMs: null,
          targetCount: null,
          finalRestEnabled: false,
          prepMode: 'OFF' as const,
          prepDurationMs: null,
        }
      : {
          workMode: 'COUNTDOWN' as const,
          workDurationMs: seconds * 1000,
          targetCount: existing?.targetCount ?? 4,
          finalRestEnabled: restEnabled && (existing?.finalRestEnabled ?? true),
          prepMode: existing?.prepMode ?? 'OFF',
          prepDurationMs: existing?.prepDurationMs ?? null,
        },
  );
export type WorkDraft = z.input<typeof workDraftSchema>;
