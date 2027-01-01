import { uuid } from 'expo';
import { openDatabaseAsync } from 'expo-sqlite';
import migration from '../migrations/001.generated.json';
import { migrate } from './migration-repository';

export async function openDatabase() {
  // 이행 전 다른 호출자가 동일 파일의 연결을 공유하지 않도록 전용 연결 사용
  const db = await openDatabaseAsync('fitness-helper.db', {
    useNewConnection: true,
  });
  try {
    await migrate(db, migration, () => uuid.v4());
    return db;
  } catch (error) {
    await db.closeAsync();
    throw error;
  }
}
