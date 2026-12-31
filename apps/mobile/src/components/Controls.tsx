import { tokens } from '@fitness/shared';
import { Pressable, Text, TextInput, View, useColorScheme } from 'react-native';
import type { TextInputProps } from 'react-native';

function usePalette() {
  return useColorScheme() === 'dark' ? tokens.dark : tokens.light;
}

export function Button({
  label,
  disabled,
  onPress,
}: {
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const colors = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: tokens.touchSize,
        padding: tokens.space,
        justifyContent: 'center',
        backgroundColor: disabled ? colors.muted : colors.rest,
        borderRadius: tokens.radius,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Text
        style={{
          color: colors.surface,
          fontSize: tokens.fontSize,
          textAlign: 'center',
        }}
      >
        {label}
        {disabled ? ' (사용 불가)' : ''}
      </Text>
    </Pressable>
  );
}

export function Field({
  label,
  error,
  ...props
}: Omit<TextInputProps, 'style'> & {
  label: string;
  error?: string;
}) {
  const colors = usePalette();
  return (
    <View style={{ gap: tokens.space }}>
      <Text style={{ color: colors.text, fontSize: tokens.fontSize }}>
        {label}
      </Text>
      <TextInput
        {...props}
        accessibilityLabel={label}
        accessibilityHint={error}
        style={{
          color: colors.text,
          backgroundColor: colors.surface,
          minHeight: tokens.touchSize,
          padding: tokens.space,
          fontSize: tokens.fontSize,
          borderRadius: tokens.radius,
          borderWidth: 1,
          borderColor: error ? colors.error : colors.muted,
        }}
      />
      {error && (
        <Text accessibilityRole="alert" style={{ color: colors.error }}>
          오류 · {error}
        </Text>
      )}
    </View>
  );
}
