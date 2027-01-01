-- P0 v3.11, 신규 DB 전용. Runner가 FK ON/WAL 및 단일 트랜잭션, user_version=1을 관리한다.
-- UUID 및 UTC ISO 문자열, JSON 상세 schema 검증은 Repository/Service에서 강제.
-- 내부 참조는 정수 id, Native와 WebView 간 행 식별은 uuid 사용
CREATE TABLE app_settings (
 id INTEGER PRIMARY KEY,
 uuid TEXT NOT NULL UNIQUE,
 singleton INTEGER NOT NULL DEFAULT 1 CHECK(singleton=1),
 revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0),
 theme TEXT NOT NULL DEFAULT 'SYSTEM' CHECK(theme IN ('SYSTEM','LIGHT','DARK')),
 work_mode TEXT NOT NULL CHECK(work_mode IN ('OFF','COUNTDOWN')),
 work_duration_ms INTEGER,
 rest_enabled INTEGER NOT NULL CHECK(rest_enabled IN (0,1)),
 rest_duration_ms INTEGER,
 target_count INTEGER,
 final_rest_enabled INTEGER NOT NULL CHECK(final_rest_enabled IN (0,1)),
 notification_settings_json TEXT NOT NULL CHECK(json_valid(notification_settings_json)),
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 deleted_at TEXT,
 prep_mode TEXT NOT NULL DEFAULT 'OFF',
 prep_duration_ms INTEGER,
 CHECK((prep_mode='OFF' AND prep_duration_ms IS NULL) OR
 (prep_mode IN ('FIRST_ONLY','EVERY_SET') AND work_mode='COUNTDOWN'
 AND typeof(prep_duration_ms)='integer' AND prep_duration_ms BETWEEN 1000 AND 86400000
 AND prep_duration_ms%1000=0)),
 CHECK((work_mode='OFF' AND work_duration_ms IS NULL AND target_count IS NULL AND rest_enabled=1)
 OR (work_mode='COUNTDOWN' AND work_duration_ms IS NOT NULL AND typeof(work_duration_ms)='integer'
 AND work_duration_ms BETWEEN 1000 AND 86400000 AND work_duration_ms%1000=0
 AND target_count IS NOT NULL AND typeof(target_count)='integer' AND target_count BETWEEN 1 AND 100)),
 CHECK((rest_enabled=0 AND rest_duration_ms IS NULL) OR (rest_enabled=1 AND rest_duration_ms IS NOT NULL
 AND typeof(rest_duration_ms)='integer' AND rest_duration_ms BETWEEN 1000 AND 86400000 AND rest_duration_ms%1000=0)),
 CHECK(final_rest_enabled=0 OR (work_mode='COUNTDOWN' AND rest_enabled=1))
);
-- 초기화 이전 설정을 보존하면서 현재 설정 한 행만 허용
CREATE UNIQUE INDEX uq_live_settings ON app_settings(singleton) WHERE deleted_at IS NULL;
CREATE TABLE timer_presets (
 id INTEGER PRIMARY KEY,
 uuid TEXT NOT NULL UNIQUE,
 name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 50),
 sort_order INTEGER NOT NULL CHECK(typeof(sort_order)='integer' AND sort_order>=1),
 revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0),
 work_mode TEXT NOT NULL CHECK(work_mode IN ('OFF','COUNTDOWN')),
 work_duration_ms INTEGER,
 rest_enabled INTEGER NOT NULL CHECK(rest_enabled IN (0,1)),
 rest_duration_ms INTEGER,
 target_count INTEGER,
 final_rest_enabled INTEGER NOT NULL CHECK(final_rest_enabled IN (0,1)),
 notification_settings_json TEXT NOT NULL CHECK(json_valid(notification_settings_json)),
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 deleted_at TEXT,
 prep_mode TEXT NOT NULL DEFAULT 'OFF',
 prep_duration_ms INTEGER,
 CHECK((prep_mode='OFF' AND prep_duration_ms IS NULL) OR
 (prep_mode IN ('FIRST_ONLY','EVERY_SET') AND work_mode='COUNTDOWN'
 AND typeof(prep_duration_ms)='integer' AND prep_duration_ms BETWEEN 1000 AND 86400000
 AND prep_duration_ms%1000=0)),
 CHECK((work_mode='OFF' AND work_duration_ms IS NULL AND target_count IS NULL AND rest_enabled=1)
 OR (work_mode='COUNTDOWN' AND work_duration_ms IS NOT NULL AND typeof(work_duration_ms)='integer'
 AND work_duration_ms BETWEEN 1000 AND 86400000 AND work_duration_ms%1000=0
 AND target_count IS NOT NULL AND typeof(target_count)='integer' AND target_count BETWEEN 1 AND 100)),
 CHECK((rest_enabled=0 AND rest_duration_ms IS NULL) OR (rest_enabled=1 AND rest_duration_ms IS NOT NULL
 AND typeof(rest_duration_ms)='integer' AND rest_duration_ms BETWEEN 1000 AND 86400000 AND rest_duration_ms%1000=0)),
 CHECK(final_rest_enabled=0 OR (work_mode='COUNTDOWN' AND rest_enabled=1))
);
CREATE INDEX idx_presets_sort ON timer_presets(sort_order,id) WHERE deleted_at IS NULL;
CREATE TABLE timer_sessions (
 id INTEGER PRIMARY KEY,
 uuid TEXT NOT NULL UNIQUE,
 preset_id INTEGER REFERENCES timer_presets(id) ON DELETE RESTRICT,
 preset_name_snapshot TEXT,
 work_mode TEXT NOT NULL CHECK(work_mode IN ('OFF','COUNTDOWN')),
 work_duration_ms INTEGER,
 rest_enabled INTEGER NOT NULL CHECK(rest_enabled IN (0,1)),
 rest_duration_ms INTEGER,
 target_count INTEGER,
 final_rest_enabled INTEGER NOT NULL CHECK(final_rest_enabled IN (0,1)),
 notification_settings_json TEXT NOT NULL CHECK(json_valid(notification_settings_json)),
 status TEXT NOT NULL CHECK(status IN ('ACTIVE','PAUSED','COMPLETED','DISCARDED')),
 phase TEXT NOT NULL CHECK(phase IN ('PREP','WORK','REST','READY','REST_TARGET_REACHED','READY_TO_FINISH')),
 current_set INTEGER,
 current_interval_id INTEGER,
 confirmed_count INTEGER NOT NULL DEFAULT 0 CHECK(confirmed_count>=0),
 elapsed_count INTEGER NOT NULL DEFAULT 0 CHECK(elapsed_count>=0),
 revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0),
 started_at TEXT NOT NULL,
 completed_at TEXT,
 deadline_ms INTEGER,
 remaining_ms INTEGER,
 -- checkpoint for clock reconciliation; wall/mono pair, monotonic continuity token when available
 clock_wall_ms INTEGER NOT NULL,
 clock_mono_ms INTEGER,
 clock_epoch TEXT,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 deleted_at TEXT,
 prep_mode TEXT NOT NULL DEFAULT 'OFF',
 prep_duration_ms INTEGER,
 CHECK((prep_mode='OFF' AND prep_duration_ms IS NULL) OR
 (prep_mode IN ('FIRST_ONLY','EVERY_SET') AND work_mode='COUNTDOWN'
 AND typeof(prep_duration_ms)='integer' AND prep_duration_ms BETWEEN 1000 AND 86400000
 AND prep_duration_ms%1000=0)),
 CHECK((work_mode='OFF' AND work_duration_ms IS NULL AND target_count IS NULL AND rest_enabled=1)
 OR (work_mode='COUNTDOWN' AND work_duration_ms IS NOT NULL AND typeof(work_duration_ms)='integer'
 AND work_duration_ms BETWEEN 1000 AND 86400000 AND work_duration_ms%1000=0
 AND target_count IS NOT NULL AND typeof(target_count)='integer' AND target_count BETWEEN 1 AND 100)),
 CHECK((rest_enabled=0 AND rest_duration_ms IS NULL) OR (rest_enabled=1 AND rest_duration_ms IS NOT NULL
 AND typeof(rest_duration_ms)='integer' AND rest_duration_ms BETWEEN 1000 AND 86400000 AND rest_duration_ms%1000=0)),
 CHECK(final_rest_enabled=0 OR (work_mode='COUNTDOWN' AND rest_enabled=1)),
 CHECK(phase!='PREP' OR prep_mode='EVERY_SET' OR (prep_mode='FIRST_ONLY' AND current_set=1)),
 CHECK((work_mode='OFF' AND current_set IS NULL AND confirmed_count=0 AND elapsed_count=0
 AND phase IN ('REST','READY_TO_FINISH')) OR (work_mode='COUNTDOWN' AND current_set IS NOT NULL
 AND typeof(current_set)='integer' AND current_set BETWEEN 1 AND target_count
 AND confirmed_count+elapsed_count<=current_set)),
 CHECK((status IN ('ACTIVE','PAUSED') AND completed_at IS NULL AND deleted_at IS NULL) OR
 (status IN ('COMPLETED','DISCARDED') AND completed_at IS NOT NULL)),
 CHECK((status='ACTIVE' AND phase IN ('PREP','WORK','REST') AND deadline_ms IS NOT NULL AND remaining_ms IS NULL AND current_interval_id IS NOT NULL)
 OR (status='PAUSED' AND phase IN ('PREP','WORK','REST') AND deadline_ms IS NULL AND remaining_ms IS NOT NULL AND remaining_ms>0 AND current_interval_id IS NOT NULL)
 OR ((status IN ('COMPLETED','DISCARDED') OR (status='ACTIVE' AND phase IN ('READY','REST_TARGET_REACHED','READY_TO_FINISH')))
 AND deadline_ms IS NULL AND remaining_ms IS NULL AND current_interval_id IS NULL)),
 FOREIGN KEY(id,current_interval_id) REFERENCES timer_intervals(session_id,id) DEFERRABLE INITIALLY DEFERRED
);
CREATE UNIQUE INDEX uq_single_active ON timer_sessions((1)) WHERE status IN ('ACTIVE','PAUSED');
CREATE INDEX idx_sessions_preset ON timer_sessions(preset_id);
CREATE INDEX idx_sessions_date ON timer_sessions(started_at);
CREATE TABLE timer_intervals (
 id INTEGER PRIMARY KEY,
 uuid TEXT NOT NULL UNIQUE,
 session_id INTEGER NOT NULL REFERENCES timer_sessions(id) ON DELETE RESTRICT,
 set_no INTEGER CHECK(set_no IS NULL OR (typeof(set_no)='integer' AND set_no BETWEEN 1 AND 100)),
 phase TEXT NOT NULL CHECK(phase IN ('PREP','WORK','REST')),
 attempt INTEGER NOT NULL CHECK(typeof(attempt)='integer' AND attempt>=1),
 status TEXT NOT NULL CHECK(status IN ('RUNNING','PAUSED','CONFIRMED','ELAPSED','SKIPPED','CANCELLED','VOIDED')),
 planned_ms INTEGER NOT NULL CHECK(typeof(planned_ms)='integer' AND planned_ms BETWEEN 1000 AND 86400000 AND planned_ms%1000=0),
 extended_ms INTEGER NOT NULL DEFAULT 0 CHECK(typeof(extended_ms)='integer' AND extended_ms>=0
 AND extended_ms%1000=0 AND (phase='REST' OR extended_ms=0)),
 elapsed_ms INTEGER NOT NULL DEFAULT 0 CHECK(typeof(elapsed_ms)='integer' AND elapsed_ms>=0 AND elapsed_ms<=planned_ms+extended_ms),
 started_at TEXT NOT NULL,
 ended_at TEXT,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 deleted_at TEXT,
 UNIQUE(session_id,id),
 CHECK(phase='REST' OR set_no IS NOT NULL),
 CHECK(status!='CONFIRMED' OR phase='WORK'),
 CHECK(status!='SKIPPED' OR phase='REST'),
 CHECK((status IN ('RUNNING','PAUSED') AND ended_at IS NULL AND deleted_at IS NULL) OR
 (status NOT IN ('RUNNING','PAUSED') AND ended_at IS NOT NULL))
);
-- 종료 후에도 누적 연장 이력은 보존하고 만료된 구간의 재연장 차단
CREATE TRIGGER guard_rest_extension BEFORE UPDATE OF extended_ms ON timer_intervals
WHEN NEW.extended_ms != OLD.extended_ms AND (
 OLD.phase!='REST' OR OLD.status!='RUNNING' OR NEW.status!='RUNNING'
 OR OLD.elapsed_ms>=OLD.planned_ms+OLD.extended_ms OR NEW.extended_ms<OLD.extended_ms
)
BEGIN
 SELECT RAISE(ABORT, 'DB_INVALID_REST_EXTENSION');
END;
CREATE UNIQUE INDEX uq_interval_attempt ON timer_intervals(session_id,coalesce(set_no,0),phase,attempt);
CREATE UNIQUE INDEX uq_interval_live ON timer_intervals(session_id) WHERE status IN ('RUNNING','PAUSED');
CREATE INDEX idx_intervals_session ON timer_intervals(session_id,set_no,phase);
-- 이벤트 + 성공 명령 영수증. 세션 없는 프리셋/설정 mutation도 같은 원자적 receipt 사용.
CREATE TABLE session_events (
 id INTEGER PRIMARY KEY,
 session_id INTEGER REFERENCES timer_sessions(id) ON DELETE RESTRICT,
 interval_id INTEGER,
 command_id TEXT NOT NULL UNIQUE,
 command_type TEXT NOT NULL,
 payload_hash TEXT NOT NULL,
 session_revision INTEGER,
 effective_at_ms INTEGER NOT NULL,
 payload_json TEXT NOT NULL CHECK(json_valid(payload_json)),
 result_json TEXT NOT NULL CHECK(json_valid(result_json)),
 created_at TEXT NOT NULL,
 deleted_at TEXT,
 CHECK(interval_id IS NULL OR session_id IS NOT NULL),
 FOREIGN KEY(session_id,interval_id) REFERENCES timer_intervals(session_id,id)
);
CREATE INDEX idx_events_session ON session_events(session_id,session_revision);
-- 내구성 outbox. desired와 실제 OS 예약 상태를 분리한다.
CREATE TABLE notification_jobs (
 id INTEGER PRIMARY KEY,
 session_id INTEGER NOT NULL REFERENCES timer_sessions(id) ON DELETE RESTRICT,
 logical_key TEXT NOT NULL,
 generation INTEGER NOT NULL CHECK(generation>=0),
 kind TEXT NOT NULL CHECK(kind IN ('WORK_END','REST_END','WORK_PRE','REST_PRE')),
 fire_at_ms INTEGER NOT NULL,
 desired TEXT NOT NULL CHECK(desired IN ('SCHEDULE','CANCEL')),
 state TEXT NOT NULL CHECK(state IN ('PENDING','SCHEDULED','CANCELLED','FAILED','EXPIRED')),
 os_id TEXT,
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts>=0),
 last_error TEXT,
 next_retry_at_ms INTEGER,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 deleted_at TEXT,
 UNIQUE(session_id,logical_key,generation)
);
CREATE INDEX idx_jobs_pending ON notification_jobs(state,next_retry_at_ms) WHERE deleted_at IS NULL;
CREATE INDEX idx_jobs_session ON notification_jobs(session_id);

-- 전체 초기화를 포함해 행과 참조를 보존하고 물리 삭제 차단
CREATE TRIGGER prevent_delete_app_settings BEFORE DELETE ON app_settings
BEGIN
 SELECT RAISE(ABORT, 'DB_SOFT_DELETE_REQUIRED');
END;
CREATE TRIGGER prevent_delete_timer_presets BEFORE DELETE ON timer_presets
BEGIN
 SELECT RAISE(ABORT, 'DB_SOFT_DELETE_REQUIRED');
END;
CREATE TRIGGER prevent_delete_timer_sessions BEFORE DELETE ON timer_sessions
BEGIN
 SELECT RAISE(ABORT, 'DB_SOFT_DELETE_REQUIRED');
END;
CREATE TRIGGER prevent_delete_timer_intervals BEFORE DELETE ON timer_intervals
BEGIN
 SELECT RAISE(ABORT, 'DB_SOFT_DELETE_REQUIRED');
END;
CREATE TRIGGER prevent_delete_session_events BEFORE DELETE ON session_events
BEGIN
 SELECT RAISE(ABORT, 'DB_SOFT_DELETE_REQUIRED');
END;
CREATE TRIGGER prevent_delete_notification_jobs BEFORE DELETE ON notification_jobs
BEGIN
 SELECT RAISE(ABORT, 'DB_SOFT_DELETE_REQUIRED');
END;
