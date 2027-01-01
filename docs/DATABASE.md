# P0 SQLite ERD 및 Migration · v3.12-S2

실행 DDL: `apps/mobile/src/database/migrations/001_initial_p0.sql`. 신규 P0 DB 기준; 실제 설치된 이전 앱 DB는 확인되지 않았으므로 레거시 변환 SQL을 임의 작성하지 않는다. 기존 v3.12 제품 정책을 유지한다.

```mermaid
erDiagram
 TIMER_PRESETS o|--o{ TIMER_SESSIONS : source
 TIMER_SESSIONS ||--o{ TIMER_INTERVALS : owns
 TIMER_SESSIONS o|--o{ SESSION_EVENTS : receipt
 TIMER_INTERVALS o|--o{ SESSION_EVENTS : relates
 TIMER_SESSIONS ||--o{ NOTIFICATION_JOBS : schedules
 APP_SETTINGS {
   int id PK
   string uuid UK
 }
 TIMER_PRESETS {
   int id PK
   string uuid UK
 }
 TIMER_SESSIONS {
   int id PK
   string uuid UK
 }
 TIMER_INTERVALS {
   int id PK
   string uuid UK
 }
 SESSION_EVENTS {
   int id PK
 }
 NOTIFICATION_JOBS {
   int id PK
 }
```

## 1. 테이블 책임

### 설계 결정 · 내부 정수 키와 외부 UUID

초기 스키마 001에서 SQLite 내부 조인과 Native–WebView 통신에 쓰는 식별자를 분리한다. 6개 테이블은 SQLite가 자동 생성하는 id INTEGER PRIMARY KEY를 사용한다. app_settings, timer_presets, timer_sessions, timer_intervals에만 앱에서 생성하는 uuid TEXT NOT NULL UNIQUE를 둔다. 모든 FK는 내부 정수 id를 참조한다. session_events와 notification_jobs에는 행 UUID를 두지 않는다. 논리 삭제 후에도 각 테이블에서 UUID의 고유성을 유지한다. Bridge 계약은 기존 UUID 형식을 유지하며 외부 DTO의 id는 uuid로 매핑한다. command_id와 os_id는 행 참조가 아니므로 TEXT를 유지한다.

DB 버전은 1로 유지한다. 이전 개발 DB의 정의가 다르면 쓰기를 차단하고 원본을 보존한다. 자동 변환은 수행하지 않는다.

### 테이블별 역할

| 테이블 | 주요 필드 | 무결성/수명 |
|---|---|---|
| app_settings | singleton, revision, theme, 공통 config | 활성 단일행, 최초 실행 seed, 변경 transaction |
| timer_presets | name, sort_order, revision, 공통 config | UUID, soft delete, 동일 이름 허용, 정렬 안정화 |
| timer_sessions | preset_id, preset_name_snapshot, 공통 config, status/phase, current_set, current_interval_id, counts, deadline/remaining, clock, revision | snapshot 불변, 활성 세션 최대 1, 현재 interval FK |
| timer_intervals | session_id, set_no, phase, attempt, status, planned_ms/extended_ms/elapsed_ms, start/end | 구간당 attempt 고유, 열린 interval 최대 1, undo 무효화 보존 |
| session_events | session_id/interval_id nullable, command_id, command_type, payload_hash, payload_json, result_json, revision, effective_at_ms | append-only 이벤트 및 mutation 성공 영수증, command_id 전역 unique |
| notification_jobs | session_id, logical_key, generation, kind, fire_at_ms, desired/state, os_id, attempts/retry | durable outbox, 같은 key/generation 중복 금지, OS 결과 별도 처리 |

공통 config는 prep_mode, prep_duration_ms, work_mode, work_duration_ms, rest_enabled, rest_duration_ms, target_count, final_rest_enabled, notification_settings_json. 정규화된 컬럼을 스냅샷으로 사용하므로 중복 settings_snapshot_json은 저장하지 않는다. DTO 조립은 mapper가 수행. 기간은 integer milliseconds, 업무/감사 시각 UTC ISO 8601 `YYYY-MM-DDTHH:mm:ss.SSSZ`, deadline/clock은 epoch ms. 앱 UUID 생성; SQLite에서 UUID 문법/UTC 포맷/JSON 내부 구조를 모두 검사하는 대신 서비스에서 검증한다. 모든 테이블에 created_at과 deleted_at을 둔다. session_events만 updated_at을 생략하고 이벤트 본문은 불변으로 유지한다.

## 2. 제약 및 Repository 규칙

- 활성 duration 정수 초 1~86400(초당 1000ms), 비활성 null. 운동 OFF이면 rest ON, target_count NULL, final_rest_enabled=0; 운동 ON은 1~100세트 필수. 마지막 휴식 ON은 둘 다 ON에서만 유효. SQL CHECK의 NULL 우회 방지.
- JSON schema는 `WEBVIEW_BRIDGE.md`에 정의: strict parse 후 저장, 읽기도 검증. JSON syntax 유효성은 SQL json_valid. M0에서 Expo 탑재 SQLite의 JSON 함수와 부분/표현식 인덱스 지원 검증 필수.
- SQL은 모든 cross-row 규칙을 강제하지 않는다. Service가 set_no↔session.config, 현재 interval phase/status, count 산출, snapshot 불변, 예약 세대와 이벤트 일치, revision CAS, 활성 프리셋의 연속 정렬 순서 1..N, 정상 날짜/UUID를 트랜잭션에서 보장한다. Repository는 parameter binding; 외부 SQL 문자열 금지.
- 프리셋 목록 WHERE deleted_at IS NULL ORDER BY sort_order,id. 이름 trim 후 저장, 복사 이름 ' (복사)'가 50자를 넘지 않게 자름. 첫 순서는 1이며 생성·복사 시 활성 개수에 1을 더한 순서로 추가한다. 삭제 후 1부터 순서 압축 및 affected revision 업데이트. 재정렬은 전체 활성 ID 집합을 검증하고 expectedListRevision으로 비교(정렬 fingerprint 아래 참고). 활성 snapshot에 영향 없음. 같은 이름 허용.
- 설정과 프리셋의 알림은 전체 설정으로 각각 저장. 신규 프리셋 초기값은 전역 복사, 실행 전 기본 설정을 선택한 preset 또는 quick defaults로 읽어 snapshot. 변경은 원본으로 자동 반영하지 않는다.
- `session_events`는 설정/프리셋 mutation에 session_id=NULL로 성공 영수증을 남긴다. 정규화 type+payload의 안정적 canonical JSON SHA-256을 저장. 동일 ID 다른 타입/내용 거부. 요청 transport requestId는 영수증에 포함하지 않음. 유효한 성공 결과 replay는 초기 결과(최신 상태 아님). 읽기/실패는 receipt 없음; 실패 후 같은 commandId로 재시도 가능. 내부 만료 전이는 별도 deterministic commandId. 상태 전환 1회=revision 1 증가; REST 시작을 같은 이벤트로 묶는다.
- listRevision은 정렬된 활성 프리셋의 (uuid, revision, sort_order) canonical JSON SHA-256 문자열, 트랜잭션 안에서 계산. 재정렬 conflict 시 재조회. SQLite에 별도 카운터 테이블 생성하지 않는다.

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

활성 session의 current_interval_id는 deferred 복합 FK. 최초 생성은 같은 트랜잭션에서 current_interval_id=0으로 세션 삽입 → 반환된 정수 id로 구간 삽입 → 반환된 구간 id로 current_interval_id 갱신 후 커밋한다. 0은 트랜잭션 내부 임시값이며 외부로 노출하지 않는다. 전이 시 기존 interval 닫기→새 interval 삽입→session update 순으로 처리; 활성 유일 인덱스와 live interval 인덱스는 즉시 검사된다. optimistic revision은 transaction 안에서 검증 및 변경. rollback 후 OS 호출/성공 이벤트 금지.

## 5. 삭제/복구

### 설계 결정 · 논리 삭제 (SET-002)

기존 영구 삭제 정책을 논리 삭제로 변경한다. 전체 초기화 후에도 이전 설정과 명령 결과가 기기에 남는다는 점을 확인 화면에 안내한다. 활성 설정에만 단일 행 제약을 적용한다.

P0 여섯 테이블에서 SQLite 트리거로 DELETE를 차단하고 REPLACE를 금지한다. 모든 앱 연결에서 recursive_triggers=ON을 설정해 REPLACE의 암묵적 삭제도 차단한다. 일반 조회·집계·수정·복구·알림 재시도·영수증 재생은 deleted_at IS NULL 조건을 적용한다. 삭제된 command_id는 재사용하거나 이전 결과를 반환하지 않는다.

- 삭제는 활성 행에만 UTC 시각을 deleted_at과 updated_at에 함께 기록하고 revision이 있으면 증가시킨다. session_events는 deleted_at만 변경한다. 재요청 시 최초 삭제 시각은 유지한다.
- 프리셋 삭제는 해당 행에만 적용한다. 기존 세션과 스냅샷은 유지한다. 알림 취소와 세션 종료 자체는 삭제가 아니다.
- SET-002는 Native 명시 확인 후 변경을 직렬화하고 활성 구간과 세션을 종료한다. OS 알림 취소 확인에 실패하면 초기화를 중단하고 재시도를 제공한다.
- 한 트랜잭션에서 기존 여섯 테이블의 활성 행을 논리 삭제하고 새 UUID의 기본 설정과 최소 초기화 영수증을 삽입한다. 실패 시 롤백한다. 활성 설정은 부분 고유 인덱스로 한 행만 허용한다. 커밋 후 캐시를 비운다. 자동 정리나 물리 삭제는 수행하지 않는다.

## 6. 검증 및 범위

`python3 tests/verify_p0_sql.py`는 신규 SQLite DDL, seed, 유효/무효 설정, FK, 활성/구간 중복, receipt, rollback 및 삭제 제약을 확인한다. Python SQLite와 Expo SQLite는 다를 수 있어 기기에서 재검증 필수. 앱 migration runner와 legacy DB 변환, 예약 adapter는 제공 SQL만으로 구현 완료되지 않는다.

## v3.12 미니 타이머
기존 테이블/DDL 변경 없음. 표시 상태는 기존 활성 session과 revision의 Native projection이며 별도 저장하지 않는다. P1/P2 활성 운동 세션 소유권 확장은 해당 단계 migration에서 검증.

## M0-12 실행기와 기존 DB 보존

앱 시작 시 `useDatabase` → `initializeDatabase` → `openDatabase` 순서로 Expo SQLite 기본 경로의 `fitness-helper.db`를 연다. 초기화가 끝날 때까지 홈을 렌더링하지 않는다. 동시에 호출된 초기화는 하나의 연결 준비 작업을 공유한다. 실패한 연결은 닫고 네이티브 화면에서 재시도한다.

Metro 설정을 읽을 때 `scripts/bundle-migration.mjs`가 원본 001을 Node 내장 SQLite의 메모리 DB에 적용해 DDL과 비교용 스키마를 생성한다. 생성된 `001.generated.json`은 커밋하지 않는다. 버전 1은 내부 객체를 제외한 테이블·인덱스 등 전체 정의가 일치해야 한다. 정의가 다르면 동등성이나 변환 방법을 추측하지 않는다. 이미 배포된 001을 수정하지 말고 새 버전의 보존 이행을 설계한다.

- 버전 0이고 사용자 객체가 없는 파일만 신규로 인정한다. WAL 설정 전에 기존 스키마를 확인하고, 전용 연결에서 BEGIN IMMEDIATE로 쓰기 잠금을 얻은 뒤 다시 확인한다.
- 001, 기본 설정 한 행과 user_version을 한 트랜잭션에 기록한다. 최초 커밋 전 무결성과 외래 키를 확인하고, 커밋 후에도 확인한다. 버전 1에서 설정이 사라졌더라도 초기값으로 덮지 않는다.
- DB_MIGRATION_REQUIRED는 미확인 구조, DB_VERSION_NEWER는 상위 버전이다. 쓰기를 중단하고 원본과 WAL을 보존한다. 변환이 필요하면 일관된 백업 사본에서 버전·스키마·참조 관계를 조사하고, 데이터 매핑과 롤백 절차를 별도로 설계한 후 검증한다.
- DB_CAPABILITY_FAILED는 필수 연결 설정이나 JSON 검사 불일치, DB_INTEGRITY_FAILED는 무결성·기본 행 검사 실패다. 기타 열기·이행 실패는 DB_INITIALIZATION_FAILED로 처리한다. 파일 삭제, 버전 강등, 자동 복구용 데이터 재생성은 하지 않는다.

## 001 운동 전 대기

기존 시작 동작을 유지하기 위해 운동 전 대기의 기본값은 꺼짐이다. 운동 OFF에서는 대기를 사용할 수 없다. 운동 ON에서는 최초 한 번(`FIRST_ONLY`) 또는 매 세트(`EVERY_SET`)를 선택한다.

세트 시작 버튼을 누르면 해당 세트의 대기와 운동을 함께 시작하도록 승인한다. 대기를 독립된 `PREP` 구간으로 저장하고 만료 시 같은 세트의 `WORK`로 전환한다. 대기는 운동 완료·경과 횟수에 포함하지 않는다. 휴식이 끝나면 사용자가 다음 세트를 직접 시작한다.

초기 스키마 001의 app_settings, timer_presets, timer_sessions에 prep_mode TEXT NOT NULL DEFAULT 'OFF'와 prep_duration_ms INTEGER를 추가한다. 기본값은 각각 OFF와 NULL이다. FIRST_ONLY와 EVERY_SET은 운동 COUNTDOWN에서만 정수 초 1~86400을 ms로 저장한다. timer_sessions와 timer_intervals는 PREP를 허용한다. 기존 개발 DB의 정의가 다르면 쓰기를 차단한다.

## 휴식 연장 시간 (WK-013)

초기 스키마 001에 누적 연장 시간만 미리 반영한다. P0 단독 타이머에는 연장 명령이나 화면을 추가하지 않는다. WK-013에서 허용했던 만료 후 연장은 금지한다.

001의 timer_intervals.extended_ms는 누적 연장 시간이다. 기본값은 0이고 REST에서만 양의 정수 초를 ms로 저장한다. planned_ms는 최초 설정값으로 유지하고 elapsed_ms는 0부터 planned_ms + extended_ms까지 허용한다. 종료해도 누적값은 유지한다.

DB는 누적 연장 시간을 늘릴 때 기존 구간의 상태와 저장된 경과 시간을 검사한다. 매초 DB를 갱신하지 않으므로 후속 Native 서비스에서 트랜잭션 안에 실제 만료 여부를 확인한다. 명령 시각이 만료 시각과 같으면 만료를 우선 처리한다.
