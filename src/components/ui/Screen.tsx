import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type ScreenProps = {
  children: ReactNode;
  className?: string;
  /** false for full-bleed lists that apply the 24 px margin to their own content. */
  padded?: boolean;
};

/** Base container for every screen: safe areas, page background and 24 px side margins. */
export function Screen({ children, className = '', padded = true }: ScreenProps) {
  return (
    <SafeAreaView className="flex-1 bg-ink-900" edges={['top']}>
      <View className={`flex-1 ${padded ? 'px-6' : ''} ${className}`}>{children}</View>
    </SafeAreaView>
  );
}
