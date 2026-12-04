import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { Keyframe } from 'react-native-reanimated';

import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Skeleton } from '@/components/ui/Skeleton';
import { Label } from '@/components/ui/Typography';
import {
  comparePeriods,
  computeWinStreak,
  type DayActivity,
  weekDays,
} from '@/domain/insights/activity';
import { formatDecimal, formatDuration, formatWeekdayInitial } from '@/lib/format';
import { duration, easing, STAGGER_MS, useReduceMotion } from '@/theme/motion';
import { useThemeColors } from '@/theme/theme';

import { useActivity } from '../hooks/useActivity';

const BAR_AREA = 48;
const MIN_BAR = 6;

function streakLine(weekStreak: number, runsThisWeek: number): string {
  if (weekStreak >= 2) return `${weekStreak} semanas seguidas com treino`;
  if (runsThisWeek > 0) return 'Semana em andamento. Uma corrida por semana mantém a sequência.';
  return 'Nenhuma corrida nesta semana ainda.';
}

/** "Esta semana": distance, runs and time, a Monday–Sunday bar strip and the streak. */
export function WeekSummary({ userId }: { userId: string }) {
  const theme = useThemeColors();
  const activity = useActivity(userId);
  const [now] = useState(() => new Date());
  const summary = useMemo(() => {
    if (!activity.data) return null;
    return {
      totals: comparePeriods(activity.data, 'week', now).current,
      days: weekDays(activity.data, now),
      streak: computeWinStreak(activity.data, now),
    };
  }, [activity.data, now]);

  return (
    <View className="gap-4">
      <View className="flex-row items-baseline justify-between">
        <Label>Esta semana</Label>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retrospectiva"
          hitSlop={8}
          onPress={() => router.push('/retrospective')}
          className="flex-row items-center gap-0.5 active:opacity-60"
        >
          <Text className="text-sm font-semibold text-accent">Retrospectiva</Text>
          <Ionicons name="chevron-forward" size={14} color={theme.accent} />
        </Pressable>
      </View>

      {!summary ? (
        activity.isError ? (
          <Text className="text-sm text-ink-400">Não foi possível carregar sua semana.</Text>
        ) : (
          <Skeleton height={140} radius={16} />
        )
      ) : (
        <>
          <View className="flex-row gap-7">
            <Stat
              value={summary.totals.distanceM / 1000}
              format={(km) => formatDecimal(km, 1)}
              unit="km"
            />
            <Stat
              value={summary.totals.runs}
              unit={summary.totals.runs === 1 ? 'corrida' : 'corridas'}
            />
            <View className="gap-0.5">
              <Text
                className="font-mono text-[26px] leading-[30px] tracking-[-0.6px] text-ink-50"
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {formatDuration(summary.totals.movingTimeS)}
              </Text>
              <Text className="text-xs text-ink-400">tempo</Text>
            </View>
          </View>
          <WeekStrip days={summary.days} today={now} />
          <View className="flex-row items-center gap-2">
            <Ionicons
              name={summary.streak.weekStreak >= 2 ? 'flame' : 'flag-outline'}
              size={15}
              color={summary.streak.weekStreak >= 2 ? theme.accent : theme.ink[400]}
            />
            <Text className="flex-1 text-sm text-ink-300">
              {streakLine(summary.streak.weekStreak, summary.streak.runsThisWeek)}
            </Text>
          </View>
        </>
      )}
    </View>
  );
}

function Stat({
  value,
  unit,
  format,
}: {
  value: number;
  unit: string;
  format?: (value: number) => string;
}) {
  return (
    <View className="gap-0.5">
      <AnimatedNumber
        value={value}
        format={format}
        className="font-mono text-[26px] leading-[30px] tracking-[-0.6px] text-ink-50"
      />
      <Text className="text-xs text-ink-400">{unit}</Text>
    </View>
  );
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** Seven thin bars (height ∝ distance) that grow from the baseline, today's letter in accent. */
function WeekStrip({ days, today }: { days: DayActivity[]; today: Date }) {
  const reduceMotion = useReduceMotion();
  const max = Math.max(...days.map((day) => day.distanceM), 1);
  const km = days.reduce((sum, day) => sum + day.distanceM, 0) / 1000;
  const activeDays = days.filter((day) => day.runs > 0).length;

  return (
    <View
      accessible
      accessibilityLabel={`${activeDays} de 7 dias com corrida, ${formatDecimal(km, 1)} km`}
      className="flex-row justify-between"
    >
      {days.map((day, index) => {
        const ran = day.distanceM > 0;
        const height = ran ? Math.max(MIN_BAR, Math.round((day.distanceM / max) * BAR_AREA)) : 0;
        const isToday = sameDay(day.date, today);
        const grow = new Keyframe({
          0: { transform: [{ translateY: height }] },
          100: { transform: [{ translateY: 0 }], easing: easing.out },
        })
          .duration(duration.slow)
          .delay(index * STAGGER_MS);
        return (
          <View key={day.date.toISOString()} className="items-center gap-2">
            {/* A full-height track per day, so empty days still read as a calendar. */}
            <View
              className="w-2 justify-end overflow-hidden rounded-full bg-ink-700"
              style={{ height: BAR_AREA }}
            >
              {ran ? (
                <Animated.View entering={reduceMotion ? undefined : grow}>
                  <View className="w-2 rounded-full bg-ink-50" style={{ height }} />
                </Animated.View>
              ) : null}
            </View>
            <Text className={`text-xs ${isToday ? 'font-semibold text-accent' : 'text-ink-400'}`}>
              {formatWeekdayInitial(day.date)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
