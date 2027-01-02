# WebView Bridge · P0 상세 계약 v3.12-S2

P0 WebView는 일반 화면만 담당한다. Native에서 타이머를 실행하고 Service/Repository가 상태 변경을 소유한다. 기존 v3.12의 `PRESET_CREATE` 등 축약 표기는 설명용이며, 실제 wire type은 아래 `TIMER_PRESET_*`만 사용한다. 버전 1, UTF-8 JSON. 전체 P0 계약 중 M0-10과 M0-13에서 활성화한 범위는 아래와 같다.

Bridge의 행 식별자(id, sessionId, intervalId, presetId 등)는 기존 UUID 문자열이다. Repository에서 DB의 uuid와 매핑하고 내부 정수 PK와 FK는 전송하지 않는다.

### M0-10 구현 범위

- 일반 앱은 내장 홈에서만 `SETTINGS_GET`을 허용한다. 설정을 검증해 테마를 반영하고 운동 전 대기 설정을 포함한 DTO를 전달한다. 권한 조회 연동 전에는 두 권한 모두 `UNKNOWN`이다. 개발 서버와 독립 웹 실행에는 Native 채널을 열지 않는다.
- 앱 초기화 단계에서 SQLite를 준비한다. Native는 신뢰한 문서의 로드가 끝나고 조회 연결이 준비되면 `APP_READY`를 보낸다. Web은 이벤트 도착 여부와 관계없이 리스너 등록 후 조회한다. 요청당 5초가 지나거나 `BUSY`를 받으면 최초 조회만 최대 3회 재시도한다. 대기는 200·400·800ms이며 준비 신호가 오면 남은 대기를 끝낸다.
- 요청·응답·이벤트는 UTF-8 64 KiB 이내다. React Native WebView의 문자열 postMessage를 사용한다. iOS는 최상위 문서만 허용한다. Android는 최상위 프레임과 내장 출처를 확인하고 송신 프레임을 확인할 수 없는 구형 채널은 사용하지 않는다. 로딩 중에는 설정을 전달하지 않으며 이전 문서의 응답을 새 문서로 보내지 않는다.
- `SETTINGS_UPDATE`는 중복 명령 통합 시험에서만 저장 처리기를 주입한다. 설정 버전 비교와 성공 영수증 저장은 한 트랜잭션에서 수행한다. 일반 앱의 설정 변경, 권한 처리, 타이머·프리셋 명령은 해당 후속 작업에서 연결한다.

### M0-13 설정 상태와 조회 캐시

- Native 서비스는 SQLite에서 읽은 설정을 Zustand에 반영한다. 이전 revision의 지연 응답은 무시한다. 첫 조회 이후 설정이 변경되면 준비된 문서에만 `SETTINGS_CHANGED`를 보낸다. 저장 경로에서는 커밋 이후에만 상태를 반영한다.
- WebView 문서별 TanStack Query 클라이언트가 `['settings']`에 조회 결과를 보관한다. 오프라인에서도 조회하며 최초 연결의 재시도는 Bridge만 담당한다. 재열기와 포그라운드 복귀 시 설정을 다시 읽는다. 웹 저장소에 영속화하거나 주기적으로 조회하지 않는다.
- 이미 적용한 revision의 힌트는 무시한다. 조회 도중 새 변경이 도착하면 이전 응답을 적용하기 전에 재조회한다. `DATA_RESET_COMPLETED` 수신 시 비활성 캐시를 제거하고 활성 조회를 초기화한다. 초기화 명령과 설정 저장 UI는 M1 범위다.

## 1. 공통 envelope

```ts
type UUID = string; // UUID syntax
// ISO UTC with millisecond precision, all dates strings
type ISODate = string;
type ErrorCode = 'VALIDATION_ERROR' | 'UNSUPPORTED_VERSION' | 'UNKNOWN_TYPE' |
  'NOT_FOUND' | 'ACTIVE_SESSION_EXISTS' | 'CONFLICT' | 'INVALID_STATE' |
  'PERMISSION_DENIED' | 'BUSY' | 'STORAGE_ERROR' | 'INTERNAL_ERROR' | 'TIMEOUT';
type Request<T extends string, P> = {
  version: 1; requestId: UUID; type: T; payload: P;
};
type ErrorBody = {code: ErrorCode; message: string; retryable: boolean;
  fieldErrors?: Record<string, string[]>; currentRevision?: number};
type Response<T> =
  | {version: 1; requestId: UUID; ok: true; data: T}
  | {version: 1; requestId: UUID; ok: false; error: ErrorBody};
```

requestId는 transport 상관관계(재시도 시 신규 ID); commandId는 성공 mutation의 idempotency key(재시도 시 유지). expectedVersion은 entity revision, expectedListRevision은 활성 목록 fingerprint. Native에서 requestId/type/payload 검증 후에만 handler 실행. 수신 64KiB 제한(제안), 응답·이벤트 크기 초과 시 chunking을 임의 추가하지 말고 오류 및 목록 pagination 설계 검토. unknown fields는 reject. 수치 coercion 금지. 응답 payload 및 이벤트도 strict Zod schema로 검증. malformed JSON/requestId 없음은 로그에 제한적으로 남기고 무응답; 유효 requestId이면 오류 응답. 오류 메시지는 한국어 UI용, raw SQL/stack/절대 경로/민감 데이터 포함 금지.

## 2. 공통 DTO 및 검증 기준

```ts
interface NotificationSettings {
  soundEnabled: boolean; vibrationEnabled: boolean; voiceEnabled: boolean;
  notificationVolumePercent: number; // 0..100, multiples of 5
  preAlertSeconds: 0 | 3 | 5 | 10;
}
interface TimerConfig {
  prepMode: 'OFF' | 'FIRST_ONLY' | 'EVERY_SET'; prepDurationMs: number | null;
  workMode: 'OFF' | 'COUNTDOWN'; workDurationMs: number | null;
  restEnabled: boolean; restDurationMs: number | null;
  targetCount: number | null; finalRestEnabled: boolean;
  notificationSettings: NotificationSettings;
}
interface Preset {
  id: UUID; name: string; config: TimerConfig; sortOrder: number; // 활성 목록에서 1부터 시작하는 정수
  revision: number; createdAt: ISODate; updatedAt: ISODate;
}
interface Settings {
  revision: number; quickTimer: TimerConfig; theme: 'SYSTEM' | 'LIGHT' | 'DARK';
}
interface TimerState {
  sessionId: UUID; presetId: UUID | null; presetName: string | null;
  config: TimerConfig; revision: number;
  status: 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'DISCARDED';
  phase: 'PREP' | 'WORK' | 'REST' | 'READY' | 'REST_TARGET_REACHED' | 'READY_TO_FINISH';
  currentSet: number | null; currentIntervalId: UUID | null;
  confirmedCount: number; elapsedCount: number;
  deadlineMs: number | null; remainingMs: number | null;
  observedAtMs: number; startedAt: ISODate; completedAt: ISODate | null;
}
interface PermissionState {
  notifications: 'GRANTED' | 'DENIED' | 'UNDETERMINED' | 'UNKNOWN';
  exactAlarm: 'AVAILABLE' | 'UNAVAILABLE' | 'NOT_APPLICABLE' | 'UNKNOWN';
}
type PresetList = {items: Preset[]; listRevision: string};
```

TimerState.remainingMs는 조회 시 계산한 현재 잔여(ms), running/paused일 때 0 이상, 대기/종료는 null. DB remaining_ms는 paused에만 존재. 시계 보정이 필요하면 Native에서 확인 UI를 표시하고 해결 전 조작 제한. TimerState는 Web 홈 상태/이어하기용이며 Web에서 countdown state machine을 구현하지 않는다.

### Zod schema 구현 기준 (코드 예시)

```ts
import { z } from 'zod';
const duration = z.number().int().min(1000).max(86400000).multipleOf(1000);
const notification = z.object({
  soundEnabled: z.boolean(), vibrationEnabled: z.boolean(), voiceEnabled: z.boolean(),
  notificationVolumePercent: z.number().int().min(0).max(100).multipleOf(5),
  preAlertSeconds: z.union([z.literal(0), z.literal(3), z.literal(5), z.literal(10)])
}).strict();
export const timerConfigSchema = z.object({
  prepMode: z.enum(['OFF','FIRST_ONLY','EVERY_SET']), prepDurationMs: duration.nullable(),
  workMode: z.enum(['OFF','COUNTDOWN']), workDurationMs: duration.nullable(),
  restEnabled: z.boolean(), restDurationMs: duration.nullable(),
  targetCount: z.number().int().min(1).max(100).nullable(),
  finalRestEnabled: z.boolean(), notificationSettings: notification
}).strict().superRefine((v, ctx) => {
  const on = v.workMode === 'COUNTDOWN';
  const issue = (path: string, message: string) => ctx.addIssue({code:'custom',path:[path],message});
  if ((!on && v.prepMode !== 'OFF') || (v.prepMode === 'OFF') !== (v.prepDurationMs === null)) issue('prepDurationMs','운동 전 대기 설정을 확인하세요.');
  if (!on && !v.restEnabled) issue('restEnabled','운동 또는 휴식을 활성화하세요.');
  if (on !== (v.workDurationMs !== null)) issue('workDurationMs','운동 활성화와 시간이 일치해야 합니다.');
  if (on !== (v.targetCount !== null)) issue('targetCount','운동 ON일 때만 세트 수가 필요합니다.');
  if (v.restEnabled !== (v.restDurationMs !== null)) issue('restDurationMs','휴식 활성화와 시간이 일치해야 합니다.');
  if (v.finalRestEnabled && !(on && v.restEnabled)) issue('finalRestEnabled','운동·휴식 모두 ON일 때만 가능합니다.');
});
```

UI draft 정규화(OFF duration/target null, finalRest false) 후 strict DTO 제출. Native는 잘못된 DTO를 묵시 보정하지 않고 reject. 이름 trim 1~50 Unicode code points(SQLite length와 일치); UUID 형식/UTC/epoch ms safe integer/revision nonnegative integer 검증. hash는 64자 lower-case hex. JSON 응답 데이터는 공유 schema로 parse. Zod 버전은 M0에서 확정, 위 예시는 설치된 버전에 맞게 typecheck한다. 아래 요청·응답 table의 각 shape를 별도 strict schema로 구현하고 type별 discriminated union 및 typed dispatcher 생성.

## 3. 명령 목록 (Web → Native)

`{}`는 strict empty object, `Mutation={commandId:UUID}`, `Versioned=Mutation & {expectedVersion:number}`. 모든 mutation은 full payload, 누락 필드/unknown 거부. 결과 success envelope의 data 타입이다.

| type | payload | data | 오류/정책 |
|---|---|---|---|
| SETTINGS_GET | {} | {settings:Settings, permissions:PermissionState} | DB 준비 전 BUSY |
| SETTINGS_UPDATE | Versioned & {quickTimer:TimerConfig, theme:Settings['theme']} | {settings:Settings} | CONFLICT 시 초안 유지·재조회, 활성 snapshot 불변 |
| TIMER_PRESET_LIST | {} | PresetList | active rows만, 순서 정렬 |
| TIMER_PRESET_GET | {id:UUID} | {preset:Preset} | 삭제/없음 NOT_FOUND |
| TIMER_PRESET_CREATE | Mutation & {name:string, config:TimerConfig} | {preset:Preset, listRevision:string} | trim, UUID Native 생성, 마지막 순서 |
| TIMER_PRESET_UPDATE | Versioned & {id:UUID, name:string, config:TimerConfig} | {preset:Preset,listRevision:string} | NOT_FOUND/CONFLICT |
| TIMER_PRESET_COPY | Versioned & {id:UUID} | {preset:Preset,listRevision:string} | 원본 revision 검증, 신규 UUID |
| TIMER_PRESET_DELETE | Versioned & {id:UUID} | {id:UUID,listRevision:string} | UI 삭제 확인, soft delete |
| TIMER_PRESET_REORDER | Mutation & {ids:UUID[],expectedListRevision:string} | PresetList | 활성 ID 전부 정확히 1회 포함, CONFLICT |
| TIMER_OPEN | Mutation & {presetId:UUID\|null} | {route:'TIMER-01',activeSessionId:UUID\|null} | 활성 있으면 ACTIVE_SESSION_EXISTS; 이어하기/종료 선택은 Native |
| TIMER_STATE_GET | {} | {active:TimerState\|null} | 복구 후 조회, terminal 제외 |
| NOTIFICATION_PREVIEW | {settings:NotificationSettings} | {played:boolean, reason:'PLAYED'\|'MUTED'\|'BUSY'} | 1회 앱 내 알림음, 설정 저장 없음, 활성 알림 중 BUSY |
| NOTIFICATION_PERMISSION_OPEN | {} | {permissions:PermissionState} | Native 권한 안내/OS 설정 열기, 복귀 시 재조회; OS 설정 변경 자동 보장 금지 |
| DATA_RESET | Mutation | {reset:true} | Native 명시 재확인, 취소 PERMISSION_DENIED, 알림 취소 확인 후 논리 삭제 및 기본 설정 생성 |

TIMER_OPEN은 draft route 이동이며 START_SESSION과 별개. commandId는 현재 Native process/route 단위 중복 navigation 방지용(영속 receipt 생략); 동일 route가 이미 열린 경우 재실행하지 않고 현재 route를 반환, 프로세스 재시작 시 실제 상태 재조회. 나머지 영속 mutation은 DB receipt. 알림 preview/permission은 부수효과 요청으로 timeout 시 자동 재시도 금지. DATA_RESET은 이전 receipt 논리 삭제 후 최소 reset receipt만 활성 상태로 보존, 새 명령은 새 UUID. 브라우저 직접 링크로 Native 명령 실행 불가. TIMER_OPEN 활성 예외에서 기존 활성 세션으로 이동할 수 있는 Native UI 제공, 새 세션 자동 생성 금지.

### 예시

```json
{"version":1,"requestId":"b2261a47-8c43-4514-9bc4-4de0e3a73b80","type":"TIMER_PRESET_CREATE","payload":{"commandId":"8eb839b6-4c1e-4af2-a22b-71153dd8b221","name":"휴식 90초","config":{"prepMode":"OFF","prepDurationMs":null,"workMode":"OFF","workDurationMs":null,"restEnabled":true,"restDurationMs":90000,"targetCount":null,"finalRestEnabled":false,"notificationSettings":{"soundEnabled":true,"vibrationEnabled":true,"voiceEnabled":false,"notificationVolumePercent":100,"preAlertSeconds":0}}}}
```

```json
{"version":1,"requestId":"b2261a47-8c43-4514-9bc4-4de0e3a73b80","ok":false,"error":{"code":"CONFLICT","message":"설정이 변경되었습니다. 다시 확인해주세요.","retryable":false,"currentRevision":2}}
```

## 4. Native 내부 명령 (Bridge allowlist 제외)

START_SESSION(config,presetId?,presetName?)는 Native에서만 시작; 활성 DB 재확인, 원본 프리셋의 존재 및 저장된 이름을 검증하고 draft 임시 config 스냅샷 사용. START_SET, COMPLETE_SET, PAUSE, RESUME, FINISH, UNDO_SET, WORK_DEADLINE, REST_DEADLINE, RESTORE는 TIMER_STATE_MACHINE.md의 guard 적용. Web 요청에 type을 추가하거나 임의 command forwarding 금지. P1/P2 이후 EXTEND_REST, workout CRUD 등 별도 버전 계약 확장.

## 5. Native → Web 이벤트

```ts
type BridgeEvent =
 | {version:1; event:'APP_READY'; payload:{protocolVersion:1}}
 | {version:1; event:'TIMER_STATE_CHANGED'; payload:{entity:'timerSession'; ids:UUID[]; revision:number}}
 | {version:1; event:'TIMER_PRESETS_CHANGED'; payload:{entity:'timerPreset'; ids:UUID[]; listRevision:string}}
 | {version:1; event:'SETTINGS_CHANGED'; payload:{entity:'settings'; revision:number}}
 | {version:1; event:'DATA_RESET_COMPLETED'; payload:{entity:'all'}};
```

Web listener 등록 완료 후 `SETTINGS_GET`을 최초 요청으로 사용; Native는 WebView load 완료 + DB ready 시 APP_READY 발행, race로 이벤트 놓쳐도 client가 bounded retry로 SETTINGS_GET 성공 후 handshake 완료 처리. unsupported version은 fallback/release 오류. 이벤트는 commit 이후 invalidate 힌트, 업무 데이터 전달이 아니다. TanStack Query keys `['settings']`, `['timer','state']`, `['timer','presets']`, `['timer','preset',id]`. event별 invalidate, settings/list reload 및 foreground 복귀 시 재조회. reset 시 모든 P0 cache 제거. 늦거나 중복 이벤트는 안전하게 재조회, 순서나 이벤트 수신 보장에 의존하지 않는다. per-second event 금지.

## 6. 전송·보안·장애 정책

- Web→Native는 react-native-webview message channel, Native→Web은 안전하게 JSON 문자열을 인코딩한 전용 message receiver. 임의 payload를 JavaScript 소스/HTML로 연결하지 않는다. 실제 OS별 메시지 방식은 M0 검증. 한 번만 listener 등록하고 unmount 시 cleanup; requestId pending map, 중복 응답 무시.
- 내장 정적 자산의 실제 Android/iOS URI/origin과 release allowlist를 M0에서 검증; file origin이 null인 플랫폼에서는 정확히 허용된 local asset 경로/최상위 문서와 navigation 상태를 함께 검사하고 외부 URL/iframe/new window/원격 script 차단. payload의 origin 필드는 신뢰하지 않는다. WebView가 신뢰된 문서가 아니면 모든 명령 거부. release에서 개발 서버 origin 허용 금지, HTTPS 외부 자원/네트워크 의존성 없음. CSP 등 지원 범위 검증.
- 일반 요청 5초 timeout(제안), Native 권한/삭제 확인은 60초(제안) 후 UI 재조회; timeout은 실행 취소를 뜻하지 않는다. mutation은 동일 commandId+동일 payload로 사용자가 재시도, 새 requestId 사용. 응답 유실 후 receipt replay가 원래 결과를 반환하면 최신 query invalidate. UI pending 중 중복 클릭 차단; timeout 시 draft 보존. Native DB/Bridge 오류를 Web에 raw 예외로 전달하지 않는다.
- 오류별 처리: validation→field 안내; not found→목록 갱신; conflict→최신값 표시 후 재편집; active→Native 이어하기/종료 확인; permission denied→기능 가능한 범위 유지; storage/internal/busy/timeout→실패/불확실성 표시 및 재조회; unsupported/unknown→호환 오류 및 fallback. Web 로딩 실패 시 Native 빠른 시작/이어하기 제공. 네트워크 필요 없음.

## 7. 확인 기준

양방향 schema mismatch/unknown command/unsupported version/oversize/untrusted origin 거부, 정상 CRUD, receipt replay 및 다른 payload conflict, reorder stale revision, 활성 중 프리셋 수정/삭제 snapshot 불변, 앱 복귀 cache invalidate, timeout 후 중복 저장 없음, WebView 실패 Native 타이머, 권한 거부 및 preview 중복 차단, reset 확인/실패 복구. 실제 Native/Web handler·Zod package 설치·실기기 통신은 후속 구현 단계에서 검증한다.

설계 세부 결정: 기존 화면의 미리 듣기/권한/전체 삭제를 명시적 Bridge 명령으로 정의(새 사용자 기능 아님), version=1, timeout/크기 제한, 오류 코드, 전체 config update, 목록 fingerprint. 기술 검증에 따라 조정 시 문서/테스트 동시 변경.

## 8. TM-014 Native mini (P0)
wire v1 명령/DTO 변경 없음. Native Root가 TimerService/store 직접 구독하며 매초 Bridge 이벤트 없음. 기존 TIMER_STATE_GET은 Web 홈 복귀/조회용; 미니 타이머는 Native 내부 PAUSE/RESUME만 호출, 같은 sessionId 화면으로 이동. P2 ROUTINE_TIMER_EDITOR_OPEN 및 결과 이벤트는 v3.12 개발 명세의 후속 계약 후보이며 P0 allowlist에 추가하지 않는다.
