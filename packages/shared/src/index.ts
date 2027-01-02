import { z } from 'zod';
const duration = z.number().int().min(1000).max(86400000).multipleOf(1000);
const notification = z
  .object({
    soundEnabled: z.boolean(),
    vibrationEnabled: z.boolean(),
    voiceEnabled: z.boolean(),
    notificationVolumePercent: z.number().int().min(0).max(100).multipleOf(5),
    preAlertSeconds: z.union([
      z.literal(0),
      z.literal(3),
      z.literal(5),
      z.literal(10),
    ]),
  })
  .strict();
export const timerConfigSchema = z
  .object({
    prepMode: z.enum(['OFF', 'FIRST_ONLY', 'EVERY_SET']),
    prepDurationMs: duration.nullable(),
    workMode: z.enum(['OFF', 'COUNTDOWN']),
    workDurationMs: duration.nullable(),
    restEnabled: z.boolean(),
    restDurationMs: duration.nullable(),
    targetCount: z.number().int().min(1).max(100).nullable(),
    finalRestEnabled: z.boolean(),
    notificationSettings: notification,
  })
  .strict()
  .superRefine((v, ctx) => {
    const on = v.workMode === 'COUNTDOWN';
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (
      (!on && v.prepMode !== 'OFF') ||
      (v.prepMode === 'OFF') !== (v.prepDurationMs === null)
    )
      issue('prepDurationMs', '운동 전 대기 설정을 확인하세요.');
    if (!on && !v.restEnabled)
      issue('restEnabled', '운동 또는 휴식을 활성화하세요.');
    if (on !== (v.workDurationMs !== null))
      issue('workDurationMs', '운동 활성화와 시간이 일치해야 합니다.');
    if (on !== (v.targetCount !== null))
      issue('targetCount', '운동 ON일 때만 세트 수가 필요합니다.');
    if (v.restEnabled !== (v.restDurationMs !== null))
      issue('restDurationMs', '휴식 활성화와 시간이 일치해야 합니다.');
    if (v.finalRestEnabled && !(on && v.restEnabled))
      issue('finalRestEnabled', '운동·휴식 모두 ON일 때만 가능합니다.');
  });

export const settingsSchema = z.strictObject({
  revision: z.int().nonnegative(),
  quickTimer: timerConfigSchema,
  theme: z.enum(['SYSTEM', 'LIGHT', 'DARK']),
});
export const settingsRequestSchema = z.strictObject({
  version: z.literal(1),
  requestId: z.uuid(),
  type: z.literal('SETTINGS_GET'),
  payload: z.strictObject({}),
});
export type Settings = z.infer<typeof settingsSchema>;
export type TimerConfig = z.infer<typeof timerConfigSchema>;

export const tokens = {
  space: 12,
  gap: 6,
  focusWidth: 2,
  titleSize: 32,
  fontSize: 16,
  touchSize: 48,
  radius: 10,
  light: {
    surface: '#ffffff',
    text: '#17231e',
    rest: '#126340',
    pressed: '#0b462c',
    work: '#164ba7',
    error: '#ae2027',
    muted: '#52605a',
  },
  dark: {
    surface: '#14201c',
    text: '#f5faf7',
    rest: '#80e9af',
    pressed: '#56ca91',
    work: '#94c2ff',
    error: '#ffa6a6',
    muted: '#bdcbc4',
  },
};

export const bridgeLimit = 64 * 1024;
export const bridgeTimeout = 5000;
export const requestIdSchema = z.uuid();
// 재전송을 식별하는 commandId와 동시 수정 충돌을 감지하는 expectedVersion 분리
export const updateRequestSchema = settingsRequestSchema.extend({
  type: z.literal('SETTINGS_UPDATE'),
  payload: settingsSchema
    .omit({ revision: true })
    .extend({ commandId: z.uuid(), expectedVersion: z.int().nonnegative() }),
});
export const bridgeRequestSchema = z.discriminatedUnion('type', [
  settingsRequestSchema,
  updateRequestSchema,
]);
export type BridgeRequest = z.infer<typeof bridgeRequestSchema>;
export type UpdatePayload = z.infer<typeof updateRequestSchema>['payload'];
export const cacheEventSchema = z.discriminatedUnion('event', [
  z.strictObject({
    version: z.literal(1),
    event: z.literal('SETTINGS_CHANGED'),
    payload: z.strictObject({
      entity: z.literal('settings'),
      revision: z.number().int().nonnegative(),
    }),
  }),
  z.strictObject({
    version: z.literal(1),
    event: z.literal('DATA_RESET_COMPLETED'),
    payload: z.strictObject({ entity: z.literal('all') }),
  }),
]);
export type CacheEvent = z.infer<typeof cacheEventSchema>;
export const appReadySchema = z.strictObject({
  version: z.literal(1),
  event: z.literal('APP_READY'),
  payload: z.strictObject({ protocolVersion: z.literal(1) }),
});
export const appReady = appReadySchema.parse({
  version: 1,
  event: 'APP_READY',
  payload: { protocolVersion: 1 },
});
export const errorSchema = z.strictObject({
  code: z.enum([
    'VALIDATION_ERROR',
    'UNSUPPORTED_VERSION',
    'UNKNOWN_TYPE',
    'NOT_FOUND',
    'ACTIVE_SESSION_EXISTS',
    'CONFLICT',
    'INVALID_STATE',
    'PERMISSION_DENIED',
    'BUSY',
    'STORAGE_ERROR',
    'INTERNAL_ERROR',
    'TIMEOUT',
  ]),
  message: z.string().min(1),
  retryable: z.boolean(),
  fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
  currentRevision: z.int().nonnegative().optional(),
});
export type BridgeCode = z.infer<typeof errorSchema>['code'];
const envelope = z.strictObject({
  version: z.literal(1),
  requestId: requestIdSchema,
});
const failure = envelope.extend({ ok: z.literal(false), error: errorSchema });
const updated = z.strictObject({ settings: settingsSchema });
const loaded = updated.extend({
  permissions: z.strictObject({
    notifications: z.enum(['GRANTED', 'DENIED', 'UNDETERMINED', 'UNKNOWN']),
    exactAlarm: z.enum([
      'AVAILABLE',
      'UNAVAILABLE',
      'NOT_APPLICABLE',
      'UNKNOWN',
    ]),
  }),
});
// 설정 조회 응답에만 권한 정보 필수 적용
export const responseSchemas = {
  SETTINGS_GET: z.discriminatedUnion('ok', [
    envelope.extend({ ok: z.literal(true), data: loaded }),
    failure,
  ]),
  SETTINGS_UPDATE: z.discriminatedUnion('ok', [
    envelope.extend({ ok: z.literal(true), data: updated }),
    failure,
  ]),
};
export type InitialData = z.infer<typeof loaded>;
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
  existing:
    config.targetCount === null
      ? undefined
      : {
          targetCount: config.targetCount,
          // 휴식 OFF의 강제 false가 재활성화 시 마지막 휴식 기본값을 덮지 않도록 분리
          finalRestEnabled: config.restEnabled ? config.finalRestEnabled : true,
          prepMode: config.prepMode,
          prepDurationMs: config.prepDurationMs,
        },
}));
export {
  timeDraftSchema,
  timeInputError,
  type TimeDraft,
  defaultRestSeconds,
  defaultTargetCount,
} from './timer-time.ts';
