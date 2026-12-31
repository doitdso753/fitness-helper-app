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
  fontSize: 16,
  touchSize: 48,
  radius: 10,
  light: {
    surface: '#ffffff',
    text: '#17231e',
    rest: '#126340',
    work: '#164ba7',
    error: '#ae2027',
    muted: '#52605a',
  },
  dark: {
    surface: '#14201c',
    text: '#f5faf7',
    rest: '#80e9af',
    work: '#94c2ff',
    error: '#ffa6a6',
    muted: '#bdcbc4',
  },
};
