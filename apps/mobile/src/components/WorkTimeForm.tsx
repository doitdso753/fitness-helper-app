import { tokens, type TimerConfig } from '@fitness/shared';
import { View, Text } from 'react-native';
import { useWorkTime } from '../hooks/useWorkTime';
import { usePalette } from '../hooks/usePalette';
import { Button, Field } from './Controls';

export function WorkTimeForm({
  config,
  onApply,
  onCancel,
}: {
  config: TimerConfig;
  onApply: (next: TimerConfig) => void;
  onCancel?: () => void;
}) {
  const form = useWorkTime(config);
  const colors = usePalette();
  return (
    <View style={{ gap: tokens.space }}>
      <Button
        label="운동 타이머"
        checked={form.seconds !== null}
        onPress={form.toggle}
      />
      {/* 운동 OFF로 입력란이 숨겨져도 운동·휴식 동시 OFF 오류는 별도 표시 */}
      {form.seconds !== null ? (
        <Field
          label="운동 시간(초)"
          keyboardType="number-pad"
          value={form.seconds}
          onChangeText={form.change}
          error={form.error}
        />
      ) : form.error ? (
        <Text accessibilityRole="alert" style={{ color: colors.error }}>
          {form.error}
        </Text>
      ) : null}
      <Button
        label="설정 적용"
        disabled={!!form.error}
        onPress={() => {
          const next = form.apply();
          if (next) onApply(next);
        }}
      />
      {onCancel && <Button label="취소" onPress={onCancel} />}
    </View>
  );
}
