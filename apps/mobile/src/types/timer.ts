import type { TimerConfig } from '@fitness/shared';

// 단조 시계의 기준점이 같은지 판단하기 위해 두 시각과 프로세스 식별자(epoch)를 함께 보관
export type ClockSample = { wallMs: number; monoMs: number; epoch: string };
export type TimerPhase =
  | 'PREP'
  | 'WORK'
  | 'REST'
  | 'READY'
  | 'REST_TARGET_REACHED'
  | 'READY_TO_FINISH';
export type ActiveTimer = Readonly<{
  sessionId: string;
  revision: number;
  config: TimerConfig;
  phase: TimerPhase;
  currentSet: number | null;
  intervalId: string | null;
  pausedRemainingMs: number | null;
  deadlineMs: number | null;
  clock: ClockSample;
}>;
export type TimerJob = {
  kind: 'WORK_END' | 'WORK_PRE' | 'REST_END' | 'REST_PRE';
  fireAtMs: number;
};
export type TimerEvent = {
  commandId: string;
  type:
    | 'START_SESSION'
    | 'PAUSE'
    | 'RESUME'
    | 'FINISH'
    | 'PREP_DEADLINE'
    | 'WORK_DEADLINE'
    | 'REST_DEADLINE';
  payload: string;
  hash: string;
  effectiveAtMs: number;
};
