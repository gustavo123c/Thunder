import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { PRESS_SCALE, spring, useReduceMotion } from '@/theme/motion';

export type HapticKind = 'selection' | 'light' | 'medium' | 'success';

/** Fires a haptic without ever throwing (devices without haptics just stay silent). */
export function haptic(kind: HapticKind): void {
  const run = () => {
    switch (kind) {
      case 'selection':
        return Haptics.selectionAsync();
      case 'light':
        return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      case 'medium':
        return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      case 'success':
        return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };
  try {
    void run()?.catch(() => undefined);
  } catch {
    // No haptics engine.
  }
}

type PressableScaleProps = Omit<PressableProps, 'style'> & {
  children: ReactNode;
  className?: string;
  /** Style of the animated wrapper (layout of the whole pressable, e.g. alignSelf/flex). */
  containerStyle?: StyleProp<ViewStyle>;
  /** Haptic on press. */
  haptics?: HapticKind;
  /** Scale while pressed (default 0.97). */
  scaleTo?: number;
};

/**
 * Pressable that shrinks slightly while pressed and springs back (UI thread, transform
 * only). Layout classes stay on the inner Pressable; `containerStyle` positions the wrapper.
 */
export function PressableScale({
  children,
  className,
  containerStyle,
  haptics,
  scaleTo = PRESS_SCALE,
  onPressIn,
  onPressOut,
  onPress,
  disabled,
  ...props
}: PressableScaleProps) {
  const reduceMotion = useReduceMotion();
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <Animated.View style={[containerStyle, animatedStyle]}>
      <Pressable
        {...props}
        disabled={disabled}
        className={className}
        onPressIn={(event) => {
          if (!reduceMotion) scale.set(withSpring(scaleTo, spring.snappy));
          onPressIn?.(event);
        }}
        onPressOut={(event) => {
          scale.set(withSpring(1, spring.snappy));
          onPressOut?.(event);
        }}
        onPress={(event) => {
          if (haptics) haptic(haptics);
          onPress?.(event);
        }}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}
