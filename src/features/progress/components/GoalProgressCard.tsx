import { useMemo } from 'react';
import { Text, View } from 'react-native';

import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { LaneProgress } from '@/components/ui/Lanes';
import { recentAveragePace } from '@/domain/insights/activity';
import { type GoalProgress, goalProgress } from '@/domain/insights/records';
import type { RunnerGoal } from '@/domain/types/profile';
import { formatDistanceKm, formatDuration, formatPace } from '@/lib/format';

import { useActivity } from '../hooks/useActivity';
import { useRecords } from '../hooks/useRecords';

function describe(progress: GoalProgress): string {
  switch (progress.unit) {
    case 'm':
      return `Maior corrida: ${formatDistanceKm(progress.current ?? 0)} de ${formatDistanceKm(progress.target)}`;
    case 's':
      return `Maior tempo correndo: ${formatDuration(progress.current ?? 0)} de ${formatDuration(progress.target)}`;
    case 's_per_km':
      return progress.current
        ? `Pace recente ${formatPace(progress.current)} · alvo ${formatPace(progress.target)}`
        : `Corra para medir seu pace · alvo ${formatPace(progress.target)}`;
    case 'runs':
      return `${progress.current ?? 0} de ${progress.target} corridas neste mês`;
  }
}

type GoalProgressCardProps = {
  userId: string;
  goal: RunnerGoal;
  goalTitle: string;
  goalDescription: string;
  targetPaceSPerKm: number | null;
};

/** Main goal: title, percentage and a thin progress bar measured from recent activity. */
export function GoalProgressCard({
  userId,
  goal,
  goalTitle,
  goalDescription,
  targetPaceSPerKm,
}: GoalProgressCardProps) {
  const activity = useActivity(userId);
  const { data } = useRecords(userId);

  const progress = useMemo(() => {
    if (!data || !activity.data) return null;
    return goalProgress(goal, {
      ...data.efforts,
      recentPaceSPerKm: recentAveragePace(activity.data),
      targetPaceSPerKm,
      runsThisMonth: data.streak.runsThisMonth,
    });
  }, [activity.data, data, goal, targetPaceSPerKm]);

  const percent = progress ? Math.round(progress.progress * 100) : null;

  return (
    <View className="gap-3">
      <View className="flex-row items-end justify-between gap-3">
        <View className="flex-1 gap-1">
          <Text className="font-mono-medium text-[11px] uppercase tracking-[0.8px] text-ink-400">
            Meta
          </Text>
          <Text className="text-lg font-semibold text-ink-50">{goalTitle}</Text>
        </View>
        {percent !== null ? (
          <AnimatedNumber
            value={percent}
            format={(n) => `${Math.round(n)}%`}
            className="font-mono text-[22px] tracking-[-0.4px] text-ink-50"
          />
        ) : null}
      </View>
      {progress ? (
        <>
          <LaneProgress value={progress.progress} label={`Progresso da meta: ${percent}%`} />
          <Text className="text-sm text-ink-400">{describe(progress)}</Text>
        </>
      ) : (
        <Text className="text-sm text-ink-400">{goalDescription}</Text>
      )}
    </View>
  );
}
