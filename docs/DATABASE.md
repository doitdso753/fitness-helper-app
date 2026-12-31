# P0 SQLite ERD 및 Migration · v3.12-S2

실행 DDL: `apps/mobile/src/database/migrations/001_initial_p0.sql`. 신규 P0 DB 기준; 실제 설치된 이전 앱 DB는 확인되지 않았으므로 레거시 변환 SQL을 임의 작성하지 않는다. 기존 v3.12 제품 정책을 유지한다.

```mermaid
erDiagram
 TIMER_PRESETS o|--o{ TIMER_SESSIONS : source
 TIMER_SESSIONS ||--o{ TIMER_INTERVALS : owns
 TIMER_SESSIONS o|--o{ SESSION_EVENTS : receipt
 TIMER_INTERVALS o|--o{ SESSION_EVENTS : relates
 TIMER_SESSIONS ||--o{ NOTIFICATION_JOBS : schedules
 APP_SETTINGS { string id PK }
 TIMER_PRESETS { string id PK }
 TIMER_SESSIONS { string id PK }
 TIMER_INTERVALS { string id PK }
 SESSION_EVENTS { string id PK }
 NOTIFICATION_JOBS { string id PK }
```

## 1. 테이블 책임

| 테이블 | 주요 필드 | 무결성/수명 |
|---|---|---|
| app_settings | singleton, revision, theme, 공통 config | 단일행, 최초 실행 seed, 변경 transaction |
| timer_presets | name, sort_order, revision, 공통 config | UUID, soft delete, 동일 이름 허용, 정렬 안정화 |
| timer_sessions | preset_id, preset_name_snapshot, 공통 config, status/phase, current_set, current_interval_id, counts, deadline/remaining, clock, revision | snapshot 불변, 활성 세션 최대 1, 현재 interval FK |
| timer_intervals | session_id, set_no, phase, attempt, status, planned/elapsed, start/end | 구간당 attempt 고유, 열린 interval 최대 1, undo 무효화 보존 |
| session_events | session_id/interval_id nullable, command_id, command_type, payload_hash, payload_json, result_json, revision, effective_at_ms | append-only 이벤트 및 mutation 성공 영수증, command_id 전역 unique |
| notification_jobs | session_id, logical_key, generation, kind, fire_at_ms, desired/state, os_id, attempts/retry | durable outbox, 같은 key/generation 중복 금지, OS 결과 별도 처리 |

공통 config는 work_mode, work_duration_ms, rest_enabled, rest_duration_ms, target_count, final_rest_enabled, notification_settings_json. 정규화된 컬럼을 스냅샷으로 사용하므로 중복 settings_snapshot_json은 저장하지 않는다. DTO 조립은 mapper가 수행. 기간은 integer milliseconds, 업무/감사 시각 UTC ISO 8601 `YYYY-MM-DDTHH:mm:ss.SSSZ`, deadline/clock은 epoch ms. 앱 UUID 생성; SQLite에서 UUID 문법/UTC 포맷/JSON 내부 구조를 모두 검사하는 대신 서비스에서 검증한다. 감사 컬럼 created_at/updated_at/deleted_at은 네 업무 테이블에 적용. 이벤트는 append-only created_at만, outbox는 시스템 큐로 created_at/updated_at만.

## 2. 제약 및 Repository 규칙

- 활성 duration 정수 초 1~86400(초당 1000ms), 비활성 null. 운동 OFF이면 rest ON, target_count NULL, final_rest_enabled=0; 운동 ON은 1~100세트 필수. 마지막 휴식 ON은 둘 다 ON에서만 유효. SQL CHECK의 NULL 우회 방지.
- JSON schema는 `WEBVIEW_BRIDGE.md`에 정의: strict parse 후 저장, 읽기도 검증. JSON syntax 유효성은 SQL json_valid. M0에서 Expo 탑재 SQLite의 JSON 함수와 부분/표현식 인덱스 지원 검증 필수.
- SQL은 모든 cross-row 규칙을 강제하지 않는다. Service가 set_no↔session.config, 현재 interval phase/status, count 산출, snapshot 불변, 예약 세대와 이벤트 일치, revision CAS, 정렬 0..N-1, 정상 날짜/UUID를 트랜잭션에서 보장한다. Repository는 parameter binding; 외부 SQL 문자열 금지.
- 프리셋 목록 WHERE deleted_at IS NULL ORDER BY sort_order,id. 이름 trim 후 저장, 복사 이름 ' (복사)'가 50자를 넘지 않게 자름. 삭제 후 순서 압축 및 affected revision 업데이트. 재정렬은 전체 활성 ID 집합을 검증하고 expectedListRevision으로 비교(정렬 fingerprint 아래 참고). 활성 snapshot에 영향 없음. 같은 이름 허용.
- 설정과 프리셋의 알림은 전체 설정으로 각각 저장. 신규 프리셋 초기값은 전역 복사, 실행 전 기본 설정을 선택한 preset 또는 quick defaults로 읽어 snapshot. 변경은 원본으로 자동 반영하지 않는다.
- `session_events`는 설정/프리셋 mutation에 session_id=NULL로 성공 영수증을 남긴다. 정규화 type+payload의 안정적 canonical JSON SHA-256을 저장. 동일 ID 다른 타입/내용 거부. 요청 transport requestId는 영수증에 포함하지 않음. 유효한 성공 결과 replay는 초기 결과(최신 상태 아님). 읽기/실패는 receipt 없음; 실패 후 같은 commandId로 재시도 가능. 내부 만료 전이는 별도 deterministic commandId. 상태 전환 1회=revision 1 증가; REST 시작을 같은 이벤트로 묶는다.
- listRevision은 정렬된 활성 프리셋의 (id, revision, sort_order) canonical JSON SHA-256 문자열, 트랜잭션 안에서 계산. 재정렬 conflict 시 재조회. SQLite에 별도 카운터 테이블 생성하지 않는다.

## 3. Migration runner 및 seed

1. 연결 초기화: `PRAGMA foreign_keys=ON`을 매 연결/트랜잭션 밖에서 설정 후 확인. 지원 시 WAL, busy timeout(예: 3000ms) 확인. SQLite JSON 지원 확인. 앱 시작 시 migration 완료 전 Bridge APP_READY 미발행.
2. `PRAGMA user_version` 조회. 0이고 기존 업무 테이블이 없을 때만 001 실행. 연결 단일 writer/exclusive transaction 내 SQL 전체 실행 + settings seed + `PRAGMA user_version=1`. commit 후 `foreign_key_check` 및 무결성 검증. DDL 파일은 BEGIN/COMMIT을 포함하지 않는다. 실행기 API가 multi-statement 자동 commit하는지 확인하여 atomic runner 사용(예: Expo 지원 트랜잭션 API 검증 후 적용). 실패 시 rollback, 원본 DB 유지, 재시도 가능한 초기화 오류. 버전이 더 높으면 다운그레이드/삭제 금지.
3. seed는 앱 UUID와 UTC 시각을 생성하여 app_settings singleton=1 삽입: theme=SYSTEM, work_mode=OFF, work_duration_ms=NULL, rest_enabled=1, rest_duration_ms=90000, target_count=NULL, final_rest_enabled=0, JSON `{ "soundEnabled":true,"vibrationEnabled":true,"voiceEnabled":false,"notificationVolumePercent":100,"preAlertSeconds":0 }`. 프리셋 seed 없음. 기존 값 덮어쓰기 금지.
4. 레거시 DB가 실제 존재한다면 스키마/버전 조사 및 백업 후 별도 migration 설계. 운동 OFF→세트 NULL/마지막 휴식 false, 운동 ON 잘못된 목표는 사용자 수정 전 실행 금지. 구버전 활성 세션은 기록 보존하고 안전 종료 확인. 기존 이벤트를 가상의 실제 기록으로 변환하지 않는다. 신규 DB에 구버전 테이블 생성 금지.

## 4. 트랜잭션 경계

| 작업 | 같은 commit에 포함 |
|---|---|
| 시작 | config snapshot, session, interval, 이벤트 receipt, 예약 의도 |
| 완료/만료/skip/undo | 구간 변경, 세션 revision, 새 구간, receipt, 예약 변경 |
| pause/resume/finish | 상태/시계/interval, receipt, 예약 desired 변경 |
| preset CRUD/reorder | 해당 row 및 순서, revision, receipt |
| settings update | singleton revision + receipt |
| 알림 처리 | OS 호출은 DB commit 후; 결과/실패는 별도 transaction |

활성 session의 current_interval_id는 deferred 복합 FK. insert session→insert interval 또는 전이 시 기존 interval 닫기→새 interval 삽입→session update 순으로 처리; 활성 유일 인덱스와 live interval 인덱스는 즉시 검사된다. optimistic revision은 transaction 안에서 검증 및 변경. rollback 후 OS 호출/성공 이벤트 금지.

## 5. 삭제/복구

일반 preset 삭제는 soft delete. 세션 운영 데이터에 과거 이력 UI 없음. 전체 데이터 삭제(기존 SET-002)는 Native 명시 확인, 활성 세션 종료/예약 정리, OS 알림 취소 확인 후 업무 데이터 영구 삭제 및 설정 기본값 재생성. OS 취소 실패 시 삭제 완료로 표시하지 않고 중단/재시도(이미 끝난 세션은 다시 시작하지 않음). 삭제 트랜잭션은 세션 current_interval_id null 및 terminal 상태를 먼저 보장, session_events/jobs→intervals→sessions→presets/settings 순. reset 응답 영수증은 최소한의 commandId/hash/result만 남기며 기존 데이터 내용 보관 금지. 앱 DB 파일 자체를 삭제하는 방식 금지. 데이터 삭제 전 프리셋/설정/세션 변이 직렬화. 데이터 유지 기간 자동 삭제는 별도 요구 전 도입하지 않는다.

## 6. 검증 및 범위

`python3 tests/verify_p0_sql.py`는 신규 SQLite DDL, seed, 유효/무효 설정, FK, 활성/구간 중복, receipt, rollback 및 삭제 제약을 확인한다. Python SQLite와 Expo SQLite는 다를 수 있어 기기에서 재검증 필수. 앱 migration runner와 legacy DB 변환, 예약 adapter는 제공 SQL만으로 구현 완료되지 않는다.

## v3.12 미니 타이머
기존 테이블/DDL 변경 없음. 표시 상태는 기존 활성 session과 revision의 Native projection이며 별도 저장하지 않는다. P1/P2 활성 운동 세션 소유권 확장은 해당 단계 migration에서 검증.
