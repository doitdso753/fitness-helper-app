import { z } from 'zod';
import { timerConfigSchema } from './timer.ts';

export const settingsSchema = z.strictObject({
  revision: z.int().nonnegative(),
  quickTimer: timerConfigSchema,
  theme: z.enum(['SYSTEM', 'LIGHT', 'DARK']),
});
export type Settings = z.infer<typeof settingsSchema>;
