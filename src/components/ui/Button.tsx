import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Text } from 'react-native';

import { useThemeColors } from '@/theme/theme';
import { colors, type ThemeColors } from '@/theme/tokens';

import { PressableScale } from './PressableScale';

type ButtonVariant = 'primary' | 'secondary' | 'ghost';

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  /** Optional leading icon (Ionicons). */
  icon?: ComponentProps<typeof Ionicons>['name'];
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  testID?: string;
};

const containerByVariant: Record<ButtonVariant, string> = {
  primary: 'bg-bolt-500 active:opacity-85',
  secondary: 'bg-ink-700 active:opacity-80',
  ghost: 'active:opacity-60',
};

const labelByVariant: Record<ButtonVariant, string> = {
  primary: 'text-onbolt',
  secondary: 'text-ink-50',
  ghost: 'text-ink-400',
};

function iconColorFor(variant: ButtonVariant, theme: ThemeColors): string {
  if (variant === 'primary') return colors.onBolt;
  return variant === 'secondary' ? theme.ink[50] : theme.ink[300];
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  loading = false,
  className = '',
  testID,
}: ButtonProps) {
  const theme = useThemeColors();
  const isDisabled = disabled || loading;
  // `flex-1` sizes the button in its row, so it goes on the animated wrapper only. On the inner
  // Pressable it would set flexBasis 0, which on iOS/Android (Yoga) overrides h-14 and collapses
  // the button to zero height (the onboarding "Continuar" vanished; the web kept it visible).
  const fills = /(^|\s)flex-1(\s|$)/.test(className);
  const innerClassName = className.replace(/(^|\s)flex-1(?=\s|$)/g, ' ').trim();

  return (
    <PressableScale
      // Layout classes that size the button in its row belong to the animated wrapper.
      containerStyle={fills ? { flex: 1 } : undefined}
      haptics={variant === 'primary' ? 'light' : undefined}
      accessibilityRole="button"
      testID={testID}
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      className={`h-14 flex-row items-center justify-center gap-2 rounded-full px-6 ${containerByVariant[variant]} ${isDisabled ? 'opacity-40' : ''} ${innerClassName}`}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? colors.onBolt : theme.accent} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={18} color={iconColorFor(variant, theme)} /> : null}
          <Text className={`text-base font-semibold ${labelByVariant[variant]}`}>{label}</Text>
        </>
      )}
    </PressableScale>
  );
}
