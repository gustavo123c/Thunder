import { type ReactNode, useEffect, useState } from 'react';
import {
  type DimensionValue,
  Modal,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ThemeScope } from '@/theme/AppThemeProvider';
import { duration, easing, spring, useReduceMotion } from '@/theme/motion';

type SheetModalProps = {
  visible: boolean;
  onClose: () => void;
  /** The sheet itself (usually a SafeAreaView with the surface styles). */
  children: ReactNode;
  /** Cap for the sheet height (the content should shrink/scroll inside it). */
  maxHeight?: DimensionValue;
};

/**
 * Bottom sheet in a modal: the backdrop fades while the sheet springs up, and both
 * animate out before the modal closes. Reduced motion: both just fade.
 */
export function SheetModal({ visible, onClose, children, maxHeight = '90%' }: SheetModalProps) {
  const reduceMotion = useReduceMotion();
  const { height } = useWindowDimensions();
  const progress = useSharedValue(0);
  // Keep the modal mounted while the exit animation runs.
  const [closing, setClosing] = useState(false);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    setClosing(!visible);
  }

  useEffect(() => {
    if (visible) {
      progress.set(
        reduceMotion ? withTiming(1, { duration: duration.fast }) : withSpring(1, spring.gentle),
      );
    } else {
      progress.set(
        withTiming(0, { duration: duration.base, easing: easing.inOut }, (finished) => {
          if (finished) scheduleOnRN(setClosing, false);
        }),
      );
    }
  }, [visible, reduceMotion, progress]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const sheetStyle = useAnimatedStyle(() =>
    reduceMotion
      ? { opacity: progress.get() }
      : { transform: [{ translateY: (1 - progress.get()) * height }] },
  );

  return (
    <Modal
      visible={visible || closing}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <ThemeScope>
        <Animated.View style={[StyleSheet.absoluteFill, backdropStyle]}>
          <Pressable accessibilityLabel="Fechar" style={styles.backdrop} onPress={onClose} />
        </Animated.View>
        <View style={styles.spacer} pointerEvents="none" />
        <Animated.View style={[{ maxHeight }, sheetStyle]}>{children}</Animated.View>
      </ThemeScope>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  spacer: { flex: 1 },
});
