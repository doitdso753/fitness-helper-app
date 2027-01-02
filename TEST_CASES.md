# Fitness Helper · P0 테스트 케이스

[진척 현황](PROGRESS.md) · [작업과 완료 기준](TASKS.md) · [상태 전이](docs/TIMER_STATE_MACHINE.md) · [DB 제약](docs/DATABASE.md) · [Bridge v1](docs/WEBVIEW_BRIDGE.md)

**v3.12-S2 · 2027-01-02**　전체 73건 중 36건 통과, 0건 차단, 37건 미실행.

## 실행 및 판정 방법

- ID는 TC-작업 ID-순번 형식이다. 예를 들어 TC-M1-15-01은 M1-15의 첫 번째 테스트다. 검증할 때마다 마지막 열을 갱신하고 [실행 이력](#runs)에 근거를 남긴다.
- **검토·환경**은 저장소와 도구를 확인한다. **단위**는 고정 입력과 가상 시계를 사용하고 실제 대기 시간에 의존하지 않는다. **통합**은 격리된 테스트 DB, 서비스, Bridge 또는 화면을 연결한다.
- **양 OS**는 iOS와 Android 각각 실행한다. 알림·잠금·프로세스 종료와 **실기기** 항목은 실제 기기에서 확인한다. 두 환경 결과를 따로 남긴다. M0에서는 오프라인 시작과 최초 조회 결과를 OS별로 구분해 기록한다. 한쪽만 통과한 경우 나머지가 미실행이면 전체도 미실행으로 둔다.
- 결과는 통과, 실패, 차단, 미실행 중 하나다. 실제와 기대값이 다르면 실패, 실행에 필요한 환경이 없어 시도할 수 없으면 차단으로 기록한다. 여러 환경의 결과가 다르면 실패 → 차단 → 미실행 → 통과 순으로 집계한다.
- 기본 입력은 운동 OFF·휴식 90초다. 운동 예시는 별도 표기가 없으면 운동 45초·휴식 90초·3세트·마지막 휴식 ON이다. 시각 t=0은 각 실행의 시작 시점이다. 3세트는 테스트용 값이며 제품 기본은 운동 ON에서 4세트다.
- 자동화 환경에서 신규 시험 DB를 사용한다. 초기화·실패 주입에는 실제 사용자 데이터를 쓰지 않는다. 시간 상한과 메시지 크기 등 S2 제안값을 변경하면 계약과 검증 기준을 함께 갱신한다.

| 범위 | 작업 ID | 건수 |
| --- | --- | --- |
| [개발 환경과 앱 초기화](#m0-01) | M0-01 ~ M0-05 | 5 |
| [웹 번들과 통신](#m0-06) | M0-06 ~ M0-10 | 7 |
| [초기 SQL](#m0-11) | M0-11 | 9 |
| [앱 연동과 빌드](#m0-12) | M0-12 ~ M0-15 | 6 |
| [홈과 저장 목록](#m1-01) | M1-01 ~ M1-03 | 6 |
| [타이머 설정](#m1-04) | M1-04 ~ M1-08 | 7 |
| [카운트다운과 상태 전환](#m1-09) | M1-09 ~ M1-13 | 7 |
| [세트 목록과 미니 타이머](#m1-14) | M1-14 ~ M1-16 | 4 |
| [설정과 알림](#m1-17) | M1-17 ~ M1-19 | 8 |
| [복구와 종료](#m1-20) | M1-20 ~ M1-22 | 6 |
| [경합·장애·출시 검증](#m1-23) | M1-23 ~ M1-25 | 8 |

<a id="m0-01"></a>

## M0 · 개발 환경과 앱 초기화

| 케이스 ID | 유형 | 실행 절차 | 기대 결과 | 결과·근거 |
| --- | --- | --- | --- | --- |
| TC-M0-01-01 | 검토 | 저장소의 기존 설정, lockfile, 빌드 도구와 공식 호환표를 대조한다. | 버전 표에 양쪽 최소 OS와 확인 근거가 있고 충돌·미정 사항은 별도로 표시한다. | 통과 R-002 |
| TC-M0-02-01 | 환경 | 깨끗한 복사본의 루트에서 pnpm install --frozen-lockfile 후 pnpm -r list --depth -1 실행. | 세 패키지가 인식되고 잠금 파일 변경 없이 설치된다. | 통과 R-003 |
| TC-M0-03-01 | 검토 | [모듈 경계](AGENTS.md#m0-03-모듈-경계)에 따라 폴더와 import 경로를 확인하고 웹에서 모바일 내부 모듈 참조를 시도한다. | 금지 참조가 검출되고 features, packages/core, packages/domain 및 후속 기능 빈 모듈이 없다. | 통과 R-003 |
| TC-M0-04-01 | 환경 | pnpm typecheck, pnpm lint, pnpm test를 실행한다. 임시 브랜치에 타입 오류를 넣고 CI 확인 후 되돌린다. | 정상 코드에서 세 명령이 통과한다. 타입 오류가 있는 빌드는 실패한다. | 통과 R-005 (로컬 CI) |
| TC-M0-05-01 | 양 OS | 개발 빌드를 새로 설치하고 네트워크 연결 상태에서 콜드 스타트한다. | 각 OS에서 초기 화면이 열리고 모듈 로딩 오류가 없다. | 통과 R-009·010 (iOS), R-012 (Android) |

<a id="m0-06"></a>

## M0 · 웹 번들과 통신

| 케이스 ID | 유형 | 실행 절차 | 기대 결과 | 결과·근거 |
| --- | --- | --- | --- | --- |
| TC-M0-06-01 | 환경 | 웹 개발 서버를 시작한 후 pnpm build:web 실행. 출력물의 JS·CSS 참조를 확인한다. | 개발 화면과 빌드가 정상이고 번들이 개발 서버와 외부 CDN 없이 로드 가능하다. | 통과 R-014 |
| [TC-M0-07-01](#m0-07) | 양 OS | 화면을 열고 뒤로가기를 반복한 후 같은 경로를 연속 요청한다. | 루트가 중복 생성되지 않으며 예상 경로로 돌아온다. | 통과 R-015 |
| TC-M0-08-01 | 단위 | 정상 설정을 DTO로 왕복한 뒤 알 수 없는 키, 잘못된 UUID, 초 단위가 아닌 1500ms, 누락 필드를 넣는다. | 정상 데이터는 손실 없이 복원되고 잘못된 입력은 저장 전에 거부된다. | 통과 R-003 |
| TC-M0-09-01 | 양 OS | Android 비행기 모드와 [iOS 시뮬레이터 네트워크 차단](docs/ADR-m0-09-ios-offline.md) 상태에서 각각 번들을 열고 새로고침한 뒤 외부 페이지·iframe·개발 서버로 이동해 본다. | 내장 화면은 표시되고 외부 문서 이동과 신뢰되지 않은 문서의 명령은 차단된다. | [통과 R-017](#r-017) |
| TC-M0-10-01 | 양 OS | 리스너 등록 전후로 APP_READY를 보내고 DB 준비를 지연한 뒤 SETTINGS_GET을 호출한다. | BUSY 이후 제한된 재시도로 연결되고 이벤트를 놓쳐도 최종 설정을 한 번 반영한다. | [통과 R-020](#r-020) |
| TC-M0-10-02 | 통합 | 잘못된 응답, 지원하지 않는 버전, 미등록 명령, 64 KiB 초과 메시지 및 Web에서 START_SET을 보낸다. | v1 계약에 따라 거부하고 DB와 타이머 상태를 변경하지 않는다. | [통과 R-019](#r-019) |
| TC-M0-10-03 | 통합 | 테스트용 저장 명령 응답을 유실시킨 뒤 같은 commandId와 새 requestId로 재요청한다. 이후 같은 commandId로 내용만 바꾼다. | 첫 재요청은 원 결과를 반환해 저장은 1회다. 다른 내용은 CONFLICT이며 늦은 응답은 무시한다. | [통과 R-019](#r-019) |

<a id="m0-07"></a>

### TC-M0-07-01 · 개발 빌드의 홈과 타이머 화면 이동

1. [모바일 실행 방법](README.md#모바일-실행)에 따라 Metro를 시작하고 대상 기기를 연결한다.
2. Fitness Helper 개발 앱에서 스톱워치 아이콘이 보이는 웹 홈을 확인한다. 내장 홈을 불러오지 못하면 ‘다시 시도’를 누른다.
3. ‘타이머 열기’를 연속으로 눌러 네이티브 타이머 화면이 하나만 열리는지 확인한다.
4. 상단 뒤로가기를 한 번 눌러 웹 홈으로 돌아온다. 같은 순서를 한 번 더 반복한다. Android에서는 두 번째 복귀에 시스템 뒤로가기를 사용한다.

개발 서버 연결과 이동 버튼은 개발 빌드에서만 제공한다. M0-07에서는 타이머 세션을 생성하거나 WebView에 Bridge 메시지 처리기를 등록하지 않는다. M0-09부터 기본 홈은 내장 문서이며 개발 서버는 선택 사항이다.

<a id="m0-09"></a>

### TC-M0-09-01 · 내장 WebView 홈 검증

루트에서 `pnpm bundle:web`을 실행하면 Vite가 생성한 상대 경로의 JS와 CSS를 HTML에 넣어 `apps/mobile/web-build/home.embedded.json`을 만듭니다. Metro가 설정을 읽을 때도 자동 생성하므로 생성 파일은 커밋하지 않습니다. 단일 JS·CSS 구조를 바꾸면 패키징 검사와 테스트도 함께 수정하세요.

WebView는 HTML을 메모리에서 엽니다. `https://fitness-helper.invalid/`는 문서의 기준 주소입니다. 기본 경로와 `#/`만 허용하며 CSP가 번들의 해시와 일치하는 스크립트와 스타일만 허용합니다. 외부 연결과 iframe을 차단하며 Bridge 수신기는 내장 홈에만 연결합니다.

[개발 서버 선택 방법](README.md#모바일-실행)에 따라 개발 빌드에서 Vite 연결을 선택할 수 있습니다. 연결 오류가 나면 내장 홈으로 전환합니다. 내장 문서를 열지 못하면 네이티브 오류 화면에서 다시 시도할 수 있습니다.

Android에서는 `apps/mobile/patches/react-native-webview.patch`를 pnpm 설치 시 적용합니다. WebView 14.0.1은 JS 탐색 판단이 지연되면 이동을 허용합니다. 패치는 내장 HTML에 한해 네트워크 로드를 끄고 WebViewClient에서 문서 이동을 거부하며 Chromium의 빈 초기 문서 이력 이벤트를 제외합니다. 패치 변경 후에는 Android 앱을 다시 빌드하세요. 의존성을 업데이트할 때는 패치 적용 여부와 TC-M0-09-01을 재확인하세요.

<a id="m0-10"></a>

### TC-M0-10-01~03 · Bridge v1 검증

1. 루트에서 `node --test tests/bridge.test.mjs`로 메시지 검증, 재시도, 응답 연결, SQLite 저장·영수증 재생을 검사한다. 저장 처리기는 통합 시험에서만 등록한다.
2. `node scripts/bundle-bridge-probe.mjs`로 내장 시험 문서를 만든다. [시험 진입점](apps/mobile/tests/bridge-entry.tsx)을 사용해 일반 DB와 분리한다. Android는 apps/mobile/android에서 `ENTRY_FILE=tests/bridge-entry.tsx ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a`로 빌드한다. iOS는 Expo export:embed에 시험 진입점의 절대 경로를 넘겨 동일 Hermes 컴파일러로 Release 시뮬레이터 앱 복사본을 구성한다.
3. 위쪽 WebView는 DB 준비를 850ms 늦춘다. BUSY 이후 APP_READY, GET OK, applied=1을 확인한다. 아래쪽은 관찰용 리스너가 APP_READY를 받은 뒤 실제 연결 리스너를 등록한다. 이벤트를 재전송하지 않아도 GET OK와 applied=1이 표시되어야 한다. 재전송으로 응답이 여러 개 도착해도 적용 횟수가 증가하면 실패다.
4. 시험 종료 후 일반 진입점으로 빌드한 앱을 복원한다. 기존 설치의 DB가 현재 스키마와 다르면 데이터를 삭제하거나 덮어쓰지 않는다.

<a id="m0-11"></a>

## M0 · 초기 SQL

패키지 루트에서 아래 명령으로 9건을 함께 실행한다. 절차 열은 실제 테스트 함수명이다. 이 테스트는 Python 메모리 DB에 초기 SQL과 시험 설정을 적용하며 Expo 앱 실행을 포함하지 않는다.

```bash
python3 tests/verify_p0_sql.py
```

| 케이스 ID | 유형 | 실행 절차 | 기대 결과 | 결과·근거 |
| --- | --- | --- | --- | --- |
| TC-M0-11-01 | SQL | `test_schema_and_seed` | 테스트가 초기 설정을 넣은 뒤 테이블 6개, 버전 1, 기본 휴식 90초, 빈 목록과 무결성을 확인한다. | 통과 · R-001 |
| TC-M0-11-02 | SQL | `test_valid_presets` | 휴식 전용과 운동 1·4·100세트의 유효한 프리셋 10개를 저장한다. | 통과 · R-001 |
| TC-M0-11-03 | SQL | `test_invalid_presets` | 두 모드 OFF, 잘못된 시간·세트 수·JSON 등 무효 설정을 거부한다. | 통과 · R-001 |
| TC-M0-11-04 | SQL | `test_single_active_and_interval` | 두 번째 활성 세션과 중복 실행 구간을 거부한다. | 통과 · R-001 |
| TC-M0-11-05 | SQL | `test_deferred_fk_rollback` | 없는 구간을 참조하면 커밋이 실패하고 롤백 후 세션이 남지 않는다. | 통과 · R-001 |
| TC-M0-11-06 | SQL | `test_transition_and_receipt` | 운동 만료 전이 저장 후 경과 1회·확정 0회이며 중복 명령의 이벤트를 거부한다. | 통과 · R-001 |
| TC-M0-11-07 | SQL | `test_snapshot_soft_delete_and_job` | 프리셋 논리 삭제 뒤 기존 세션 값은 유지되고 동일 알림 작업과 참조 원본 물리 삭제는 거부된다. | 통과 · R-001 |
| TC-M0-11-08 | SQL | `test_pause_finish_and_new_session` | 일시정지 중 새 세션은 거부하고 종료 후 새 세션은 허용한다. | 통과 · R-001 |
| TC-M0-11-09 | SQL | `test_migration_failure_rolls_back` | 잘못된 SQL을 끼워 넣으면 롤백 후 테이블 0개, 버전 0을 유지한다. | 통과 · R-001 |

<a id="m0-12"></a>

## M0 · 앱 연동과 빌드

| 케이스 ID | 유형 | 실행 절차 | 기대 결과 | 결과·근거 |
| --- | --- | --- | --- | --- |
| TC-M0-12-01 | 양 OS | 빈 시험 DB에서 앱을 두 번 실행한다. 설정과 user_version, foreign_keys 및 journal_mode를 조회한다. | 기본 설정은 한 건이고 001은 한 번만 적용된다. 버전 1, FK 활성, WAL을 확인한다. | [통과 R-018](#r-018) |
| TC-M0-12-02 | 통합 | 별도 시험 DB에서 이행 중 실패를 주입한다. 미확인 구버전 스키마 사본으로도 시작한다. | 실패한 변경은 롤백된다. 미확인 DB는 삭제하거나 초기화하지 않고 보존 이행 필요성을 보고한다. | [통과 R-018](#r-018) |
| TC-M0-13-01 | 통합 | 설정 저장 후 이벤트 중복·유실을 각각 재현하고 WebView를 다시 연다. | 커밋된 최신값을 재조회한다. 웹 저장소에 업무 데이터가 없고 초 단위 Bridge 메시지가 없다. | [통과 R-021](#r-021) |
| TC-M0-14-01 | 단위 | 공통 디자인 토큰과 웹 입력·버튼의 상태별 표시를 확인한다. | 양 테마의 색상·크기 토큰이 유효하고 오류·ON/OFF·사용 불가 문구가 상태에 맞게 표시된다. | [통과 R-024](#r-024) |
| TC-M0-15-01 | 환경 | 새 체크아웃에서 잠금 설치, 루트 검사 4종과 SQL 테스트를 실행하고 빌드 로그를 남긴다. | 설치·타입·린트·단위 테스트·웹 빌드·SQL 모두 성공한다. | [통과 R-025](#r-025) |
| TC-M0-15-02 | 양 OS | iOS·Android 빌드를 각각 설치해 오프라인 첫 실행 → 내장 웹 → 설정 조회 → 재실행한다. | 플랫폼별 빌드 번호와 결과가 있고 개발 서버 없이 웹·Bridge·SQLite가 연결된다. | [통과 R-026](#r-026) |

<a id="m0-12-run"></a>

### TC-M0-12-01·02 · Expo SQLite 이행 검증

일반 앱은 Metro 설정 로드 시 001 SQL 모듈을 생성한다. 원본 SQL을 수정한 뒤에는 Metro를 다시 시작한다. 생성 모듈을 직접 편집하거나 커밋하지 않는다. Node 24에서 내장 SQLite의 실험 기능 경고가 표시될 수 있다.

- 파일 기반 시험은 루트에서 `node --test tests/migration.test.mjs`로 실행한다. 별도 임시 폴더에 신규 파일과 구버전 사본을 만들고 실제 SQLite에서 롤백, 버전과 설정 보존을 확인한다.
- 양 플랫폼에서 [시험 진입점](apps/mobile/tests/migration-entry.ts)을 사용할 때는 일반 앱과 같은 식별자가 설치되므로 전용 시뮬레이터와 에뮬레이터를 사용한다. 시험 DB 이름은 `tc-m0-12-`로 시작한다. 실행 쌍마다 새로운 EXPO_PUBLIC_MIGRATION_RUN 값을 사용하고 같은 빌드에서 프로세스를 종료한 뒤 다시 연다. 앱 데이터 삭제는 필요 없다.
- Android에서는 아래처럼 실행한다. iOS는 시험 진입점을 Expo export:embed의 --entry-file로 지정하고 동일 Hermes 컴파일러로 만든 번들을 시험용 Release 앱 복사본에 넣어 시뮬레이터에 설치한다. 검증 후 양 플랫폼 모두 시험 진입점 없이 일반 Release 앱을 다시 빌드하고 설치한다.

```bash
cd apps/mobile/android
EXPO_PUBLIC_MIGRATION_RUN="android-$(date +%s)" ENTRY_FILE=tests/migration-entry.ts ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a
```

첫 실행은 v0 → v1, seed=1이고 다음 실행은 v1 → v1, seed=0이어야 한다. 두 화면의 생성 시각은 같아야 하며 rows=1, defaults=1, FK=1, journal=wal을 확인한다. 별도 실패 시험은 rollback v0 objects=0, DB_MIGRATION_REQUIRED, legacy preserved를 표시한다.

<a id="m1-01"></a>

## M1 · 홈과 저장 목록

| 케이스 ID | 유형 | 실행 절차 | 기대 결과 | 결과·근거 |
| --- | --- | --- | --- | --- |
| TC-M1-01-01 | 양 OS | 빈 DB에서 홈을 연다. 빠른 시작 후 홈으로 나와 이어하기를 선택한다. | 기본 휴식 90초로 진입하고 복귀 시 같은 세션이다. 운동 기록·루틴 메뉴는 없다. | 미실행 |
| TC-M1-02-01 | 통합 | 빈 목록 확인 후 프리셋 두 개를 저장하고 순서를 바꿔 재실행한다. 하나를 선택한다. | 정렬과 요약이 유지되며 선택한 설정을 연다. 목록을 열기만 해서는 세션이 생기지 않는다. | 미실행 |
| TC-M1-02-02 | 통합 | 오래된 목록 버전 또는 중복 ID로 순서를 변경한다. | 잘못된 변경은 반영되지 않고 충돌 시 최신 목록을 다시 읽는다. | 미실행 |
| TC-M1-03-01 | 통합 | 공백 이름, 50자, 51자 이름으로 저장한다. 정상 항목을 복사하고 사본만 편집한다. | 공백과 51자는 거부된다. 사본은 새 ID이며 원본은 그대로다. | 미실행 |
| TC-M1-03-02 | 통합 | 90초 프리셋으로 시작한 뒤 원본을 60초로 변경하고 삭제를 취소한 후 다시 확인한다. | 취소 시 보존, 확인 시 목록에서만 사라진다. 진행 세션의 계획은 계속 90초다. | 미실행 |
| TC-M1-03-03 | 통합 | 저장 응답을 유실시킨 뒤 같은 명령으로 재시도한다. 다른 편집본으로 이전 버전을 제출한다. | 한 건만 저장된다. 충돌 시 초안 유지와 재조회가 가능하다. | 미실행 |

<a id="m1-04"></a>

## M1 · 타이머 설정

| 케이스 ID | 유형 | 실행 절차 | 기대 결과 | 결과·근거 |
| --- | --- | --- | --- | --- |
| TC-M1-04-01 | 단위 | 휴식 ON에서 운동을 45초로 켰다가 끈다. OFF인 DTO에 시간을 강제로 넣어 전송한다. | ON은 45000ms, OFF 초안은 null이며 세트 설정도 제거된다. 모순된 DTO는 거부된다. | [통과 R-027](#r-027) |
| TC-M1-04-02 | 양 OS | 글자를 확대하고 양 테마에서 Native·WebView 공통 컨트롤을 조작한다. 자동 검사와 화면 검증 결과를 기록한다. | 문구 잘림 없이 터치 영역(iOS 44pt·Android 48dp 이상)과 글자 대비 4.5 이상을 충족한다. 오류 설명과 해제, 스위치 전환, 비활성 실행 차단 및 초점 표시가 정상이다. | [통과 R-028](#r-028) |
| TC-M1-05-01 | 통합 | 운동/휴식 조합 네 가지를 설정 저장, 프리셋 저장, 시작에 각각 적용한다. | 양쪽 OFF는 세 경로 모두 실패하고 DB 변경이 없다. 나머지는 활성화한 시간만 사용한다. | [미실행(일부 검증) R-029](#r-029) |
| TC-M1-06-01 | 통합 | 운동 OFF로 휴식 90초를 시작하고 세트 조회·완료·시작 명령을 보낸 뒤 만료시킨다. | 현재·목표 세트는 null이다. 세트 명령은 거부되고 REST 한 번 후 종료 준비를 거쳐 자동 종료한다. | [통과 R-030](#r-030) |
| TC-M1-07-01 | 단위 | 기본값과 0, 1, 4, 100, 101, 1.5, null을 검증하고 시작 후 설정을 바꿔 본다. | 1·4·100만 유효하다. 기존 세션의 목표와 세트별 시간은 바뀌지 않는다. | [통과 R-031](#r-031) |
| TC-M1-08-01 | 단위 | 45초 운동·90초 휴식·3세트로 마지막 휴식을 ON/OFF한 뒤 운동 또는 휴식을 끈다. | 예정 합계는 각각 405초와 315초다. 한쪽 OFF면 선택이 숨겨지고 false로 저장된다. | [통과 R-032](#r-032) |
| TC-M1-08-02 | 단위 | 1세트에서 마지막 휴식을 켠 경우와 끈 경우를 각각 수동 완료 및 자동 만료로 끝낸다. | ON은 마지막 REST 만료 시 자동 종료한다. OFF는 휴식 예약 없이 운동 만료 시 자동 종료하고 수동 완료 시 종료 준비가 된다. | [통과 R-032](#r-032) |

<a id="m1-09"></a>

## M1 · 카운트다운과 상태 전환

| 케이스 ID | 유형 | 실행 절차 | 기대 결과 | 결과·근거 |
| --- | --- | --- | --- | --- |
| TC-M1-09-01 | 단위 | 가상 시계로 휴식 전용을 시작하고 0초, 30초, 90초, 100초 시점에 조회한다. | 90 → 60초 후 0초에 자동 종료한다. 추가 구간이나 중복 종료가 없다. | [통과 R-035](#r-035) |
| TC-M1-09-02 | 통합 | 설정 화면만 열었다 닫은 뒤 다시 열어 시작한다. 10초간 저장과 이벤트를 관찰한다. | 시작 성공 시에만 세션과 첫 구간이 동시에 생성된다. 매초 DB 쓰기와 Bridge 전송이 없다. | [통과 R-034](#r-034) |
| TC-M1-10-01 | 단위 | 45초 운동의 15초 시점에 멈추고 60초 뒤 재개한다. 같은 절차를 90초 휴식에서도 반복한다. | 잔여는 각각 30초와 75초다. 새 종료 시각 전에는 오래된 콜백이 구간을 바꾸지 않는다. | [통과 R-037](#r-037) |
| TC-M1-11-01 | 단위 | 운동 45초를 만료시키거나 20초에 한 세트 끝을 누른다. 휴식은 90초로 둔다. | 자동은 경과만 1 증가하고 t=135초에 휴식 종료, 수동은 확정만 1 증가하고 t=110초에 종료한다. | 미실행 |
| TC-M1-11-02 | 단위 | 20초에 수동 완료하고 휴식 5초 뒤 취소한다. 자동 만료, 휴식 만료 뒤에도 각각 취소를 요청한다. | 허용 시 같은 세트 운동 잔여 25초로 복원되고 확정 횟수가 감소한다. 불허 상태의 데이터는 그대로다. | 미실행 |
| TC-M1-12-01 | 단위 | 비마지막 세트에서 휴식 OFF와 ON을 각각 완료한다. 대기 상태로 10분 둔 뒤 시작한다. | READY 또는 REST_TARGET_REACHED에서 자동 증가가 없다. 시작을 누른 시점에만 세트가 1 증가한다. | 미실행 |
| TC-M1-13-01 | 단위 | 1/3세트 휴식 도중 다음 세트 시작을 누른다. 마지막 휴식과 단일 휴식에도 같은 요청을 보낸다. | 첫 경우 REST는 SKIPPED, 2세트 WORK는 한 건이다. 나머지는 버튼이 없고 요청이 거부된다. | 미실행 |

<a id="m1-14"></a>

## M1 · 세트 목록과 미니 타이머

| 케이스 ID | 유형 | 실행 절차 | 기대 결과 | 결과·근거 |
| --- | --- | --- | --- | --- |
| TC-M1-14-01 | 양 OS | 3세트에서 첫 운동은 수동 완료, 두 번째는 자동 만료시킨 뒤 목록을 열고 닫는다. | 확정·자동 경과·예정 상태가 구분되고 시간이 계속 흐른다. 추가·삭제·재정렬·개별 편집은 없다. | 미실행 |
| TC-M1-15-01 | 양 OS | 휴식 90초 시작 후 목록으로 이동해 30초 시점에 카드를 확인하고 탭한다. | 약 60초가 표시된다. 세트 표시는 없고 같은 sessionId로 돌아간다. 전체 화면에는 카드가 없다. | 미실행 |
| TC-M1-15-02 | 양 OS | 운동 2/4세트에서 홈·설정으로 이동하고 키보드를 연다. WebView를 새로고침한다. | 세트와 잔여가 보이고 주요 조작이 가려지지 않는다. 전환 자체로 세션·알림이 추가되지 않는다. WebView와 미니·전체 화면 전환 후 초점이 이전 화면에 남지 않는다. | 미실행 |
| TC-M1-16-01 | 양 OS | 미니에서 정지한 뒤 전체 화면에서 잔여를 비교하고 미니에서 재개한다. 대기와 종료 준비에서 조작을 확인한다. | 양쪽 상태가 일치한다. 대기 중 00:00과 복귀만 보인다. 미니에는 다음 세트·종료·+30초가 없다. | 미실행 |

<a id="m1-17"></a>

## M1 · 설정과 알림

| 케이스 ID | 유형 | 실행 절차 | 기대 결과 | 결과·근거 |
| --- | --- | --- | --- | --- |
| TC-M1-17-01 | 통합 | 초기값을 확인하고 소리·진동·음성, 사전 알림 OFF/3/5/10초, 테마를 바꾸고 다시 연다. | 초기 소리·진동 ON, 음성·사전 알림 OFF다. 재조회 시 저장값이 유지되고 진행 세션은 불변이다. | 미실행 |
| TC-M1-17-02 | 양 OS | 알림 권한을 거부하고 타이머를 시작한 뒤 OS 설정에서 권한을 변경하고 돌아온다. | 거부 시에도 앱 내 실행이 가능하고 복귀 시 최신 권한이 보인다. | 미실행 |
| TC-M1-17-03 | 통합 | 격리된 시험 DB에서만 전체 삭제를 취소한 뒤 재요청하여 Native 확인을 진행한다. 별도 사본에서 실패를 주입한다. | 취소하면 데이터 유지, 성공하면 알림 정리·기존 6개 테이블 행 논리 삭제·활성 기본 설정 1건 생성·캐시 제거, 실패하면 성공 표시 없이 복구 경로를 제공한다. | 미실행 |
| TC-M1-18-01 | 통합 | 기본값, 0·5·50·100%와 잘못된 7·105%를 검증한다. 실행 후 원본 설정을 수정한다. | 기본 100%이며 유효 단계만 저장한다. 실행 스냅샷과 시스템 볼륨은 바뀌지 않는다. | 미실행 |
| TC-M1-18-02 | 양 OS | 0% 및 소리·음성 OFF를 각각 시험한 뒤 정상 볼륨에서 미리 듣기를 누른다. 실제 알림 중 다시 누른다. | 무음이어도 진동 설정은 독립이다. 정상 재생은 한 번이며 중첩되지 않는다. OS 알림 음량의 제한이 안내된다. | 미실행 |
| TC-M1-19-01 | 통합 | 사전 알림 5초로 운동과 휴식을 시작한다. 조기 완료, 정지, 재개, 건너뛰기를 차례로 수행한다. | 현재 구간과 유효한 예상 휴식의 미래 알림만 남는다. 이전 예약은 취소되고 다음 운동은 미리 예약하지 않는다. | 미실행 |
| TC-M1-19-02 | 통합 | DB 롤백, OS 예약 실패, 예약 성공 직후 프로세스 중단을 각각 주입한 뒤 다시 연다. | 롤백 시 OS 요청은 없다. 예약 실패는 FAILED와 재시도 시각을 남긴다. 재시작 시 기존 예약과 대조해 중복을 제거한다. | 미실행 |
| TC-M1-19-03 | 양 OS | 일반·무음·방해 금지·권한 거부에서 앱 전면 및 잠금 중 알림을 관찰한다. | 앱에서 중복 재생을 요청하지 않는다. 무음 스냅샷은 무음으로 예약한다. 기기별 지연과 OS 정책 차이는 실제 값으로 기록한다. | 미실행 |

<a id="m1-20"></a>

## M1 · 복구와 종료

| 케이스 ID | 유형 | 실행 절차 | 기대 결과 | 결과·근거 |
| --- | --- | --- | --- | --- |
| TC-M1-20-01 | 단위 | 45초/90초/3세트를 각각 새로 시작해 65초와 140초에 복귀한다. 1세트 마지막 휴식 ON도 140초에 확인한다. | 각각 휴식 70초, REST_TARGET_REACHED, READY_TO_FINISH다. 다음 운동은 시작하지 않는다. | 미실행 |
| TC-M1-20-02 | 양 OS | 앱을 잠근 뒤 현재 세션 알림을 탭한다. 세션 종료 뒤 오래된 알림 진입도 재현한다. | 유효하면 기존 실행 화면으로, 오래된 알림이면 홈으로 간다. 외부 상시 UI를 전제로 하지 않는다. | 미실행 |
| TC-M1-21-01 | 양 OS | 실행·일시정지·대기 상태마다 프로세스를 종료하고 다시 실행한다. 종료 방식과 경과를 기록한다. | 진행은 시각을 대조해 복원하고 정지는 잔여 그대로, 대기는 수동 시작을 유지한다. 세션 ID는 같다. | 미실행 |
| TC-M1-21-02 | 단위 | 가상 시계에서 시간대만 변경, 단조 시계가 유효한 벽시계 변경, 연속성을 잃은 시계 역행을 각각 주입한다. | 시간대만 바뀌면 잔여가 유지된다. 단조 시계가 유효하면 예약을 보정한다. 역행이 불확실하면 자동 확정 없이 재개·종료 확인을 요청한다. | 미실행 |
| TC-M1-22-01 | 양 OS | 운동 중 종료창을 열어 5초 후 취소한다. 다시 열어 종료하고 정지 상태·종료 준비에서도 반복한다. | 확인창 중 시간은 흐른다. 최종 만료 전 조기 종료는 확인한 경우에만 완료되며 예약과 미니 카드가 사라지고 재개할 수 없다. | 미실행 |
| TC-M1-22-02 | 통합 | 휴식 전용과 운동 ON의 결과를 비교한다. 운동은 수동 완료와 자동 경과를 섞는다. | 휴식만 쓴 경우 세트 수가 없다. 운동은 두 횟수를 구분하며 P1 운동 기록이 생성되지 않는다. | 미실행 |

<a id="m1-23"></a>

## M1 · 경합·장애·출시 검증

| 케이스 ID | 유형 | 실행 절차 | 기대 결과 | 결과·근거 |
| --- | --- | --- | --- | --- |
| TC-M1-23-01 | 단위 | 만료 1ms 전, 정확한 만료 시각, 1ms 후에 각각 완료를 요청하고 만료 콜백을 중복 전달한다. | 직전만 수동 확정이다. 나머지는 만료 우선이며 각 시나리오에서 전이는 한 번뿐이다. | 미실행 |
| TC-M1-23-02 | 통합 | 미니와 전체에서 같은 버전으로 정지 명령을 연타하고 다른 프리셋으로 두 번째 세션을 요청한다. | 같은 요청은 중복 적용되지 않는다. 오래된 버전은 충돌하며 기존 세션 복귀 또는 종료 확인을 제공한다. | 미실행 |
| TC-M1-23-03 | 통합 | 구간 종료 직후 커밋 전에 쓰기 실패를 주입하고 동일한 명령으로 재시도한다. | 실패 시 구간·횟수·이벤트·알림 의도가 함께 롤백된다. 성공 표시는 없으며 재시도 성공 후 한 번만 반영된다. | 미실행 |
| TC-M1-24-01 | 양 OS | 빈 상태와 활성 상태에서 각각 내장 웹 로드를 실패시키고 오프라인 상태에서 복구한다. | Native에서 시작 또는 이어하기가 가능하다. 미니가 유지되고 복구 후 목록과 홈은 최신 상태를 표시한다. | 미실행 |
| TC-M1-25-01 | 환경 | 출시 후보 커밋에서 루트 검사 4종, SQL 및 실제 구현된 통합·E2E 테스트를 다시 실행한다. | 테스트 범위·빌드·로그가 기록되고 필수 검사 실패나 미실행을 통과로 집계하지 않는다. | 미실행 |
| TC-M1-25-02 | 실기기 | iPhone은 새 설치 후 최초 실행 전 비행기 모드와 Wi-Fi 끄기를 적용하고 [내장 홈 검증](docs/ADR-m0-09-ios-offline.md)을 필수로 수행한다. 양 OS에서 새 설치 → 오프라인 빠른 시작 → 미니 → 정지·재개 → 잠금 → 종료 → 재실행을 수행한다. | iPhone에서 오프라인 홈 로드·새로고침과 외부 이동·비신뢰 명령 차단을 확인한다. 세션 유실·중복 생성이 없다. 종료한 세션은 재개되지 않고 이전 예약이 남지 않는다. | 미실행 |
| TC-M1-25-03 | 실기기 | 양쪽 실제 기기에서 45초/90초/3세트의 마지막 휴식 ON·OFF, 1세트, 운동 전용, 권한 거부, 강제 종료 복구를 반복한다. | 모든 경로에서 다음 운동은 수동으로 시작한다. 예정 합계 6분 45초/5분 15초, 결과 요약 및 알림 동작을 빌드별로 기록한다. | 미실행 |
| TC-M1-25-04 | 실기기 | 동일 출시 후보에서 Android TalkBack과 iOS VoiceOver를 각각 켜고 홈·설정·타이머를 양방향으로 탐색한다. 기기·OS·빌드별 조작 순서, 실제 낭독, 초점 이동, 결함과 재시험 결과를 기록한다. | 입력 이름과 오류 안내·해제, 토글 전환 전후 상태, 비활성 안내와 실행 차단이 정상이다. Native ↔ WebView 이동 및 복귀 시 초점이 사라지거나 갇히지 않는다. | 미실행 |

<a id="runs"></a>

## 실행 이력

> 과거 기록의 앱 ID와 프로젝트명은 현재 표기로 통일했다. 변경 전 설치 및 실행 결과는 새 앱 ID의 실행 검증에 포함하지 않는다.

| 실행 ID | 일자 | 대상 | 환경·버전 | 실제 결과 | 근거 |
| --- | --- | --- | --- | --- | --- |
| R-001 | 2026-12-30 | TC-M0-11-01 ~ TC-M0-11-09 | Python 3.12.16 · SQLite 3.55.0 · 메모리 DB | Ran 9 tests · OK · 종료 코드 0 | python3 tests/verify_p0_sql.py · 배포 패키지에서 재실행 |

[기존 SQL 실행 기록](docs/SQL_VALIDATION.txt)은 SQLite 3.46.1의 과거 결과다. 동일 케이스의 재실행이므로 건수는 9건으로 유지한다.

### R-002 · 2026-12-30 · Codex · macOS 26.6.2 · 로컬 작업본

- TC-M0-01-01 통과. node -v, npm view pnpm@10 version, DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer xcodebuild -version 및 [개발 환경 기준](docs/DEVELOPMENT_SETUP.md#개발-환경-기준)을 확인했다.
- TC-M0-02-01 차단. pnpm -v 명령 없음. 기본 npm ping은 ENOTFOUND, 승인된 외부 조회는 PONG. 설치 요청 거절로 잠금 파일 생성과 깨끗한 복사본 설치, 목록 검사는 실행하지 못했다.
- M0-11 전체 9건. python3 tests/verify_p0_sql.py 최초 실행에서 Python 3.8.2의 dict 병합 연산 미지원으로 하위 사례 포함 오류 21개 발생. 테스트 준비 코드 두 곳을 update로 변경 후 같은 명령으로 SQLite 3.51.0에서 9/9 통과. SQL과 단언은 유지했다.

### R-003 · 2026-12-30 · Codex · macOS 26.6.2 · Node 24.11.1 · 로컬 작업본

- TC-M0-02-01 통과. pnpm 10.34.10 설치 및 잠금 파일 생성. 전역 store 링크 생성 EPERM 이후 캐시를 로컬로 복사했다. 별도 임시 폴더에서 pnpm install --offline --frozen-lockfile --store-dir 지정 실행, cmp로 잠금 파일 동일 확인, pnpm -r list --depth -1에서 루트 및 mobile, web, shared 확인.
- TC-M0-03-01 통과. 폴더 검토 및 pnpm lint 경계 검사 통과. tests/boundaries.test.mjs에서 Web → Mobile 상대 경로, 동적 패키지 참조, 재내보내기 거부 확인.
- TC-M0-04-01 차단. 추가 설치 실행 요청 거절 후 pnpm typecheck 실패(tsc: command not found). pnpm lint는 경계 검사만 통과. pnpm test는 Node 2/2, Python SQLite 3.51.0 9/9 통과. Git 저장소가 없어 임시 브랜치 CI 오류 주입 미실행.
- TC-M0-08-01 통과. tests/contracts.test.mjs에서 설정 왕복, 잘못된 UUID, 추가 키, 1500ms, 필드 누락 거부 확인.
- pnpm build:web 시도 시 Command "build:web" not found. M0-06 개발 서버와 번들 검증 미실행. M0-14 접근성 및 양 OS 미실행.

### R-004 · 2026-12-30 · Codex · macOS 26.6.2 · Node 24.11.1 · pnpm 10.34.10

- TC-M0-02-01 재통과. 개발 도구, Web 및 Expo 의존성 추가 후 pnpm install --strict-peer-dependencies 및 pnpm install --frozen-lockfile 통과. 새 복사본에서 --offline --frozen-lockfile로 설치 후 cmp로 잠금 파일 동일 확인. pnpm -r list --depth -1로 세 패키지 확인.
- TC-M0-04-01 부분 실행 후 CI 차단. 원본과 복사본에서 pnpm typecheck, pnpm lint(ESLint 및 계층 검사), pnpm test(Node 2건, SQL 9건) 통과. 복사본에만 잘못된 타입 대입을 추가해 TS2322 실패 확인. Git 저장소가 없어 임시 브랜치 CI 실행 불가.
- Expo 오프라인 검사에서는 최신으로 표시됐으나 온라인 호환성 검사 미실행. pnpm이 esbuild 설치 스크립트를 생략했으며 Vite transformWithEsbuild로 TS 변환은 성공했다. 웹 빌드와 양 OS 설치 검증은 별도다.

### R-005 · 2026-12-30 · Codex · M0-04 · TC-M0-04-01

macOS 26.6.2, Git 2.52.0, Node 24.11.1, pnpm 10.34.10, SQLite 3.51.0. [재현 절차](AGENTS.md#기존-데이터-보존-및-m0-검증). pnpm run check:ci로 타입 검사, 린트, Node 2건 및 SQL 9건 통과. pnpm test:ci는 로컬 캐시로 오프라인 실행했다. 각 푸시마다 별도 디렉터리에서 pnpm install --frozen-lockfile 후 동일한 check:ci 실행.

| 임시 브랜치 | 커밋 | 실제 결과 |
| --- | --- | --- |
| main | a1c11c4 | 정상 코드 종료 0 |
| test/m0-04 | 5ca42b2 | packages/shared/src/ci-invalid.ts(1,7) TS2322, 예상대로 종료 2 |
| test/m0-04 | ea47530 | git revert 후 기준 트리와 차이 없음, 종료 0 |

로컬 Git 수신 훅 기반 CI 통과. 검증 스크립트 종료 0. 임시 저장소는 정리했다. 원본 폴더에 Git 원격 연결이 없어 GitHub Actions 호스팅 실행은 미실행이다. M0-15 웹 빌드 및 양 OS 검증은 포함하지 않는다.

### R-006 · 2026-12-30 · Codex · M0-05 · TC-M0-05-01

macOS 26.6.2, Expo 56.0.24, React Native 0.85.3, 로컬 작업본. [실행 절차](README.md#모바일-실행).

- pnpm run check:ci 통과. TypeScript, ESLint 및 계층 검사, Node 2/2, SQLite 9/9 통과.
- apps/mobile에서 pnpm exec expo config --type public 및 pnpm exec expo export --platform all --output-dir ../../.tools/m0-05-export --max-workers 2 성공. iOS 1177개, Android 1307개 모듈을 묶어 Hermes 바이트코드를 생성했다.
- pnpm --filter @fitness/mobile run test:bundle 성공. 두 개발 JS에서 app/_layout.tsx, app/index.tsx와 Fitness Helper 문구 확인.
- iOS 차단. DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer xcrun simctl list devices available 실행 시 Xcode 라이선스 미동의로 중단. pod도 PATH에 없다.
- Android 차단. adb와 기본 SDK 경로가 없고 java -version에서 런타임을 찾지 못했다.
- 양쪽 모두 개발 빌드 신규 설치, 네트워크 연결 상태의 콜드 스타트 및 화면 확인은 미실행이다. 개발 환경 준비 후 두 OS에서 재검증한다.

### R-007 · 2026-12-30 · Codex · M0-01 및 M0-05 · Expo SDK 58

- 사용자 요청으로 모바일 expo 범위를 ^58.0.0으로 변경했다. 잠금 버전 58.1.5, React Native 0.88.2, React 19.3.0. 최초 strict 설치 시 SDK 56의 @expo/dom-webview와 @expo/metro-runtime 충돌, 이후 expo install --check에서 React 타입 불일치 확인. 세 패키지를 SDK 58 권장 범위로 갱신했다.
- pnpm install --strict-peer-dependencies --frozen-lockfile 및 모바일 pnpm exec expo install --check 통과. pnpm run check:ci 통과(타입·린트·Node 2건·SQL 9건).
- 모바일 pnpm run test:bundle 및 pnpm exec expo export --platform all --output-dir ../../.tools/sdk58/export --max-workers 2 성공. iOS와 Android 개발 JS 및 Hermes 번들 생성 확인. 재시작한 Metro의 양 플랫폼 매니페스트 sdkVersion은 58.0.0이다.
- TC-M0-05-01은 R-006 환경 차단 유지. 이번 검증은 실제 기기 설치 및 콜드 스타트를 포함하지 않는다.

### R-008 · 2026-12-30 · M0-05 · TC-M0-05-01 재확인

- SDK 58에서 pnpm run check:ci 통과(타입, 린트, Node 2건, SQL 9건). pnpm --filter @fitness/mobile run test:bundle로 Android와 iOS 개발 JS를 재생성했다.
- Android 17(API 37) 삼성 SM-S942N에서 Expo Go 연결을 Metro /json/list로 확인했다. Metro 상태 running, Android 번들 요청 2회 성공, 기록된 ERROR 0건. Expo Linking의 scheme 누락 경고가 있다. 화면 표시를 직접 확인하지 못했고 개발 빌드 신규 설치 및 콜드 스타트는 미실행이다. adb, 기본 SDK 경로와 Java 런타임을 찾지 못했다.
- iOS는 xcodebuild -license check 종료 0. xcrun simctl list runtimes 및 list devices available 결과가 모두 비어 있고 pod도 PATH에 없다. 실기기 조회 권한 요청이 거절돼 연결 여부는 미확인이다.
- 양 OS에서 개발 빌드를 신규 설치하고 네트워크 연결 상태로 완전히 종료한 앱을 열어 초기 화면과 모듈 오류 유무를 확인할 때까지 차단 유지.

### R-009 · 2026-12-30 · M0-05 · TC-M0-05-01 iOS 통과

- iPhone 18 Pro 시뮬레이터, iOS 27.3, Debug 1.0.0 (1), local.fitnesshelper.mobile. 기존 Metro 8081 연결 상태.
- apps/mobile에서 pnpm exec expo prebuild --platform ios 성공. CocoaPods 1.17.0으로 110개 설치. FitnessHelper.xcworkspace를 열고 xcodebuild로 FitnessHelper 스킴 Debug 빌드 성공. pnpm run check:ci도 통과(타입·린트·Node 2건·SQL 9건).
- xcrun simctl install 및 launch로 신규 설치와 초기 화면 확인. terminate 후 launch로 프로세스 교체(81331 → 82153) 및 Fitness Helper 화면 재확인. 모듈 로딩 오류 없음. Expo Linking의 scheme 미지정 경고는 남아 있다. 로컬 증빙은 .tools/ios-build.log, .tools/ios-start.png, .tools/ios-cold.png다.
- Android는 R-008의 개발 빌드 설치 차단 유지. 양 OS 종합 판정은 차단이다. 오프라인 및 실기기 검증은 포함하지 않는다.

### R-010 · 2026-12-30 · M0-05 · TC-M0-05-01 부분 검증

- apps/mobile/app.json에 기존 iOS URL 스킴 local.fitnesshelper.mobile을 명시했다. 기존 앱 재실행만으로는 경고가 남았다. Xcode Debug 재빌드와 iPhone 18 Pro 시뮬레이터 재설치 후 simctl launch --terminate-running-process로 Fitness Helper 화면을 확인했다. 재빌드 후 Metro에 scheme 경고가 재발하지 않았다. 로컬 증빙 .tools/m005new.png.
- pnpm exec expo prebuild --platform android --no-install 성공. WebStorm 내장 JBR 25.0.3과 Gradle 9.4.1로 apps/mobile/android에서 ./gradlew :app:assembleDebug -PreactNativeArchitectures=arm64-v8a --max-workers=4 --console=plain 실행. 28개 작업 후 SDK location not found로 빌드 실패(.tools/android-build.log). SDK와 adb가 없어 신규 설치 및 콜드 스타트는 차단됐다. SDK 설치 후 ANDROID_HOME 또는 local.properties의 sdk.dir 확인 및 재시도 필요.
- pnpm run check:ci 통과(타입·린트·Node 2건·SQL 9건). pnpm --filter @fitness/mobile run test:bundle 양 OS 개발 JS 생성 성공. 전체 판정은 차단 유지.

### R-011 · 2026-12-30 · M0-05 · Android 신규 설치 및 권한 거부 시 실패

- Medium_Phone_API_37.0 에뮬레이터, ARM64, Android 17, Debug 1.0.0 (1). WebStorm JBR 25.0.3, Gradle 9.4.1, SDK 37, Build Tools 37.0.0, NDK 27.1.12297006, CMake 3.22.1 사용.
- apps/mobile/android에서 ./gradlew :app:assembleDebug -PreactNativeArchitectures=arm64-v8a --max-workers=4 --console=plain 성공(6분 10초). Gradle 10 호환성 경고가 남았다. pnpm run check:ci 통과(타입·린트·Node 2건·SQL 9건).
- 앱 미설치와 활성 네트워크 확인 후 adb reverse tcp:8081 tcp:8081 및 adb install로 app-debug.apk 신규 설치 성공. 주변 기기 권한 요청을 거부하자 Unable to load script 오류로 초기 화면 확인 실패. .tools/m005-deny2.png 및 .tools/m005-android.log 참조. R-012에서 재검증했다.

### R-012 · 2026-12-30 · TC-M0-05-01 양 OS 통과

- R-011의 동일 에뮬레이터에서 adb shell pm grant local.fitnesshelper.mobile android.permission.ACCESS_LOCAL_NETWORK 실행. 앱별 Android 시험 권한만 설정했다. Metro 8081 응답 확인.
- adb shell am force-stop local.fitnesshelper.mobile 후 프로세스 종료 확인, adb shell am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n local.fitnesshelper.mobile/.MainActivity 실행. 두 차례 모두 Status ok, LaunchState COLD, PID 6596 → 6746. 두 화면에 Fitness Helper 표시, Metro Android 번들 응답 성공, 모듈 오류 없음. 로컬 증빙 .tools/m005-online.png 및 .tools/m005-verified.png.
- R-009·R-010의 iOS 시뮬레이터 결과와 합산해 1건 통과. 네트워크 연결 상태의 개발 빌드 검증이며 오프라인, 실기기 및 배포 빌드는 범위 밖이다.

### R-013 · 2026-12-30 · M0-06 초기 실행

샌드박스에서 pnpm dev:web 실행 시 127.0.0.1:5173 바인딩 EPERM. 최초 pnpm build:web에서 일반 스크립트 번들에 CSS 링크가 없어 자산 검사 실패. Vite cssCodeSplit을 false로 설정하고 로컬 서버 실행 권한을 받아 재검증했다.

### R-014 · 2026-12-30 · TC-M0-06-01 통과

- macOS, Node 24.11.1, pnpm 10.34.10, Vite 7.3.8. pnpm dev:web 실행 후 Chrome 임시 프로필에서 127.0.0.1:5173/#/ 화면 확인. pnpm build:web 성공. dist/index.html의 ./assets/ 아래 일반 JS 한 개와 CSS 한 개를 확인했다.
- 개발 서버를 종료하고 포트 연결 실패 확인 후 별도 Chrome 프로필에서 file:// 경로로 dist/index.html#/을 열었다. 두 DOM 모두 Fitness Helper 제목이 렌더링됐다. 390×844 캡처 두 파일 cmp 결과 동일. 로컬 증빙 .tools/web-dev.png, .tools/web-local.png, .tools/web-build.log.
- pnpm run check:ci 통과. 타입·린트, Node 2건, SQL 9건, 빌드 자산 검사 1건 성공. Vite에서 React Router 지시문과 Zod 주석 관련 경고가 발생했다. pnpm test:ci도 정상 0 → TS2322 오류 2 → 복구 0으로 통과.
- Docker 데몬 시작 후 docker compose config --quiet 및 docker compose build web 성공. Docker 개발 서버와 HMR, 원격 GitHub Actions는 미실행이다. Native 자산 로딩 및 비행기 모드 확인은 M0-09에서 수행한다.

### R-015 · 2026-12-31 · TC-M0-07-01 양 OS 통과

Fitness Helper Debug(local.fitnesshelper.mobile), Expo SDK 58. [실행 절차](#m0-07). 기존 Metro가 과거 앱을 제공해 캐시를 초기화했다. 첫 Android 시도에서 initialRouteName 지원 중단 경고가 버튼을 가려 입력이 개발 도구로 전달됐다. anchor로 변경 후 재실행했다.

- Android 17 API 37 에뮬레이터. Gradle assembleDebug 성공. adb reverse로 웹 서버 연결 후 홈의 타이머 열기를 연속 두 번 누르고 시스템 뒤로가기 한 번으로 웹 홈에 복귀했다. 두 차례 모두 동일했다. 로컬 증빙 .tools/m7a1open-s.png, m7a1back-s.png, m7a2open-s.png, m7a2back-s.png.
- iPhone 18 Pro 시뮬레이터 iOS 27.3. xcodebuild FitnessHelper Debug 성공. UI 직접 조작 권한이 없어 임시 검증 코드로 실제 router.navigate('/timer')를 연속 3회 호출한 뒤 router.back() 한 번으로 홈에 복귀했다. 두 차례 반복 시 canGoBack()이 false → true → false → true → false로 전환됐다. 네이티브 헤더 및 웹 홈을 각 차례 캡처했다(.tools/m7i4-s.png, m7i5-s.png, m7i6-s.png, m7i8-s.png). 임시 코드는 제거했다. iOS 제스처는 미검증이다.
- pnpm run check:ci 통과. 타입 검사, 린트, Node 4건, SQL 9건, 웹 빌드 및 자산 검사 1건 성공. 변경된 앱 파일과 테스트의 Prettier 검사 통과. Expo export --platform all로 생성한 두 Hermes 파일에서 127.0.0.1:5173과 임시 검증 코드 식별자가 검출되지 않았다. 오프라인 WebView 로딩은 M0-09에서 검증한다.

### 다음 실행 기록 양식

아래 항목을 실행별로 복사한다. 양 OS 결과는 플랫폼별로 나누며 실패 시 재현 절차와 수정 후 재검증 ID를 함께 기록한다.

- 실행 ID / 날짜 / 수행자 / 작업 ID / 케이스 ID
- 커밋 또는 빌드 / 기기·OS / 사전 데이터 / 권한·네트워크
- 실행한 명령 또는 화면 조작 / 기대값과 실제값 / 판정
- 로그·스크린샷·이슈 경로 / 미해결 사유 / 재검증 ID

앱 저장소에서는 루트 스크립트를 구성한 후 `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build:web`을 실행한다. 부분 실행 결과는 R-003에 기록했다.

<a id="r-016"></a>

### R-016 · 2026-12-31 · TC-M0-09-01 부분 실행 · 차단

- iPhone 18 Pro 시뮬레이터 iOS 27.3 Debug에서 임시 진단 스크립트를 포함한 내장 문서를 열었다. 외부 스크립트·iframe·fetch는 CSP 위반으로 차단됐다. 팝업, 외부 URL, 개발 서버 이동 시도 후에도 내장 홈이 유지됐고 ReactNativeWebView는 undefined였다.
- 최초 location.reload()에서 WKWebView가 기준 주소로 접속해 호스트 조회 오류가 발생했다. reload 요청을 취소하고 내장 HTML로 WebView를 다시 생성하도록 수정했다. 동일한 진단을 반복해 문서 생성 시각이 바뀌고 홈이 다시 표시되는 것을 확인했다.
- Android 17 API 37 에뮬레이터의 Debug 앱은 Metro 다운로드 지연과 비행기 모드에서 JS 로드 오류가 있었다. 첫 Release 실행은 흰 화면, 재실행은 오류 대체 화면이었다. 진단 중 Chromium의 초기 빈 문서 이력과 외부 링크의 호스트 조회 오류를 확인했다. 내장 문서에서 해당 빈 이력을 제외하고 네트워크 로드·탐색을 Android 네이티브에서 차단하는 패치를 적용했다. Gradle의 이전 경로 캐시를 방지하기 위해 pnpm 잠금 파일도 자동 연결의 입력으로 지정했다.
- Xcode Release 시뮬레이터 빌드 성공. simctl install 후 launch --terminate-running-process 두 번 모두 스톱워치 아이콘과 Fitness Helper 제목이 표시됐다. 진단 코드와 개발 서버 주소가 main.jsbundle에 없음을 확인했다. 시뮬레이터에 비행기 모드가 없어 실제 iOS 네트워크 차단 조건은 미검증이다.
- pnpm build:web, pnpm run check:ci(타입, 린트, Node 7건, SQL 9건, 내장 문서 생성과 웹 자산 1건), pnpm format:check 통과. pnpm test:ci의 임시 브랜치에서 정상·타입 오류 주입·복구 순으로 종료 코드 0·2·0을 확인했다. 최종 패치 적용 후에도 동일했으며 docker compose build web 및 git diff --check가 통과했다.

- Android 1차 보완 후 비행기 모드와 Wi-Fi 끄기를 적용하고 adb shell dumpsys connectivity에서 Active default network가 none임을 확인했다. 진단 APK에서 팝업, 외부 주소, 개발 서버로 이동하지 않았고 CSP로 iframe·외부 스크립트·fetch가 차단됐다. 다만 location.reload() 후 문서 생성 시각이 그대로여서 재생성은 실패했다. 일반 Release APK에서는 홈 표시와 재실행을 확인했다. 이후 내장 홈 요청만 네이티브에서 reload 이벤트로 전달하도록 수정했다.
- Android 최종 재검증. Gradle :app:assembleRelease -PreactNativeArchitectures=arm64-v8a 성공. 테스트용 디버그 키로 서명했다. 비행기 모드 활성화 및 Wi-Fi 비활성화 후 기본 네트워크 없음 확인. 진단용 APK에서 새로고침 전후 문서 생성 시각이 약 20초 차이로 바뀌었다. 두 화면 모두 내장 주소와 홈을 유지했고 외부 페이지·팝업·개발 서버 이동 및 iframe·스크립트·fetch가 차단됐다. Bridge 객체는 없었다.
- 진단용 APK를 일반 Release APK로 덮어 설치했다. 같은 비행기 모드에서 앱을 강제 종료하고 실행하는 과정을 두 번 반복해 홈 표시를 확인했다. 종료 후 에뮬레이터의 비행기 모드를 해제하고 Wi-Fi를 원래 설정으로 복원했다. Android와 iOS의 일반 Release Hermes 번들 모두 내장 주소와 CSP를 포함했고 개발 서버 주소 및 진단 표식은 없었다.
- 남은 조건은 iOS 실기기에서 비행기 모드와 Wi-Fi 끄기를 적용하고 최초 실행·새로고침·외부 페이지와 iframe·개발 서버 이동 차단을 확인하는 것이다. 양 OS가 필요한 한 건이므로 통과로 집계하지 않았다. M0-09에서는 명령 수신기를 등록하지 않는다. 실제 Bridge 명령의 검증은 M0-10에서 진행한다.

<a id="r-017"></a>

### R-017 · 2026-12-31 · TC-M0-09-01 양 OS 통과

- [사용자 승인 ADR](docs/ADR-m0-09-ios-offline.md)에 따라 iOS만 대체 검증했다. Android 17의 비행기 모드 결과는 [R-016](#r-016)을 사용했다.
- iPhone 18 Pro 시뮬레이터 iOS 27.3, Release 1.0.0 (1). 별도 시뮬레이터 실행 파일로 NWPathMonitor와 캐시를 무시하는 URLSession HTTPS 요청을 실행했다. 차단 전 www.apple.com 응답은 HTTP 200이었다. Metro와 Vite를 중지하고 8081·5173 수신 종료를 확인했다.
- Mac의 유일한 활성 인터페이스 en0을 networksetup으로 끈 뒤 시뮬레이터에서 검사 시작과 종료 시 모두 경로 unsatisfied, HTTP 응답 없음, 오류 -1009를 확인했다.
- 차단 중 simctl install 및 launch로 진단용 Release 복사본을 실행했다. location.reload() 전후 문서 생성 시각이 약 21초 차이로 바뀌었고 두 번 모두 홈이 표시됐다. 외부 페이지·팝업·개발 서버 이동 후에도 내장 주소가 유지됐다. CSP가 iframe, 외부 스크립트와 fetch를 차단했으며 Bridge 수신 객체는 없었다. 실제 Bridge 계약 검증은 M0-10 범위다.
- 같은 차단 상태에서 진단 코드 없는 일반 Release 앱을 다시 설치하고 launch --terminate-running-process를 두 번 실행했다. 두 번 모두 스톱워치 아이콘과 Fitness Helper 제목을 확인했다. Wi-Fi 복원 9초 뒤에는 -1009였으나 재검사에서 경로 satisfied 및 HTTP 200으로 회복됐다. Metro와 Vite도 다시 시작했다.
- iPhone 실기기 비행기 모드는 미실행이다. TC-M1-25-02의 필수 조건으로 이관했으며 해당 테스트는 미실행으로 유지한다.

<a id="r-018"></a>

### R-018 · 2026-12-31 · TC-M0-12-01 및 TC-M0-12-02 통과

[시험 실행 방법](#m0-12-run) · Expo SQLite 58.0.20 · Release 1.0.0 (1). 앱의 실제 이행 실행기와 기존 001을 사용하고 시험 파일은 일반 DB와 분리했다.

| 환경 | 최초 실행 | 프로세스 재시작 | 두 실행의 확인값 |
| --- | --- | --- | --- |
| iPhone 18 Pro 시뮬레이터 iOS 27.3 | 버전 0 → 1, 설정 생성 1회 | 버전 1 유지, 생성 0회 | 설정 1행, 생성 시각 06:09:20.541 UTC 유지, FK 1, WAL |
| Medium Phone 에뮬레이터 Android 17 API 37 | 버전 0 → 1, 설정 생성 1회 | 버전 1 유지, 생성 0회 | 설정 1행, 생성 시각 06:11:57.038 UTC 유지, FK 1, WAL |

- 양 OS에서 SYSTEM, 운동 OFF, 휴식 90초, revision 0을 확인했다. JSON 함수, 부분·표현식 인덱스를 포함한 DDL, busy_timeout 3000, 무결성 및 외래 키 검사를 통과했다. Android 최초 캡처는 알림 패널에 가렸고 이후 첫 캡처도 이미 버전 1이라 판정에서 제외했다. 독립 시험 진입점과 새 파일로 다시 실행해 위 결과를 얻었다.
- 두 환경에서 001 실행 후 UUID 생성 시점에 예외를 주입했다. 롤백 후 버전 0과 객체 0개를 확인했다. 이어 시험용 구버전 구조에서 DB_MIGRATION_REQUIRED와 기존 행 보존을 확인했다.
- node --test tests/migration.test.mjs 4건 통과. 최초 설정 전체 필드와 프리셋 0건, 사용자 변경값 보존, DDL·설정·버전 단계별 실패 후 재시도, 미확인 버전 0·1과 상위 버전 2 사본의 바이트 일치, 설정 누락 시 재생성 차단을 확인했다.
- pnpm run check:ci 통과. 타입 검사, 린트, Node 11건, Python SQL 9건, 웹 자산 1건 성공. pnpm build:web, pnpm format:check, git diff --check 통과. pnpm test:ci의 임시 저장소에서 정상·의도적 TS2322 오류·복구 결과는 각각 종료 코드 0·2·0이었다. Node 내장 SQLite 실험 기능 경고가 있었다.
- xcodebuild Release와 Gradle :app:assembleRelease 성공. 일반 앱으로 복원해 각각 두 번 실행했고 초기화 후 내장 홈이 표시됐다. 실제 사용자 DB 변환, 실기기, Bridge 최초 조회는 이번 검증 범위에 포함하지 않았다.

<a id="r-019"></a>

### R-019 · 2027-01-01 · TC-M0-10-02·03 통합 검증

- `node --test tests/bridge.test.mjs` 8건 통과. 실제 Web 요청 클라이언트, Native 분기 처리기와 001 스키마를 적용한 메모리 SQLite를 연결했다. 시험용 설정 저장 처리기는 일반 내장 홈에 등록하지 않았다.
- 잘못된 JSON, UUID 누락, 비신뢰 주소와 하위 프레임은 무응답이었다. 미지원 버전, 잘못된 필드, START_SET 및 미등록 명령은 거부됐다. UTF-8 65,536바이트 경계는 허용하고 초과 요청은 거절했다. 잘못된 응답, 과대 응답, 중복·지연 응답, 리스너 해제와 오류 원문 미노출을 확인했다. 거부 시험의 SQLite total_changes는 변하지 않았다.
- 응답 유실 시험은 시간 제한을 30ms로 단축했다. 동일 commandId와 새 requestId로 재시도한 뒤 revision과 영수증은 각각 1이었다. 내용 변경과 오래된 expectedVersion은 CONFLICT였다. 동시 요청, 롤백 후 재시도, JSON 필드 순서가 달라진 요청, 후속 저장 후 최초 결과 재생도 확인했다. 실제 앱의 일반 요청 제한은 5초다.

<a id="r-020"></a>

### R-020 · 2027-01-01 · TC-M0-10-01 양 OS 통과

[Bridge 시험 절차](#m0-10)에 따라 실제 내장 WebView와 별도 Expo SQLite 파일을 연결했다. Release 1.0.0 (1)에서 DB 준비 지연과 리스너 등록 지연을 따로 관찰했다.

| 환경 | 리스너 등록 후 DB 준비 | APP_READY 이후 리스너 등록 |
| --- | --- | --- |
| iPhone 18 Pro 시뮬레이터 iOS 27.3 | BUSY 3회 → APP_READY → GET OK, 적용 1회 | GET OK 1회, 적용 1회 |
| Medium Phone 에뮬레이터 Android 17 | BUSY 3회 → APP_READY → GET OK, 적용 1회 | GET OK 2회 관찰, 적용 1회 |

- 모든 경우 설정 revision 0과 prepMode OFF를 확인했다. 일반 앱에 시험 저장 처리기를 열지 않았으며 권한 조회는 UNKNOWN으로 두었다.
- 일반 Release 앱을 복원했을 때 두 가상 기기의 기존 설치에서 DB 보존 이행 안내가 표시됐다. 이 상태에서는 홈과 Bridge에 진입할 수 없다. 기존 DB를 초기화하거나 변환하지 않았다. 별도 식별자 m10check를 사용한 새 설치에서는 두 OS 모두 일반 홈이 표시됐다. 확인 후 별도 시험 앱만 제거했다.
- pnpm run check:ci 성공. 타입·린트, Node 23건, Python SQLite 15건, 웹 자산 1건 통과. pnpm build:web, pnpm format:check, git diff --check, Docker Compose 웹 빌드 성공. pnpm test:ci 임시 저장소에서 정상·오류 주입·복구 종료 코드 0·2·0을 확인했다. xcodebuild Release 및 Gradle :app:assembleRelease 성공. 원격 CI와 실기기 통신은 미실행이다.

<a id="r-021"></a>

### R-021 · 2027-01-01 · TC-M0-13-01 통과

- `node --test --test-name-pattern=M0-13 tests/bridge.test.mjs` 2건 통과. 최초 실행에서 비동기 대기 조건이 즉시 종료돼 실패했다. 조건을 단언하도록 고친 뒤 격리 SQLite의 커밋, Zustand 반영, 중복·유실, 오프라인 포커스 복귀, 재연결, 캐시 초기화 및 조회 도중 변경을 확인했다.
- `pnpm bundle:web` 후 [시험 진입점](apps/mobile/tests/cache-entry.tsx)을 iOS Release 시뮬레이터의 Hermes 번들과 Android Release의 ENTRY_FILE로 사용했다. 실행마다 별도 시험 DB에서 DARK 저장 후 변경 힌트를 두 번 전달했다. 연결을 끊고 LIGHT를 저장한 뒤 WebView를 다시 생성했다. 실제 내장 홈의 CSS surface, localStorage·sessionStorage 항목 수와 IndexedDB DB 수, 유휴 4.2초 동안 Web에서 보낸 추가 요청 수를 확인했다.

| 환경 | 중복 후 → 유실 후 재열기 | 저장소 두 차례 | 유휴 요청 | 전체 요청 시도 |
| --- | --- | --- | --- | --- |
| iPhone 18 Pro 시뮬레이터 iOS 27.3 | #14201c → #ffffff | 0/0/0 | 0 | 4 |
| Medium Phone 에뮬레이터 Android 17 | #14201c → #ffffff | 비활성/0/0 | 0 | 6 |

- iOS는 고정 대기로 두 결과를 확인했다. Android 첫 실행은 첫 측정에서 흰색이 표시됐고 재열기 측정 전에 캡처됐다. 최초 조회 성공과 실제 테마 반영을 기다리도록 시험 코드를 수정한 뒤 Android에서 재통과했다. 수정한 시험 진입점은 iOS에서 재실행하지 않았다.
- `pnpm run check:ci` 타입·린트, Node 25건, Python SQLite 15건, 웹 자산 1건 통과. `pnpm build:web`, `pnpm format:check`, `git diff --check`, xcodebuild Release, Gradle :app:assembleRelease 성공. 두 플랫폼 모두 일반 Release 1.0.0 (1) 홈으로 복원 확인. 실기기와 원격 CI는 미실행이다.

<a id="r-022"></a>

### R-022 · 2027-01-02 · TC-M0-14-01 부분 실행·차단

이관 전 시험 앱 `local.fitnesshelper.mobile.m14check`에서 Native와 WebView를 함께 확인했다. 당시 `--controls` 옵션과 `controls-entry.tsx`로 iOS Release 시뮬레이터용 Hermes 번들과 Android Release APK를 생성했다.

| 환경 | 확인한 결과 | 남은 검증 |
| --- | --- | --- |
| iPhone 18 Pro 시뮬레이터 · iOS 27.3 | accessibility-medium에서 최초 다크 전환 실패. iOS Light 고정을 Automatic으로 변경하고 두 테마에서 Native와 WebView의 입력·오류·ON/OFF·사용 불가 문구가 잘리지 않음을 확인 | 유효한 코드 서명 인증서 0개로 실기기 VoiceOver 미실행 |
| Medium Phone 에뮬레이터 · Android 17 | 글자 배율 1.5, 양 테마에서 동일 문구 표시. 접근성 트리에서 스위치와 비활성 버튼 상태 확인. TalkBack으로 Native 입력·오류·스위치·비활성 버튼의 개별 초점 확인 | WebView 터치 탐색에서 Native 버튼에 초점이 남았다. 추가 키보드 탐색은 실행 승인 거절로 미실행. 실제 낭독 미확인 |

- 양쪽의 입력 후 오류 해제, 직접 토글 조작과 비활성 버튼 실행 차단은 수동 검증하지 않았다. 두 시험 앱을 제거하고 테마·글자 크기 및 Android TalkBack 설정을 복원했다.
- `node --test tests/controls.test.mjs` 2건 통과. 공통 최소 터치 크기 48, 양 테마의 표면 대비 4.5 이상, 웹 렌더링 결과의 오류 연결·토글·비활성 속성을 검사했다. 최초 실행에서 Vite WebSocket 열기 권한 오류가 발생해 테스트 서버의 WebSocket을 끄고 재실행했다.
- `pnpm run check:ci` 타입·린트, Node 27건, Python SQLite 15건, 웹 자산 1건 통과. `pnpm build:web`, `pnpm format:check`, `git diff --check` 성공. iOS 일반 Release 시뮬레이터 빌드 성공 및 빌드 결과의 Automatic 확인. 원격 CI 미실행.
- Android 일반 Release도 `./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a` 성공. 출력 applicationId가 `local.fitnesshelper.mobile`임을 확인했다. 일반 앱은 양 OS 모두 재설치하지 않았다.

<a id="r-023"></a>

### R-023 · 2027-01-02 · TC-M0-14-01 기본 접근성 통과

당시 기준으로 `node --test tests/controls.test.mjs` 2건을 재실행해 통과했다. 양 OS 화면은 [R-022](#r-022)의 결과를 사용했다. 기기 시험은 재실행하지 않았고 실기기 낭독과 조작은 미확인으로 남겼다.

<a id="r-024"></a>

### R-024 · 2027-01-02 · TC-M0-14-01 공통 UI 및 디자인 토큰 통과

- pnpm run check:ci에서 타입·린트, Node 27건(공통 토큰과 웹 컨트롤 표시 2건 포함), Python SQLite 15건, 웹 자산 1건 통과. pnpm build:web과 pnpm format:check 통과.
- 이번 변경 후 양 OS 앱 빌드와 기기 시험은 재실행하지 않았다. TC-M1-04-02, TC-M1-15-02, TC-M1-25-04는 미실행이다.

<a id="r-025"></a>

### R-025 · 2027-01-02 · TC-M0-15-01 통과

- fc74379를 `git clone --no-local`로 새로 체크아웃했다. Node 24.11.1, pnpm 10.34.10. 첫 오프라인 설치는 격리 캐시에 @types/node가 없어 실패했다. 두 번째 새 체크아웃에서 사용자 pnpm 캐시를 지정하고 `pnpm install --frozen-lockfile`을 오프라인으로 완료했다.
- `pnpm typecheck`, `pnpm lint`, `pnpm test`(Node 27건, Python SQLite 15건), `pnpm build:web`(웹 자산 1건), `python3 tests/verify_p0_sql.py`(15건) 모두 통과했다.
- `pnpm run check:ci`, `pnpm format:check`, `docker compose build web` 성공. `pnpm test:ci`의 임시 저장소에서 정상 0, 의도한 TS2322 오류 2, 복구 0을 확인했다. GitHub Actions 호스팅 실행은 확인하지 않았다.
- 로컬 로그는 원본 작업 폴더의 `.tools/m15/clean.log`(첫 설치), `clean2.log`(재시도와 검사), `docker.log`에 보관했다.

<a id="r-026"></a>

### R-026 · 2027-01-02 · TC-M0-15-02 양 OS 통과

fc74379의 일반 Release 코드를 기존 DB와 분리된 식별자 `local.fitnesshelper.mobile.m15check`로 설치했다. Metro·Vite 포트 8081·5173에서 수신 중인 서버가 없음을 확인했다. 각 가상 기기에서 네트워크 차단 중 첫 실행과 프로세스 종료 후 재실행을 확인했다.

| 환경 | 빌드 | 오프라인 결과 |
| --- | --- | --- |
| iPhone 18 Pro 시뮬레이터 · iOS 27.3 | xcodebuild Release 1.0.0 (1), 앱 복사본의 식별자 변경 후 임시 서명 | 첫 실행과 재실행 모두 내장 홈 표시. 매 종료 후 읽기 전용 검사에서 user_version 1, 활성 설정 1행, revision 0, 무결성 ok, 외래 키 위반 0건 |
| Medium Phone 에뮬레이터 · Android 17 API 37 | Gradle :app:assembleRelease arm64-v8a 1.0.0 (1), 시험 식별자 접미사 및 디버그 서명 | 비행기 모드, Wi-Fi 꺼짐, 기본 네트워크 없음. 두 번 모두 COLD, 내장 홈 표시. SQLite는 설정 조회 경로로 확인했으며 DB 파일 직접 검사는 하지 않았다. |

- 설정 조회는 화면에 노출되지 않아 별도 진단 사본으로 확인했다. 임시 체크아웃의 Web AppShell에 실제 설정 응답의 revision 표시만 추가하고 각 시험 앱을 데이터 유지 상태로 업데이트했다. 세 번째 오프라인 실행에서 양쪽 모두 `SETTINGS_GET OK rev=0`과 내장 홈을 확인했다. 진단용 Hermes 컴파일러 경로가 두 버전으로 확장돼 처음에는 실패했고 설치된 React Native가 지정한 버전으로 재시도했다.
- iOS는 [네트워크 차단 방식](docs/ADR-m0-09-ios-offline.md)을 사용했다. 차단 전 별도 시뮬레이터 HTTPS 요청은 200, 차단 시작·종료 시 NWPathMonitor는 unsatisfied, HTTP 응답 없음 및 -1009였다. Wi-Fi 복원 직후에는 -1009가 지속됐고 재확인 시 satisfied·200이었다. Android도 비행기 모드 해제 후 Wi-Fi와 기본 네트워크 복귀를 확인했다. 양쪽 시험 앱만 제거했다.
- 로컬 증빙은 `.tools/m15/`의 `xcode.log`, `gradle.log`, `i1.png`~`i3.png`, `a1.png`~`a3.png`에 보관했다. 일반 설치 앱과 실기기는 변경하지 않았다. 실기기 출시 검증은 M1-25에서 진행한다.
- 시험 종료 후 일반 Android Release APK를 다시 빌드하고 applicationId가 `local.fitnesshelper.mobile`임을 확인했다. 빌드 로그는 `.tools/m15/normal.log`에 남겼다.

<a id="r-027"></a>
### R-027 · 2027-01-02 · TC-M1-04-01 운동 시간 초안 및 검증

- [계약 시험](tests/contracts.test.mjs)에서 휴식 90초를 유지하며 운동 45초를 45000ms로 변환했다. 기존 세트 수·마지막 휴식·운동 전 대기는 시간만 편집할 때 보존하고 OFF에서는 각각 null·false·OFF/null로 초기화했다. 휴식 OFF에서 운동까지 끈 초안은 적용을 거부했다.
- 1초와 86400초는 허용하고 빈 값·소수·범위 초과·지수 표기와 모순된 DTO는 거부했다. [Bridge 시험](tests/bridge.test.mjs)에서 운동 OFF에 시간이 남은 요청은 쓰기 전에 거부했다.
- TIMER-02의 적용은 화면 내 임시 설정에 한정한다. TIMER-06의 운동 입력 폼은 시험 진입점에서 확인하며 프리셋 저장과 편집 화면 연결은 M1-03에서 진행한다.

<a id="r-028"></a>
### R-028 · 2027-01-02 · TC-M1-04-02 공통 컨트롤 접근성

- `pnpm check:ci`에서 타입·린트, Node 31건, Python SQLite 15건, 내장 웹 자산 1건 통과. `pnpm build:web`, `pnpm format:check` 통과. [컨트롤 시험](tests/controls.test.mjs)에서 양 테마의 글자 대비 4.5 이상과 최소 크기 토큰 48 이상, 오류 설명 연결·해제, 스위치 상태, 비활성 마크업을 확인했다.
- `node scripts/bundle-bridge-probe.mjs --work`로 [Web 시험 폼](apps/web/tests/work-probe.tsx)을 내장하고 [Native 시험 진입점](apps/mobile/tests/work-entry.tsx)을 별도 식별자 `local.fitnesshelper.mobile.m104`로 실행했다. 두 폼 모두 SQLite에서 읽은 설정을 사용한다. 일반 앱 홈에 시험 화면은 포함하지 않는다.
- iPhone 18 Pro 시뮬레이터 iOS 27.3, Release 앱 복사본에 Expo export:embed와 Hermes로 만든 번들을 적용했다. Dynamic Type XXXL, 라이트·다크에서 XCUITest로 조작하고 각 8장씩 확인했다. 스위치와 적용 버튼 높이는 Native 50pt, WebView 57.1pt였다. 오류와 사용 불가 문구가 줄바꿈되어 보였고 빈 값으로 적용되지 않았다. 입력 초점 표시, 45초 입력 후 오류 해제, 두 폼 모두 45000ms 적용과 OFF 복귀를 확인했다.
- Medium Phone 에뮬레이터 Android 17, arm64-v8a Release, 글자 배율 1.3, 420dpi에서 adb로 라이트·다크 각각 조작했다. Native와 WebView에서 빈 값 오류·비활성 적용 차단, 입력 초점 테두리, 45초 입력 시 오류 해제와 45000ms 적용, OFF 전환과 적용을 확인했다. 두 폼의 버튼 높이는 화면에서 약 142px(54dp)이며 Native 접근성 트리에서도 스위치 선택 상태, 오류 설명과 버튼 비활성 상태를 확인했다.
- 양쪽 시험 후 테마를 복원했다. 화면 및 조작 증빙은 로컬 `.tools/m104/`의 `re-light-images`, `re-dark-images`, `re-yes-*.png`, `re-no-*.png`에 남겼다. VoiceOver·TalkBack 실제 낭독과 화면 전환 시 초점 복귀는 이번 판정에서 제외했다. 각각 M1-25와 M1-15에서 확인한다.

<a id="r-029"></a>
### R-029 · 2027-01-02 · TC-M1-05-01 휴식 시간과 모드 조합 부분 실행

- TIMER-02·06에서 휴식 OFF는 입력을 숨기고 시간은 null, 마지막 세트 휴식은 false로 변환한다. 휴식을 다시 켜면 기본 90초를 표시한다. 기존 설정을 열 때는 저장된 시간을 사용한다. 양쪽 OFF에서는 오류를 표시하고 적용을 막는다.
- [초안과 Native 검증](tests/contracts.test.mjs)에서 1~86400초 경계, 잘못된 입력, 세 가지 유효 조합과 양쪽 OFF 거부를 확인했다. [Web 폼 렌더링](tests/controls.test.mjs)에서 활성 구간의 입력과 초 단위 값만 표시했다.
- [Bridge 시험](tests/bridge.test.mjs)은 설정 변경 처리기를 시험 DB에 연결했다. 세 조합은 저장 후 재조회했고 양쪽 OFF와 휴식 시간 불일치는 VALIDATION_ERROR로 거부했다. 거부 전후 SQLite 변경 건수가 같았다.
- [SQLite 시험](tests/verify_p0_sql.py)에서 설정 갱신, 프리셋 삽입, 활성 세션과 첫 구간 삽입에 네 조합을 각각 적용했다. 양쪽 OFF는 세 경로 모두 CHECK로 거부했고 변경 건수는 늘지 않았다. 유효한 조합은 시간과 첫 구간을 대조했다. 001 SQL은 변경하지 않았다.
- `pnpm check:ci` 타입·린트, Node 34건, Python SQLite 16건, 내장 웹 자산 1건 통과. `pnpm build:web`, `pnpm format:check`, `node scripts/bundle-bridge-probe.mjs --work`, `git diff --check` 통과.
- 제품 서비스에서의 시작(M1-09), 프리셋 저장(M1-03), 설정 저장(M1-17) 연결 후 네 조합을 다시 확인한다. 이번 결과는 직접 SQL과 시험용 저장 처리기를 포함하므로 전체 통과 집계에서 제외했다. 양 OS 화면 시험은 재실행하지 않았다.

<a id="r-030"></a>
### R-030 · 2027-01-02 · TC-M1-06-01 단일 휴식과 세트 명령 제한 통과

- [통합 시험](tests/migration.test.mjs)에서 임시 SQLite 파일에 001을 적용하고 설정 저장소가 읽은 기본 설정을 [Native 서비스](apps/mobile/src/services/timer-session.ts)에 전달했다. 운동 OFF에서 현재·목표 세트와 구간 번호는 null, 마지막 휴식은 false였다.
- 가상 시각 1000ms에 REST 한 구간을 시작했다. 90999ms에는 그대로 유지하고 91000ms에는 구간을 ELAPSED로 닫아 ACTIVE·READY_TO_FINISH로 전환했다. 20초 늦은 호출도 같은 만료 시각을 사용했고 중복 호출은 상태를 바꾸지 않았다.
- 휴식 중과 종료 준비에서 세트 조회·시작·완료·취소는 INVALID_STATE로 거부됐다. 상태와 DB 변경 건수는 그대로였다. 운동 자동 경과·수동 완료 횟수는 0으로 유지하고 요약에는 전체 시간만 포함했다. 운동 ON에서는 대기 설정에 따라 1세트 PREP 또는 WORK로 진입했다.
- [Web 렌더링 시험](tests/controls.test.mjs)에서 운동 ON에만 목표 세트를 표시했다. `pnpm check:ci` 타입·린트, Node 35건, Python SQLite 16건, 내장 웹 자산 1건 통과. `pnpm build:web`, `pnpm format:check`, `node scripts/bundle-bridge-probe.mjs --work`, `git diff --check` 통과.
- 검증 범위는 설정 조회부터 Native 상태 전이와 요약 데이터까지다. 실행 화면·세션 영속화 및 스케줄러 연결은 M1-09, 종료 화면은 M1-22에서 확인한다. 양 OS 화면과 실기기 시험은 이번에 실행하지 않았다.

<a id="r-031"></a>
### R-031 · 2027-01-02 · TC-M1-07-01 목표 세트 수와 실행 설정 고정 통과

- TIMER-02·06에서 운동 ON 시 목표 세트 수를 입력한다. 처음 켜거나 OFF 후 다시 켜면 기본 4세트이며 기존 운동 설정을 열면 저장된 목표를 표시한다. OFF에서는 입력을 숨기고 적용 값은 null이다.
- [단위 시험](tests/contracts.test.mjs)에서 기본값 4와 1·4·100의 편집 및 시작을 확인했다. 빈 값, 0, 101, 음수, 소수, 지수 표기, null과 누락을 거부하고 Native 시작 시 잘못된 DTO도 거부했다. [Web 렌더링 시험](tests/controls.test.mjs)에서 운동 ON의 입력값 4와 OFF의 입력란 숨김을 확인했다.
- [Native 시작 상태](apps/mobile/src/services/timer-session.ts) 생성 후 원본의 목표·대기·운동·휴식·알림을 바꿔도 기존 세션의 설정은 유지됐다. 목표와 첫 구간 시간의 직접 수정은 실패했고, 마지막 세트 계산에 기존 대기 3초와 운동 45초가 적용됐다. 목표 초과 시작도 거부됐다.
- `pnpm check:ci` 타입·린트, Node 36건, Python SQLite 16건, 내장 웹 자산 1건 통과. `pnpm build:web`, `pnpm format:check`, `node scripts/bundle-bridge-probe.mjs --work`, `git diff --check` 통과.
- 시작 설정 고정은 메모리에서 검증했다. 세션 영속화는 M1-09에서 연결하며 이번에 양 OS 화면과 실기기 시험은 실행하지 않았다.

<a id="r-032"></a>
### R-032 · 2027-01-02 · TC-M1-08-01·02 마지막 세트 휴식 통과

- TM-013을 TIMER-02·06에 적용했다. 두 타이머가 모두 켜져 있을 때만 마지막 세트 휴식을 표시한다. 새 선택은 ON이고 기존 OFF 선택은 편집 시 유지한다. 한쪽을 끄면 적용 값이 false가 되며 다시 켜면 기본 ON을 사용한다.
- TC-M1-08-01 [초안·시간 합계 시험](tests/contracts.test.mjs)과 [Web 렌더링 시험](tests/controls.test.mjs)에서 표시 조건과 스위치 상태, 운동 45초·휴식 90초·3세트의 ON 405초와 OFF 315초를 확인했다. 5초 대기는 처음만 5초, 매 세트 15초를 더했다. 운동 전용은 135초, 휴식 전용은 90초였다.
- TC-M1-08-02 [Native 전이](apps/mobile/src/services/timer-session.ts)에서 1세트의 마지막 휴식 ON은 수동 완료 20초 또는 자동 만료 45초부터 90초 휴식 후 종료 준비가 됐다. OFF는 두 경로에서 즉시 종료 준비가 되고 휴식 구간과 예약 시각이 없었다. 늦은 만료 처리, 3·100세트의 비마지막 휴식과 마지막 생략도 확인했다.
- 상태 고정 보완 중 타입 검사에서 발견한 닫는 괄호 누락을 수정하고 전체 검사를 다시 실행했다. `pnpm check:ci` 타입·린트, Node 38건, Python SQLite 16건, 내장 웹 자산 1건 통과. `pnpm build:web`, `pnpm format:check`, `node scripts/bundle-bridge-probe.mjs --work`, `git diff --check` 통과.
- 단위 시험에서 확인한 예약은 Native의 휴식 종료 예정 시각이다. 실제 OS 알림 예약은 M1-19, 세션 영속화는 M1-09에서 연결한다. 양 OS 화면과 실기기 시험은 실행하지 않았다.

<a id="r-033"></a>

### R-033 · 2027-01-02 · TC-M1-09-01 카운트다운 통과

- [가상 시계와 SQLite 시험](tests/timer-service.test.mjs)에서 휴식 전용 90초를 시작하고 0·30·90·100초에 각각 90·60·0·0초를 확인했다. 만료 후 추가 구간과 자동 종료 없이 대기하며 중복 콜백을 무시했다.
- 추가 점검에서 00:00 대기 후 종료 확정 시 세션은 COMPLETED, 휴식 구간은 ELAPSED이며 구간 연결이 없는 FINISH 이벤트가 한 건임을 확인했다. `node --test tests/timer-service.test.mjs` 4건 통과.
- 시작 직후 초안 변경, 동시 시작, 대기·운동 만료 지연과 시스템 시각 1시간 변경, 마지막 휴식 OFF 및 만료와 종료 확인 경합을 검증했다.

<a id="r-034"></a>

### R-034 · 2027-01-02 · TC-M1-09-02 시작과 표시 갱신 통과

- 설정 재진입만으로 DB 변경이 없었다. 알림 작업 삽입 실패 시 세션·구간·이벤트·작업이 모두 롤백됐고 같은 명령으로 재시도하면 한 번만 저장됐다. 종료 확인 후 새 세션을 시작했다.
- 10초간 200ms마다 잔여 시간을 50회 조회했다. SQLite 변경량과 타이머 및 Bridge가 구독하는 설정 저장소의 발행 횟수는 모두 0이었다. 표시 경로에 Bridge 호출이 없음을 코드로 확인했다. 기기 통신량은 별도로 측정하지 않았다.
- 메모리 DB에서 WAL을 사용할 수 없어 임시 파일 DB로 전환하고 서식 오류를 수정했다. `pnpm check:ci` 타입·린트, Node 42건, SQLite 16건, 내장 웹 자산 1건과 `pnpm build:web`, `pnpm format:check` 통과.
- 별도 시험 식별자의 Release 빌드로 설정 취소·재진입·적용 후 시작했다. iOS 27.3 시뮬레이터에서 XCUITest로 홈 경유 후 01:29 → 01:15, 종료 취소·확정 후 시작 버튼 복귀를 확인했다.
- Android 17 에뮬레이터에서 시스템 응답 대화상자와 실행 중 UIAutomator 조회 실패로 화면 캡처를 병행했다. 홈 경유 후 00:54 → 00:30, 계속하기 후 00:17, 만료 후 종료 준비 00:00을 확인했다. 종료 확정 명령은 승인되지 않아 실행하지 않았다.
- 양 OS 화면 시험에는 시각 변경 보완 전 빌드를 사용했다. 보완 후 가상 시계 회귀 시험과 `git diff --check`를 통과했다. 실기기, OS 알림, 프로세스 복구와 종료 요약은 이번 범위에서 제외했다.

<a id="r-035"></a>

### R-035 · 2027-01-02 · M1-09 최종 만료 자동 종료

- [정책 변경](docs/FITNESS_APP_Development_Spec_v3_12.md#구간-만료와-세션-종료-p0) 이후 TC-M1-09-01·02를 재검증했다. R-033·034의 00:00 종료 준비 대기는 변경 전 동작이다.
- 휴식 전용, 마지막 운동과 마지막 휴식 만료 후 활성 세션 해제, 중복 콜백, 지연 복귀 시 종료 시각, 기존 만료 대기 복구, 종료 저장 실패 롤백 및 재시도를 확인했다. 비마지막 휴식은 다음 세트 수동 대기를 유지했다.
- `pnpm check:ci` 타입·린트, Node 44건, SQLite 16건, 내장 웹 자산 1건 통과. `pnpm build:web`, `pnpm format:check`, `git diff --check` 통과. 변경 후 양 OS 화면 시험은 미실행이다.

<a id="r-037"></a>

### R-037 · 2027-01-02 · TC-M1-10-01 일시정지·재개 통과

- [가상 시계와 SQLite 시험](tests/timer-service.test.mjs)에서 45초 운동과 90초 휴식을 각각 15초에 정지했다. 60초 뒤 같은 구간에서 30초와 75초로 재개했다. 이전 콜백을 호출해도 새 만료 1ms 전까지 구간을 유지했다.
- 중복 정지, 오래된 재개 요청, 정지 상태에서 서비스 재생성, 반복 정지 후 종료와 누적 경과, 지난 사전 알림 제외를 검증했다. 운동 전 대기 재개 시 알림 작업 삽입에 실패하면 정지 상태로 롤백했다. 정확한 만료 시각에는 운동 시작이 정지보다 우선했다.
- `pnpm check:ci` 타입·린트, Node 47건, Python SQLite 16건, 내장 웹 자산 1건과 `pnpm build:web`, `pnpm format:check`, `git diff --check` 통과. 알림은 SQLite 예약·취소 요청까지만 확인했다. 양 OS 화면과 실기기 시험은 미실행이다.
