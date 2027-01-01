# Fitness Helper

운동과 휴식 시간을 관리하는 iOS·Android 타이머 앱입니다. 휴식 시간만 한 번 재거나, 운동과 휴식을 여러 세트 반복하도록 설정할 수 있는 앱을 목표로 합니다.

**현재 개발 단계는 M0(기반 구축)입니다.** 개발 빌드에서 WebView 홈과 네이티브 타이머 화면 사이를 이동할 수 있습니다. [SQLite 초기화](docs/DATABASE.md)가 완료되면 내장 홈에서 [Bridge v1](docs/WEBVIEW_BRIDGE.md)으로 설정을 조회해 테마를 적용합니다. 독립 웹과 Vite 개발 서버에서는 Native 통신을 사용하지 않습니다. 타이머 실행과 저장은 후속 작업입니다.

[개발 현황](PROGRESS.md) · [작업 목록](TASKS.md) · [테스트 목록](TEST_CASES.md)

## 기술 스택

| 구분 | 사용 기술 |
| --- | --- |
| 모바일 | React Native 0.88, Expo SDK 58, Expo Router |
| 웹 | React 19, React Router 7, Vite 7, [CSS](docs/ADR-web-css.md) |
| 공통 | TypeScript, Zod 4, pnpm Workspace |
| 개발 및 검증 | ESLint, Prettier, Node.js Test Runner, Python SQLite |

타이머 상태는 모바일에서 Zustand로 화면에 반영하고 SQLite에 저장할 예정입니다. 웹에서는 TanStack Query로 모바일에서 조회한 데이터를 캐시합니다.

## 주요 기능

| 기능 | 구현 영역 | 설명 |
| --- | --- | --- |
| 홈 | Web | 타이머 빠른 시작 및 진행 중인 타이머 이어하기 |
| 타이머 | Native | 운동 시간, 휴식 시간, 세트 수 설정 및 카운트다운 |
| 미니 타이머 | Native | 다른 화면에서도 남은 시간 확인 및 일시정지·재개 |
| 타이머 목록 | Web | 자주 사용하는 타이머 생성, 조회, 수정 및 삭제 |
| 알림 | Native | 운동 및 휴식 종료 시 소리, 진동, 음성 알림 제공 |
| 설정 | Web | 기본 타이머 시간 및 알림 방식 설정 |
| 상태 복구 | Native | 앱 재실행 및 백그라운드 복귀 시 타이머 상태 복구 |

## 빠른 시작

### 개발 환경

Node.js 24.11.1과 pnpm 10.34.10을 사용합니다. SQLite 테스트에는 Python 3이 필요합니다. 도구 설치와 모바일 설정은 [개발 환경 설정](docs/DEVELOPMENT_SETUP.md)을 참고하세요.

### 패키지 설치

저장소 루트에서 실행합니다.

```bash
pnpm install --frozen-lockfile
```

### 웹 실행

```bash
pnpm dev:web
```

브라우저에서 [http://127.0.0.1:5173/#/](http://127.0.0.1:5173/#/)을 엽니다.

### 모바일 실행

처음에는 대상 플랫폼에 맞는 명령 하나로 개발 빌드를 설치합니다.

```bash
# iOS
pnpm --filter @fitness/mobile run ios

# Android
pnpm --filter @fitness/mobile run android
```

설치 후 개발 앱은 `pnpm dev:mobile`로 Metro를 시작합니다. Android에서는 `adb -e reverse tcp:8081 tcp:8081`로 연결합니다. Android 17에서 연결에 실패하면 개발 앱의 로컬 네트워크 권한을 확인하세요.

기본 홈은 Metro 설정을 읽을 때 생성됩니다. 웹 코드를 수정한 뒤 `pnpm bundle:web`을 실행하고 앱을 새로고침하세요. Release 빌드에는 HTML과 JS, CSS가 함께 포함되며 Metro와 웹 서버가 필요 없습니다.

웹 개발 서버에 연결하려면 [웹 서버](#웹-실행)를 시작하고 Android는 `adb -e reverse tcp:5173 tcp:5173`도 실행합니다. 이어서 Metro를 `EXPO_PUBLIC_WEB_DEV=1 pnpm dev:mobile`로 다시 시작하세요. 이 옵션은 개발 빌드에만 적용됩니다. [홈과 타이머 화면 이동](TEST_CASES.md#m0-07)은 기본 내장 홈에서도 확인할 수 있습니다.

### 웹 빌드

```bash
pnpm build:web
```

빌드 과정에서 HTML의 JS·CSS 상대 경로를 검사합니다. 웹 서버를 끈 뒤 `apps/web/dist/` 폴더 구조를 유지한 채 `index.html`을 브라우저로 열어 스톱워치 아이콘과 Fitness Helper 제목을 확인합니다. 모바일 WebView의 오프라인 동작은 [TC-M0-09-01](TEST_CASES.md#r-017)에서 검증합니다. [iOS 오프라인 검증 기준](docs/ADR-m0-09-ios-offline.md)에 따라 M1 출시 전에는 iPhone 실기기 비행기 모드로 다시 확인합니다.

### Docker 실행 (선택)

로컬 웹 서버와 Docker는 5173 포트를 공유합니다. 로컬 서버를 끄고 아래 명령을 실행한 뒤 [웹 홈](http://127.0.0.1:5173/#/)에 접속합니다.

```bash
docker compose up -d --build web
```

컨테이너의 의존성은 호스트와 분리됩니다. 패키지나 Vite 설정을 변경하면 위 명령으로 이미지를 다시 빌드합니다. 종료하려면 `docker compose down`을 실행합니다.

## 디렉터리 구성

| 경로 | 역할 |
| --- | --- |
| [apps/mobile/app/](apps/mobile/app/) | Expo Router 루트 레이아웃과 모바일 첫 화면 |
| [apps/mobile/src/](apps/mobile/src/) | 네이티브 UI 컴포넌트와 [신규 DB 스키마](apps/mobile/src/database/migrations/001_initial_p0.sql) |
| [apps/web/src/](apps/web/src/) | 웹 진입점, 해시 라우터, UI 컴포넌트와 스타일 |
| [packages/shared/src/](packages/shared/src/) | 모바일과 웹에서 공유하는 타입과 디자인 토큰 |
| [scripts/](scripts/) | 앱 간 의존 관계 검사와 로컬 CI 검증 |
| [tests/](tests/) | 공통 계약, 모듈 참조 규칙, SQLite 테스트 |
| [docs/](docs/) | 제품 명세, 화면 설계, 구현 계약 |

## 화면 구조

모바일과 웹은 각자의 진입점에서 시스템 테마를 읽고 공통 색상 토큰을 사용합니다.

```mermaid
flowchart TB
    Tokens["@fitness/shared · 색상 토큰"]
    subgraph Mobile["모바일"]
        Root["RootLayout"] --> Safe["SafeAreaProvider"]
        Safe --> Bar["StatusBar"]
        Safe --> Slot["Slot"] --> Index["Index · 앱 이름"]
    end
    subgraph Web["웹"]
        Router["HashRouter"] --> Routes["Routes"] --> Shell["AppShell · 타이머 아이콘과 앱 이름"]
    end
    Tokens -.-> Index
    Tokens -.-> Theme["applyTheme"] -.-> Shell
```

## 타이머 동작 흐름

첫 출시 버전에서 **운동이 끝나면 휴식은 자동으로 시작하고, 다음 세트는 사용자가 직접 시작합니다.** 운동을 끄면 세트 없이 휴식 한 번으로 끝납니다.

```mermaid
flowchart TD
    Start{"운동 켜짐?"} -->|아니요| Single["휴식 1회"] --> Ready["종료 준비"]
    Start -->|예| Work["운동"]
    Work -->|만료 또는 수동 완료| Rest{"이번 세트에 휴식이 있나요?"}
    Rest -->|예| Break["자동 휴식"] --> Last{"마지막 세트인가요?"}
    Rest -->|아니요| Last
    Last -->|아니요| Wait["다음 세트 대기"] -->|직접 시작| Work
    Last -->|예| Ready
    Ready -->|종료 확인| Summary["요약"] --> Home["홈"]
```

운동과 휴식을 모두 켜면 마지막 세트의 휴식을 생략할 수 있습니다. 전체 화면과 미니 타이머는 같은 세션을 공유하도록 설계했습니다. 자세한 전이 조건은 [타이머 상태 명세](docs/TIMER_STATE_MACHINE.md)에서 확인할 수 있습니다.

## 코드 품질 및 테스트

`pnpm check:ci`는 타입 검사, 린트, 테스트, 웹 빌드를 순서대로 실행하고 첫 실패에서 중단합니다.

| 명령어 | 내용 |
| --- | --- |
| `pnpm typecheck` | TypeScript 타입 검사 |
| `pnpm lint` / `pnpm lint:fix` | 모듈 참조 규칙과 ESLint 검사 / ESLint 자동 수정 |
| `pnpm format:check` / `pnpm format` | Prettier 검사 / 코드 정렬 |
| `pnpm test` | Node.js 테스트와 Python SQLite 테스트 |
| `node --test tests/bridge.test.mjs` | [Bridge 연결과 재시도·중복 저장 검증](TEST_CASES.md#m0-10) |
| `node --test tests/migration.test.mjs` | DB 재실행과 실패 롤백, 기존 스키마 보존 확인 |
| `python3 tests/verify_p0_sql.py` | SQLite 스키마와 제약 조건만 검사 |
| `pnpm test:ci` | 임시 로컬 Git 저장소에서 정상·실패·복구 시나리오 검증 |
| `pnpm --filter @fitness/mobile run test:bundle` | iOS·Android 개발용 JS 번들을 `apps/mobile/dist/dev/`에 생성 |

모바일 번들 생성 후 기기 설치와 실행은 별도로 확인합니다. 테스트별 결과는 [검증 기록](TEST_CASES.md#runs)에 정리합니다.

## 커밋 메시지 컨벤션

```text
type: subject
```

### Type

- `feat`: 새로운 기능 추가
- `fix`: 버그 수정
- `docs`: 문서 수정
- `style`: 코드 포맷팅, 세미콜론 누락 등 동작에 영향이 없는 변경
- `refactor`: 기능 변경 없이 코드 구조 개선
- `test`: 테스트 코드 추가 또는 수정
- `chore`: 빌드 설정, 패키지 관리 등 기타 작업

### 예시

```text
feat: 타이머 설정 화면 추가
fix: 마지막 세트 종료 후 알림 중복 방지
docs: 모바일 개발 빌드 실행 방법 정리
```

## 관련 문서

- [제품 명세](docs/FITNESS_APP_Development_Spec_v3_12.md) · [화면 스토리보드](docs/UI_STORYBOARD_v3_12.md)
- [아키텍처](AGENTS.md#m0-03-모듈-경계) · [WebView 브리지](docs/WEBVIEW_BRIDGE.md) · [데이터베이스](docs/DATABASE.md) · [SQL 검증 결과](docs/SQL_VALIDATION.txt)
- [저장소 작업 지침](AGENTS.md)
