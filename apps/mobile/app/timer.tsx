import { useState } from 'react';
import { tokens } from '@fitness/shared';
import { ScrollView, Text, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { usePalette } from '../src/hooks/usePalette';
import { useTimerDraft } from '../src/hooks/useTimerDraft';
import { TimerTimeForm } from '../src/components/TimerTimeForm';
import { Button } from '../src/components/Controls';

export default function TimerScreen() {
  const colors = usePalette();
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
          {editing ? '타이머 설정' : '타이머 준비'}
        </Text>
        {failed ? (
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
            <Button label="타이머 설정" onPress={() => setEditing(true)} />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
