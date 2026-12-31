# Fitness Helper 개발 환경 설정

[README 빠른 시작](../README.md#빠른-시작) · [환경 검증 기준](../TEST_CASES.md#m0-01)

웹만 개발한다면 공통 도구를 설치하고 웹 실행까지 확인하면 됩니다. 모바일은 개발할 플랫폼의 설정만 추가하세요. 아래 명령은 macOS의 zsh와 저장소 루트를 기준으로 합니다.

## 개발 환경 기준

M0-01에서 결정한 도구 버전과 최소 지원 OS입니다. 확인 근거는 2026-12-30 기준입니다.

| 대상 | 선택 | 근거 |
| --- | --- | --- |
| Node | 24.11.1 | 호스트 node -v 결과 |
| pnpm | 10.34.10 | npm view pnpm@10에서 배포 확인. [Node 24 지원](https://pnpm.io/installation#compatibility) |
| iOS | 16.4 이상 | Xcode 26.4 이상. 설치된 27.3은 버전 조건 충족 |
| Android | 7 이상, compile 37, target 36 | macOS 기본 경로에서 SDK와 adb 확인 |

## 1. 공통 도구 설치

### Node.js와 pnpm

Node.js 버전은 [`.nvmrc`](../.nvmrc), pnpm 버전은 [`package.json`](../package.json)의 `packageManager`에 맞춥니다. nvm이 설치되어 있다면 다음 명령으로 프로젝트 버전을 선택합니다.

```bash
nvm install
nvm use
node -v
```

nvm을 사용하지 않는 경우 Node.js 24.11.1을 설치하고 `node -v`가 `v24.11.1`을 출력하는지 확인합니다.

pnpm이 없다면 npm으로 저장소의 `.tools`에 설치합니다. 기존에 pnpm 10.34.10을 사용 중이라면 이 단계는 건너뛰세요.

```bash
npm install --prefix .tools pnpm@10.34.10
export PATH="$PWD/.tools/node_modules/.bin:$PATH"
pnpm -v
```

새 터미널에서 프로젝트 전용 pnpm을 사용하려면 저장소 루트에서 위 `export PATH` 명령을 다시 실행합니다.

### Python 3

`pnpm test`와 `pnpm check:ci`는 Python의 SQLite 모듈을 사용합니다. Python 3이 없다면 macOS용 Python 3 설치 프로그램이나 Homebrew의 `brew install python`으로 설치합니다.

```bash
python3 --version
python3 -c "import sqlite3; print(sqlite3.sqlite_version)"
```

### 워크스페이스 의존성

```bash
pnpm install --frozen-lockfile
pnpm -r list --depth -1
```

목록에 루트 외에 `@fitness/mobile`, `@fitness/web`, `@fitness/shared`가 표시되는지 확인합니다.

## 2. 웹 실행과 빌드 확인

`pnpm dev:web`을 실행하고 [개발 화면](http://127.0.0.1:5173/#/)에서 타이머 아이콘과 Fitness Helper 제목을 확인합니다. Ctrl+C로 서버를 종료합니다.

`pnpm build:web`은 배포 파일을 생성하고 HTML의 JS·CSS 상대 경로를 검사합니다. 서버를 끈 상태에서 `apps/web/dist/` 폴더 전체를 유지한 채 `index.html`을 브라우저로 열어 같은 화면이 표시되는지 확인합니다. 모바일 WebView의 오프라인 동작은 [테스트 목록](../TEST_CASES.md)의 TC-M0-09-01에서 별도로 검증합니다.

### Docker로 실행하기 (선택)

Docker Desktop 등 Compose를 포함한 환경을 설치하고 Docker 엔진을 시작합니다. 로컬 Vite 서버와 Docker는 모두 5173 포트를 사용하므로 한 번에 하나만 실행합니다.

```bash
docker compose version
docker compose up -d --build web
```

접속 주소는 로컬 실행과 같습니다. 컨테이너의 의존성은 호스트와 분리됩니다. 패키지나 Vite 설정을 변경하면 위 명령으로 이미지를 다시 빌드합니다. 종료할 때는 `docker compose down`을 실행합니다.

## 3. iOS 개발 빌드

1. macOS에 Xcode 26.4 이상을 설치하고 처음 실행할 때 라이선스에 동의합니다.
2. Xcode에서 iOS 시뮬레이터 런타임을 설치하고 iOS 16.4 이상 기기를 준비합니다.
3. CocoaPods가 없다면 Homebrew로 `brew install cocoapods`를 실행합니다.

기본 개발 도구가 Command Line Tools로 지정되어 있다면 현재 터미널에서 Xcode 경로를 설정합니다. Xcode를 다른 위치에 설치했다면 경로를 바꿉니다.

```bash
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
xcodebuild -version
pod --version
pnpm --filter @fitness/mobile run ios
```

## 4. Android 개발 빌드

1. Android Studio를 설치합니다. 터미널에서 사용할 JDK가 없다면 Android Studio에 포함된 JDK를 사용할 수 있습니다.
2. SDK Manager에서 Android SDK Platform 37, Platform-Tools, Android Emulator를 설치합니다. 기존 빌드에 사용한 도구는 Build Tools 37.0.0, NDK 27.1.12297006, CMake 3.22.1입니다.
3. Device Manager에서 가상 기기를 만들고 시작합니다.

macOS 기본 설치 경로를 사용하는 경우 아래처럼 설정합니다. 별도 JDK를 사용하면 `JAVA_HOME`에 해당 JDK의 홈 경로를 지정합니다.

```bash
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
export ANDROID_HOME="$HOME/Library/Android/sdk"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
java -version
adb devices
```

Java 버전이 출력되고 에뮬레이터 상태가 `device`로 표시되면 개발 빌드를 설치합니다.

```bash
pnpm --filter @fitness/mobile run android
```

Android 17(API 37) 에뮬레이터에서 개발 앱이 Metro에 연결되지 않으면 시험 앱의 로컬 네트워크 권한(`ACCESS_LOCAL_NETWORK`)을 확인합니다. 기존 테스트에서는 권한을 허용하고 Metro가 실행 중인 상태에서 앱을 다시 시작해 연결했습니다.

## 5. 설치 후 실행과 검증

개발 빌드가 설치된 기기에서 앱을 다시 열 때는 `pnpm dev:mobile`로 Metro를 시작합니다. 첫 화면에 Fitness Helper가 표시되는지 확인합니다.

`pnpm check:ci`로 타입 검사, 린트, Node.js 및 SQLite 테스트, 웹 빌드를 실행합니다. 모바일 기기 설치와 실행은 이 명령에 포함되지 않습니다.
