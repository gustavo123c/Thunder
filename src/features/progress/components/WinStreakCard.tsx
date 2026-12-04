import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo } from 'react';
import { Text, View } from 'react-native';

import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Skeleton } from '@/components/ui/Skeleton';
import { computeWinStreak } from '@/domain/insights/activity';
import { useThemeColors } from '@/theme/theme';
import { colors } from '@/theme/tokens';

import { useActivity } from '../hooks/useActivity';
import { describeStreakCounts, describeWeekStreak } from '../progress-copy';

/** Frequency section: consecutive active weeks as the hero number, runs this week/month below. */
export function WinStreakCard({ userId }: { userId: string }) {
  const theme = useThemeColors();
  const activity = useActivity(userId);
  const streak = useMemo(
    () => (activity.data ? computeWinStreak(activity.data, new Date()) : null),
    [activity.data],
  );

  if (!streak) {
    return activity.isError ? null : <Skeleton height={96} radius={16} />;
  }

  const onFire = streak.weekStreak >= 2;
  const icon = onFire ? 'flame' : streak.runsThisWeek > 0 ? 'flash' : 'flag-outline';

  return (
    <View
      accessible
      accessibilityLabel={`${describeStreakCounts(streak)}. ${describeWeekStreak(streak)}`}
      className="flex-row items-center gap-4"
    >
      <View className="flex-1 gap-1">
        <Text className="font-mono-medium text-[11px] uppercase tracking-[0.8px] text-ink-400">
          Sequência
        </Text>
        <View className="flex-row items-baseline gap-2">
          <AnimatedNumber
            value={streak.weekStreak}
            className="font-mono-heavy text-[40px] leading-[44px] tracking-[-1px] text-ink-50"
          />
          <Text className="text-[15px] text-ink-300">
            {streak.weekStreak === 1 ? 'semana ativa' : 'semanas seguidas'}
          </Text>
        </View>
        <Text className="text-sm text-ink-400">
          {describeStreakCounts(streak).replace(' | ', ' · ')}
        </Text>
      </View>
      <Ionicons name={icon} size={26} color={onFire ? colors.brand : theme.ink[500]} />
    </View>
  );
}
