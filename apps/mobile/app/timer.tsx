import { useCountdown } from '../src/hooks/useCountdown';
import { useState } from 'react';
import { tokens } from '@fitness/shared';
import { ScrollView, Text, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { usePalette } from '../src/hooks/usePalette';
import { useTimerDraft } from '../src/hooks/useTimerDraft';
import { TimerTimeForm } from '../src/components/TimerTimeForm';
import { Button } from '../src/components/Controls';

const labels = {
  PREP: '운동 전 대기',
  WORK: '운동 중',
  REST: '휴식 중',
  READY: '다음 세트 대기',
  REST_TARGET_REACHED: '휴식 종료',
  READY_TO_FINISH: '종료 준비',
};

function formatTime(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return (
    (hours ? pad(hours) + ':' : '') + pad(minutes) + ':' + pad(seconds % 60)
  );
}

export default function TimerScreen() {
  const colors = usePalette();
  const countdown = useCountdown();
  const { timer } = countdown;
  // 수동 시작 대기와 일시정지 모두 종료 시각이 없으므로 저장된 잔여 시간으로 구분
  const paused = timer?.pausedRemainingMs != null;
  const { config, setConfig, failed, plannedSeconds } = useTimerDraft();
  const [editing, setEditing] = useState(false);
  return (
    <SafeAreaView
      edges={['left', 'right', 'bottom']}
      style={{ flex: 1, backgroundColor: colors.surface }}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ padding: tokens.space * 2, gap: tokens.space }}
      >
        <Text
          accessibilityRole="header"
          style={{
            fontSize: tokens.titleSize,
            fontWeight: '700',
            color: colors.text,
          }}
        >
          {timer
            ? paused
              ? labels[timer.phase] + ' · 일시정지'
              : labels[timer.phase]
            : editing
              ? '타이머 설정'
              : '타이머 준비'}
        </Text>
        {!!countdown.error && (
          <Text accessibilityRole="alert" style={{ color: colors.error }}>
            {countdown.error}
          </Text>
        )}
        {countdown.loading ? (
          <ActivityIndicator accessibilityLabel="타이머 확인 중" />
        ) : countdown.failed ? (
          <>
            <Text accessibilityRole="alert" style={{ color: colors.error }}>
              타이머 상태를 확인하지 못했습니다.
            </Text>
            <Button
              label="다시 시도"
              disabled={countdown.busy}
              onPress={countdown.retry}
            />
          </>
        ) : timer ? (
          <>
            <Text
              accessibilityLiveRegion="none"
              style={{
                color:
                  timer.phase === 'WORK'
                    ? colors.work
                    : timer.phase === 'REST'
                      ? colors.rest
                      : colors.text,
                fontWeight: '700',
                fontSize: tokens.titleSize * 1.5,
                fontVariant: ['tabular-nums'],
              }}
            >
              {formatTime(countdown.seconds)}
            </Text>
            {timer.currentSet !== null && (
              <Text style={{ color: colors.text, fontSize: tokens.fontSize }}>
                {timer.currentSet} / {timer.config.targetCount}세트
              </Text>
            )}
            {(paused || timer.deadlineMs !== null) && (
              <Button
                label={paused ? '재개' : '일시정지'}
                disabled={countdown.busy}
                onPress={countdown.togglePause}
              />
            )}
            <Button
              label="종료"
              disabled={countdown.busy}
              onPress={countdown.confirmFinish}
            />
          </>
        ) : failed ? (
          <Text accessibilityRole="alert" style={{ color: colors.error }}>
            설정을 불러오지 못했습니다. 화면을 다시 열어 주세요.
          </Text>
        ) : !config ? (
          <ActivityIndicator accessibilityLabel="설정 불러오는 중" />
        ) : editing ? (
          <TimerTimeForm
            config={config}
            onApply={(next) => {
              // TIMER-02에서 적용한 값은 저장된 빠른 타이머 설정을 유지하고 현재 화면에만 반영
              setConfig(next);
              setEditing(false);
            }}
            onCancel={() => setEditing(false)}
          />
        ) : (
          <>
            <Text style={{ color: colors.work, fontSize: tokens.fontSize }}>
              운동 ·{' '}
              {config.workDurationMs === null
                ? 'OFF'
                : config.workDurationMs / 1000 + '초'}
            </Text>
            <Text style={{ color: colors.rest, fontSize: tokens.fontSize }}>
              휴식 ·{' '}
              {config.restDurationMs === null
                ? 'OFF'
                : config.restDurationMs / 1000 + '초'}
            </Text>
            {config.targetCount !== null && (
              <Text style={{ color: colors.text, fontSize: tokens.fontSize }}>
                목표 {config.targetCount}세트
              </Text>
            )}
            {config.workMode === 'COUNTDOWN' && config.restEnabled && (
              <Text style={{ color: colors.text, fontSize: tokens.fontSize }}>
                마지막 세트 휴식 · {config.finalRestEnabled ? 'ON' : 'OFF'}
              </Text>
            )}
            <Text style={{ color: colors.text, fontSize: tokens.fontSize }}>
              설정 시간 합계 · {plannedSeconds}초
            </Text>
            <Button
              label="타이머 시작"
              disabled={countdown.busy}
              onPress={() => countdown.start(config)}
            />
            <Button
              disabled={countdown.busy}
              label="타이머 설정"
              onPress={() => setEditing(true)}
            />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
