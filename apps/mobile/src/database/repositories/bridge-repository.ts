import type { SQLiteDatabase } from 'expo-sqlite';
import { settingsSchema } from '@fitness/shared';

type Db = Pick<SQLiteDatabase, 'getFirstAsync' | 'runAsync' | 'execAsync'>;

export async function readSettings(db: Db) {
  const row = await db.getFirstAsync<Record<string, unknown>>(
    `SELECT revision,theme,prep_mode,prep_duration_ms,work_mode,work_duration_ms,rest_enabled,rest_duration_ms,target_count,final_rest_enabled,notification_settings_json FROM app_settings WHERE singleton=1 AND deleted_at IS NULL`,
  );
  if (!row || typeof row.notification_settings_json !== 'string')
    throw new Error('DB_SETTINGS_INVALID');
  const flag = (value: unknown) =>
    value === 1 ? true : value === 0 ? false : null;
  return settingsSchema.parse({
    revision: row.revision,
    theme: row.theme,
    quickTimer: {
      prepMode: row.prep_mode,
      prepDurationMs: row.prep_duration_ms,
      workMode: row.work_mode,
      workDurationMs: row.work_duration_ms,
      restEnabled: flag(row.rest_enabled),
      restDurationMs: row.rest_duration_ms,
      targetCount: row.target_count,
      finalRestEnabled: flag(row.final_rest_enabled),
      notificationSettings: JSON.parse(row.notification_settings_json),
    },
  });
}
