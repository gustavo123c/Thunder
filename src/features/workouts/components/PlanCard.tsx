import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Divider } from '@/components/ui/Divider';
import { Label } from '@/components/ui/Typography';
import {
  dayOffset,
  type PlanSession,
  planWeekAt,
  sessionDate,
  sessionForToday,
} from '@/domain/training/training-plan';
import { formatPlanDay } from '@/lib/format';
import { useThemeColors } from '@/theme/theme';

import { usePlan } from '../hooks/usePlan';
import { sessionMinutes, sessionTitle } from '../plan-session';

type PlanCardProps = {
  userId: string;
  /** Builds today's workout from the plan session. */
  onStartSession: (session: PlanSession) => void;
  busy: boolean;
  /** Screen reader hint for today's session (what tapping it does on this screen). */
  sessionHint?: string;
  /** Recent average pace (s/km), for the length of sessions with written steps. */
  basePace?: number | null;
};

/** "Seu plano": today's planned session, or an invitation to create a plan. */
export function PlanCard({
  userId,
  onStartSession,
  busy,
  sessionHint = 'Monta o treino planejado com as suas dores de hoje',
  basePace = null,
}: PlanCardProps) {
  const theme = useThemeColors();
  const { data: saved, isPending } = usePlan(userId);
  const [today] = useState(() => new Date());

  if (isPending) return null;

  if (!saved) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/plans')}
        className="flex-row items-center gap-3 py-4 active:opacity-60"
      >
        <Divider edge="top" />
        <View className="flex-1 gap-0.5">
          <Text className="text-base font-semibold text-ink-50">Criar um plano até sua meta</Text>
          <Text className="text-sm text-ink-400">
            Gere um plano com progressão e descanso, ou monte o seu.
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.ink[400]} />
        <Divider edge="bottom" />
      </Pressable>
    );
  }

  const offset = dayOffset(saved.startDate, today);
  const totalWeeks = saved.plan.weeks.length;
  const week = Math.min(Math.max(planWeekAt(offset), 1), totalWeeks);
  const session = sessionForToday(saved.plan, offset, new Set(saved.completed));
  const over = planWeekAt(offset) > totalWeeks;
  const isToday = session?.dayOffset === offset;

  return (
    <View className="gap-3">
      <View className="flex-row items-baseline justify-between">
        <Label>{over ? 'Plano concluído' : `Seu plano · semana ${week} de ${totalWeeks}`}</Label>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ver plano"
          hitSlop={8}
          onPress={() => router.push('/plan')}
          className="active:opacity-60"
        >
          <Text className="text-sm font-semibold text-accent">Ver plano</Text>
        </Pressable>
      </View>
      {session ? (
        <Pressable
          accessibilityRole="button"
          accessibilityHint={sessionHint}
          disabled={busy}
          onPress={() => onStartSession(session)}
          testID="plan-session"
          className="flex-row items-center gap-3 py-4 active:opacity-60"
        >
          <Divider edge="top" />
          <View className="flex-1 gap-0.5">
            <Text className="text-xs text-ink-400">
              {isToday ? 'Hoje' : formatPlanDay(sessionDate(saved.startDate, session.dayOffset))}
            </Text>
            <Text className="text-lg font-semibold text-ink-50">
              {sessionTitle(session)}
              <Text className="font-mono text-sm text-ink-400">
                {' '}
                · {sessionMinutes(session, basePace)} min
              </Text>
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={theme.ink[400]} />
          <Divider edge="bottom" />
        </Pressable>
      ) : (
        <View className="py-4">
          <Divider edge="top" />
          <Text className="text-sm text-ink-400">
            {over
              ? 'Você chegou ao fim do plano. Crie um novo quando quiser.'
              : 'Treinos da semana concluídos. O próximo aparece na semana que vem.'}
          </Text>
          <Divider edge="bottom" />
        </View>
      )}
    </View>
  );
}
