import type { SQLiteDatabase } from 'expo-sqlite';
import { timerConfigSchema } from '@fitness/shared';
import type {
  ActiveTimer,
  TimerEvent,
  TimerJob,
  TimerPhase,
} from '../../types/timer.ts';

type Db = Pick<SQLiteDatabase, 'execAsync' | 'getFirstAsync' | 'runAsync'>;
type Row = {
  uuid: string;
  revision: number;
  phase: TimerPhase;
  current_set: number | null;
  status: string;
  interval_uuid: string | null;
  interval_phase: string | null;
  interval_status: string | null;
  set_no: number | null;
  remaining_ms: number | null;
  deadline_ms: number | null;
  clock_wall_ms: number;
  clock_mono_ms: number | null;
  clock_epoch: string | null;
  work_mode: string;
  work_duration_ms: number | null;
  rest_enabled: number;
  rest_duration_ms: number | null;
  target_count: number | null;
  final_rest_enabled: number;
  prep_mode: string;
  prep_duration_ms: number | null;
  notification_settings_json: string;
};

export function createTimerRepository(db: Db) {
  async function transaction<T>(operation: () => Promise<T>) {
    // 활성 세션 확인부터 지연 외래 키 검증까지 같은 쓰기 잠금으로 보호
    await db.execAsync('BEGIN IMMEDIATE');
    try {
      const result = await operation();
      await db.execAsync('COMMIT');
      return result;
    } catch (error) {
      await db.execAsync('ROLLBACK');
      throw error;
    }
  }

  async function active(): Promise<ActiveTimer | null> {
    const row = await db.getFirstAsync<Row>(`SELECT s.*,
 i.uuid AS interval_uuid,i.phase AS interval_phase,i.status AS interval_status,i.set_no
 FROM timer_sessions s LEFT JOIN timer_intervals i ON i.id=s.current_interval_id AND i.session_id=s.id AND i.deleted_at IS NULL
 WHERE s.status IN ('ACTIVE','PAUSED') AND s.deleted_at IS NULL`);
    if (!row) return null;
    // 정지된 세션도 같은 구간을 참조하고 세션과 구간의 정지 상태가 일치하는지 검증
    if (
      (row.deadline_ms !== null || row.status === 'PAUSED') &&
      (!row.interval_uuid ||
        row.interval_phase !== row.phase ||
        row.interval_status !==
          (row.status === 'PAUSED' ? 'PAUSED' : 'RUNNING') ||
        row.set_no !== row.current_set)
    )
      throw new Error('INVALID_INTERVAL');
    const config = timerConfigSchema.parse({
      workMode: row.work_mode,
      workDurationMs: row.work_duration_ms,
      restEnabled: row.rest_enabled === 1,
      restDurationMs: row.rest_duration_ms,
      targetCount: row.target_count,
      finalRestEnabled: row.final_rest_enabled === 1,
      prepMode: row.prep_mode,
      prepDurationMs: row.prep_duration_ms,
      notificationSettings: JSON.parse(row.notification_settings_json),
    });
    return {
      sessionId: row.uuid,
      revision: row.revision,
      config,
      phase: row.phase,
      currentSet: row.current_set,
      intervalId: row.interval_uuid,
      deadlineMs: row.deadline_ms,
      pausedRemainingMs: row.remaining_ms,
      clock: {
        wallMs: row.clock_wall_ms,
        monoMs: row.clock_mono_ms ?? 0,
        epoch: row.clock_epoch ?? '',
      },
    };
  }

  // 같은 명령 ID로 다른 요청이 들어오면 이전 결과를 재사용하지 않도록 명령 종류와 해시 검증
  async function replay(event: TimerEvent) {
    const receipt = await db.getFirstAsync<{
      command_type: string;
      payload_hash: string;
      result_json: string;
      deleted_at: string | null;
    }>(
      'SELECT command_type,payload_hash,result_json,deleted_at FROM session_events WHERE command_id=?',
      event.commandId,
    );
    if (!receipt) return null;
    if (
      receipt.deleted_at !== null ||
      receipt.command_type !== event.type ||
      receipt.payload_hash !== event.hash
    )
      throw new Error('CONFLICT');
    const data: unknown = JSON.parse(receipt.result_json);
    if (
      !data ||
      typeof data !== 'object' ||
      !('sessionId' in data) ||
      typeof data.sessionId !== 'string'
    )
      throw new Error('INVALID_RECEIPT');
    return data.sessionId;
  }

  async function interval(
    timer: ActiveTimer,
    plannedMs: number,
    start: number,
    now: string,
  ) {
    if (!timer.intervalId) throw new Error('INVALID_INTERVAL');
    const inserted = await db.runAsync(
      `INSERT INTO timer_intervals(uuid,session_id,set_no,phase,attempt,status,planned_ms,started_at,created_at,updated_at)
 VALUES (?,(SELECT id FROM timer_sessions WHERE uuid=? AND deleted_at IS NULL),?,?,1,'RUNNING',?,?,?,?)`,
      timer.intervalId,
      timer.sessionId,
      timer.currentSet,
      timer.phase,
      plannedMs,
      new Date(start).toISOString(),
      now,
      now,
    );
    return inserted.lastInsertRowId;
  }

  async function record(
    timer: ActiveTimer,
    event: TimerEvent,
    intervalId: string,
    now: string,
  ) {
    const res = await db.runAsync(
      `INSERT INTO session_events(session_id,interval_id,command_id,command_type,payload_hash,session_revision,effective_at_ms,payload_json,result_json,created_at)
 SELECT session_id,id,?,?,?,?,?,?,?,? FROM timer_intervals WHERE uuid=? AND deleted_at IS NULL`,
      event.commandId,
      event.type,
      event.hash,
      timer.revision,
      event.effectiveAtMs,
      event.payload,
      JSON.stringify({
        sessionId: timer.sessionId,
        revision: timer.revision,
        phase: timer.phase,
      }),
      now,
      intervalId,
    );
    if (res.changes !== 1) throw new Error('INVALID_INTERVAL');
  }

  // 세션과 첫 구간, 시작 이벤트, 알림 작업 중 하나라도 실패하면 호출자의 트랜잭션에서 함께 롤백
  async function start(
    timer: ActiveTimer,
    plannedMs: number,
    event: TimerEvent,
    jobs: TimerJob[],
  ) {
    const c = timer.config;
    const now = new Date(timer.clock.wallMs).toISOString();
    // 순환 참조의 임시 구간 번호는 첫 구간 삽입 직후 실제 키로 교체
    const row = await db.runAsync(
      `INSERT INTO timer_sessions(uuid,work_mode,work_duration_ms,rest_enabled,rest_duration_ms,target_count,final_rest_enabled,notification_settings_json,
 prep_mode,prep_duration_ms,status,phase,current_set,current_interval_id,revision,started_at,deadline_ms,clock_wall_ms,clock_mono_ms,clock_epoch,created_at,updated_at)
 VALUES (?,?,?,?,?,?,?,?,?,?,'ACTIVE',?,?,0,?,?,?,?,?,?,?,?)`,
      timer.sessionId,
      c.workMode,
      c.workDurationMs,
      Number(c.restEnabled),
      c.restDurationMs,
      c.targetCount,
      Number(c.finalRestEnabled),
      JSON.stringify(c.notificationSettings),
      c.prepMode,
      c.prepDurationMs,
      timer.phase,
      timer.currentSet,
      timer.revision,
      now,
      timer.deadlineMs,
      timer.clock.wallMs,
      timer.clock.monoMs,
      timer.clock.epoch,
      now,
      now,
    );
    const id = await interval(timer, plannedMs, event.effectiveAtMs, now);
    await db.runAsync(
      'UPDATE timer_sessions SET current_interval_id=? WHERE id=?',
      id,
      row.lastInsertRowId,
    );
    if (!timer.intervalId) throw new Error('INVALID_INTERVAL');
    await record(timer, event, timer.intervalId, now);
    await scheduleJobs(timer, jobs, now);
  }

  // 같은 세트의 알림을 재개할 때 이전 취소 요청과 구분하도록 세션 버전을 예약 세대로 사용
  async function scheduleJobs(
    timer: ActiveTimer,
    jobs: TimerJob[],
    now: string,
  ) {
    for (const job of jobs) {
      const key = [timer.currentSet ?? 'none', ...job.kind.split('_')].join(
        '/',
      );
      await db.runAsync(
        `INSERT INTO notification_jobs(session_id,logical_key,generation,kind,fire_at_ms,desired,state,created_at,updated_at)
 VALUES((SELECT id FROM timer_sessions WHERE uuid=?),?,?,?,?,'SCHEDULE','PENDING',?,?)`,
        timer.sessionId,
        key,
        timer.revision,
        job.kind,
        job.fireAtMs,
        now,
        now,
      );
    }
  }

  // 지연된 만료 요청이 새 구간을 닫지 않도록 현재 구간과 세션 버전을 함께 검증
  async function expire(
    previous: ActiveTimer,
    next: ActiveTimer,
    event: TimerEvent,
    plannedMs: number | null,
    recordedAtMs: number,
  ) {
    if (!previous.intervalId) throw new Error('INVALID_INTERVAL');
    const now = new Date(recordedAtMs).toISOString();
    const closed = await db.runAsync(
      `UPDATE timer_intervals SET status='ELAPSED',elapsed_ms=planned_ms,ended_at=?,updated_at=?
 WHERE uuid=? AND status='RUNNING' AND deleted_at IS NULL AND id=(SELECT current_interval_id FROM timer_sessions WHERE uuid=? AND revision=? AND status='ACTIVE' AND deleted_at IS NULL)`,
      new Date(event.effectiveAtMs).toISOString(),
      now,
      previous.intervalId,
      previous.sessionId,
      previous.revision,
    );
    if (closed.changes !== 1) throw new Error('CONFLICT');
    const id =
      plannedMs === null
        ? null
        : await interval(next, plannedMs, event.effectiveAtMs, now);
    const updated = await db.runAsync(
      `UPDATE timer_sessions SET phase=?,current_interval_id=?,deadline_ms=?,revision=?,elapsed_count=elapsed_count+?,
 clock_wall_ms=?,clock_mono_ms=?,clock_epoch=?,updated_at=? WHERE uuid=? AND status='ACTIVE' AND revision=? AND deleted_at IS NULL`,
      next.phase,
      id,
      next.deadlineMs,
      next.revision,
      Number(previous.phase === 'WORK'),
      next.clock.wallMs,
      next.clock.monoMs,
      next.clock.epoch,
      now,
      next.sessionId,
      previous.revision,
    );
    if (updated.changes !== 1) throw new Error('CONFLICT');
    await record(next, event, previous.intervalId, now);
    await db.runAsync(
      `UPDATE notification_jobs SET state='EXPIRED',updated_at=? WHERE session_id=(SELECT id FROM timer_sessions WHERE uuid=?)
 AND desired='SCHEDULE' AND fire_at_ms<=? AND state='PENDING' AND deleted_at IS NULL`,
      now,
      next.sessionId,
      next.clock.wallMs,
    );
  }
  // 이전 버전에서 만료 후 대기 중이던 세션은 수동 완료와 구분해 원래 만료 시각 복원
  async function terminalDeadline(timer: ActiveTimer) {
    const row = await db.getFirstAsync<{ effective_at_ms: number }>(
      `SELECT e.effective_at_ms FROM session_events e JOIN timer_sessions s ON s.id=e.session_id
 WHERE s.uuid=? AND e.session_revision=? AND e.command_type IN ('WORK_DEADLINE','REST_DEADLINE') AND e.deleted_at IS NULL`,
      timer.sessionId,
      timer.revision,
    );
    return row?.effective_at_ms;
  }

  // 기존 취소 요청은 재개 후에도 유지하고 새 예약만 별도 세대로 관리
  async function cancelJobs(timer: ActiveTimer, now: string) {
    await db.runAsync(
      `UPDATE notification_jobs SET desired='CANCEL',state='PENDING',updated_at=? WHERE session_id=(SELECT id FROM timer_sessions WHERE uuid=?)
 AND deleted_at IS NULL AND desired='SCHEDULE' AND state NOT IN ('EXPIRED','CANCELLED')`,
      now,
      timer.sessionId,
    );
  }

  // 구간을 교체하지 않고 누적 경과와 정지 잔여 시간을 같은 버전에 저장
  async function checkpoint(
    timer: ActiveTimer,
    event: TimerEvent,
    elapsedMs: number,
    jobs: TimerJob[],
  ) {
    if (!timer.intervalId) throw new Error('INVALID_INTERVAL');
    const paused = timer.pausedRemainingMs !== null;
    const now = new Date(event.effectiveAtMs).toISOString();
    const updated = await db.runAsync(
      `UPDATE timer_sessions SET status=?,deadline_ms=?,remaining_ms=?,clock_wall_ms=?,clock_mono_ms=?,clock_epoch=?,revision=revision+1,updated_at=?
 WHERE uuid=? AND revision=? AND status=? AND deleted_at IS NULL AND current_interval_id=(SELECT id FROM timer_intervals WHERE uuid=?)`,
      paused ? 'PAUSED' : 'ACTIVE',
      timer.deadlineMs,
      timer.pausedRemainingMs,
      timer.clock.wallMs,
      timer.clock.monoMs,
      timer.clock.epoch,
      now,
      timer.sessionId,
      timer.revision - 1,
      paused ? 'ACTIVE' : 'PAUSED',
      timer.intervalId,
    );
    if (updated.changes !== 1) throw new Error('CONFLICT');
    const changed = await db.runAsync(
      `UPDATE timer_intervals SET status=?,elapsed_ms=?,updated_at=? WHERE uuid=? AND status=? AND deleted_at IS NULL`,
      paused ? 'PAUSED' : 'RUNNING',
      elapsedMs,
      now,
      timer.intervalId,
      paused ? 'RUNNING' : 'PAUSED',
    );
    if (changed.changes !== 1) throw new Error('CONFLICT');
    await record(timer, event, timer.intervalId, now);
    if (paused) await cancelJobs(timer, now);
    else await scheduleJobs(timer, jobs, now);
  }

  // 종료 확정 시 진행 중인 구간과 세션을 닫고 같은 트랜잭션에 알림 취소 요청 기록
  async function finish(
    timer: ActiveTimer,
    event: TimerEvent,
    elapsedMs: number,
    recordedAtMs = event.effectiveAtMs,
  ) {
    const now = new Date(recordedAtMs).toISOString();
    if (timer.intervalId) {
      const closed = await db.runAsync(
        `UPDATE timer_intervals SET status='CANCELLED',elapsed_ms=MIN(planned_ms,?),ended_at=?,updated_at=?
 WHERE uuid=? AND status IN ('RUNNING','PAUSED') AND deleted_at IS NULL`,
        elapsedMs,
        now,
        now,
        timer.intervalId,
      );
      if (closed.changes !== 1) throw new Error('CONFLICT');
    }
    const updated = await db.runAsync(
      `UPDATE timer_sessions SET status='COMPLETED',completed_at=?,updated_at=?,current_interval_id=NULL,remaining_ms=NULL,deadline_ms=NULL,revision=revision+1
 WHERE uuid=? AND revision=? AND status IN ('ACTIVE','PAUSED') AND deleted_at IS NULL`,
      new Date(event.effectiveAtMs).toISOString(),
      now,
      timer.sessionId,
      timer.revision,
    );
    if (updated.changes !== 1) throw new Error('CONFLICT');
    await cancelJobs(timer, now);
    // 대기 상태에서 종료한 경우 연결할 실행 구간 없이 세션에만 영수증 기록
    await db.runAsync(
      `INSERT INTO session_events(session_id,interval_id,command_id,command_type,payload_hash,session_revision,effective_at_ms,payload_json,result_json,created_at)
 SELECT id,(SELECT id FROM timer_intervals WHERE uuid=?),?,'FINISH',?,revision,?,?,?,? FROM timer_sessions WHERE uuid=? AND deleted_at IS NULL`,
      timer.intervalId,
      event.commandId,
      event.hash,
      event.effectiveAtMs,
      event.payload,
      JSON.stringify({ sessionId: timer.sessionId, status: 'COMPLETED' }),
      now,
      timer.sessionId,
    );
  }
  return {
    transaction,
    active,
    replay,
    start,
    expire,
    finish,
    checkpoint,
    terminalDeadline,
  };
}
