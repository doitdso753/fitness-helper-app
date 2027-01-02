import { tokens } from '@fitness/shared';
import { useState } from 'react';
import {
  Pressable,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { usePalette } from '../hooks/usePalette';

export function Button({
  label,
  disabled = false,
  checked,
  onPress,
}: {
  label: string;
  disabled?: boolean;
  checked?: boolean;
  onPress: () => void;
}) {
  const colors = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: tokens.touchSize,
        minWidth: tokens.touchSize,
        maxWidth: '100%',
        padding: tokens.space,
        justifyContent: 'center',
        borderRadius: tokens.radius,
        backgroundColor: disabled
          ? colors.muted
          : pressed
            ? colors.pressed
            : colors.rest,
      })}
    >
      <Text
        style={{
          color: colors.surface,
          fontSize: tokens.fontSize,
          textAlign: 'center',
          fontWeight: '600',
        }}
      >
        {label}
        {checked === undefined ? '' : checked ? ' · ON' : ' · OFF'}
        {disabled ? ' (사용 불가)' : ''}
      </Text>
    </Pressable>
  );
}

export function Field({
  label,
  error,
  editable = true,
  readOnly,
  onFocus,
  onBlur,
  ...props
}: Omit<TextInputProps, 'style'> & { label: string; error?: string }) {
  const colors = usePalette();
  const [focused, setFocused] = useState(false);
  const disabled = !editable || !!readOnly;
  return (
    <View style={{ gap: tokens.gap }}>
      <Text style={{ color: colors.text, fontSize: tokens.fontSize }}>
        {label}
        {disabled ? ' (사용 불가)' : ''}
      </Text>
      <TextInput
        {...props}
        editable={!disabled}
        accessibilityLabel={label}
        accessibilityHint={error}
        placeholderTextColor={colors.muted}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={{
          color: disabled ? colors.muted : colors.text,
          backgroundColor: colors.surface,
          minHeight: tokens.touchSize,
          padding: tokens.space,
          fontSize: tokens.fontSize,
          borderRadius: tokens.radius,
          borderWidth: tokens.focusWidth,
          borderColor: error
            ? colors.error
            : focused
              ? colors.work
              : colors.muted,
        }}
      />
      {error && (
        <Text
          accessibilityRole="alert"
          style={{ color: colors.error, fontSize: tokens.fontSize }}
        >
          오류 · {error}
        </Text>
      )}
    </View>
  );
}
