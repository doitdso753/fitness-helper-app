import type { SettingsUpdater } from '../../types/settings.ts';
import type { SQLiteDatabase } from 'expo-sqlite';
import {
  settingsSchema,
  type Settings,
  type UpdatePayload,
} from '@fitness/shared';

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

export class CommandConflict extends Error {}

// 엄격한 스키마가 정한 필드 순서로 직렬화한 명령과 성공 결과만 보관
export function createMutationRunner(
  db: Db,
  digest: (text: string) => Promise<string>,
) {
  let tail = Promise.resolve();
  return (payload: UpdatePayload, save: SettingsUpdater) => {
    // 같은 DB 연결에서 트랜잭션이 겹치지 않도록 저장 요청을 접수 순서대로 실행
    const job = tail.then(async () => {
      const type = 'SETTINGS_UPDATE';
      const json = JSON.stringify(payload);
      const hash = await digest(JSON.stringify({ type, payload }));
      // 동시 재전송에 따른 중복 저장 방지를 위해 영수증 조회부터 결과 기록까지 하나의 트랜잭션으로 처리
      await db.execAsync('BEGIN IMMEDIATE');
      try {
        const receipt = await db.getFirstAsync<{
          command_type: string;
          payload_hash: string;
          result_json: string;
          deleted_at: string | null;
        }>(
          'SELECT command_type,payload_hash,result_json,deleted_at FROM session_events WHERE command_id=?',
          payload.commandId,
        );
        let settings: Settings;
        // 같은 명령 ID와 내용으로 재요청한 경우 현재 설정 대신 최초 저장 결과 반환
        if (receipt) {
          // 삭제된 영수증이나 내용이 다른 명령에 같은 ID를 재사용하는 경우 차단
          if (
            receipt.deleted_at !== null ||
            receipt.command_type !== type ||
            receipt.payload_hash !== hash
          )
            throw new CommandConflict();
          settings = settingsSchema.parse(
            JSON.parse(receipt.result_json).settings,
          );
        } else {
          // 응답 유실 후 재요청은 이미 커밋된 결과를 반환하도록 영수증 확인 후 버전 비교
          if ((await readSettings(db)).revision !== payload.expectedVersion)
            throw new CommandConflict();
          settings = settingsSchema.parse(await save(payload));
          const now = new Date();
          await db.runAsync(
            `INSERT INTO session_events(command_id,command_type,payload_hash,payload_json,result_json,effective_at_ms,created_at) VALUES(?,?,?,?,?,?,?)`,
            payload.commandId,
            type,
            hash,
            json,
            JSON.stringify({ settings }),
            now.getTime(),
            now.toISOString(),
          );
        }
        await db.execAsync('COMMIT');
        return settings;
      } catch (error) {
        await db.execAsync('ROLLBACK');
        throw error;
      }
    });
    // 실패한 요청의 오류는 호출자에게 전달하고 다음 저장 작업은 계속 실행
    tail = job.then(
      () => {},
      () => {},
    );
    return job;
  };
}
