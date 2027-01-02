import { z } from 'zod';
import { settingsSchema } from '../schemas/settings.ts';

export const settingsRequestSchema = z.strictObject({
  version: z.literal(1),
  requestId: z.uuid(),
  type: z.literal('SETTINGS_GET'),
  payload: z.strictObject({}),
});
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
