import { tokens } from '@fitness/shared';
import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Platform,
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
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      accessibilityRole={checked === undefined ? 'button' : 'switch'}
      accessibilityLabel={label}
      accessibilityState={{ disabled, checked }}
      disabled={disabled}
      onPress={disabled ? undefined : onPress}
      style={({ pressed }) => ({
        minHeight: tokens.touchSize,
        minWidth: tokens.touchSize,
        outlineWidth: focused && !disabled ? tokens.focusWidth : 0,
        outlineOffset: 2,
        outlineColor: colors.work,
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
  // Android의 실시간 영역과 중복되지 않도록 iOS에서만 새 오류 안내
  useEffect(() => {
    if (Platform.OS === 'ios' && error)
      AccessibilityInfo.announceForAccessibility(error);
  }, [error]);
  const disabled = !editable || !!readOnly;
  return (
    <View style={{ gap: tokens.gap }}>
      <Text
        // 입력란의 접근성 레이블과 화면 제목이 중복 낭독되지 않도록 별도 탐색 제외
        accessible={false}
        importantForAccessibility="no"
        style={{ color: colors.text, fontSize: tokens.fontSize }}
      >
        {label}
        {disabled ? ' (사용 불가)' : ''}
      </Text>
      <TextInput
        {...props}
        editable={!disabled}
        accessibilityLabel={error ? label + ', 오류, ' + error : label}
        accessibilityState={{ ...props.accessibilityState, disabled }}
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
          borderColor: focused
            ? colors.work
            : error
              ? colors.error
              : colors.muted,
        }}
      />
      {error && (
        <Text
          accessible={false}
          accessibilityLiveRegion="polite"
          style={{ color: colors.error, fontSize: tokens.fontSize }}
        >
          오류 · {error}
        </Text>
      )}
    </View>
  );
}
