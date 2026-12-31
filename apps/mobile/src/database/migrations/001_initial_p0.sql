-- P0 v3.11, 신규 DB 전용. Runner가 FK ON/WAL 및 단일 트랜잭션, user_version=1을 관리한다.
-- UUID 및 UTC ISO 문자열, JSON 상세 schema 검증은 Repository/Service에서 강제.
CREATE TABLE app_settings (
 id TEXT PRIMARY KEY NOT NULL,
 singleton INTEGER NOT NULL DEFAULT 1 UNIQUE CHECK(singleton=1),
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
 CHECK((work_mode='OFF' AND work_duration_ms IS NULL AND target_count IS NULL AND rest_enabled=1)
 OR (work_mode='COUNTDOWN' AND work_duration_ms IS NOT NULL AND typeof(work_duration_ms)='integer'
 AND work_duration_ms BETWEEN 1000 AND 86400000 AND work_duration_ms%1000=0
 AND target_count IS NOT NULL AND typeof(target_count)='integer' AND target_count BETWEEN 1 AND 100)),
 CHECK((rest_enabled=0 AND rest_duration_ms IS NULL) OR (rest_enabled=1 AND rest_duration_ms IS NOT NULL
 AND typeof(rest_duration_ms)='integer' AND rest_duration_ms BETWEEN 1000 AND 86400000 AND rest_duration_ms%1000=0)),
 CHECK(final_rest_enabled=0 OR (work_mode='COUNTDOWN' AND rest_enabled=1))
);
CREATE TABLE timer_presets (
 id TEXT PRIMARY KEY NOT NULL,
 name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 50),
 sort_order INTEGER NOT NULL CHECK(typeof(sort_order)='integer' AND sort_order>=0),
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
 id TEXT PRIMARY KEY NOT NULL,
 preset_id TEXT REFERENCES timer_presets(id) ON DELETE RESTRICT,
 preset_name_snapshot TEXT,
 work_mode TEXT NOT NULL CHECK(work_mode IN ('OFF','COUNTDOWN')),
 work_duration_ms INTEGER,
 rest_enabled INTEGER NOT NULL CHECK(rest_enabled IN (0,1)),
 rest_duration_ms INTEGER,
 target_count INTEGER,
 final_rest_enabled INTEGER NOT NULL CHECK(final_rest_enabled IN (0,1)),
 notification_settings_json TEXT NOT NULL CHECK(json_valid(notification_settings_json)),
 status TEXT NOT NULL CHECK(status IN ('ACTIVE','PAUSED','COMPLETED','DISCARDED')),
 phase TEXT NOT NULL CHECK(phase IN ('WORK','REST','READY','REST_TARGET_REACHED','READY_TO_FINISH')),
 current_set INTEGER,
 current_interval_id TEXT,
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
 CHECK((work_mode='OFF' AND work_duration_ms IS NULL AND target_count IS NULL AND rest_enabled=1)
 OR (work_mode='COUNTDOWN' AND work_duration_ms IS NOT NULL AND typeof(work_duration_ms)='integer'
 AND work_duration_ms BETWEEN 1000 AND 86400000 AND work_duration_ms%1000=0
 AND target_count IS NOT NULL AND typeof(target_count)='integer' AND target_count BETWEEN 1 AND 100)),
 CHECK((rest_enabled=0 AND rest_duration_ms IS NULL) OR (rest_enabled=1 AND rest_duration_ms IS NOT NULL
 AND typeof(rest_duration_ms)='integer' AND rest_duration_ms BETWEEN 1000 AND 86400000 AND rest_duration_ms%1000=0)),
 CHECK(final_rest_enabled=0 OR (work_mode='COUNTDOWN' AND rest_enabled=1)),
 CHECK((work_mode='OFF' AND current_set IS NULL AND confirmed_count=0 AND elapsed_count=0
 AND phase IN ('REST','READY_TO_FINISH')) OR (work_mode='COUNTDOWN' AND current_set IS NOT NULL
 AND typeof(current_set)='integer' AND current_set BETWEEN 1 AND target_count
 AND confirmed_count+elapsed_count<=current_set)),
 CHECK((status IN ('ACTIVE','PAUSED') AND completed_at IS NULL AND deleted_at IS NULL) OR
 (status IN ('COMPLETED','DISCARDED') AND completed_at IS NOT NULL)),
 CHECK((status='ACTIVE' AND phase IN ('WORK','REST') AND deadline_ms IS NOT NULL AND remaining_ms IS NULL AND current_interval_id IS NOT NULL)
 OR (status='PAUSED' AND phase IN ('WORK','REST') AND deadline_ms IS NULL AND remaining_ms IS NOT NULL AND remaining_ms>0 AND current_interval_id IS NOT NULL)
 OR ((status IN ('COMPLETED','DISCARDED') OR (status='ACTIVE' AND phase IN ('READY','REST_TARGET_REACHED','READY_TO_FINISH')))
 AND deadline_ms IS NULL AND remaining_ms IS NULL AND current_interval_id IS NULL)),
 FOREIGN KEY(id,current_interval_id) REFERENCES timer_intervals(session_id,id) DEFERRABLE INITIALLY DEFERRED
);
CREATE UNIQUE INDEX uq_single_active ON timer_sessions((1)) WHERE status IN ('ACTIVE','PAUSED');
CREATE INDEX idx_sessions_preset ON timer_sessions(preset_id);
CREATE INDEX idx_sessions_date ON timer_sessions(started_at);
CREATE TABLE timer_intervals (
 id TEXT PRIMARY KEY NOT NULL,
 session_id TEXT NOT NULL REFERENCES timer_sessions(id) ON DELETE RESTRICT,
 set_no INTEGER CHECK(set_no IS NULL OR (typeof(set_no)='integer' AND set_no BETWEEN 1 AND 100)),
 phase TEXT NOT NULL CHECK(phase IN ('WORK','REST')),
 attempt INTEGER NOT NULL CHECK(typeof(attempt)='integer' AND attempt>=1),
 status TEXT NOT NULL CHECK(status IN ('RUNNING','PAUSED','CONFIRMED','ELAPSED','SKIPPED','CANCELLED','VOIDED')),
 planned_ms INTEGER NOT NULL CHECK(typeof(planned_ms)='integer' AND planned_ms BETWEEN 1000 AND 86400000 AND planned_ms%1000=0),
 elapsed_ms INTEGER NOT NULL DEFAULT 0 CHECK(typeof(elapsed_ms)='integer' AND elapsed_ms>=0 AND elapsed_ms<=planned_ms),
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
CREATE UNIQUE INDEX uq_interval_attempt ON timer_intervals(session_id,coalesce(set_no,0),phase,attempt);
CREATE UNIQUE INDEX uq_interval_live ON timer_intervals(session_id) WHERE status IN ('RUNNING','PAUSED');
CREATE INDEX idx_intervals_session ON timer_intervals(session_id,set_no,phase);
-- 이벤트 + 성공 명령 영수증. 세션 없는 프리셋/설정 mutation도 같은 원자적 receipt 사용.
CREATE TABLE session_events (
 id TEXT PRIMARY KEY NOT NULL,
 session_id TEXT REFERENCES timer_sessions(id) ON DELETE RESTRICT,
 interval_id TEXT,
 command_id TEXT NOT NULL UNIQUE,
 command_type TEXT NOT NULL,
 payload_hash TEXT NOT NULL,
 session_revision INTEGER,
 effective_at_ms INTEGER NOT NULL,
 payload_json TEXT NOT NULL CHECK(json_valid(payload_json)),
 result_json TEXT NOT NULL CHECK(json_valid(result_json)),
 created_at TEXT NOT NULL,
 CHECK(interval_id IS NULL OR session_id IS NOT NULL),
 FOREIGN KEY(session_id,interval_id) REFERENCES timer_intervals(session_id,id)
);
CREATE INDEX idx_events_session ON session_events(session_id,session_revision);
-- 내구성 outbox. desired와 실제 OS 예약 상태를 분리한다.
CREATE TABLE notification_jobs (
 id TEXT PRIMARY KEY NOT NULL,
 session_id TEXT NOT NULL REFERENCES timer_sessions(id) ON DELETE RESTRICT,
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
 UNIQUE(session_id,logical_key,generation)
);
CREATE INDEX idx_jobs_pending ON notification_jobs(state,next_retry_at_ms);
CREATE INDEX idx_jobs_session ON notification_jobs(session_id);
