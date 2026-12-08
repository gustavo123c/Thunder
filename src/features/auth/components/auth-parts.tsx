import { forwardRef } from 'react';
import { Platform, Pressable, Text, type TextInputInstance, View } from 'react-native';

import { TextField } from '@/components/ui/TextField';

import { OTP_LENGTH, normalizeCode } from '../credentials';

type TextLinkProps = {
  label: string;
  onPress: () => void;
  testID?: string;
  disabled?: boolean;
  align?: 'center' | 'left' | 'right';
};

/** Secondary action written as an orange text link. */
export function TextLink({ label, onPress, testID, disabled, align = 'center' }: TextLinkProps) {
  const alignClass =
    align === 'center' ? 'self-center' : align === 'right' ? 'self-end' : 'self-start';
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      hitSlop={8}
      onPress={onPress}
      testID={testID}
      className={`${alignClass} py-1 active:opacity-60`}
    >
      <Text className={`font-semibold ${disabled ? 'text-ink-400' : 'text-accent'}`}>{label}</Text>
    </Pressable>
  );
}

/** "Ainda não tem conta? Criar conta" */
export function SwitchAuthRow({
  question,
  label,
  onPress,
  testID,
}: {
  question: string;
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <View className="flex-row items-center justify-center gap-1">
      <Text className="text-ink-400">{question}</Text>
      <TextLink label={label} onPress={onPress} testID={testID} />
    </View>
  );
}

type CodeFieldProps = {
  value: string;
  onChangeText: (code: string) => void;
  error?: string;
  testID?: string;
  onSubmitEditing?: () => void;
};

/** The 6-digit code from the e-mail. Accepts paste ("123 456") and the keyboard's autofill. */
export const CodeField = forwardRef<TextInputInstance, CodeFieldProps>(function CodeField(
  { value, onChangeText, error, testID, onSubmitEditing },
  ref,
) {
  return (
    <TextField
      ref={ref}
      label="Código"
      testID={testID}
      value={value}
      onChangeText={(text) => onChangeText(normalizeCode(text))}
      error={error}
      placeholder={'0'.repeat(OTP_LENGTH)}
      keyboardType="number-pad"
      textContentType="oneTimeCode"
      autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
      maxLength={OTP_LENGTH + 2}
      returnKeyType="go"
      onSubmitEditing={onSubmitEditing}
      style={{ fontVariant: ['tabular-nums'], letterSpacing: 6 }}
    />
  );
});

/** "Reenviar código" with the wait shown in place ("Reenviar código em 42 s"). */
export function ResendCodeLink({
  remaining,
  sending,
  onPress,
  testID,
}: {
  remaining: number;
  sending: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const label = sending
    ? 'Enviando…'
    : remaining > 0
      ? `Reenviar código em ${remaining} s`
      : 'Reenviar código';
  return (
    <TextLink label={label} onPress={onPress} disabled={sending || remaining > 0} testID={testID} />
  );
}
