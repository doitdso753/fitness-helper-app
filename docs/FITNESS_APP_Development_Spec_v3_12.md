# 헬스 관리 앱 개발 기능 명세서 v3.12 (Codex 전달용)

2026-12-13 · 최신 통합본 · 한국어 · iOS / Android

본 문서는 기존 PRD 및 v2.0~v3.11 명세를 대체한다. 동봉 UI_STORYBOARD_v3_12.md / .pptx의 화면 ID와 연결한다. 충돌 시 본 문서의 정책을 우선한다. P0만 MVP 출시 범위이며 P1~P4는 단계별 승인 후 구현한다. 서비스명은 임시 Fitness Helper.

## 제품 정의와 MVP 범위
기록에 쓰는 시간을 줄이고 운동에 집중하게 한다. P0만 첫 출시(MVP) 범위다.

| 단계 | 제품 범위 | 출시/완료 기준 |
|---|---|---|
| P0 | 단독 통합 타이머 | 홈→타이머→운동/휴식 반복→종료, 타이머 목록 CRUD·동일 설정 반복 횟수 설정·설정·알림·진행 복구·Native 미니 타이머 |
| P1 | 운동 기록 | 운동 선택, 자유 운동, 세트 기록, 이전 값 불러오기, 이력 CRUD, 백업/복원 |
| P2 | 루틴 기록 | 루틴 생성·수정·복사·삭제·실행, 계획 스냅샷, 기록으로 루틴 만들기 |
| P3 | 데이터 분석 및 추천 | PR·볼륨·성장 그래프·부위별 통계·로컬 운동 추천·점진적 과부하 제안 |
| P4 | 인바디·AI | 체성분 직접 입력·OCR·분석·AI 추천 및 통합 분석 |

- P0의 완료 횟수/시간/현재 세션 상태 저장은 타이머 운영을 위한 데이터이며 운동 종목·중량·횟수 기록 및 기록 목록은 P1이다. P0 종료 시 요약(전체 시간, 운동 ON일 때만 구간/수동 완료 횟수)만 표시하고 홈으로 복귀한다. 과거 기록 UI 없음.
- P0에는 홈/타이머 목록 및 편집/설정/복구/Native 미니 타이머와 필요한 인프라만 포함한다. 기록/루틴/추천 등 미구현 메뉴·버튼·테이블·빈 패키지는 생성하지 않는다.
- P1의 이전 실제값 불러오기는 단순 조회이며 P3의 추천 순위·분석과 구분한다. P2에서 루틴별 계획값과 과거값 우선순위를 확장한다.
- 러닝·클라이밍·웨어러블·클라우드 동기화는 사용자 지정 5단계 범위 밖의 별도 확장 백로그로 보류한다.
- 타이머 진입 ≤ 2회 터치, 같은 구간 완료 1회, 진행 상태 유실 0건을 검증 목표로 한다. 실측 성과가 아니다.

## 전체 사용자 흐름
- **P0**: 홈(타이머/이어하기·설정) → 빠른 시작 또는 저장된 타이머 목록 → Native 타이머 → 운동 OFF이면 휴식 1회, 운동 ON이면 운동 만료 또는 수동 완료 → 유효 휴식 자동 시작 → 다음 세트 수동 시작 → 종료 확인/요약 → 홈. 실행 중 홈/설정/목록으로 이동하면 Native 미니 타이머 표시. 홈에 기록·루틴 탭 미노출.
- **P1**: 홈 → 자유 운동 → 운동 선택 → 이전 실제값/직접 입력 → Native 진행 → 결과 → 기록. 홈·기록 탭 활성화.
- **P2**: 루틴 탭 추가 → 루틴 선택 → 계획 스냅샷 → Native 진행 → 결과 → 기록 / 루틴 저장.
- **P3**: 운동 선택 추천 탭, 기록 상세 → 운동별 성장 분석 및 추천.
- **P4**: 기록 → 체성분 직접 입력/스캔 → 확인 → 분석, AI 요청 및 검토.

단독 타이머와 이후 자유/루틴 운동은 동일 타이머 엔진을 활용한다. 단계 이전에는 후속 UI 미노출.

## 화면 정의 · WebView
일반 페이지는 React + Vite SPA. Native 셸은 활성 단계의 메뉴만 제공한다.
- **P0**: HOME-01 타이머/이어하기, TIMER-05/06 타이머 목록·생성/편집, SETTINGS-01/02 타이머·알림 설정 및 권한. WebView 실패 시 Native 타이머 진입.
- **P1**: HOME-02 자유 운동, EXERCISE-01/02, WORKOUT-06, HISTORY-01~04(원본 이력), SETTINGS-03/04 백업 및 기록 설정.
- **P2**: ROUTINE-01~04 및 최근 루틴, 루틴 운동 진입.
- **P3**: 추천 탭, HISTORY-05/06 성장 분석 및 리포트.
- **P4**: BODY-01~05 및 AI 제안. SETTINGS-05 외부 기기 연동은 별도 백로그(인바디 API만 P4).

영속 데이터는 Native SQLite에서만 관리한다.

## 화면 정의 · Native
- **P0**: TIMER-01/02 단독 타이머 및 상세 설정, TIMER-03 공통 Native 미니 타이머, TIMER-04 종료 확인/요약, TIMER-08 운동 ON에서만 실행 중 읽기 전용 세트 목록, 오류/복구. 운동 또는 휴식 OFF는 해당 카운트다운 미사용이며, 단독 타이머에서 둘 다 OFF는 저장/실행 금지.
- **P1**: WORKOUT-01~05 운동 진행 및 세트·순서 관리, WORKOUT-02/04의 세트별 타이머 편집, 휴식 화면 및 +30초 제어, P0 TIMER-03 재사용. WORKOUT-06 결과 조회와 운동 선택 등 비타이머 UI는 기존 WebView 유지.
- **P2**: 기존 Native 운동 진행 화면에 루틴 계획 연동. ROUTINE-02/04에서 호출하는 Native 시간 설정/프리셋 선택 시트(TIMER-09); 루틴 CRUD 및 중량·횟수 계획 폼은 WebView 유지.
- **P4**: 결과지 카메라/파일/OCR Native 호출.

Native 셸이 네비게이션·안전 영역·생명주기를 담당한다.

## 홈·운동 마스터 기능 명세
P0 HOME-001/002/004의 타이머 진입·이어하기만. P1 운동 선택·최근 운동, P2 최근 루틴, P3 추천 탭.
최초 사용자는 가입·신체 정보·루틴 생성 없이 사용할 수 있다.

- **HOME-001/002**: 홈: 시작/타이머 우선 노출. 타이머는 종목·수치 없이 즉시 사용 가능
- **HOME-003/004**: 최근 루틴·기록은 있을 때만 표시. 활성 세션이 있으면 이어하기 우선
- **EX-001**: 이름/별칭/부위/기구 검색, 다중 선택, 이미 추가한 항목 중복 제외.
- **EX-003 · P1**: 모든 운동 선택 목록(자유 운동 P1, 루틴 생성/수정 P2, 추천 P3, 최근·전체·검색 P1)은 좌측 운동 이미지 + 중앙 운동명/타깃 부위 + 우측 선택 체크박스의 공통 행으로 구현. 기본 정보는 세 가지로 제한하고, P3 추천 탭에는 추천 이유를 작은 보조 문구로 표시한다. 이전 중량·횟수는 선택 후 설정 또는 상세에서 확인하며 예정값으로만 불러온다. 행 전체를 탭해 선택/해제할 수 있으며, 탭/필터 변경에도 선택 상태 유지.
- **이미지 정책**: 운동별 동작을 구분할 수 있는 정사각형 썸네일(예: 56×56dp/CSS px) 사용. 내장 이미지 또는 앱 전용 저장소의 검증된 이미지 키를 사용하며, 이미지가 없는 종목/로드 실패 시 공통 대체 이미지 표시. P1에서 외부 이미지 URL 또는 네트워크 의존 금지. 배포 가능한 라이선스를 확인한 이미지 사용. 타깃 부위는 exercise_muscles의 주동근 기준으로 표시하며, 복수 부위는 구분자로 연결하고 값이 없으면 미지정 표시.
- **EX-002**: 사용자 정의 운동: 이름·부위·기구·측정 방식 등록/수정/논리 삭제
- **AC · 검증**: P0 빈 DB 타이머 시작; P1 기록 빈 상태 및 삭제 운동 과거 기록 유지; P2 루틴 빈 상태

> P0 홈은 빠른 시작·저장된 타이머 목록·이어하기를 강조하고 P1부터 운동 시작을 추가한다.

## 운동 진행·세트 관리 (P1, 루틴 연동 P2)
한 세트 끝은 실제 수행 기록의 확정 이벤트다.

- **WK-001~004**: 자유 세션 생성(P1), 루틴 실행 및 계획 스냅샷(P2), 집중/목록 전환, 중량·횟수 직접/증감 입력
- **WK-005/006**: 완료 시 실제값 저장·세트 증가·휴식 시작; 세트 추가·복사·남은 세트 변경
- **WK-007/008**: 완료 취소 및 타이머 복구; 순서 변경·나중에 하기, 완료 기록 보존
- **WK-009~012**: 목표 달성 후 추가 세트 가능; 종료 확인·자동 집계·이동 중 상태 유지
- **AC · 검증**: 같은 구간 연타 시 1개만 저장; 순서 변경 후 원본 루틴/완료 세트 불변; 미완료 세트 통계 제외

> 중량 기준(바벨 총중량/덤벨 한쪽/머신/보조/맨몸)을 구분한다.

## 루틴 및 자동 입력 (P2; 단순 이전값 조회 P1)
계획과 실제 수행값을 분리하여 원본과 과거 기록을 보호한다.

- **RT-001/002**: 루틴명+운동 1개 이상; 부위·순서·목표 세트·타이머 설정; 중량·횟수 선택
- **RT-003~005**: 복사/이전 운동으로 생성, 실행·삭제, 당일 변경은 세션에만 적용(원본 반영 선택)
- **예정값 우선순위**: 현재 직접 입력 → 고정 목표 → 동일 루틴·운동·기구 최근 기록 → 동일 운동 기록 → 기본값 → 미입력
- **세트 매칭**: 워밍업/본세트 유형 내 순번 유지; 기록 없으면 임의 중량 생성 금지; 출처 표시
- **AC · 검증**: 이전 40/50/55kg 패턴 유지; 루틴 수정/삭제 후 과거 세션 동일; 완료 전 추천값은 실제 기록 아님

> 타이머 기본값: 현재 변경 > 운동별 > 루틴 > 사용자 공통 > 초기값.

## 이전 기록 기반 운동 추천 (P3)
P3는 AI 없이 로컬 규칙 기반으로 구현한다. P1 최근 운동/이전값 조회는 추천과 분리한다..

- **REC-001**: 운동 선택의 추천/최근/전체 탭; 기록 없으면 전체 및 부위 필터
- **REC-002**: 최근 30일 완료 세션 빈도·최근성·운동 부위·동일 루틴 이력 기반 정렬
- **REC-003**: 추천 이유는 추천 목록의 보조 문구, 최근 수행값·날짜는 상세/선택 후 설정에서 표시; 선택 시 예정 세트·운동별 타이머 자동 입력
- **REC-004 · P3**: 선택 운동에 따라 동시 수행 빈도 재계산; 유사/대체 운동 제안
- **AC · 검증**: 삭제·미확정 기록 제외, 이미 루틴/세션에 추가한 종목 제외 (현재 선택 중인 행은 체크 상태 유지), 동일 입력에 결정적 순위, 데이터 없을 때 정상 동작

> 초기 점수 예: 부위/루틴 35%, 빈도 30%, 연관 25%, 최근성 10%; 미사용 지표 가중치 재분배.

## 통합 타이머 · 모드 정의 (P0)
운동·휴식 타이머는 카운트다운만 지원하며 독립적으로 ON/OFF한다. P0에서는 운동 ON인 경우에만 세트가 활성화된다. 양쪽 OFF는 금지한다. 전체 경과 시간은 내부 집계 및 종료 요약에만 사용한다. 스톱워치와 카운트업 UI는 제공하지 않는다.

| 운동 | 휴식 | 세트 활성화 | 동작 |
|---|---|---|---|
| OFF | ON | 아니오 | 휴식 단일 카운트다운 즉시 시작 → 만료 → 자동 종료 |
| ON | OFF | 예 | 운동 카운트다운 × 지정 세트, 다음 세트 수동 시작 |
| ON | ON | 예 | 운동 종료 → 유효 휴식 자동 시작, 다음 세트 수동 시작 |
| OFF | OFF | 불가 | 저장·실행 거부 |

- 휴식 전용(기본)은 한 세트 끝/다음 세트/세트 목록/마지막 세트 휴식 UI와 명령이 없다. 휴식 카운트다운 1회이며 반복은 새 세션 실행으로만 가능하다.
- 운동 ON일 때 목표 세트 수 정수 1~100, 기본 4. 운동과 휴식 모두 ON일 때만 마지막 세트 휴식 ON/OFF를 제공한다(기본 ON).
- P1/P2의 실제 운동 기록 및 루틴 세트는 운동 시간 ON/OFF와 독립적으로 관리한다. P1/P2의 수동 운동→휴식 전환은 유지한다.
- 초기값: 운동 OFF, 휴식 ON 90초, 소리·진동 ON, 음성 OFF.

## Native 미니 타이머 및 P1/P2 타이머 화면 통합 (v3.12)

### TM-014 · P0 Native 미니 타이머 (TIMER-03)
- Native Root Layout에 하나만 배치한다. 활성 세션이 있고 전체 실행 화면이 보이지 않을 때 홈/목록/설정 및 WebView 오류 대체 화면에서 표시. 전체 타이머/종료 확인/요약/권한 시스템 화면에서는 중복 노출하지 않는다. 키보드·safe area·하단 탭(P1+) 및 WebView 콘텐츠와 겹치지 않도록 레이아웃 공간을 확보한다. drag/overlay 권한은 불필요.
- 표시: 프리셋명 또는 타이머, 운동/휴식/일시정지/다음 세트 대기/종료 준비, 남은 시간(대기·종료 준비 00:00), 운동 ON일 때만 현재/목표 세트. 전체 카드는 탭하면 같은 sessionId의 Native 실행 화면으로 복귀. 기본 조작은 실행 중 일시정지, PAUSED 재개만; 대기/종료 준비에서는 복귀만 제공. 종료 및 다음 세트 시작은 전체 화면에서만. P0에서는 +30초/세트 편집/세트 자동 시작 금지.
- UI 축소/뒤로가기/탭 이동/WebView reload는 세션 종료·일시정지·재생성을 의미하지 않는다. 최종 만료 또는 명시적 종료까지 ACTIVE/PAUSED(READY_TO_FINISH 포함) 유지; COMPLETED/DISCARDED 후 숨김. 동시에 다른 타이머 시작 시 기존 활성 세션 복귀/종료 확인.
- Native TimerService + SQLite의 기존 상태를 구독하는 읽기 투영으로 구현. Root와 전체 화면은 같은 sessionId/revision/Clock을 공유하고 동일 Service의 직렬 명령 처리기를 사용한다. 초 단위 표시 갱신만 로컬 계산; 별도 timer 엔진, 별도 DB 테이블/컬럼, 매초 DB 쓰기/Bridge 메시지 금지. 화면 mount/unmount로 스케줄러 시작/종료하지 않는다. 명령 진행 중 해당 버튼 잠금, 실패 시 최신 상태 재조회.
- 앱 외부 백그라운드/잠금: 미니 타이머는 앱 내부 UI이며 다른 앱 위 floating overlay는 범위 밖이다. OS 로컬 알림 및 기존 deadline 복구 정책을 유지. 백그라운드 JS tick, 상시 알림, 실시간 잠금화면 표시를 보장하지 않으며 iOS Live Activities/Android foreground-service 상시 표시 및 PiP는 별도 검토. foreground 복귀 시 RESTORE 완료 후 mini/full 상태 동기화; 알림 탭은 유효한 세션이면 기존 화면 복귀, 오래된 알림은 홈. 중복 예약 금지.
- AC: 휴식 전용 90초 중 목록 이동→30초 경과→60초 표시→탭 복귀 동일 sessionId, 운동 ON 상태에서만 세트 표시, mini pause/resume과 full 잔여 일치, WebView reload/실패 및 offline 복구, 비마지막 휴식 만료 대기 및 최종 만료 자동 종료, 종료 후 mini 제거, stale/double tap 및 중복 알림 없음. background 잠금/강제 종료 후 deadline 기반 복구를 iOS/Android 실기기 검증.

### P1/P2 Native 타이머 범위
| 기능 | 구현 | 단계 |
|---|---|---|
| 단독 타이머 실행/미니 타이머 | Native Root/실행 화면 | P0 |
| 운동 진행 중 운동/휴식 카운트다운, 일시정지·재개·건너뛰기 | Native WORKOUT-01 | P1/P2 |
| 실제 세트 완료 연동, 현재 세션의 미시작 세트별 시간 설정 | Native WORKOUT-02/04 | P1/P2 |
| +30초 더 쉬기, 다음 세트 정보, 휴식 종료 알림 | Native 휴식 화면 | P1/P2 |
| 운동 세션 미니 타이머 | P0 TIMER-03 재사용, 종목명/세트 표시 | P1/P2 |
| 루틴별 운동/세트 시간 설정 및 P0 프리셋 선택 | Native TIMER-09 (WebView에서 호출) | P2 |
| 루틴 목록/상세/편집, 운동 선택, 과거 기록, 종료 결과 조회 | 기존 WebView 유지 | P1/P2 |

- 운동 기록의 미니 타이머는 전체 화면 복귀 및 pause/resume을 공유한다. +30초 버튼은 Native 전체 휴식 화면에서만 제공(기존 P1/P2 기능 유지, 미니 UI 단순화). 세트 기록은 수동 확정만, 운동 시간 만료를 실제 기록으로 변환 금지. 운동 OFF라도 P1/P2 실제 세트는 유지. P0 단독 타이머 제약을 운동 기록에 그대로 적용하지 않는다.
- P1/P2의 TimerService/Clock/NotificationAdapter/Root mini 컴포넌트를 재사용하되, 운동 계획 및 실제 기록의 권한·트랜잭션은 WorkoutService에 둔다. 활성 단독/자유/루틴 세션은 상호 배타적; 원자적 시작 및 소유권 제약은 P1 migration에서 확장하며 P0 선행 테이블 생성 금지. P2 루틴 원본은 실행 스냅샷과 분리.
- TIMER-09는 WebView 루틴 폼의 초안을 Native 모달로 전달받아 시간/프리셋을 편집하고 적용/취소 결과만 반환. 프리셋은 Native Repository에서 조회하여 시간값을 복사하고 P1/P2 세트 수는 루틴 계획에서 관리. 적용은 WebView 초안 갱신일 뿐 DB 저장/실행이 아님. 실제 저장은 기존 ROUTINE_SAVE. 화면 이탈/취소/프로세스 종료 시 미적용 초안으로 원본 변경 금지. 기존 P0 프리셋도 변경하지 않음.
- P2 계약 후보: ROUTINE_TIMER_EDITOR_OPEN {draftId, draftRevision, exerciseId, plannedSetIds, timingDraft} → 즉시 {editorRequestId}; Native→Web ROUTINE_TIMER_EDITOR_RESULT {editorRequestId,draftId,draftRevision,status: APPLIED|CANCELLED, timingDraft?}. Zod strict·UUID·단계별 allowlist; 현재 초안 ID/revision 및 세트 ID 일치 시에만 APPLIED 수용, stale/중복 무시. WebView reload로 결과 유실되면 기존 초안 복원/재편집, 자동 저장 금지. 최종 DTO·테스트는 P2 구현 시 정의. P0에는 명령/화면/테이블 생성 금지.
- P1/P2 AC: 기록+타이머 일관성, +30초 24→54/만료→30 및 다음 기본값 불변, 미시작 세트 편집만, 원본 루틴/프리셋 불변, Native 화면 이동 중 타이머 유지, P0 단독과 동시 실행 차단. 루틴 시트 취소/stale/적용 후 저장 실패 검증.

## 저장된 타이머 목록 관리 (P0)
타이머 목록은 실행 이력이 아니라 사용자가 이름을 붙여 반복 사용할 설정 프리셋이다. 운동 종목/루틴/기록 테이블에 의존하지 않는다. 일반 목록 및 편집은 WebView(TIMER-05/06), 실제 실행 및 임시 설정(TIMER-01/02)은 Native로 유지한다.

| ID | 화면 | 요구사항 및 수용 기준 |
|---|---|---|
| TP-001 | HOME-01 / TIMER-05 | 홈에 타이머 목록 진입과 기존 빠른 시작을 분리. 목록 행: 이름, 운동 모드/시간, 휴식 시간 또는 OFF, 운동 ON일 때만 반복 횟수, 실행 버튼, 더보기. 빈 목록에 만들기 CTA. |
| TP-002 | TIMER-06 | 이름 필수(공백 제거 후 1~50자), 운동 ON/OFF(ON = COUNTDOWN), 휴식 ON/OFF 및 시간, 마지막 세트 휴식 ON/OFF(운동·휴식 모두 ON일 때만 표시), 운동 ON일 때만 필수 목표 세트 수(정수 1~100), 알림 설정을 입력해 저장. 모든 세트에 공통 운동·휴식 시간을 적용하되 마지막 세트 휴식 여부만 별도 적용. 유효한 양의 정수 초 및 모드별 조건부 필드 검증. 운동 완료/만료→유효한 휴식은 자동 시작하며 다음 운동은 항상 수동 시작. |
| TP-003 | TIMER-05/06 | 수정·복사·삭제(확인)·순서 변경. 복사 시 신규 UUID 및 이름 뒤 '(복사)' 제안(길이 제한 적용). 동일 이름은 허용하고 UUID로 식별. 순서 변경은 위/아래 이동 버튼으로도 가능. |
| TP-004 | TIMER-05 / TIMER-01 | 저장된 설정으로 실행 화면에 진입, 즉시 시작 버튼 제공. 활성 타이머가 있으면 이어하기 또는 종료 확인; 동시 세션 금지. 실행 전 설정 스냅샷과 프리셋 이름/ID 보존. |
| TP-005 | TIMER-02/06 | 실행 전 임시 설정 변경은 원본에 자동 반영하지 않음. 저장은 실행 전 목록 편집에서만 허용. 프리셋 수정·삭제는 진행 중 세션의 설정/알림을 바꾸지 않음. |
| TP-006 | TIMER-05/06 | SQLite 저장 성공 후에만 목록 갱신, 실패 시 입력 유지·재시도. 앱 재시작/비행기 모드에서도 목록·순서 유지. 삭제 후 빈 목록에서도 빠른 시작 가능. |

- 초기 제안: 기본 빠른 시작(운동 OFF, 휴식 90초, 세트 없음, 마지막 휴식 비활성)은 앱 설정으로 유지하고 사용자 프리셋 목록에는 강제 삽입하지 않는다. 예시: 웨이트 휴식 90초/1회, 짧은 휴식 60초/1회, 인터벌 40초/20초/3세트, 플랭크 운동 60초/휴식 OFF/3세트. 예시 데이터는 자동 등록하지 않는다.
- `timer_presets`: id INTEGER PRIMARY KEY, uuid TEXT NOT NULL UNIQUE, name, work_mode, work_duration_ms(nullable), rest_enabled, rest_duration_ms(nullable), final_rest_enabled(INTEGER NOT NULL CHECK(final_rest_enabled IN (0,1)); 운동·휴식 모두 ON일 때 신규 UI 기본 1, 하나라도 OFF이면 0), target_count(INTEGER NULL; 운동 ON이면 정수 1~100 필수, 운동 OFF이면 NULL), notification_settings_json(검증된 설정), sort_order(활성 목록에서 1부터 시작하는 연속 정수), created_at, updated_at, deleted_at. 비활성 모드의 duration은 NULL. 변경 시 updated_at 갱신; 삭제는 soft delete; 순서 변경은 트랜잭션. 마이그레이션으로 기존 설정과 세션을 보존한다.
- `timer_sessions`: preset_id nullable FK(soft delete), preset_name_snapshot nullable, 기존 settings snapshot에 실행 당시 모든 설정 저장. 빠른 시작은 preset_id NULL. 실행 스냅샷은 원본 프리셋 수정/삭제와 독립적이다.
- Mobile: `services/timer/timer-preset.service.ts`, `database/repositories/timer-preset.repository.ts`, Bridge handler. Web: `pages/timers`, `services/timer-preset.service.ts`, `hooks/useTimerPresets.ts`. 공유 DTO/Zod schema는 `packages/shared`. Web 캐시 변경 이벤트/복귀 시 갱신. 임의 SQL 금지. `TIMER_OPEN`은 선택적 presetId를 받고, 시작 시 검증된 스냅샷을 저장한다. Native 빠른 시작은 WebView 실패에도 사용 가능.
- P2 루틴은 P0 프리셋을 선택해 설정값을 복사할 수 있으나 루틴 실행 시 계획 스냅샷 원칙 유지. P0에는 루틴/운동 이력 UI나 테이블을 추가하지 않는다.

## 동일 설정 반복 (P0)
P0는 운동 ON일 때만 세트 수를 지정한다. 목표 세트 수는 정수 1~100, 기본 4. 모든 세트에 공통 시간을 적용하며 마지막 세트 휴식만 별도 선택한다. 운동 OFF이면 target_count=NULL, 현재 세트 번호=NULL, final_rest_enabled=false로 정규화한다. 휴식만 한 번 실행한다. 운동 OFF → ON 전환 시 기본 4세트를 표시하고 휴식 ON이면 마지막 휴식 기본 ON을 적용한다(편집 초안에 값이 남아 있어도 저장 DTO는 정규화). 실행 중 구성 변경 및 무제한 반복 미지원.

- TS-003/005/006(P0): 운동 ON일 때만 현재 세트/목표 수, 수동 완료 수 및 TIMER-08 읽기 전용 목록을 제공한다. 자동 경과와 수동 확인을 구분한다. 마지막 구간 만료 시 자동 종료; 목표 초과 시작 차단. 원본 프리셋과 스냅샷을 분리한다.
- TS-001/002/004(P1/P2): 개별 세트 설정 및 운동 기록 편집은 기존 단계에서만 제공한다. P0에는 해당 화면·DB·명령을 생성하지 않는다.
- 공유 Zod/Service/Repository/SQLite 검증: 운동 ON이면 target_count 필수(1~100 정수); 운동 OFF이면 NULL만 허용. 마지막 휴식은 운동·휴식 모두 ON일 때만 유효하다. 둘 다 OFF 거부. START_SET/COMPLETE_SET/UNDO_SET 및 세트 조회는 P0 휴식 전용에서 거부한다. 실행 스냅샷은 고정한다.
- P0는 timer_presets의 공통 설정과 조건부 target_count, 구간 이벤트만 저장한다. timer_preset_sets 및 timer_session_sets 미생성.
- 실제 레거시 DB가 있으면 원본 설정·이벤트 보존 후 운동 OFF 프리셋의 실행 설정을 단일 휴식으로 정규화한다. 운동 ON인데 목표 수가 없거나 잘못되면 수정 전 재실행 차단. 진행 중인 구버전 세션은 과거 이벤트 변경 없이 안전 종료 확인을 제공한다. 신규 DB에 레거시 구조 미생성.
- AC: 운동 OFF에서 세트 필드와 조회/다음 시작 UI 없음, 휴식 1회 종료; 운동 ON의 1/4/100세트 및 유효하지 않은 목표 수 차단; 전환 시 정규화 및 복구 검증.

## 운동/루틴 전용 추가 휴식 및 세트별 설정 (P1/P2)
- WK-013 (P1): 실제 자유 운동 및 P2 루틴 실행 중 만료 전 ACTIVE REST에서만 +30초 더 쉬기 제공(유한 마지막 세트의 종료 준비 제외). 남은 24초→54초, 만료 시각부터 연장 불가. 현재 휴식의 extended_ms와 deadline을 함께 갱신하고 예약 재조정, 다음 기본값/원본 루틴/완료 횟수 불변. 연타·만료 경쟁은 commandId/revision 검증 및 트랜잭션으로 처리. 단독 타이머 및 일시정지 중에는 거부.
- WK-014 (P1): 운동별 계획의 각 세트에 운동 카운트다운 ON/OFF 및 시간, 휴식 ON/OFF 및 시간을 지정. 공통값을 기본으로 복사하고 필요한 세트만 변경. 실제 중량·횟수와 계획 구분. 기존 운동 기록 세트 편집 규칙 유지; 진행 중 변경은 미시작 세트에 한정하며 현재 타이머 구간/완료 기록 보존.
- RT-006 (P2): 루틴 생성/편집의 Native 시간 설정 시트(TIMER-09)에서 운동별·세트별 시간 계획 초안을 편집하고 WebView 루틴 폼에서 최종 저장; 실행 시 복사. 루틴 운동은 WK-013/014 재사용. 실행 중 연장은 현재 세션에만 적용하고 원본 변경은 명시 확인. 운동 만료 시 휴식 자동 전환 유지.
- DB: P1 session_planned_sets에 work_mode, work_duration_ms, rest_enabled, rest_duration_ms 및 시간 스냅샷을 추가; timer_intervals에 실제 연장 이벤트/시간을 P1 migration으로 추가. P2 routine_planned_sets에 동일 계획 필드 추가. 기존 감사 컬럼 정책 유지. P0 프리셋과 운동/루틴 계획은 별도 관리.
- AC: 자유 운동의 세트별 30/60초, 45/90초 계획 실행 및 복구; +30초 후 다음 세트 설정 불변; 단독 타이머에서 두 기능 모두 미노출 및 명령 거부; 루틴 수정/삭제 후 과거 기록 보존.

## 구간 만료와 세션 종료 (P0)

운동이 끝나면 유효한 휴식을 먼저 시작한다. 휴식이 있으면 휴식 만료 시점에, 없으면 운동 만료 시점에 아래 규칙을 적용한다.

다음 세트가 남으면 수동 시작을 기다린다. 마지막 구간 또는 휴식 전용 타이머가 만료되면 확인 없이 세션을 자동 종료한다. 조기 종료는 사용자 확인이 필요하다. 자동 경과를 실제 운동 실적으로 기록하지 않는다.

## 마지막 세트 휴식 정책 (P0 · TM-013)
- TIMER-02/TIMER-06의 마지막 세트 휴식은 운동·휴식 모두 ON일 때만 `ON / OFF` 표시, 기본 ON. 하나라도 OFF이면 숨김 및 false. 실행 시 스냅샷으로 고정한다.
- 운동 ON 세트의 유효 휴식 = rest_enabled && (현재 세트 < target_count || final_rest_enabled). 운동 OFF는 독립적인 휴식 1회이므로 이 계산을 적용하지 않는다.
- 마지막 휴식 OFF 또는 휴식 자체 OFF: 마지막 운동 수동 완료 시 READY_TO_FINISH, 자동 만료 시 종료. 유효 휴식 ON: 마지막 휴식 만료 시 자동 종료. 생략한 구간의 알림 생성 금지.
- 휴식 도중 다음 세트 시작은 현재 휴식 건너뛰기+명시적 시작을 하나의 명령으로 처리한다. 마지막에는 다음 세트 버튼 없음.
- 설정 시간 합계: 운동 ON이면 대기 합계 + work_duration_ms × N + (휴식 ON이면 rest_duration_ms × (N-1+final_rest_enabled), 아니면 0); 운동 OFF이면 rest_duration_ms. 수동 대기/정지 시간은 합계에서 제외한다.
- DB/Bridge: final_rest_enabled/finalRestEnabled 및 조건부 target_count/targetCount를 PRESET_CREATE/UPDATE, SETTINGS_UPDATE, START_SESSION 및 스냅샷에서 검증. auto_repeat/autoRepeat는 제거 유지.
- 실제 수행할 구간만 알림 예약. 만료와 수동 완료 경쟁은 구간 ID/revision/command ID로 중복 방지. 복구에서 다음 세트 자동 시작 금지.
- AC: 운동 ON 1/3/100세트 × 휴식 ON/OFF × 유효 마지막 휴식 ON/OFF, 운동 OFF 휴식 1회, 목록 복사·스냅샷·정지·복구. 예시 45초/90초/3세트: 마지막 ON 6:45, OFF 5:15.
- P1/P2 실제 운동 및 루틴 세트와 +30초 정책은 변경하지 않는다.

## 타이머 상태 머신 및 이벤트 (P0; 운동 기록 확정은 P1)
세션 상태와 실행 phase를 분리하고, 상태 전이는 단일 명령 처리기로 관리한다.

- **START_SESSION / START_SET**: 운동 ON은 READY → WORK; P0 운동 OFF의 START_SESSION은 READY → REST(단일 구간), START_SET은 거부. 시작 시각·구간 ID·설정 스냅샷 저장(P2 루틴 계획 추가)
- **COMPLETE_SET**: 운동 ON의 WORK → 타이머 수동 완료 이벤트 확정(P1 실제 운동 세트 저장 추가) → 유효 휴식이면 REST, 아니면 비마지막 READY / 마지막 READY_TO_FINISH
- **WORK_DEADLINE · TM-012 (P0)**: 운동 COUNTDOWN이 00:00에 도달하면 경과 이벤트를 1회 확정(ELAPSED, 수동 완료 수 불변)하고 유효 휴식이면 자동으로 REST 시작한다. 별도 확인 버튼 없음. 휴식이 없으면 다음 세트 시작 전까지 READY로 대기한다. 마지막 운동은 자동 종료한다. P0 운동 OFF에는 WORK 및 COMPLETE_SET 전이 없음(P1/P2의 수동 운동 세트는 별개).
- **REST_DEADLINE**: 단일 휴식 또는 마지막 휴식은 자동 종료한다. 다음 세트가 남으면 REST_TARGET_REACHED로 대기한다. P0는 휴식 연장 전이 없음; P1 운동 세션에서만 EXTEND_REST 추가.
- **PAUSE / RESUME / FINISH**: 이전 phase·잔여 시간 저장/복원; 최종 만료 시 자동으로, 조기 종료 시 확인 후 COMPLETED, 모든 알림 취소
- **RESTORE / UNDO_SET**: DB·시계 기준 복원 및 중복 제거; 마지막 완료 취소 시 연결 휴식 정정(P3 통계 정정)

> ACTIVE/PAUSED/COMPLETED/DISCARDED와 phase를 분리. 구간 ID·command ID·version으로 중복 방지.

### TM-012 자동 휴식 전환 · 수용 기준
- 운동 45초/휴식 90초: 비마지막 운동 만료 즉시 휴식 90초 시작. 휴식 만료 후 00:00에서 다음 세트 수동 시작을 기다린다. 마지막은 final_rest_enabled에 따라 휴식 만료 또는 운동 만료 시 자동 종료.
- 운동 만료 알림과 휴식 종료 알림은 구간별 1회, 각각 설정된 볼륨/진동/음성 정책 적용. 알림 권한 거부가 상태 전이를 막지 않는다.
- WORK_DEADLINE과 COMPLETE_SET 경쟁 시 한 트랜잭션으로 한 번만 전환; 구간 ID/revision으로 지연 콜백 무시. 일시정지 중 만료 전환 금지.
- 자동 휴식 시작 시각은 운동 deadline, 휴식 deadline은 해당 시각 + 설정 휴식 시간. 앱이 늦게 복귀해도 90초를 새로 시작하지 않고 잔여 시간 복원(예: 운동 만료 20초 뒤 복귀 → 70초). 휴식까지 만료했다면 다음 세트 수동 대기로 복원하고 목표 도달 시 종료한다. 실제 백그라운드 JS 실행 및 연속 알림은 OS 지원 범위; 예약 가능 시 운동/휴식 deadline 알림 예약 및 정지·수동 완료·종료 시 재조정.
- 운동 OFF, 휴식 OFF, 마지막 세트, 재실행 및 수동 완료 경쟁을 테스트. P1 운동 실적 자동 생성 금지.

## 휴식 만료·수용 기준 (P0)
- TM-004: 운동 ON 세트의 한 세트 끝 → 유효 휴식 자동 시작. 휴식 전용은 시작 버튼으로 바로 REST.
- TM-005: 휴식 연장은 P1 WK-013으로 이동(P0 미지원).
- TM-006: 휴식 만료 시 00:00 및 휴식 종료 상태 표시. 운동 ON 비마지막만 다음 세트 수동 시작, 마지막/휴식 전용은 자동 종료.
- TM-007/008: 일시정지·재개 시 동일 잔여 시간; 건너뛰기·종료 시 예약 알림 취소.
- TM-009~011: 잠금/복귀/프로세스 재생성 복원; 설정 유지; 만료 중복 방지.
- AC: 마지막 휴식 설정에 따라 휴식 또는 운동 만료 시 자동 종료, 목표 횟수 초과 실행 금지, 자동 구간 수와 수동 완료 수 구분. P0에서는 휴식 시간을 추가하는 버튼·설정·명령 없음.

## 알림 및 플랫폼별 처리 (P0)
운동 및 휴식 목표 도달 시 선택된 소리·진동·음성을 전달한다. 운동 만료 알림은 휴식 자동 시작과 독립적이다.

- **NT-001/002**: 소리·진동·음성 독립 설정, 시스템 무음/방해금지 존중; 선택적 사전 알림 3/5/10초는 P0 타이머 범위(기본 OFF). 음성 예시 “휴식 시간이 끝났습니다.”; 다음 세트 수치 안내는 P1 운동 기록 연동. 이어폰 출력 및 음악 ducking은 OS 지원 범위에서 P1 검증.
- **NT-003**: 포그라운드: TTS 및 알림음/진동. 재생 중복 방지, 안내 실패 시 활성 대체 수단
- **NT-004 · iOS**: 로컬 알림 및 번들 음성 파일; 백그라운드 동적 TTS·진동 패턴 보장 금지
- **NT-005 · Android**: 알림 채널/권한·정확한 알람 정책 확인, 허용 범위에서 예약. 제한 시 명시
- **NT-006 · 복구**: 정지·재개·종료(P1 운동 세션에서는 연장 포함) 시 예약 취소/재예약; revision으로 오래된 알림 무효화
- **NT-007 · 알림 볼륨 (P0)**: 앱 내 알림음·음성에 공통 0~100% 슬라이더(5% 단위, 초기 100%) 및 미리 듣기 제공. 전역 설정 및 프리셋에 저장하고 실행 시 스냅샷 적용. 0%는 앱 내 소리/음성 무음이며 진동·시각 알림은 독립. 소리/음성 OFF는 볼륨보다 우선. 미리 듣기는 사용자 요청 시 한 번만, 타이머 알림과 중복 재생 금지. Native 알림음 expo-audio player.volume 및 expo-speech volume(0~1) 사용 후보. 시스템 미디어/벨소리 볼륨을 변경하지 않으며, 잠금/백그라운드 OS 알림의 음량은 시스템 정책 우선으로 앱 슬라이더와 동일하다고 보장하지 않는다. 0% 또는 소리/음성 모두 OFF인 스냅샷은 예약 알림에 소리 없는 옵션/채널 사용(사용자 OS 설정 존중). 그 외 볼륨 값은 앱 직접 재생에만 적용. 설정 화면에 적용 범위 명시. 권한 거부·무음/DND 존중. SQLite app_settings 및 timer_presets.notification_settings_json, 실행 스냅샷에 notificationVolumePercent INTEGER 0~100(누락 기본 100), Zod 검증, Bridge SETTINGS_UPDATE 및 PRESET_CREATE/UPDATE에 포함. 실기기에서 0/50/100%, 미리 듣기, 진동 독립, 백그라운드 정책, 재실행 지속성 검증.

> 지정한 세트 수 내에서도 모든 백그라운드 알림을 보장하지 않는다. 실기기 테스트와 제한 안내 필수.

## 운동 기록·분석·데이터 관리 (P1 기록, P3 분석)
기록은 자동 저장하고 통계는 실제 완료 데이터로 계산한다.

- **HIS-001/002 · P1**: 월간 캘린더·날짜별 세션·종목/기간 검색·상세 조회, 단독 타이머 수치 공백 숨김
- **HIS-003 · P1**: 수동 과거 기록·수정·소프트 삭제, 출처 manual; 미측정 시간 NULL; 통계 재계산
- **HIS-004 · P3**: 최고 중량·볼륨(중량×횟수 합)·PR·운동 횟수; 동일 운동/기구/중량 기준 비교
- **SET-001/002**: 기본 설정 영구 저장, 전체 데이터 초기화는 명시적 확인·알림 취소 후 모든 P0 행을 deleted_at으로 논리 삭제하고 기본 설정 생성, 기기 내 보존 안내; 앱 삭제 시 손실 안내
- **AC · 검증**: 동일 날짜 복수 기록, 시간대 변경, 삭제·수정 이력 반영(P3 통계 반영); 예정/무효/삭제 세트 제외

> P3: 추정 1RM, 부위별 본세트, 주월 리포트. P1: JSON 백업/복원 및 CSV. P0: 타이머 설정·활성 상태 복구와 저장 실패 대응만 필수.

## 하이브리드 기술 아키텍처
React Native + WebView, iOS/Android 공통 TypeScript.

- **apps/mobile**: React Native + Expo + Expo Router, Zustand, expo-sqlite, expo-notifications, expo-speech, expo-audio
- **apps/web**: React + Vite + React Router, TypeScript, Tailwind CSS, TanStack Query, Recharts
- **apps/mobile/src/services**: Timer / Workout / Recommendation / Analytics 핵심 로직. 순수 TypeScript 엔진은 UI/OS와 분리하되 별도 공통 core/domain 패키지는 만들지 않는다.
- **packages/shared**: 실제 공통 사용하는 타입, DTO, Zod 기반 Bridge 계약·오류 코드, 상수, 디자인 토큰만 포함. packages/core, packages/domain, features 디렉터리 금지.
- **배포**: 단일 GitHub Repository, pnpm Workspace (Git Submodule 미사용), 선택적 Docker Compose 웹 개발, Expo Development Build/EAS; 앱 내장 정적 웹 자산, 오프라인 실행

> 원격 웹 배포/백엔드는 MVP 제외. 내장 자산 경로·라우팅·빌드 포함 여부를 양 플랫폼에서 먼저 검증.

## WebView Bridge 계약 (단계별 확장)
웹에서 DB에 직접 접근하지 않고 Native 서비스에 요청한다.

- **요청/응답**: {version, requestId, type, payload} → {requestId, ok, data | error}; Zod 양방향 검증
- **읽기**: P0 SETTINGS_GET / TIMER_STATE_GET / TIMER_PRESET_LIST / TIMER_PRESET_GET; P1 HISTORY_LIST / EXERCISE_LIST; P2 ROUTINE_LIST; P3 EXERCISE_RECOMMEND
- **명령**: P0 TIMER_OPEN / SETTINGS_UPDATE / TIMER_PRESET_CREATE / TIMER_PRESET_UPDATE / TIMER_PRESET_COPY / TIMER_PRESET_DELETE / TIMER_PRESET_REORDER; P1 HISTORY_UPDATE / WORKOUT_START; P2 ROUTINE_SAVE / ROUTINE_TIMER_EDITOR_OPEN (Native 시트 호출; P0 allowlist 제외)
- **이벤트**: APP_READY, TIMER_STATE_CHANGED / TIMER_PRESETS_CHANGED (P0), WORKOUT_COMPLETED, DATA_CHANGED (P1+) → 웹 캐시 invalidate·조회 갱신
- **안전/검증**: 허용 origin·내장 자산만, 외부 탐색 차단, allowlist·timeout·오류 처리·요청 ID; 임의 SQL 금지

> 운동 목록 DTO는 id, name, primaryMuscles[], thumbnailAssetKey(nullable), 선택적 recommendationReason을 포함한다. 앱 내장 웹 자산 매핑 또는 허용된 로컬 이미지 전달 방식만 사용한다. 웹/Native에서 각각 영속 데이터를 저장하지 않는다. 단일 SQLite Repository가 진실 원천.

## SQLite 데이터 모델 · 계획/실행
P0는 timer_sessions(활성/종료 상태, 설정 스냅샷, 완료 횟수), timer_intervals, session_events, notification_jobs, timer_presets, app_settings만 생성한다. P1에서 운동 테이블을 추가하고 필요한 경우 타이머 세션 ID로 연결한다. 세션 종류를 검증하여 WORKOUT 및 ROUTINE 세션에서만 연장/세트별 계획 명령을 허용하고 단독 타이머에는 거부한다. P2 루틴 세션은 P1 운동 세션의 계획을 재사용한다. P0 타이머 이벤트를 운동 실적으로 임의 변환하지 않는다.
계획 스냅샷과 실제 운동 기록, 타이머 구간을 분리한다.

- **마스터 · P1**: exercises, muscle_groups, exercise_muscles, exercise_preferences. exercises.thumbnail_asset_key(TEXT NULL, 내장/검증된 이미지 키); exercise_muscles에서 주동근/보조근 구분(role). 기존 DB는 버전 마이그레이션으로 확장하고 기존 종목은 NULL 대체 이미지 처리.
- **계획 · P2**: routines → routine_items → routine_planned_sets (목표/순서/타이머)
- **실행 · P1 (계획 연결 P2)**: workout_sessions → session_exercises → session_planned_sets / workout_sets
- **시간/이벤트 · P0**: timer_intervals(구간·실측 여부; 연장은 P1), session_events(command ID/version), notification_jobs
- **설정/확장**: app_settings, user_preferences(선택); P1 workout_feedback; 별도 백로그 running_details, climbing_attempts 등

> P0 단독 타이머는 운동 테이블 FK 없이 독립 저장한다. 원본 루틴 삭제 후 과거 이름·설정 스냅샷 유지.

## SQLite 공통 컬럼 및 무결성
영속 업무 테이블은 감사 컬럼과 소프트 삭제 규칙을 적용한다.

- **공통 필드**: id INTEGER PRIMARY KEY, uuid TEXT NOT NULL UNIQUE(session_events, notification_jobs 제외), created_at TEXT NOT NULL, updated_at TEXT NOT NULL(session_events 제외), deleted_at TEXT NULL
- **시간 규격**: 감사·업무 시각 UTC ISO 8601 고정 형식; 타이머 clock/deadline epoch ms 및 duration ms는 별도
- **CRUD 정책**: 조회 deleted_at IS NULL; 수정/삭제/복구 시 updated_at 갱신; 과거 기록 참조 보존
- **제약·인덱스**: FK ON, WAL(지원 시), migration user_version; 활성 세션 1개, command_id/구간 중복 방지, 날짜·FK 인덱스
- **삭제 정책**: 루틴/운동 마스터는 논리 삭제, 세션 하위는 트랜잭션으로 삭제; 시스템 상태/작업 큐는 별도 수명 정책

> 중량은 정수 grams+원본 단위/값. 감사 컬럼은 직접 갱신; append-only 이벤트 수정은 예외 정책 명시.

## 타이머 저장·복구·일관성
JS 화면 갱신과 실제 경과 시간 계산을 분리한다.

- **시간 계산**: 경과 = 누적 + monotonic 차이; 잔여 = max(0, 목표−경과). UI interval은 표시용
- **원자적 명령**: 수동 완료 이벤트/구간/세션 version/알림 의도(P1부터 실제 세트 포함) 저장을 DB 트랜잭션으로 처리
- **알림 일관성**: DB 커밋 이후 OS 예약/취소; logical key·revision·재시도, 앱 복귀 시 대조
- **복구**: 시작/종료 시각·deadline·pause·phase 저장. 재부팅/시계 변경 감지 후 필요 시 사용자 확인
- **AC · 검증**: 앱 강제 종료·잠금·오프라인 후 상태 복구, 1초마다 DB 쓰기 금지, OS 실패 시 기록 유지

> 계획 구간과 실측 구간을 구분하고 시간이 만료된 구간을 완료 실적으로 확정하지 않는다.

## AI 추천 (P4) 및 멀티 스포츠 확장 (별도 백로그)
MVP에 AI 호출이나 서버 의존성을 도입하지 않는다.

- **추천 포트**: RecommendationProvider 인터페이스: LocalRecommendationProvider(P3), AIProvider(P4)
- **AI 활용**: 운동 목표·가능 시간·이전 수행값·선호/기구·RPE/RIR·휴식 추세 기반 루틴·중량·휴식 제안
- **AI 안전**: 백엔드 API Key 보관, 동의 기반 최소 데이터 전송, Zod+도메인 검증, 로컬 fallback
- **추천 저장**: requests/results/feedback: provider·model/prompt version·근거·수락/수정; 실제 기록과 분리
- **종목 확장**: sport_type 공통 세션; 러닝 거리/페이스/랩/GPS, 클라이밍 난이도/시도/완등, 워치 심박수

> AI가 루틴을 자동 변경하지 않으며 사용자 확인 후 반영. 구체적 모델/서버 프레임워크 미정.

## 필수 테스트 및 출시 검증
iOS와 Android 모두 동일 핵심 기능의 수용 기준을 충족해야 한다.

- **단위 테스트**: 3가지 유효 ON/OFF 조합 및 양쪽 OFF 거부, 운동 OFF 세트 미활성 및 단일 휴식, 운동 ON 조건부 세트 검증, 수동 다음 세트 시작, 마지막 휴식 ON/OFF, 완료·만료·정지·재개(P0), 연장 및 세트별 설정(P1/P2), 볼륨 검증 및 실행 계획 잠금(P0), 추천 및 통계(P3)
- **통합 테스트**: SQLite 마이그레이션·rollback·soft delete·중복 명령·Bridge 오류·웹 캐시 갱신
- **실기기 테스트**: 화면 잠금, 앱 전환, 백그라운드, 강제 종료/재실행, 비행기 모드, 시계/시간대 변경
- **알림 검증**: 권한 허용/거부, 무음/DND, 이어폰, 일시정지(P1 연장 재예약 포함), 만료 경계 경쟁
- **E2E**: 최초 실행 → 타이머 → 종료; P1 자유 운동 → 결과 → 기록/수정; P2 루틴 실행; P3 추천/분석

> 실기기에서 확인하지 못한 OS 기능은 미검증으로 표기한다. 앱 구현·빌드·테스트는 본 명세 작성 범위 밖.

## Codex 개발 순서 및 완료 조건
M0는 P0 기반 구축이며 제품 단계가 아니다. 단계별 검증 후 다음 단계는 별도 승인한다.
- M0 (P0 기반): Monorepo, Layer-based, Expo/Vite, 내장 웹 로딩, Bridge, SQLite 타이머 migration, CI/Docker 선택 실행.
- M1 (P0): 타이머·목록 CRUD·동일 설정 반복 횟수 설정·홈·설정·알림·복구·종료 요약·Native 미니 타이머. iOS/Android 실기기 검증 후 첫 출시.
- M2 (P1): 운동 마스터·기록 CRUD·단순 이전값 조회·세트 관리·세트별 시간 설정·+30초 휴식·결과·백업/복원.
- M3 (P2): 루틴 CRUD/복사·기록으로 생성·세트별 시간 계획 스냅샷·실행(+30초 재사용).
- M4 (P3): 로컬 추천·PR·볼륨·그래프·통계 및 재계산.
- M5 (P4): 체성분 직접 입력·OCR·AI/서버 연동(별도 검증).

모든 단계 DoD: strict typecheck, lint, 해당 기능 자동 테스트, 실제 동작, 데이터 무결성 및 플랫폼 제약 기록. P0 출시가 M2~M5에 의존하지 않는다.

## 설계 결정과 개발 전달 지침
이 문서가 기존 PRD/v2.0/v3.0 명세보다 우선한다.

- **확정 요구**: iOS+Android, TypeScript, 타이머/운동 진행 Native, 일반 UI WebView, SQLite 감사 컬럼, AI 및 인바디 추후 확장, Monorepo, Layer-based, packages/core 및 domain 제외
- **제안 기본값**: 앱 내장 웹, 무가입 local-first, 휴식 90초(P1/P2 추가 휴식 30초), 기본 소리/진동 ON, 음성 OFF
- **미확정**: 서비스명, 배포 계정/지원 OS 최소 버전, 실기기 알림 구현 세부, AI 공급자·서버·동기화
- **Codex 작업 지시**: 기존 repo 확인 → 최신 명세 우선 → 구현 계획 → M0부터 P0 구현 → 단계별 검증
- **참고 공식 문서**: Expo Router / SQLite / Notifications / Speech, React Native WebView, Vite, SQLite

> 추가 기능은 P1~P4로 명시하고 임의 구현하지 않는다. 기존 PRD 원본은 덮어쓰지 않았다.


## 20. 최종 Repository 및 Layer-based 디렉터리

단일 Private GitHub Repository를 초기 제안으로 사용한다. `apps/mobile`과 `apps/web`은 서로의 파일을 직접 import하지 않는다. `packages/shared` 외 공통 패키지를 선제적으로 생성하지 않는다. 각 계층에서 파일이 많아질 때만 업무별 하위 폴더를 추가한다.

```text
fitness-app/
├── apps/
│   ├── mobile/
│   │   ├── app/                     # Expo Router, Native shell / routes
│   │   ├── src/
│   │   │   ├── components/          # common/, timer/, workout/, webview/
│   │   │   ├── hooks/               # UI ↔ service/store 연결
│   │   │   ├── services/            # timer/ 및 workout/routine/recommendation 등
│   │   │   ├── stores/              # Zustand, 상태 투영
│   │   │   ├── database/            # connection, migrations, seeds, repositories, mappers
│   │   │   ├── bridge/              # dispatcher, handlers, response
│   │   │   ├── notifications/       # scheduler, sound, vibration, speech
│   │   │   ├── adapters/            # iOS/Android, clock, 추후 camera/OCR
│   │   │   ├── types/
│   │   │   ├── constants/
│   │   │   ├── utils/
│   │   │   └── theme/
│   │   ├── assets/                  # sounds, web (generated)
│   │   ├── app.config.ts
│   │   ├── eas.json
│   │   └── package.json
│   └── web/
│       ├── src/
│       │   ├── pages/               # home, routines, history, settings 등
│       │   ├── components/
│       │   ├── hooks/
│       │   ├── services/            # Bridge client 호출, 업무 로직 없음
│       │   ├── stores/              # UI 전용 상태
│       │   ├── bridge/
│       │   ├── routes/
│       │   ├── types/
│       │   ├── constants/
│       │   ├── utils/
│       │   └── styles/
│       ├── Dockerfile
│       ├── vite.config.ts
│       └── package.json
├── packages/shared/src/             # types, contracts, schemas, constants, design-tokens
├── .github/workflows/
├── scripts/                         # build-web, bundle-web, validate
├── docker/                          # 필요시 설정
├── tests/                           # integration, e2e, fixtures (합성 데이터)
├── docs/                            # 명세, 스토리보드, ADR, 테스트
├── AGENTS.md
├── README.md
├── compose.yaml
├── pnpm-workspace.yaml
├── pnpm-lock.yaml
├── tsconfig.base.json
├── eslint.config.mjs
├── .env.example
├── .dockerignore
├── .gitignore
└── package.json
```

- `apps/api`는 실제 AI/동기화 요구가 생기는 P4 또는 별도 확장 단계에 추가; MVP에서 빈 디렉터리/서버를 만들지 않는다.
- 의존성: Page/Component → Hook → Service → Repository/Adapter. Bridge handler → Mobile Service. Store는 단일 서비스 상태를 반영하며 업무 규칙을 중복하지 않는다. DB 접근은 Repository로만 제한한다.
- Web Service는 요청 및 응답 매핑만; SQLite 쿼리·추천·통계 계산은 Mobile Service가 담당한다. Web 캐시는 TanStack Query, UI 상태는 React State/Zustand. Native 활성 세션은 서비스가 전이하고 Zustand가 표시, SQLite로 복구한다.
- `packages/shared`는 앱 코드, DB, 플랫폼 API에 의존하지 않는다. TypeScript strict, Zod 런타임 검증, DTO와 내부 DB 모델 분리. 기능별 단위 테스트는 관련 계층 근처에 배치할 수 있다.

## 21. Docker, GitHub 및 빌드 기능 명세

| ID | 범위 | 구현 및 수용 기준 |
|---|---|---|
| INF-001 | P0 | 단일 repo + pnpm workspace; clean clone 후 고정 Node/pnpm, frozen lockfile 설치, lint/typecheck/test 실행 가능. Submodule 사용하지 않음. |
| INF-002 | P0 | Web Dockerfile 및 compose.yaml; root build context, Vite 0.0.0.0:5173, HMR, 호스트/컨테이너 node_modules 분리; Docker 없이도 Web 실행 가능. |
| INF-003 | P0 | Native Metro/Expo/Xcode/Android Studio는 로컬; iOS Simulator localhost, Android Emulator 10.0.2.2, 실기기 개발 PC LAN 주소. 개발 HTTP 예외는 release에 미포함. |
| INF-004 | P0 | Vite build → 정적 자산을 모바일 패키징에 포함; 상대 경로·hash routing 또는 검증된 로컬 라우팅; EAS/로컬 빌드 전에 생성. 비행기 모드 최초 실행에서 P0에 실제 구현된 웹 페이지 로드. [검증 환경 ADR](ADR-m0-09-ios-offline.md)에 따라 M0-09의 iOS는 시뮬레이터 네트워크 차단으로 검증하고 M1-25 출시 전에는 iPhone 실기기 비행기 모드 검증을 필수로 한다. |
| INF-005 | P0 | PR CI: 설치, lint, strict typecheck, unit/integration, Web build, Docker build smoke test. 앱 스토어 배포는 별도 승인/태그 기반으로 진행. |
| INF-006 | P0 | .env.example만 커밋. 키/서명 인증서/실제 DB/인바디 원본/빌드 산출물 제외. 생성된 ios/android는 prebuild로 재현 가능한 경우만 제외. |
| INF-007 | P4/별도 확장 | 필요 시 apps/api, PostgreSQL, Redis 등 compose profile 추가; MVP에 별도 DB 컨테이너/백엔드 없음. |

README에 `pnpm dev:web`, `docker compose up -d web`, `pnpm dev:mobile`, `pnpm build:web`, `pnpm bundle:web`, `pnpm lint`, `pnpm typecheck`, `pnpm test` 실행 방법을 기록한다. 명령 스크립트는 실제 구현과 일치해야 한다. [GitHub Flow](ADR-default-branch.md)(master + feat/fix/chore/docs 브랜치), PR 검증 및 Conventional Commits 권장. 웹 번들은 내장되므로 일반 웹 변경도 사용자 배포를 위해 검증된 앱 업데이트 경로가 필요하다.

## 22. 인바디 및 체성분 확장 기능 명세 (P4)

인바디 스캔은 신체 촬영으로 체성분을 측정하는 기능이 아니라 기존 결과지의 데이터 추출 기능이다. MVP에서는 구현하지 않는다. 하단 탭은 추가하지 않고 기록 > 체성분으로 진입한다.

| ID | 우선순위 | 화면 | 요구사항 및 수용 기준 |
|---|---|---|---|
| BODY-001 | P4 | BODY-01/03 | 직접 입력·측정 이력 CRUD. 측정일 및 최소 한 개 유효 측정값 저장(체중 기본 입력 권장), 나머지 NULL. |
| BODY-002 | P4 | BODY-02 | 카메라 결과지 촬영. 권한 거부 시 파일 선택/직접 입력 제공. |
| BODY-003 | P4 | BODY-02 | 갤러리 이미지·PDF 가져오기, 지원 형식 및 크기 제한, 파일 접근 실패 처리. |
| BODY-004 | P4 | BODY-02/03 | 회전·기울기 보정, 로컬 OCR 우선, 기종별 parser와 항목/단위 매핑; 미지원 양식은 직접 입력. |
| BODY-005 | P4 | BODY-03 | 원본과 추출값 비교, 불확실/누락 강조, 날짜·단위·일관성 검증, 사용자 확인 전 저장 금지. 중복 후보 경고. |
| BODY-006 | P4 | BODY-01/04 | 체중·골격근량·체지방량·체지방률 기간별 추세; 0으로 결측 보간하지 않음. |
| BODY-007 | P4 | BODY-04 | 양팔·양다리·몸통 제지방량/체지방량 구분. 제지방을 순수 근육량으로 표기하지 않음. |
| BODY-008 | P4 | BODY-04 | 두 측정 사이 운동 빈도·완료 세트·볼륨·중량 변화 비교; 측정 조건 표시, 인과관계 단정 금지. |
| BODY-009 | P4 | BODY-05 | AI 체성분 추세 분석. 동의 후 최소 수치만 전송, 실패 시 로컬 통계. |
| BODY-010 | P4 | BODY-05 | AI 운동/루틴 제안, 결과 수정 및 확인 후 적용, 실제 기록 수정 금지. |
| BODY-011 | P4 | SETTINGS-05 | LookinBody 등 외부 연동은 계약/권한/가용성 확인 후 구현. |

### 데이터 및 파일
- `body_measurements`: id, measured_at, source_type, device_model, height_cm, weight_kg, skeletal_muscle_mass_kg, body_fat_mass_kg, body_fat_percent, fat_free_mass_kg, total_body_water_l, protein_kg, mineral_kg, bmi, basal_metabolic_rate, visceral_fat_level, visceral_fat_area_cm2, waist_hip_ratio, ecw_tbw_ratio, inbody_score, measurement_context_json, note 및 공통 감사 컬럼. 미측정값 NULL. 날짜만 확인되면 날짜 정밀도 별도 기록, 임의 시각 생성 금지.
- `body_segment_details`: measurement_id, segment (left_arm/right_arm/trunk/left_leg/right_leg), lean_mass_kg, fat_mass_kg, 공통 컬럼. `body_measurement_files`: measurement_id, app-relative file key, hash, mime, size, 공통 컬럼. `body_ocr_results`: 추출 후보, confidence(가능한 경우), parser_version, 확인 상태. `body_analysis_results`, `body_goals`는 후속 구현.
- 원본은 앱 전용 파일 저장소에 사용자 선택으로 보존; SQLite는 메타데이터만 저장. 불필요한 OCR 원문·개인식별정보 제거, 임시 파일 정리, 명시적 영구 삭제 시 파일/파생 데이터 포함. 민감 데이터 로그/테스트 fixture 금지.
- 기술 후보: expo-camera/image-picker/document-picker/file-system/image-manipulator, Google ML Kit 또는 검증된 로컬 OCR 모듈, PDF 파서. Development Build로 양 플랫폼 한국어·기종별 실제 샘플 검증 후 선정. OCR 신뢰도·정확도는 아직 검증되지 않음.
- Native adapters/camera, adapters/ocr, services/body-composition, database/repositories/body.repository; Web pages/body, components/body, services/body.service. Bridge는 BODY_LIST, BODY_SCAN_OPEN, BODY_IMPORT, BODY_SAVE, BODY_DELETE, BODY_ANALYZE 등 typed allowlist를 확장. 원본 이미지 경로를 임의의 웹 URL로 노출하지 않는다.

## 23. 기능 ID ↔ 화면 ID ↔ 단계별 완료 기준
| 단계 | 기능 ID | 화면 | 완료 기준 |
|---|---|---|---|
| P0 | HOME-001/002/004 | HOME-01 | 가입 없이 타이머 진입, 활성 타이머 복구, 중복 세션 금지 |
| P0 | TM-001~014 | TIMER-01/02/03/04 | 독립 타이머 모드, 수동 완료 횟수, 휴식 만료, pause/resume/skip/finish/restore, 자동 구간과 수동 완료 구분 |
| P0 | TS-003/005/006 | TIMER-08 · TIMER-01 | 동일 설정 반복·읽기 전용 진행 조회·복구·원본 보존 |
| P1 | WK-013/014 · TS-001/002/004 | WORKOUT-01/02/04 | +30초 및 세트별 시간 설정, 단독 타이머 차단 |
| P2 | RT-006 | ROUTINE-02/04 · TIMER-09 · WORKOUT-01 | 세트별 시간 계획 및 루틴 실행 중 +30초 |
| P0 | TP-001~006 | TIMER-05/06 | 타이머 목록·생성·편집·복사·삭제·정렬·즉시 실행, 스냅샷 보존 |
| P0 | NT-001~007, SET-001/002 | SETTINGS-01/02 | 설정 지속, 볼륨/미리 듣기, 권한·알림 예약/취소, OS 제약, 타이머 데이터 삭제 확인 |
| P1 | HOME-001/003, EX-001~003 | HOME-02, EXERCISE-01/02 | 자유 운동, 검색·선택·이미지+이름+타깃 부위, 오프라인, 사용자 정의 운동 |
| P1 | WK-001~012, HIS-001~003 | WORKOUT-01~06, HISTORY-01~04 | 세트 CRUD, 이전 실제값 조회, 순서/교체, 결과 및 수동 기록·수정·삭제 |
| P1 | 데이터 관리 | SETTINGS-03/04 | 백업 검증·복원 rollback, 운동 마스터 업데이트, 기록 설정 |
| P2 | RT-001~005 | ROUTINE-01~04 | 루틴 생성·수정·복사·삭제·실행, 기록으로 루틴 만들기, 스냅샷 보존 |
| P3 | REC-001~004, HIS-004 | EXERCISE-01, HISTORY-05/06 | 추천·근거, PR·볼륨·그래프·통계, 수정/삭제 재계산 |
| P4 | BODY-001~011, AI | BODY-01~05 | 체성분 입력/OCR 검증, 분석, AI 제안 사용자 확인 |

### Bridge 명령 계약 보강
version, requestId, type, payload를 검증. mutation에 commandId 및 필요 시 expectedVersion. 오류: VALIDATION_ERROR, UNSUPPORTED_VERSION, NOT_FOUND, ACTIVE_SESSION_EXISTS, CONFLICT, PERMISSION_DENIED, INTERNAL_ERROR, TIMEOUT. 동일 commandId 재시도는 같은 결과. APP_READY 후 조회, 변경 이벤트의 entity/ids/revision으로 필요한 캐시 무효화. WebView 실패 시 Native 타이머 접근, release 개발 origin 차단.

### 단계별 검증
- P0: 프리셋 CRUD·재실행·삭제/수정 후 활성 스냅샷 보존·정렬·오프라인, 빈 DB·비행기 모드, 권한 거부, 완료 연타, 자동 만료 구간 미확정, 잠금/강제 종료/시각 변경 복구, 알림 재예약·종료 취소, 미니 타이머 표시/복귀·WebView 재로드·백그라운드 복원, Docker/로컬 CI.
- P1: 24초+30=54초, 만료+30=30초, 세트별 시간 및 알림 재예약; 운동 이미지 대체, 입력 초안 복구, 수동 기록 및 수정, 세트 중복 방지, 기록 저장 실패, 백업 검증/rollback.
- P2: Native 시트 초안 적용/취소·stale 응답 차단, 세트별 시간 설정 및 실행 중 연장; 원본 루틴 및 과거 스냅샷 보존.
- P3: 빈 이력 추천 fallback, 수정/삭제 시 통계·추천 갱신.
- P4: 비식별 실제 OCR 샘플, 단위/누락/중복, 파일 삭제, AI 스키마 및 오프라인 fallback.

## 24. Codex 전달 및 변경 통제

1. 먼저 기존 코드/AGENTS.md 확인 후 본 최신 명세와 스토리보드 전체를 읽는다. 기존 Feature-based 또는 core/domain 구조와 충돌하면 본 문서 기준으로 수정 계획을 작성한다.
2. M0에서 내장 WebView 로딩·Bridge handshake·SQLite migration을 양 플랫폼에서 먼저 검증한다. 로컬 웹과 Docker 선택 실행을 문서화한다.
3. M1에서 P0 타이머만 구현·출시 검증한다. M2~M5는 P1~P4로 순차 진행하며 별도 승인 전 구현하지 않는다.
4. 실제 동작하지 않는 버튼·목업·임시 데이터를 완료로 처리하지 않는다. 사용자 데이터가 없는 경우 빈 상태를 제공한다. 실기기 검증이 불가능한 항목은 미검증으로 표시한다.
5. 코드 구조를 불필요하게 추상화하지 않는다. features/, packages/core, packages/domain 생성 금지. 최신 명세 변경은 ADR/문서에 기록한다.

### 설계 결정 및 검증 범위
명시적으로 확정: iOS/Android, TypeScript, 일반 웹 UI와 Native 타이머, SQLite 감사 컬럼, Layer-based, core/domain 제외, Monorepo, AI/인바디 후속 확장. 제안 기본값: 앱 내장 웹, React+Vite, pnpm, Docker 웹 선택 실행, 가입 없음, 90초(P1/P2 연장 30초), 음성 OFF, 집중 모드 우선, P0 Native 미니 타이머. AI 공급자, OCR 기종/라이브러리, 최소 OS, 앱 이름, 서버 동기화 방식 미확정. 문서와 스토리보드만 작성하며 실제 구현/빌드/실기기 검증은 수행하지 않았다.

## v3.1 변경 이력 (유지)
- EXERCISE-01 운동 선택 목록의 이미지·운동명·타깃 부위 UI 및 EX-003 수용 기준 추가. 추천 및 이전 기록 자동 입력 로직은 유지. 이미지 원본 제작·선정은 구현 단계에서 진행.

## 공식 기술 문서
- https://docs.expo.dev/versions/latest/sdk/sqlite/
- https://docs.expo.dev/versions/latest/sdk/notifications/
- https://docs.expo.dev/versions/latest/sdk/speech/
- https://github.com/react-native-webview/react-native-webview/blob/master/docs/Guide.md
- https://vite.dev/guide/
- https://www.sqlite.org/lang.html
- https://docs.docker.com/compose/
- https://pnpm.io/workspaces
- https://developers.google.com/ml-kit/vision/text-recognition/v2

## 단계 배정 보충 규칙 (v3.10)
- P0: 저장된 타이머 목록 관리 및 단독 타이머의 화면 꺼짐 방지, 수동 완료 횟수 취소, 저장 실패/재시도, 종료 확인/요약은 타이머 기능으로 포함한다. 운동 기록을 요구하지 않는다.
- P1: 운동 중 종목 교체·추가, 측정 방식(중량/맨몸/보조/추가 중량/시간), 증감 단위, 워밍업/본세트, 초안 복구, 마스터 버전 업데이트, 운동 상세·즐겨찾기·메모·슈퍼/드롭세트·RPE/RIR·기구 및 장소 관리. 백업은 파일 검증 후 교체 복원; 병합은 후속 P1 개선.
- P2: 요일별 루틴·예상 시간·계획 목표·P0 타이머 프리셋 선택/연동. 원본 루틴 저장은 명시 확인.
- P3: 실제 휴식 패턴·부위별 운동량·연관/대체 추천·점진적 과부하(사용자 승인)·추정 1RM. 미확인 실측값은 제외.
- P4: 직접 입력도 포함한 전체 인바디/체성분 기능, AI 및 필요한 서버.
- 각 단계의 상세 후속 기능은 해당 단계 내부에서 우선순위를 별도 관리한다. 이 문서는 단계 재분류이며 실제 구현 및 실기기 검증은 수행하지 않았다.

## v3.9 변경 이력 (이전 정책)
- v3.8 대비 다음 세트 자동 시작 옵션 및 전이 제거. 마지막 세트 휴식 ON/OFF 설정 추가(기본 ON으로 기존 동작 유지).
- v3.7 대비 무제한 반복 제거. 목표 세트 수 정수 1~100 필수, 빠른 시작/신규 프리셋 기본 4세트(설계 기본값). 당시의 다음 세트 자동 시작 정책은 v3.9에서 폐기되었다. P1~P4 및 기타 UI 정책은 유지.
- 기타 v3.6 UI 간소화 제안(홈 목록 통합, 유형 선택, 전역 알림 등)은 이번 요청에서 확정하지 않아 미적용.
- 사용자 요청: +30초 더 쉬기 및 개별 세트 시간 설정은 P1 운동 기록/P2 루틴 기록으로 이동. P0 동일 설정 반복만 유지. 나머지 v3.6 정책 유지.
- v3.5 대비 TM-012 추가: 운동 카운트다운 종료 시 휴식 자동 시작 도입(당시 v3.10의 마지막 휴식 조건 적용). 상태 머신, 예약 알림, 복구, 수용 기준 및 스토리보드 반영.
- v3.4 대비 알림 볼륨(NT-007) 추가, 실행 중 세트 추가/편집/정렬/삭제 제거, 카운트다운만 지원. 만료 시 00:00 표시, 전체 시간은 종료 요약으로만 제공. 유한 계획 종료 준비에서 추가 불가. P1~P4 단계 유지.
- v3.3에서 기존 v3.2 P0~P4 단계 유지. 독립 타이머 프리셋 목록/편집을 P2에서 P0으로 이동하고 TP-001~006, TIMER-05/06, SQLite 및 Bridge 계약을 추가.

- 레거시 STOPWATCH 설정이 실제로 존재할 경우 묵시적 시간 변환 금지: 기존 데이터 보존, 실행 전 카운트다운 시간 또는 OFF 선택을 요청하고 검증 후 저장. P0 반복 횟수/공통 시간은 실행 전에만 편집. P1~P2의 운동 기록 세트 편집은 별도 기능이며 P0 타이머 계획 편집 권한을 부여하지 않는다.
- 알림 기술 참고: https://docs.expo.dev/versions/latest/sdk/audio/ · https://docs.expo.dev/versions/latest/sdk/speech/ · https://developer.apple.com/documentation/usernotifications/unnotificationsound · https://developer.android.com/develop/ui/compose/notifications/channels


## v3.10 UI 표기 통일 (변경 이력)
- TIMER-02 및 TIMER-06의 마지막 세트 휴식 선택 UI는 `ON / OFF`로 표시한다. 기본 ON, 휴식 타이머 OFF이면 해당 설정을 숨기고 유효값 false로 정규화한다. 데이터 필드 `final_rest_enabled` / `finalRestEnabled`와 기존 상태 전이 및 DB 구조는 변경하지 않는다.
- 운동/휴식 활성 설정도 화면에는 ON/OFF로 표시한다. 내부 work_mode의 OFF/COUNTDOWN 값은 유지한다.
- P0~P4 및 v3.9의 그 외 정책 유지. 홈/목록 통합, 알림 전역 단일화 등 이전 제안은 미확정으로 적용하지 않는다.

## v3.11 변경 요약 (이전 변경 이력)
- P0 운동 시간 ON에서만 세트 활성화. 운동 OFF는 휴식 전용 1회, target_count=NULL, currentSet=NULL, final_rest_enabled=false. 세트 관련 UI/명령을 사용하지 않는다. P1/P2 실제 운동 세트는 기존대로 유지.
- 초기 휴식 전용 빠른 시작 90초. 운동 ON 신규 설정 기본 4세트, 마지막 휴식은 운동·휴식 모두 ON에서만 선택.
- 구현 세부는 동봉 S2 상태 머신, DB/SQL, Bridge, AGENTS.md 참조. M0/M1 세부 Task·테스트 매트릭스는 별도 작성 대상. 별도 승인 없이 새로운 기능 또는 아키텍처를 추가하지 않는다.

## v3.12 변경 요약
- P0 TM-014/TIMER-03 추가, P1/P2 타이머 UI Native 통합 및 P2 TIMER-09 시트 추가. 다른 화면의 Native 전환은 미승인으로 보류. DB 및 P0 Bridge wire contract 변경 없음.
- 기본 설계 결정: mini는 앱 내부 전용, 일시정지/재개/복귀만, 외부 OS 실시간 UI 미포함. 실제 앱/실기기 미검증.

## P0 운동 전 대기 추가 결정 (TM-012, TM-014, TP-002)

[운동 전 대기 결정 기록](DATABASE.md#001-운동-전-대기)을 기존 즉시 운동 시작 규칙에 우선 적용한다. 운동 ON에서만 대기 시간을 설정한다. 대기 합계는 꺼짐 0, 가장 처음 한 번만 설정 시간 1회, 운동 세트마다 시작 전 설정 시간 × N이다. 수동으로 세트를 시작하면 해당 대기 후 같은 세트 운동이 자동 시작된다. 휴식 전용에는 적용하지 않는다.
