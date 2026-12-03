import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';

import { Screen } from './Screen';

type AuthScreenLayoutProps = {
  title: string;
  subtitle: string;
  children: ReactNode;
};

/** Brand header + scrollable, keyboard-aware body for sign in / sign up. */
export function AuthScreenLayout({ title, subtitle, children }: AuthScreenLayoutProps) {
  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView
          contentContainerClassName="flex-grow justify-center gap-8 py-8"
          keyboardShouldPersistTaps="handled"
        >
          <View className="gap-6">
            <Text className="font-display text-[36px] leading-[42px] tracking-[-1px] text-ink-50">
              Thunder
            </Text>
            <View className="gap-1.5">
              <Text className="text-[22px] font-semibold tracking-[-0.3px] text-ink-50">
                {title}
              </Text>
              <Text className="text-base leading-6 text-ink-400">{subtitle}</Text>
            </View>
          </View>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
