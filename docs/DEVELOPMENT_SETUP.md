# Fitness Helper 개발 환경 설정

[README 빠른 시작](../README.md#빠른-시작) · [환경 검증 기준](../TEST_CASES.md#m0-01)

macOS의 zsh에서 저장소 루트를 기준으로 진행합니다. 1~2단계는 공통이며, 이후에는 개발 대상에 맞는 단계만 진행하세요.

| 개발 대상 | 설치 순서 |
| --- | --- |
| 웹 | 1 → 2. Docker를 사용할 때만 3 추가 |
| iOS | 1 → 2 → 4 |
| Android | 1 → 2 → 5 |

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

## 2. 워크스페이스 의존성 설치

```bash
pnpm install --frozen-lockfile
pnpm -r list --depth -1
```

목록에 루트 외에 `@fitness/mobile`, `@fitness/web`, `@fitness/shared`가 표시되는지 확인합니다.

웹을 로컬에서 개발할 때는 여기까지 설치하면 됩니다. [웹 실행 방법](../README.md#웹-실행)을 참고하세요.

## 3. 웹용 Docker 환경 설정 (선택)

Docker Desktop 등 Compose가 포함된 환경을 설치하고 Docker 엔진을 시작합니다. 아래 명령으로 Compose 버전과 엔진 연결을 확인합니다.

```bash
docker compose version
docker info
```

컨테이너 시작과 종료는 [Docker 실행](../README.md#docker-실행-선택)을 참고하세요.

## 4. iOS 개발 환경 설정과 앱 설치

1. macOS에 Xcode 26.4 이상을 설치하고 처음 실행할 때 라이선스에 동의합니다.
2. Xcode에서 iOS 시뮬레이터 런타임을 설치하고 iOS 16.4 이상 기기를 준비합니다.
3. CocoaPods가 없다면 Homebrew로 `brew install cocoapods`를 실행합니다.

기본 개발 도구가 Command Line Tools로 지정되어 있다면 현재 터미널에서 Xcode 경로를 설정합니다. Xcode를 다른 위치에 설치했다면 경로를 바꿉니다.

```bash
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
xcodebuild -version
pod --version
```

Xcode와 CocoaPods 버전이 표시되면 iOS 개발 빌드를 설치합니다.

```bash
pnpm --filter @fitness/mobile run ios
```

## 5. Android 개발 환경 설정과 앱 설치

1. Android Studio를 설치합니다. 터미널에서 사용할 JDK가 없다면 Android Studio에 포함된 JDK를 사용할 수 있습니다.
2. SDK Manager에서 Android SDK Platform 37, Platform-Tools, Android Emulator를 설치합니다. 기존 빌드에 사용한 도구는 Build Tools 37.0.0, NDK 27.1.12297006, CMake 3.22.1입니다.
3. Device Manager에서 가상 기기를 만들고 시작합니다.

macOS 기본 설치 경로를 사용하는 경우 아래처럼 설정합니다. Android Studio를 사용자 폴더에 설치했다면 경로를 `$HOME/Applications/Android Studio.app/Contents/jbr/Contents/Home`으로 바꿉니다. 별도 JDK를 사용하면 `JAVA_HOME`에 해당 JDK의 홈 경로를 지정합니다.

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

## 6. 내장 WebView 홈

루트에서 `pnpm bundle:web`을 실행하면 Vite가 생성한 상대 경로의 JS와 CSS를 HTML에 넣어 `apps/mobile/web-build/home.embedded.json`을 만듭니다. Metro가 설정을 읽을 때도 자동 생성하므로 생성 파일은 커밋하지 않습니다. 단일 JS·CSS 구조를 바꾸면 패키징 검사와 테스트도 함께 수정하세요.

WebView는 HTML을 메모리에서 엽니다. `https://fitness-helper.invalid/`는 문서의 기준 주소입니다. 기본 경로와 `#/`만 허용하며 CSP가 번들의 해시와 일치하는 스크립트와 스타일만 허용합니다. 외부 연결과 iframe을 차단하며 Bridge 수신기는 M0-10에서 연결합니다.

[개발 서버 선택 방법](../README.md#웹-실행)에 따라 개발 빌드에서 Vite 연결을 선택할 수 있습니다. 연결 오류가 나면 내장 홈으로 전환합니다. 내장 문서를 열지 못하면 네이티브 오류 화면에서 다시 시도할 수 있습니다.

Android에서는 `apps/mobile/patches/react-native-webview.patch`를 pnpm 설치 시 적용합니다. WebView 14.0.1은 JS 탐색 판단이 지연되면 이동을 허용합니다. 패치는 내장 HTML에 한해 네트워크 로드를 끄고 WebViewClient에서 문서 이동을 거부하며 Chromium의 빈 초기 문서 이력 이벤트를 제외합니다. 패치 변경 후에는 Android 앱을 다시 빌드하세요. 의존성을 업데이트할 때는 패치 적용 여부와 TC-M0-09-01을 재확인하세요.
