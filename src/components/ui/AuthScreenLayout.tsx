import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useThemeColors } from '@/theme/theme';

import { KeyboardFooterLayout } from './KeyboardFooterLayout';
import { Screen } from './Screen';

type AuthScreenLayoutProps = {
  title: string;
  subtitle: string;
  /** The fields. */
  children: ReactNode;
  /** Main button (and its message/link): stays visible above the keyboard. */
  footer: ReactNode;
  /** Shows a back arrow (screens reached from the sign-in screen). */
  onBack?: () => void;
};

/**
 * Sign in, sign up, password recovery and code screens: brand header and fields that scroll,
 * the main button fixed above the keyboard and the home indicator.
 */
export function AuthScreenLayout({
  title,
  subtitle,
  children,
  footer,
  onBack,
}: AuthScreenLayoutProps) {
  const theme = useThemeColors();
  return (
    <Screen>
      <KeyboardFooterLayout footer={footer} contentClassName="justify-center gap-8 py-8">
        <View className="gap-6">
          {onBack ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Voltar"
              testID="auth-back"
              hitSlop={10}
              onPress={onBack}
              className="-ml-1 h-11 w-11 justify-center active:opacity-60"
            >
              <Ionicons name="chevron-back" size={26} color={theme.ink[50]} />
            </Pressable>
          ) : (
            <Text className="font-display text-[36px] leading-[42px] tracking-[-1px] text-ink-50">
              Thunder
            </Text>
          )}
          <View className="gap-1.5">
            <Text
              accessibilityRole="header"
              className="text-[22px] font-semibold tracking-[-0.3px] text-ink-50"
            >
              {title}
            </Text>
            <Text className="text-base leading-6 text-ink-400">{subtitle}</Text>
          </View>
        </View>
        {children}
      </KeyboardFooterLayout>
    </Screen>
  );
}
