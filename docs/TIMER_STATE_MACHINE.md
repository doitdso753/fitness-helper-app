# P0 타이머 상태 머신 · 구현 계약 v3.12-S2

기준: FITNESS_APP_Development_Spec_v3_12.md의 TM-001~014, TS-003/005/006, NT-001~007 및 UI_STORYBOARD_v3_12.md. 본 문서는 v3.12의 TM-014 미니 타이머 표시와 기존 전이의 구현 세부를 정의한다. 설계 제안은 하단에 명시한다. P1/P2의 세트 기록·연장·계획 편집은 별도.

## 1. 상태와 불변식

P0에서는 extended_ms=0을 유지한다. 후속 WK-013은 Native 시계로 만료 전이를 먼저 처리하고 ACTIVE REST에서 now < deadline인 경우에만 연장한다. 만료된 구간 재개와 연장용 구간 추가는 금지한다.

- 준비 화면은 메모리 draft이며 세션을 아직 저장하지 않는다. START_SESSION 성공 시 최초 활성 세션과 구간을 동시에 생성한다.
- `status`: ACTIVE, PAUSED, COMPLETED, DISCARDED. `phase`: PREP, WORK, REST, READY(휴식 없이 다음 세트 대기), REST_TARGET_REACHED(휴식 00:00 대기), READY_TO_FINISH. PAUSED는 기존 PREP/WORK/REST phase를 보존한다. 문서 간 WAITING_NEXT_SET는 READY/REST_TARGET_REACHED의 UI 명칭이다.
- 활성은 ACTIVE 또는 PAUSED(대기 포함)이며 최대 1개. 종료는 COMPLETED(최종 만료 또는 사용자 종료 확인), DISCARDED(사용자 명시 폐기/데이터 삭제 정책). 세션 종료 후 동일 세션 재개 불가.
- 운동 OFF: REST 단 한 구간, currentSet/targetCount=null, finalRestEnabled=false, confirmedCount=elapsedCount=0. 세트 명령과 조회 거부. 운동 ON: 1≤currentSet≤targetCount≤100. 수동 완료(confirmedCount)와 자동 경과(elapsedCount) 별도. 현재 세트 번호는 시작한 세트 번호이며 카운트다운 만료만으로 다음 번호 증가 금지.
- 운동 및 휴식 활성화 시 정수 초 1~86400(제안 범위), 저장 단위 ms. 비활성 시간 null. 양쪽 OFF 불가. 세트 수 기본 4, 마지막 휴식 기본 ON(둘 다 ON인 경우만). 빠른 시작 OFF/REST 90초. 최종 구간 만료 시 자동 종료.
- 유효 휴식: 운동 ON이면 restEnabled && (currentSet < targetCount || finalRestEnabled). 운동 OFF에는 이 계산 사용 금지. 모든 설정은 시작 스냅샷에서 읽는다.
- deadline은 ACTIVE PREP/WORK/REST에만 존재, PAUSED에는 remainingMs>0, 대기/종료에는 둘 다 null. currentIntervalId는 실행/정지 구간에서만 존재. WAIT 상태에서 시간 흐름은 자동 구간 시작을 일으키지 않는다.

## 2. 상태 흐름

```mermaid
stateDiagram-v2
 [*] --> WORK: START_SESSION / 운동 ON, 대기 OFF
 [*] --> PREP: START_SESSION / 대기 ON
 PREP --> WORK: PREP_DEADLINE
 [*] --> REST: START_SESSION / 운동 OFF
 WORK --> REST: COMPLETE_SET 또는 WORK_DEADLINE / 유효 휴식
 WORK --> READY: 완료 또는 만료 / 비마지막, 휴식 없음
 WORK --> READY_TO_FINISH: 완료 또는 만료 / 마지막, 휴식 없음
 REST --> REST_TARGET_REACHED: REST_DEADLINE / 비마지막 운동 세트
 REST --> READY_TO_FINISH: REST_DEADLINE / 단일 휴식 또는 마지막
 REST --> WORK: START_SET / 비마지막, 휴식 skip
 READY --> WORK: START_SET
 REST_TARGET_REACHED --> WORK: START_SET
 READY_TO_FINISH --> [*]: 최종 만료 시 자동 FINISH 또는 수동 종료 확인
```

그림의 START_SET 목적지는 EVERY_SET일 때 PREP다. FIRST_ONLY는 START_SESSION에만 적용한다. PAUSE/RESUME은 PREP/WORK/REST의 status만 바꾼다. 아래 표가 그림보다 우선한다.

[최종 만료](FITNESS_APP_Development_Spec_v3_12.md#구간-만료와-세션-종료-p0)에서 READY_TO_FINISH는 트랜잭션 내부 상태다. 만료 이벤트와 FINISH를 함께 커밋하고 화면에는 완료 결과만 반영한다. 저장 실패 시 두 전이를 모두 롤백한다. 기존 READY_TO_FINISH 세션은 현재 revision의 WORK_DEADLINE 또는 REST_DEADLINE이 확인될 때만 원래 만료 시각으로 종료한다. 수동 완료로 진입한 대기는 유지한다.

| 현재 상태 | 이벤트 | 조건 | 원자적 결과 |
|---|---|---|---|
| 미실행 draft | START_SESSION | 유효 config, 활성 없음 | snapshot + ACTIVE + PREP 또는 WORK 또는 REST + 최초 interval + 예약 의도; 운동 ON currentSet=1, OFF null |
| ACTIVE PREP | PREP_DEADLINE | now≥deadline | PREP ELAPSED, 같은 세트 WORK 시작, 횟수 불변, 원래 deadline 기준으로 복구 |
| ACTIVE WORK | COMPLETE_SET | 현재 interval 일치, deadline 이전 | WORK CONFIRMED, confirmedCount+1, 아래 분기 |
| ACTIVE WORK | WORK_DEADLINE | now≥deadline | WORK ELAPSED, elapsedCount+1, 아래 분기에서 READY_TO_FINISH 도달 시 자동 FINISH |
| ACTIVE REST | REST_DEADLINE | now≥deadline | REST ELAPSED, 비마지막 REST_TARGET_REACHED, 그 외 READY_TO_FINISH → 자동 FINISH |
| ACTIVE REST | START_SET | 운동 ON, 비마지막 | REST SKIPPED, currentSet+1, EVERY_SET이면 PREP, 아니면 WORK 시작 (원자적) |
| ACTIVE READY/REST_TARGET_REACHED | START_SET | 운동 ON, 비마지막 | currentSet+1, EVERY_SET이면 PREP, 아니면 WORK 시작 |
| ACTIVE PREP/WORK/REST | PAUSE | deadline 이전 | elapsed checkpoint, remainingMs 저장, PAUSED, 현재 및 예상 후속 알림 취소 |
| PAUSED PREP/WORK/REST | RESUME | remainingMs>0 | ACTIVE, deadline=now+remainingMs, 예약 재조정 |
| ACTIVE REST/READY/READY_TO_FINISH | UNDO_SET | 아래 undo 조건 충족 | 마지막 수동 완료 무효화 및 WORK 복원 |
| ACTIVE READY_TO_FINISH | FINISH | 최종 구간 만료 | 만료와 같은 트랜잭션에서 원래 deadline으로 COMPLETED, 예약 정리 |
| ACTIVE/PAUSED 전체 | FINISH | 사용자 확인 | 열린 interval CANCELLED, COMPLETED, 종료시각 저장, 모든 예약 취소 |
| 활성/종료 | RESTORE | 앱 시작/복귀 | 시계 및 DB 일관성 확인, 만료 catch-up, 예약 대조, 저장된 상태 반환 |
| 그 외 | 모든 변경 명령 | 조건 불충족 | INVALID_STATE, NO write |

WORK 완료 분기: 유효 휴식→REST, 휴식 없음+비마지막→READY, 휴식 없음+마지막→READY_TO_FINISH. 휴식 시작 기준은 자동 만료 시 WORK deadline, 수동 완료 시 수신 시각. 다음 WORK는 항상 START_SET 수신 시각부터. 마지막 REST 또는 휴식 전용 REST는 skip 버튼 없음(종료 가능).

## 3. 화면/명령 매핑

| 상태 | 주 버튼 | 보조 |
|---|---|---|
| draft | 시작 | 설정, 돌아가기 |
| WORK | 한 세트 끝 | 일시정지, 종료, 세트 목록 |
| REST(운동 ON, 비마지막) | 다음 세트 시작 | 일시정지, 종료, 세트 목록 |
| REST(마지막/휴식 전용) | 일시정지 | 종료; 운동 ON일 때만 세트 목록 |
| READY/REST_TARGET_REACHED | 다음 세트 시작 | 종료, 세트 목록 |
| PAUSED | 재개 | 종료; 운동 ON일 때만 세트 목록 |
| READY_TO_FINISH | 종료 | 운동 ON일 때만 세트 목록 |

종료 확인창·세트 목록·뒤로가기에서 시간은 계속 진행한다. Native 타이머 상태 표시만 갱신하고 설정 draft 및 원본 프리셋 저장과 분리. P0는 +30초/추가 세트/스톱워치 금지. P0 세트 목록은 구간 상태와 계획을 투영하여 계산(테이블 추가 금지), 자동 만료와 수동 완료를 다른 라벨로 구분.

## 4. 명령 처리와 경합

모든 타이머 명령은 Mobile Service의 하나의 직렬 큐를 통과한다. 내부 명령 envelope: `{commandId, type, sessionId?, expectedVersion?, intervalId?, payload}`. START_SESSION은 sessionId 없이, RESTORE는 조회·복구 진입점, WORK_DEADLINE/REST_DEADLINE은 스케줄러 생성 전용. 나머지 변경은 sessionId, expectedVersion 필수, 실행 구간에 대한 명령은 intervalId 필수. 시각은 UI 입력 대신 Clock Adapter에서 취득한다.

1. 명령 구조 검증, 동일 commandId의 성공 영수증 조회: 동일 정규화 payload/타입 해시이면 원래 결과, 다르면 CONFLICT. 만료 명령 ID는 session/interval/phase deadline generation으로 결정적으로 생성(UUID v5 등).
2. 단일 DB 트랜잭션에서 실제 상태 조회 후 예정된 deadline이 이미 지났다면 먼저 catch-up을 수행한다(별도 결정적 이벤트 영수증). stale 수동 명령은 CONFLICT와 최신 상태를 반환; 자동 만료 후 수동 확정으로 소급하지 않는다. exact deadline은 만료 우선. FINISH 확인은 최신 상태로 다시 확인할 필요가 있는 경우 UI에 안내한다.
3. expectedVersion, intervalId 및 상태 guard 확인. 이전 세션의 콜백이나 정지 전에 생성된 만료 콜백은 no-op. 예약 callback은 예상 deadline/generation 일치 필요.
4. 다음 상태 계산, 현재 구간 닫기/새 구간 생성, revision+1, counts, event receipt 및 알림 desired jobs를 같은 트랜잭션에 반영. currentIntervalId 변경과 FK는 커밋 전 충족. rollback 시 성공 응답/OS 알림 실행 금지.
5. 커밋 이후 Native store/Bridge 변경 이벤트 및 OS 작업 처리. 화면 interval tick은 DB에 쓰지 않는다. 읽기 시 복구를 먼저 실행. DB 쓰기 실패는 입력 유지·재시도 및 화면 동기화; 저장되지 않은 전이를 성공으로 표시하지 않는다.

### Undo (P0 기존 기능의 범위 구체화)
- 마지막 WORK가 수동 CONFIRMED이고 같은 세트의 다음 운동이 시작되지 않았으며 REST 만료 전 또는 휴식 생략 직후 READY/READY_TO_FINISH이면 허용. 자동 ELAPSED, PAUSED, REST_TARGET_REACHED, 종료 이후는 거부. UI는 허용될 때만 노출(기존 완료 취소 요구의 좁은 해석).
- 완료 시의 WORK 잔여를 이벤트에 기록. undo 시 기존 CONFIRMED interval 및 연결 REST가 있으면 VOIDED(원본 이벤트 보존), confirmedCount-1, 같은 currentSet에서 새 WORK attempt를 만들고 완료 시점 잔여만큼 재개한다. 이미 지난 휴식을 운동 실측값으로 추가하지 않는다. 이후 새 WORK의 planned_ms는 원래 계획, elapsed_ms는 완료 직전 누적값으로 시작. deadline=now+잔여. old jobs 취소, 새 jobs 생성. attempt로 중복 구간 허용 범위를 제한. READY_TO_FINISH는 자동 경과로 도달한 경우 취소 불가.

## 5. Clock 및 복구

Clock 인터페이스는 nowWallMs(), nowMonotonicMs(), continuityToken()을 제공(플랫폼에서 신뢰할 수 없으면 null). 실행 중 같은 monotonic epoch에서는 elapsed를 monotonic 기준으로 계산, wall deadline은 알림 예약/프로세스 복구를 위한 투영이다. 앱 resume/백그라운드 진입, pause, transition에 wall/mono pair 저장. 시각 차이(벽시계와 monotonic 차이 2초 초과, 제안) 감지 시 monotonic이 신뢰되면 남은 시간 보존 및 wall deadline 재계산 후 알림 조정. 시간대 변경만으로 epoch 시간이 바뀌지 않으면 정상 처리.

프로세스 재시작 시 동일 epoch가 확인되면 monotonic 우선, 확인 불가하면 저장된 wall deadline으로 복구하되 역행 시계 또는 신뢰할 수 없는 시각 이상이 발견되면 자동 확정/예약 중단하고 사용자에게 재개 또는 종료 확인(마지막 저장 잔여 기준으로 재개). 일반적인 프로세스 종료/재부팅에서 monotonic 연속성을 확인 못 하는 경우 wall 기반 복구가 근사값임을 문서화. 시계 변경을 모든 상황에서 검출한다고 보장 금지. PAUSED 복구는 remainingMs 그대로. 늦은 복귀 시 45s/90s에서 t=65s 복귀→REST 70s, t=140s→비마지막은 REST_TARGET_REACHED, 마지막 휴식이면 COMPLETED. 과거 사전/종료 알림을 일괄 재생하지 않는다.

## 6. 알림 outbox

- 실행 구간의 pre(설정된 경우, 미래에만)·end 및 유효한 예상 REST의 pre/end만 예약. 다음 WORK는 예약하지 않는다. logical key = set/phase/kind, 휴식 전용 set=none. generation은 예약 계획 revision. 자동 WORK→REST 때 기존 예상 REST 예약이 동일하면 재사용, 수동 완료/skip/pause/undo/finish/clock 조정 시 이전 generation 취소 및 필요한 예약만 생성.
- DB desired=SCHEDULE/CANCEL과 OS 상태는 분리. commit 후 scheduler 실행, 안정적 ID를 쓸 수 있으면 사용하고 OS 예약 metadata에 sessionId/key/generation을 저장. 지원되지 않을 경우 목록 대조로 중복 예약 제거; DB/OS가 원자적이지 않으므로 crash window 및 OS 이미 전달한 알림의 완전 취소/정확히 한 번 재생은 보장 불가. 앱 재개 시 대조 및 과거 due job EXPIRED. 예약 실패는 상태 FAILED, 오류·retryAt 기록; 타이머 계속 진행.
- 포그라운드 앱 재생과 OS 표시 중 한 경로를 선택하고 논리 키별 중복 억제. 0% 및 소리/음성 OFF는 OS 무음 옵션/채널, 음성/진동/DND는 OS 제약 존중. 실제 알림 예약 정확도와 권한 제약은 양 플랫폼 실기기 검증. 프리셋 및 전역 변경은 현재 snapshot에 영향 없음.

## 7. 구현 수용 체크

- 휴식 전용 시작→만료→종료, 세트 명령 거부; 운동 ON 1/3/100세트, 휴식 OFF/마지막 ON/OFF. 3세트 45/90초 설정합 405초/315초. 수동 대기 제외.
- fake clock으로 exact deadline 경합, 중복 command, pause 직전/후, undo 후 재실행, skip, 복귀 20초/휴식까지 경과, 시계 역행, 저장 실패 및 outbox 재시도. 두 번째 세션 시작 거부. 단위 테스트는 sleep에 의존하지 않는다.

구현 세부 결정(사용자 요구 추가 아님): 1~86400초 상한, 만료 우선, undo 허용 범위, 확인창 계속 진행, clock 이상 2초 기준, 명령 영수증/outbox 구체화. 플랫폼 검증에서 변경이 필요하면 명세/ADR을 함께 수정한다.

## 8. TM-014 Native Root 미니 타이머
TIMER-03은 동일 sessionId/revision의 projection으로 신규 phase/event/DB/OS job을 만들지 않는다. 전체 화면이 숨겨져 있고 ACTIVE/PAUSED일 때만 표시(대기·종료 준비 포함). PREP/WORK/REST에서 PAUSE, PAUSED에서 RESUME만 허용; 그 외 복귀만. 기존 commandId/version/intervalId guard와 복구 우선 적용. 화면 전환·WebView reload는 상태 전이 없음. 종료/폐기 후 숨김. AppState active 복귀 시 RESTORE 완료 후 표시; 외부 overlay/Live Activities/foreground-service 상시 표시는 제외. fake clock + 실제 양 OS에서 mini/full 일치, reload/오류, pause/resume, 00:00 대기, 종료, 중복 명령 및 백그라운드 복귀 검증.
