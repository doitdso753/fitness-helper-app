import { tokens, type TimerConfig } from '@fitness/shared';
import { View, Text } from 'react-native';
import { useTimerTime } from '../hooks/useTimerTime';
import { usePalette } from '../hooks/usePalette';
import { Button, Field } from './Controls';

export function TimerTimeForm({
  config,
  onApply,
  onCancel,
}: {
  config: TimerConfig;
  onApply: (next: TimerConfig) => void;
  onCancel?: () => void;
}) {
  const form = useTimerTime(config);
  const colors = usePalette();
  return (
    <View style={{ gap: tokens.space }}>
      <Button
        label="운동 타이머"
        checked={form.workSeconds !== null}
        onPress={form.toggle}
      />
      {form.workSeconds !== null && (
        <Field
          label="운동 시간(초)"
          keyboardType="number-pad"
          value={form.workSeconds}
          onChangeText={form.change}
          error={form.workError}
        />
      )}
      <Button
        label="휴식 타이머"
        checked={form.restSeconds !== null}
        onPress={form.toggleRest}
      />
      {form.restSeconds !== null && (
        <Field
          label="휴식 시간(초)"
          keyboardType="number-pad"
          value={form.restSeconds}
          onChangeText={form.changeRest}
          error={form.restError}
        />
      )}
      {form.targetCount !== null && (
        <Field
          label="목표 세트 수"
          keyboardType="number-pad"
          value={form.targetCount}
          onChangeText={form.changeTargetCount}
          error={form.countError}
        />
      )}
      {form.finalRest !== null && (
        <Button
          label="마지막 세트 휴식"
          checked={form.finalRest}
          onPress={form.toggleFinalRest}
        />
      )}
      {form.modeError && (
        <Text accessibilityRole="alert" style={{ color: colors.error }}>
          {form.modeError}
        </Text>
      )}
      <Button
        label="설정 적용"
        disabled={form.disabled}
        onPress={() => {
          const next = form.apply();
          if (next) onApply(next);
        }}
      />
      {onCancel && <Button label="취소" onPress={onCancel} />}
    </View>
  );
}
