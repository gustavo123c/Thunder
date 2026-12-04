import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import {
  duration,
  easing,
  ENTER_OFFSET,
  STAGGER_MAX_ITEMS,
  STAGGER_MS,
  useReduceMotion,
} from '@/theme/motion';

type RevealProps = {
  children: ReactNode;
  /** Position in a list: items after the first few appear together (no long cascades). */
  index?: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * Fades and lifts its content in when it mounts. In lists, virtualized rows mount as
 * they scroll into view, so this also gives the scroll reveal. Reduced motion: fade only.
 */
export function Reveal({ children, index = 0, style }: RevealProps) {
  const reduceMotion = useReduceMotion();
  const delay = Math.min(index, STAGGER_MAX_ITEMS) * STAGGER_MS;
  const entering = reduceMotion
    ? FadeIn.duration(duration.fast)
    : FadeInDown.duration(duration.base)
        .delay(delay)
        .easing(easing.out)
        .withInitialValues({ opacity: 0, transform: [{ translateY: ENTER_OFFSET }] });
  return (
    <Animated.View entering={entering} style={style}>
      {children}
    </Animated.View>
  );
}
