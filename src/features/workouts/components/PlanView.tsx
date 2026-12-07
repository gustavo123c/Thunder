import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Reveal } from '@/components/ui/Reveal';
import { Skeleton } from '@/components/ui/Skeleton';
import { LaneProgress } from '@/components/ui/Lanes';
import { Label } from '@/components/ui/Typography';
import {
  dayOffset,
  type PlanWeekKind,
  planWeekAt,
  sessionDate,
} from '@/domain/training/training-plan';
import { type RunWorkoutType, SESSION_TITLES } from '@/domain/training/workout-generator';
import { formatPlanDay } from '@/lib/format';
import { useThemeColors } from '@/theme/theme';

import { setCompletedSessions } from '../api/plans.api';
import { useDeletePlan, usePlan } from '../hooks/usePlan';
import { SessionGuideSheet } from './SessionGuideSheet';

const WEEK_KIND: Record<PlanWeekKind, string> = {
  build: '',
  recovery: ' · semana leve',
  taper: ' · polimento para a prova',
};

/** The whole plan, week by week; tap a session to mark it as done or not. */
export function PlanView({ userId, goalTitle }: { userId: string; goalTitle: string | null }) {
  const theme = useThemeColors();
  const plan = usePlan(userId);
  const remove = useDeletePlan(userId);
  const [today] = useState(() => new Date());
  const [saving, setSaving] = useState(false);
  const [guide, setGuide] = useState<RunWorkoutType | null>(null);

  if (plan.isPending) {
    return (
      <View className="flex-1 gap-4 bg-ink-900 px-6 pt-6">
        <Skeleton width="60%" height={26} radius={8} />
        <Skeleton width="45%" height={12} radius={6} />
        <Skeleton height={4} radius={2} />
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} height={44} radius={10} />
        ))}
      </View>
    );
  }

  const saved = plan.data;
  if (!saved) {
    return (
      <View className="flex-1 justify-center gap-4 px-6">
        <Text className="text-center text-[15px] text-ink-400">Você ainda não tem um plano.</Text>
        <Button label="Criar um plano" onPress={() => router.replace('/plan/new')} />
      </View>
    );
  }

  const offset = dayOffset(saved.startDate, today);
  const currentWeek = planWeekAt(offset);
  const total = saved.plan.weeks.reduce((sum, w) => sum + w.sessions.length, 0);
  const done = new Set(saved.completed);

  async function toggle(key: string) {
    if (!saved || saving) return;
    setSaving(true);
    const next = done.has(key)
      ? saved.completed.filter((k) => k !== key)
      : [...saved.completed, key];
    try {
      await setCompletedSessions(saved.id, next);
      await plan.refetch();
    } catch {
      Alert.alert('Não foi possível salvar', 'Verifique sua conexão e tente de novo.');
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete() {
    Alert.alert('Excluir este plano?', 'Os treinos já feitos continuam no Histórico.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: () => remove.mutate(undefined, { onSuccess: () => router.back() }),
      },
    ]);
  }

  return (
    <ScrollView
      className="flex-1 bg-ink-900"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-8 px-6 pb-12 pt-4"
    >
      <View className="gap-3">
        <Text className="font-display text-[26px] leading-[31px] tracking-[-0.5px] text-ink-50">
          {goalTitle ?? 'Seu plano'}
        </Text>
        <Text className="text-sm text-ink-400">
          {saved.plan.weeks.length} semanas · {done.size} de {total} treinos feitos
        </Text>
        <LaneProgress value={total ? done.size / total : 0} label="Progresso do plano" />
      </View>

      {saved.plan.weeks.map((week, index) => (
        <Reveal key={week.week} index={index}>
          <View className="gap-1">
            <Label className={week.week === currentWeek ? 'text-accent' : undefined}>
              {`Semana ${week.week}${WEEK_KIND[week.kind]}${week.week === currentWeek ? ' · atual' : ''}`}
            </Label>
            <View className="border-t border-hairline">
              {week.sessions.map((session) => {
                const isDone = done.has(session.key);
                const title = SESSION_TITLES[session.type];
                return (
                  <View
                    key={session.key}
                    className="flex-row items-center border-b border-hairline"
                  >
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: isDone }}
                      accessibilityLabel={`${title}, ${session.durationMin} minutos`}
                      onPress={() => void toggle(session.key)}
                      className="flex-1 flex-row items-center gap-3 py-3.5 active:opacity-60"
                    >
                      <Text className="w-[92px] text-[13px] text-ink-400">
                        {formatPlanDay(sessionDate(saved.startDate, session.dayOffset))}
                      </Text>
                      <Text
                        className={`flex-1 text-[15px] ${isDone ? 'text-ink-400 line-through' : 'text-ink-50'}`}
                      >
                        {title}
                        <Text className="text-ink-400"> · {session.durationMin} min</Text>
                      </Text>
                      <Ionicons
                        name={isDone ? 'checkmark-circle' : 'ellipse-outline'}
                        size={20}
                        color={isDone ? theme.accent : theme.ink[500]}
                      />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`O que é ${title}`}
                      accessibilityHint="Abre a explicação deste treino"
                      testID={`guide-${session.key}`}
                      onPress={() => setGuide(session.type)}
                      className="h-11 w-11 items-center justify-center active:opacity-60"
                    >
                      <Ionicons name="chevron-forward" size={18} color={theme.ink[400]} />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        </Reveal>
      ))}

      <Text className="text-xs leading-5 text-ink-400">
        O treino de cada dia é montado na hora, com as dores marcadas no Check-up e o seu ritmo
        recente. Uma sessão é marcada como feita quando você termina a corrida dela; toque para
        marcar ou desmarcar, ou na seta para entender o treino.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={confirmDelete}
        className="self-start active:opacity-60"
      >
        <Text className="text-[15px] font-semibold text-danger">Excluir plano</Text>
      </Pressable>
      <SessionGuideSheet type={guide} onClose={() => setGuide(null)} />
    </ScrollView>
  );
}
