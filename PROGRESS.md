# Fitness Helper · 개발 진척 현황

**2027-01-02 · v3.12-S2 · P0**　[작업 목록](TASKS.md) · [테스트 목록](TEST_CASES.md)

**M1-10 완료 · M1-05 통합 시험 부분 실행 · 검증 완료 21/40개(52.5%)**
다음 작업은 M1-11 운동 완료·자동 휴식·취소다. GitHub Actions 호스팅 실행은 미확인이다.

## 개발과 검증

| 단계 | 전체 | 미착수 | 진행 | 차단 | 구현 완료 | 검증까지 완료 | 완료율 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| M0 기반 구축 | 15 | 0 | 0 | 0 | 15 | 15 | 100% |
| M1 타이머 | 25 | 18 | 0 | 0 | 7 | 6 | 24% |
| **MVP 합계** | 40 | 18 | 0 | 0 | 22 | 21 | **52.5%** |

| 테스트 범위 | 전체 | 통과 | 실패 | 차단 | 미실행 |
| --- | --- | --- | --- | --- | --- |
| M0 기반 구축 | 27 | 27 | 0 | 0 | 0 |
| M1 타이머 | 46 | 9 | 0 | 0 | 37 |
| 합계 | 73 | 36 | 0 | 0 | 37 |

작업 완료율은 구현 완료이면서 연결 테스트가 모두 통과한 작업 수를 전체 작업 수로 나눈 값이다. 작업에 같은 가중치를 적용하며 개발 시간이나 출시 가능성을 뜻하지 않는다. 테스트는 고유 ID별 한 건으로 세고 양 OS가 필요한 경우 두 결과 모두 통과해야 한 건으로 인정한다.

## 단계별 확인표

| 구분 | 현재 상태 | 다음 확인 사항 |
| --- | --- | --- |
| 개발 준비 | 잠금 설치 검증 완료 | [도구 설치](docs/DEVELOPMENT_SETUP.md) 완료. 로컬 CI 통과. GitHub Actions 호스팅 실행 확인 |
| M0 초기 SQL | 9/9 통과 | Expo 실행기 양 OS 검증 및 미확인 DB 보존 확인. 실제 구버전 변환은 별도 설계 |
| M0 앱 연동 | 양 OS Release 오프라인 첫 실행·재실행 및 설정 조회 통과 | M1-25 실기기 출시 검증 |
| M1 핵심 동작 | 운동·휴식 초안, DB 제약, 단일 휴식, 목표 세트 고정 및 마지막 휴식 전이, 시작 원자성·카운트다운·일시정지·재개·종료 확인 | 저장 서비스 연결 후 네 조합 재검증, 수동 운동 완료 연동, 미니 타이머 동기화, 중복 입력과 롤백 |
| M1 출시 검증 | 미실행 | iOS 비행기 모드에서 내장 홈 검증 및 두 OS의 잠금·알림·프로세스 종료·복구 및 결과 요약을 실제 기기에서 확인 |

## 플랫폼별 검증 기록

| 플랫폼 | 기기·OS·빌드 | M0 설치·오프라인·DB | M1 전환·미니 | M1 알림·복구 | 증빙 |
| --- | --- | --- | --- | --- | --- |
| iOS | iPhone 18 Pro 시뮬레이터 · 27.3 · Debug 및 Release 1.0.0 (1) | 신규 설치와 콜드 스타트 통과. 네트워크 차단 중 Release 홈·재실행·새로고침·외부 이동 차단 확인. SQLite 초기화·재실행 및 시험 DB의 Bridge 통신·캐시 재조회 통과 | 시작·재진입·종료 확인 통과, 미니 미실행 | 미실행 | R-009, R-010, R-015, R-016, R-017, R-018, R-020, R-021, R-022, R-023(이관 전), R-026, R-028, R-034 |
| Android | Medium Phone 에뮬레이터 · Android 17 · Debug 및 Release 1.0.0 (1) | 신규 설치 및 콜드 스타트 통과. 비행기 모드에서 내장 홈·새로고침·외부 이동 차단 확인. SQLite 초기화·재실행 및 시험 DB의 Bridge 통신·캐시 재조회 통과 | 시작·재진입·종료 취소·만료 확인, 종료 확정과 미니 미실행 | 미실행 | R-011·012, R-015, R-016, R-018, R-020, R-021, R-022, R-023(이관 전), R-026, R-028, R-034 |

## 작업 이력

| 일자 | 작업 | 변경·확인 내용 | 검증 근거 | 남은 일 |
| --- | --- | --- | --- | --- |
| 2027-01-02 | M1-10 | 운동 전 대기·운동·휴식 정지 및 재개, 이전 예약 무효화 | [R-037](TEST_CASES.md#r-037) 통과 | M1-11 |
| 2027-01-02 | M1-09 | 최종 만료 자동 종료 및 기존 대기 세션 복구 | [R-035](TEST_CASES.md#r-035) | M1-10 |
| 2027-01-02 | M1-09 | 단일 활성 세션, 만료 시각 기반 표시와 종료 확인 | [R-033](TEST_CASES.md#r-033)·[R-034](TEST_CASES.md#r-034) 2건 통과 | M1-10 |
| 2027-01-02 | M1-08 | 마지막 세트 휴식 선택, 예정 시간 합계와 수동 완료·자동 만료 분기 | [R-032](TEST_CASES.md#r-032) 2건 통과 | M1-09 |
| 2027-01-02 | M1-07 | Native·Web 목표 세트 입력 및 범위 검증, 시작 시 목표와 시간 고정 | [R-031](TEST_CASES.md#r-031) 통과 | M1-08 |
| 2027-01-02 | M1-06 | 운동 ON에서만 목표 표시, 단일 휴식 만료와 세트 요청 차단 및 요약 데이터 검증 | [R-030](TEST_CASES.md#r-030) 통과 | M1-07 |
| 2027-01-02 | M1-05 | Native·Web 휴식 ON/OFF, 동시 OFF 차단, 설정·프리셋·세션 SQLite 검증 | [R-029](TEST_CASES.md#r-029) 부분 실행 | M1-06 진행 후 M1-09·03·17 연결 시 통합 시험 보완 |
| 2027-01-02 | M1-04 | TIMER-02 임시 적용 및 TIMER-06 운동 시간 폼, Native 재검증과 양 OS 공통 컨트롤 접근성 | [R-027](TEST_CASES.md#r-027)·[R-028](TEST_CASES.md#r-028) 2건 통과 | M1-05 |
| 2027-01-02 | M0-15 | fc74379 새 체크아웃 검사, 로컬 CI·Docker 빌드와 양 OS 오프라인 검증. TASKS.md·TEST_CASES.md·PROGRESS.md 갱신 | [R-025](TEST_CASES.md#r-025)·[R-026](TEST_CASES.md#r-026) 2건 통과 | M1-04 |
| 2027-01-02 | M0-14 | 공통 토큰, 양 앱 Controls, usePalette와 iOS 자동 테마 적용. [접근성 이관 결정](docs/ADR-m0-14-accessibility.md)에 따라 전용 코드와 시험 화면 제거 | [R-022](TEST_CASES.md#r-022)·[R-023](TEST_CASES.md#r-023) 이관 전 기록, [R-024](TEST_CASES.md#r-024) 최종 통과 | M1에서 Android WebView 초점 문제 재검증 |
| 2027-01-01 | M0-13 | Native settings-store·settings-service·useBridge, Web settings-query·useSettings·main, 공유 이벤트와 Bridge 어댑터, 통합 테스트 및 cache-entry 시험 추가 | [R-021](TEST_CASES.md#r-021) 1건 통과 | M0-14 공통 UI와 디자인 토큰 |
| 2027-01-01 | M0-10 | 공유 계약, Web 요청·응답 연결, Native 출처 검사·설정 조회, 저장 영수증 중복 처리 및 시험 진입점 추가 | [R-019](TEST_CASES.md#r-019)·[R-020](TEST_CASES.md#r-020) 3건 통과 | M0-13 상태·조회 캐시. 기존 DB는 별도 보존 이행 필요 |
| 2026-12-31 | M0-12 | 001 모듈 생성, Expo 전용 연결과 원자적 이행, 앱 초기화·오류·재시도, 파일 및 양 OS 시험 추가 | [R-018](TEST_CASES.md#r-018) 2건 통과 | M0-10 Bridge v1 |
| 2026-12-31 | M0-09 · INF-004 | 승인된 ADR에 따라 iOS 네트워크 차단 재검증 및 양 OS 통과 집계 | [R-017](TEST_CASES.md#r-017) | M1-25 출시 전 iPhone 비행기 모드 필수 |
| 2026-12-31 | M0-09 · INF-004 | Vite 자산 패키징, Metro 자동 생성, WebView 이동 제한과 새로고침 복구, 단위 테스트 및 CI 갱신 | [R-016](TEST_CASES.md#r-016) | iOS 실기기 비행기 모드 확인 |
| 2026-12-31 | M0-07 | apps/mobile/app의 _layout, index, timer, +native-intent와 src/navigation/web-home.ts, tests/navigation.test.mjs, README 및 개발 환경 문서 갱신 | [R-015](TEST_CASES.md#runs) 양 OS 중복 요청과 복귀, 로컬 검사 및 Hermes 빌드 통과 | M0-09 배포용 웹 내장 |
| 2026-12-30 | M0-06 · INF-002/004/005 일부 | apps/web의 index.html, src/main.tsx, styles.css, vite.config.ts, tests/bundle.test.mjs 및 루트·웹 스크립트, Docker, CI, README 갱신 | [R-013·014](TEST_CASES.md#runs) CSS 참조 수정 후 Chrome 개발·파일 화면 일치, 로컬 CI 및 Docker 빌드 통과 | M0-07 라우팅, M0-09 모바일 내장 확인 |
| 2026-12-30 | M0-05 | Android Debug 신규 설치, README.md 및 개발 환경 문서 갱신 | [R-011·012](TEST_CASES.md#runs) 권한 거부 시 로딩 실패, 개발용 로컬 네트워크 권한 허용 후 콜드 스타트 2회 통과 | M0-06, 오프라인 검증은 후속 작업 |
| 2026-12-30 | M0-05 | apps/mobile/app.json 스킴 지정 및 apps/mobile/android 생성 | [R-010](TEST_CASES.md#runs) iOS 경고 해소, Android Gradle 빌드 실패 | Android SDK 37, Build Tools 37.0.0, NDK 27.1.12297006, adb 및 시험 기기 필요 |
| 2026-12-30 | M0-05 | apps/mobile/ios 생성, CocoaPods 설치, Xcode 워크스페이스 빌드 | [R-009](TEST_CASES.md#runs) iOS 신규 설치·재실행 통과 | Android 개발 빌드, scheme 경고 |
| 2026-12-30 | M0-05 | SDK 58 환경 재점검, 앱 코드 변경 없음 | [R-008](TEST_CASES.md#runs) Android Expo Go 연결, 양 OS 번들 및 로컬 검사 통과 | 개발 빌드 콜드 스타트, scheme 경고 확인 |
| 2026-12-30 | M0-01·05 | apps/mobile/package.json, pnpm-workspace.yaml, pnpm-lock.yaml 및 환경 문서를 SDK 58로 갱신 | [R-007](TEST_CASES.md#runs) 호환성·로컬 CI·양 OS 번들 및 Metro 응답 확인 | 기기 설치 및 콜드 스타트 미검증 |
| 2026-12-30 | M0-05 | 루트 및 mobile package.json, app.json, app/_layout.tsx, app/index.tsx, README.md에 Expo 셸과 실행 절차 추가 | [R-006](TEST_CASES.md#runs) 로컬 검사와 개발 JS 및 Hermes 번들 생성 성공 | 양 OS 개발 환경 준비 후 신규 설치·콜드 스타트 재검증 |
| 2026-12-30 | M0-04 | package.json과 .github/workflows/check.yml 검사 명령 통합, scripts/verify-ci.sh 및 README.md 재현 절차 추가 | [R-005](TEST_CASES.md#runs) 정상 → TS2322 실패 → revert 후 재통과 | GitHub Actions 호스팅 미실행 |
| 2026-12-30 | M0-02, 04 | 의존성 및 잠금 파일 갱신, pnpm-workspace.yaml 호환 버전 지정, eslint.config.mjs 및 .github/workflows/check.yml 연결 | [R-004](TEST_CASES.md#runs) 재설치, 타입·린트·테스트 통과, 로컬 오류 주입 확인 | Git 저장소 부재로 CI 차단 |
| 2026-12-30 | M0-02~04, 08, 14 | pnpm-lock.yaml, [계층](AGENTS.md#m0-03-모듈-경계), scripts/check-boundaries.mjs, tsconfig.json, CI 일부, shared 설정 계약 및 양 앱 Controls.tsx 작성 | [R-003](TEST_CASES.md#runs) 재설치, 경계, DTO, SQL 통과 | 추가 설치 요청 거절로 tsc 없음. 타입 검사 및 CI, 앱 실행 필요 |
| 2026-12-30 | M0-01~02, 11 | [환경 결정](docs/DEVELOPMENT_SETUP.md#개발-환경-기준), .nvmrc, .gitignore, pnpm-workspace.yaml, 루트 및 세 패키지 package.json 작성, tests/verify_p0_sql.py 호환 수정 | [R-002](TEST_CASES.md#runs) 환경 검토 및 SQL 통과 | TC-M0-02-01 설치 승인 필요 |
| 2026-12-30 | M0-11 | 기존 [초기 SQL](apps/mobile/src/database/migrations/001_initial_p0.sql)과 [테스트](tests/verify_p0_sql.py) 재확인 | [재실행 기록 R-001](TEST_CASES.md#runs) · 9/9 통과 | M0-12 앱 이행 검증 |
| 2026-12-30 | 문서 관리 | 작업·진척·테스트 문서 3종 추가 | 작업 ID와 테스트 연결, 패키지 보존 확인 | M0-01부터 실제 저장소에서 착수 |

### 남은 확인 사항

- 현재 집계의 근거는 전달 패키지다. 별도 앱 저장소의 코드와 빌드 결과가 있으면 대조 후 갱신한다.
- 기존 앱 DB 스키마 유무, 실제 알림 제약은 미확인이다. 확인 전까지 레거시 변환과 알림 동작을 완료로 표시하지 않는다.
- 차단·결함 등록 시 작업 ID, 테스트 ID, 재현 조건, 실제 결과, 해결 조건과 관련 이슈 또는 로그를 남긴다. 현재 테스트 실패로 등록된 결함은 없다.

<a id="roadmap"></a>

## 후속 로드맵

| 단계 | 대상 | 승인 후 구현·검증할 내용 | 상태 |
| --- | --- | --- | --- |
| M2 · P1 | 운동 기록 | 이미지·이름·타깃 부위 선택, 수동 세트 확정, 이전값, 기록·백업 복구, Native 세트별 시간 및 휴식 +30초 | 대기 |
| M3 · P2 | 루틴 기록 | Web 편집과 Native TIMER-09 초안 적용·취소, 루틴 복사·실행, 과거 기록과 계획 스냅샷 보존 | 대기 |
| M4 · P3 | 분석·추천 | PR·볼륨·성장 그래프, 기록 변경 재집계, 빈 이력과 로컬 추천 검증 | 대기 |
| M5 · P4 | 인바디·AI | 직접 입력·OCR 검토, 누락값 처리, 동의와 제안 검증, 오프라인 대체 경로 | 대기 |

## 갱신 절차

1. [작업 목록](TASKS.md)에서 변경한 작업의 구현 상태를 수정한다.
2. [테스트 목록](TEST_CASES.md)에서 결과와 근거를 갱신하고 실패·차단은 사유를 남긴다. 변경으로 유효성을 잃은 통과 결과는 미실행으로 되돌리고 이전 실행 이력은 보존한다.
3. 이 문서의 집계, 기준일, 현재 단계, 다음 작업, 플랫폼별 기록과 이력을 같은 변경에 반영한다. 문서 숫자는 수동 집계한다. 문서 정비와 후속 단계는 P0 40개 작업에 더하지 않는다.
