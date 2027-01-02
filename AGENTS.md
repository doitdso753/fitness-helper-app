# AGENTS.md — Fitness Helper (v3.12-S2)

## Scope and source of truth
- 작업 전 기존 repository/하위 AGENTS.md와 `docs/FITNESS_APP_Development_Spec_v3_12.md`, `docs/UI_STORYBOARD_v3_12.md` 전체를 읽는다. P0 제품 정책은 최신 v3.12 본문, UI는 storyboard, 구현 세부는 `docs/TIMER_STATE_MACHINE.md`, `docs/DATABASE.md`, `docs/WEBVIEW_BRIDGE.md` 및 해당 SQL을 따른다. 이전 버전·변경 이력보다 최신 규칙 우선. 충돌 시 임의 구현하지 말고 충돌을 명시하고 해소한 뒤 변경한다.
- 현재 M0→M1(P0)만 구현. P1~P4 화면/테이블/빈 패키지/서버/외부 API/동기화는 승인 전 생성하지 않는다. 사용자 요청에 없는 새 기능은 만들지 않는다.
- P0: 휴식 전용(운동 OFF) 단일 countdown, 세트 없음; 운동 ON 1~100세트; 운동 종료→유효 휴식 자동, 다음 세트 수동 시작, 최종 만료 자동 종료, 조기 종료 확인; 마지막 세트 휴식 ON/OFF(둘 다 ON인 경우만). 무제한, count-up, 실행 중 세트 변경, +30초, 개별 세트 설정 제외. 실제 운동 실적 추론 금지.

## Architecture
- 단일 private repo, pnpm Workspace; apps/mobile(React Native+Expo, Expo Router), apps/web(React+Vite, React Router), packages/shared(공통 DTO/Zod/상수/토큰만). Layer-based. features/, packages/core/, packages/domain/, 불필요한 패키지 금지. 앱 간 직접 import 금지.
- Native 서비스가 유일한 업무 규칙 소유. UI→hook→service→repository/adapter; WebView→typed bridge→Native service. Zustand는 Native 상태 투영, Web TanStack Query는 bridge 조회 cache, UI 상태는 React/Zustand. Web LocalStorage/IndexedDB/SQLite에 업무 데이터 중복 저장 금지. Native timer는 WebView 없이도 동작.
- SQLite repository만 SQL 사용. parameter binding, transaction, FK, versioned migrations, audit UTC, UUID, soft delete. 실패 시 DB 삭제/재생성 금지. 알림은 commit 후 outbox로 처리. 화면 tick마다 DB 쓰기 금지.
- 외부 navigation 차단, versioned strict Bridge validation 양방향, allowlist, mutation idempotency/CAS. raw SQL, eval, 임의 file/URL 전달 금지. 실제 릴리스 bundle에 개발 origin 허용 금지.

### M0-03 모듈 경계

| 위치 | 책임 | 허용 방향 |
| --- | --- | --- |
| apps/mobile/app, apps/mobile/src/components | Expo Router와 Native 화면 | hooks, components |
| apps/mobile/src/hooks | 서비스 호출과 Zustand 상태 구독 | services, stores |
| apps/mobile/src/services | 업무 규칙과 상태 투영 | repositories, adapters, stores |
| apps/mobile/src/database/repositories | SQL, DB 행 변환 및 이행 | database, adapters |
| apps/web/src | React Router 화면 및 컴포넌트 | hooks → services → adapters |
| apps/web/src/adapters | WebView 통신 | 공유 계약 |
| packages/shared | DTO, Zod, 상수, 디자인 토큰 | 앱 참조 금지 |

앱 간 통신은 [Bridge v1](docs/WEBVIEW_BRIDGE.md)을 사용한다. 모바일 빌드에는 웹의 정적 빌드 결과물만 포함한다. 각 계층의 디렉터리는 실제 파일이 생길 때 만든다.

## Implementation discipline
- TypeScript strict; `any`, `@ts-ignore`, unsafe cast로 검증 우회하지 않는다. DB snake_case↔DTO camelCase mapper. 컴포넌트 PascalCase, hook useX, 함수 camelCase, 서비스/Repository 파일 kebab-case, 구체적인 오류 코드. UI 문구 한국어, 날짜/시간 표준 및 단위 명확화. 실제 공통화가 필요한 코드만 shared로 이동.
- 초기 기술 버전은 설치된 환경/공식 호환표로 검증하고 lockfile 커밋; 추측 버전 고정 금지. Node/pnpm/Expo/min OS는 M0 결정 및 기록. Web Docker는 선택 실행, Native 빌드는 host 및 EAS 환경. native asset loading 및 Bridge handshake를 양 플랫폼에서 확인.
- 외부 의존성은 필요성/라이선스/호환성을 확인, secret/사용자 데이터/서명키를 커밋하지 않는다. 환경값 예제는 비밀 없는 `.env.example`. 디버그 로그에서 전체 데이터/민감값 출력 금지.
- 기존 사용자 변경 보존, destructive git/reset 금지. 코드와 관련 문서/테스트를 함께 수정. 명세 변경은 사용자 승인 및 ADR 기록. 임의로 버전 번호를 올리거나 요구를 확대하지 않는다.

### 타입 관리 기준

- 두 개 이상의 모듈에서 같은 의미로 사용하는 앱 전용 타입은 각각 `apps/mobile/src/types/`, `apps/web/src/types/`에 둔다. 두 앱이 실제로 공유하는 순수 타입만 `packages/shared/src/types/`에 둔다. 사용할 파일이 생길 때 폴더를 만든다.
- 단일 모듈 전용 타입과 컴포넌트 Props는 구현 파일에 둔다. DB 행 타입은 해당 Repository에 두고 여러 Repository에서 공유할 때만 Mobile의 `src/database/types/`로 분리한다.
- 공유 DTO는 `packages/shared/src/schemas/`, Bridge 요청·응답·이벤트와 오류 계약은 `contracts/`에서 Zod 스키마와 함께 관리한다. 출력은 `z.infer`, 변환 전 입력은 `z.input`으로 추론하며 동일한 구조를 별도로 선언하지 않는다.
- 공유 상수는 `constants/`, 디자인 토큰은 `design-tokens/`에 둔다. `packages/shared/src/index.ts`는 공개 항목만 재내보내고 내부 모듈은 필요한 파일을 직접 참조한다.
- 타입 파일명은 kebab-case, 타입명은 PascalCase를 사용한다. 타입 전용 참조는 `import type` 또는 혼합 import의 `type` 지정자를 사용한다.

### 주석 작성 규칙

- 주요 기능에서 코드만으로 의도를 파악하기 어려운 부분은 해당 코드 바로 위에 한국어 명사형 주석을 작성한다. 문장은 `검증`, `차단`, `복구`, `갱신` 등으로 간결하게 끝낸다.
- 예외 처리, 상태 전이, 플랫폼별 제약 등에서 해당 처리가 필요한 이유와 적용 조건을 설명한다. 함수명이나 코드 동작을 그대로 반복하는 주석은 생략한다.
- 코드 변경 시 관련 주석도 함께 갱신한다. API 이름과 도구 지시문은 원래 표기를 유지한다.
- 예시: `// 개발 서버 연결 실패 시 오프라인에서도 사용할 수 있도록 내장 홈으로 전환`

## 커밋 메시지 추천

사용자가 커밋 메시지를 추천해 달라고 하면 아래 기준과 출력 순서를 따른다. 추천만 요청한 경우 변경 내역을 읽고 분석하며 파일 수정, 스테이징, 커밋, 푸시는 하지 않는다.

### 분석 및 구성 기준

- `git status --short --untracked-files=all`, `git diff`, `git diff --cached`와 미추적 신규 파일의 내용을 확인한다. 최근 커밋과 적용 범위의 AGENTS.md를 참고하고 사용자 변경을 임의로 제외하지 않는다.
- **독립적으로 구현·검증·롤백할 수 있는 기능을 하나의 커밋으로 구성한다.** 기능 구현과 관련 테스트·문서·주석·설정·잠금 파일을 함께 묶는다. 작업 완료 상태와 전체 검증 기록은 해당 기능이 완성되는 커밋에 포함한다.
- 파일 수나 기술 계층만으로 분리하지 않는다. 기능 간 의존성, 롤백 영향, 이력 추적, 부분 스테이징 난이도와 프로젝트 작업 단위를 비교해 가장 적합한 구성 하나를 추천한다. 독립적인 기능은 분리하고 하나의 동작 흐름으로 함께 검증해야 하는 변경은 묶는다.
- 각 커밋은 선행 커밋까지만 적용한 상태에서 후속 변경 없이 빌드하고 관련 테스트를 실행할 수 있도록 구성한다. 공통 파일이나 통합 테스트를 나눠야 한다면 분리할 범위와 선행 작업을 밝힌다. 분리해도 독립 검증이 어렵다면 통합을 우선한다.
- 실제 변경 범위만 기술하고 이번에 실행한 검증과 기존 문서의 검증 기록을 구분한다. 미구현 기능이나 미실행 테스트를 완료로 표시하지 않는다.

### 출력 순서

1. **추천 구성 요약** — `순서 | 커밋 유형 | 커밋 제목 | 주요 기능` 표와 전체 변경 파일 수, 추천 커밋 수, 분리·통합 근거 및 선행 의존성을 제시한다.
2. **커밋별 메시지** — 커밋마다 2~3번을 한 묶음으로 반복한다. 주된 변경 목적에 따라 `feat`, `fix`, `refactor`, `test`, `docs`, `chore` 등 적절한 유형을 선택한다. 기존 스타일에 맞춘 Conventional Commits 형식의 `type(scope): 한국어 제목` 아래에 빈 줄을 두고 구현, 예외 처리, 테스트, 문서 변경 순으로 해당 항목만 간결한 한국어 명사형 하이픈 목록으로 작성한다. 제목과 본문은 바로 복사할 수 있도록 하나의 코드 블록에 넣는다.
3. **커밋별 상세 항목과 파일 목록** — 각 메시지 바로 아래에 세부 기능별 주요 변경 내용을 요약하고 구현, 관련 테스트, 관련 문서별로 `상태 | 저장소 루트 기준 파일 경로 | 변경·검증 내용` 표를 작성한다. 신규·수정·삭제·이동 및 부분 반영 여부를 구분한다.
4. **검증 및 부분 스테이징**
   - 선행 커밋이 필요한 이유와 적용 순서, 커밋별 빌드·테스트 시 주의사항 중 해당하는 내용만 1~2문장으로 적는다.
   - 여러 커밋에 걸친 파일이 있을 때만 `파일 | 커밋 1 | 커밋 2 | …` 표에 각 커밋에 포함할 코드·테스트·문서의 변경 범위를 적는다.
   - 앞서 설명한 기능·테스트 내용, 전체 테스트 결과와 진행률, 별도 검증 상세표, 부분 스테이징 대상이 없다는 안내는 생략한다.
   - 의존 관계나 검증 주의사항이 없고 나눌 파일도 없으면 항목 전체를 생략하고 다음 번호를 이어서 매긴다.
5. **최종 추천 순서** — 적용 순서대로 커밋 제목을 하나의 코드 블록에 모으고 전체 파일 수, 커밋 수, 추천 이유와 주의사항을 요약한다.

## Work and verification
1. repo 조사, 현재 milestone 및 충돌/누락 파악. 작은 구현 계획과 검증 기준 작성.
2. M0: workspace, TypeScript/lint/test scripts, bundled web + offline/fallback, Bridge handshake, SQLite migration, CI. M1: 상태 머신과 테스트→preset/settings→Native timer/notifications/restore→Web UI→E2E/실기기.
3. 기존 스크립트를 확인하고 typecheck, lint, unit, integration, build를 실행. 신규 repo는 root에 `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build:web` 스크립트를 정의(실제 구현과 맞춤). SQL smoke: `python3 tests/verify_p0_sql.py`. fake clock; deadline 경합, 중복, rollback, OFF 모드 및 last rest, background restore 검증. 타이머/Bridge 계약 변경마다 관련 테스트 추가.
4. 완료 보고는 구현 파일, 기능 ID, 실행한 명령/실제 결과, 남은 항목, OS 제한 및 미검증을 구분. 테스트 실패를 숨기지 않는다. 실제 작동하지 않는 버튼/가짜 저장/목업/미실행 테스트를 완료 처리 금지. 실제 iOS/Android 검증 전 출시 준비 완료 주장 금지.

## v3.12 미니 타이머
- M1에 TM-014/TIMER-03 Native Root mini 구현·검증 추가. 동일 TimerService/Clock/SQLite, 별도 timer/DB/Bridge tick 금지. mini/full 동일 명령과 상태, 앱 외부는 기존 알림/복구만. P1/P2 Native 시간 설정 및 TIMER-09는 후속 승인 전 구현 금지.

## SQLite 마이그레이션 관리

- DB 변경 전 [마이그레이션 관리 절차](docs/MIGRATION.md)와 [DB 명세](docs/DATABASE.md)를 확인한다. 신규 DB에만 `001_initial_p0.sql`과 기본 설정을 적용한다. 기존 설정을 다시 생성하거나 덮어쓰지 않는다.
- 배포된 SQL은 수정·삭제·재번호화하지 않는다. 변경은 `apps/mobile/src/database/migrations/`에 다음 연속 번호의 `NNN_변경내용.sql`로 추가한다. 실제 002 작업 전에는 순차 실행기나 빈 버전 등록 모듈을 만들지 않는다.
- 002 작업부터 버전별 등록과 순차 실행을 구현한다. `PRAGMA user_version`과 실제 스키마를 함께 확인하고 미적용 단계만 오름차순으로 실행한다. 버전별 변경과 버전 갱신은 같은 트랜잭션으로 커밋한다. 실패 시 미커밋 단계만 롤백하고 이후 실행을 중단한다.
- 미확인 구조나 상위 버전은 쓰기를 차단한다. 원본을 보존하고 변환 전 백업 사본으로 보존 이행·복구 계획을 검증한다. DB 삭제·재생성·강제 다운그레이드를 금지한다.
- 원본 SQL, 실행기, 테스트, 관련 문서를 함께 관리한다. 생성 파일과 실제 DB·백업은 커밋하지 않는다. 신규 설치, 이전 버전별 이행, 재실행, 실패·재시도, 데이터 보존과 양 OS 무결성 검사 결과를 기록한다.

## M0 검증

- M0-04: Git과 POSIX 셸이 있는 환경에서 `pnpm test:ci`를 실행한다. 임시 로컬 Git 저장소에 푸시할 때마다 수신 훅이 새 디렉터리에 해당 커밋을 풀고 잠금 설치와 공통 검사를 실행한다. 정상 커밋 통과, test/m0-04 브랜치의 의도적 TS2322 실패, revert 후 원본과 동일한 트리의 재통과까지 확인한다. 종료 시 임시 저장소는 정리된다. 원본 작업 트리와 외부 Git 서버에는 커밋하거나 푸시하지 않는다. GitHub Actions 자체의 실행은 별도로 확인한다.
- TC-M0-05-01은 네트워크에 연결된 신규 시험 환경에 각각 개발 빌드를 설치한 뒤 Metro를 유지하고 앱 프로세스를 완전히 종료한 상태에서 아이콘으로 실행한다. 첫 화면과 모듈 로딩 오류 유무를 OS별로 기록한다.
