import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { type DimensionValue, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useReduceMotion } from '@/theme/motion';
import { useThemeColors } from '@/theme/theme';
import { Divider } from '@/components/ui/Divider';

type SkeletonProps = {
  width?: DimensionValue;
  height: number;
  radius?: number;
};

const SWEEP_MS = 1200;

/** Placeholder shown while content loads: a soft light sweeps across (static with reduced motion). */
export function Skeleton({ width = '100%', height, radius = 12 }: SkeletonProps) {
  const theme = useThemeColors();
  const reduceMotion = useReduceMotion();
  const [boxWidth, setBoxWidth] = useState(0);
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion || boxWidth === 0) return;
    progress.set(withRepeat(withTiming(1, { duration: SWEEP_MS, easing: Easing.linear }), -1));
  }, [boxWidth, progress, reduceMotion]);

  const sweepStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -boxWidth + progress.get() * boxWidth * 2 }],
  }));

  const shine = theme.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.75)';

  return (
    <View
      accessibilityLabel="Carregando"
      onLayout={(event) => setBoxWidth(event.nativeEvent.layout.width)}
      className="overflow-hidden bg-ink-700"
      style={{ width, height, borderRadius: radius }}
    >
      {reduceMotion || boxWidth === 0 ? null : (
        <Animated.View style={[StyleSheet.absoluteFill, sweepStyle]}>
          <LinearGradient
            colors={['transparent', shine, 'transparent']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      )}
    </View>
  );
}

/** Placeholder rows shaped like RunCard (date, title, three numbers, thumbnail). */
export function RunListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <View accessibilityLabel="Carregando corridas">
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} className="flex-row gap-4 py-5">
          <View className="flex-1 gap-2.5">
            <Skeleton width="35%" height={10} radius={5} />
            <Skeleton width="65%" height={16} radius={6} />
            <View className="mt-2 flex-row gap-6">
              <Skeleton width={56} height={22} radius={6} />
              <Skeleton width={56} height={22} radius={6} />
              <Skeleton width={56} height={22} radius={6} />
            </View>
          </View>
          <Skeleton width={56} height={56} radius={12} />
          <Divider edge="bottom" />
        </View>
      ))}
    </View>
  );
}
