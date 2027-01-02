import { projectSettings } from './settings-service';
import { readSettings } from '../database/repositories/bridge-repository';
import { openDatabase } from '../database/repositories/database-repository';
import { MigrationError } from '../database/repositories/migration-repository';

let pending: ReturnType<typeof openDatabase> | undefined;

export function initializeDatabase() {
  // 중복 마운트 시 초기화 공유, 실패 시에만 새 연결로 재시도
  pending ??= openDatabase().catch((error: unknown) => {
    pending = undefined;
    throw error instanceof MigrationError
      ? error
      : new Error('DB_INITIALIZATION_FAILED');
  });
  return pending;
}

// DB 연결을 직접 노출하지 않고 초기화 완료 후 설정 조회 함수만 제공
export async function prepareSettingsReader() {
  const db = await initializeDatabase();
  return async () => projectSettings(await readSettings(db));
}
