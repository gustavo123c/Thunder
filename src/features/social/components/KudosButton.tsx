import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef } from 'react';
import { Text } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
} from 'react-native-reanimated';

import { PressableScale } from '@/components/ui/PressableScale';
import { spring, useReduceMotion } from '@/theme/motion';
import { useThemeColors } from '@/theme/theme';

type KudosButtonProps = {
  liked: boolean;
  count: number;
  onToggle: (liked: boolean) => void;
  /** You can't give a Raio to your own run. */
  disabled?: boolean;
};

export function KudosButton({ liked, count, onToggle, disabled = false }: KudosButtonProps) {
  const theme = useThemeColors();
  const reduceMotion = useReduceMotion();
  const pop = useSharedValue(1);
  const wasLiked = useRef(liked);
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));

  // The bolt pops when the Raio is given (not on load, not when removed).
  useEffect(() => {
    if (liked && !wasLiked.current && !reduceMotion) {
      pop.set(withSequence(withSpring(1.35, spring.bouncy), withSpring(1, spring.bouncy)));
    }
    wasLiked.current = liked;
  }, [liked, pop, reduceMotion]);

  return (
    <PressableScale
      haptics="selection"
      scaleTo={0.9}
      containerStyle={{ alignSelf: 'flex-start' }}
      accessibilityRole="button"
      accessibilityLabel={liked ? `Remover raio. ${count} raios` : `Dar raio. ${count} raios`}
      accessibilityState={{ selected: liked, disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={() => onToggle(!liked)}
      className={`flex-row items-center gap-1.5 rounded-full px-3 py-2 ${liked ? 'bg-ink-700' : ''}`}
    >
      <Animated.View style={iconStyle}>
        <Ionicons
          name={liked ? 'flash' : 'flash-outline'}
          size={20}
          color={liked ? theme.accent : theme.ink[400]}
        />
      </Animated.View>
      <Text className={`text-sm font-semibold ${liked ? 'text-accent' : 'text-ink-300'}`}>
        {count}
      </Text>
    </PressableScale>
  );
}
