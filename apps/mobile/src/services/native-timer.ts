import { timerRuntime } from '../adapters/timer-runtime';
import { createTimerRepository } from '../database/repositories/timer-repository';
import { initializeDatabase } from './database-service';
import { createTimerService } from './timer-service';

let service: ReturnType<typeof createTimerService> | undefined;

// 라우트가 사라져도 실행 중인 세션의 만료 예약과 명령 큐 유지
export async function nativeTimer() {
  const db = await initializeDatabase();
  service ??= createTimerService(createTimerRepository(db), timerRuntime);
  return service;
}
