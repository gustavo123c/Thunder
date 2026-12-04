import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { haptic } from '@/components/ui/PressableScale';
import { showToast } from '@/components/ui/Toast';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Label } from '@/components/ui/Typography';
import {
  generateTrainingPlan,
  localIsoDate,
  PLAN_SESSIONS_PER_WEEK,
  PLAN_WEEKS,
  type PlanSessionsPerWeek,
  type PlanWeeks,
} from '@/domain/training/training-plan';
import type { TrainingLevel } from '@/domain/training/workout-generator';
import type { RunnerGoal } from '@/domain/types/profile';

import { useCreatePlan, usePlan } from '../hooks/usePlan';

const WEEK_OPTIONS = PLAN_WEEKS.map((w) => ({ value: w, label: `${w} sem.` }));
const SESSION_OPTIONS = PLAN_SESSIONS_PER_WEEK.map((n) => ({ value: n, label: `${n}×` }));
const LEVEL_OPTIONS = [
  { value: 'beginner', label: 'Iniciante' },
  { value: 'intermediate', label: 'Intermediário' },
  { value: 'advanced', label: 'Avançado' },
] as const satisfies readonly { value: TrainingLevel; label: string }[];

type CreatePlanFormProps = {
  userId: string;
  goal: RunnerGoal;
  goalTitle: string;
  defaultLevel: TrainingLevel;
};

/** Plan options (length, sessions per week, level) with a live preview of the first week. */
export function CreatePlanForm({ userId, goal, goalTitle, defaultLevel }: CreatePlanFormProps) {
  const existing = usePlan(userId);
  const create = useCreatePlan(userId);
  const [weeks, setWeeks] = useState<PlanWeeks>(8);
  const [sessions, setSessions] = useState<PlanSessionsPerWeek>(3);
  const [level, setLevel] = useState<TrainingLevel>(defaultLevel);
  const preview = generateTrainingPlan({ goal, level, weeks, sessionsPerWeek: sessions });
  const firstWeekMinutes = preview.weeks[0]!.sessions.reduce((sum, s) => sum + s.durationMin, 0);

  function submit() {
    const run = () =>
      create.mutate(
        {
          request: { goal, level, weeks, sessionsPerWeek: sessions },
          startDate: localIsoDate(new Date()),
        },
        {
          onSuccess: () => {
            haptic('success');
            showToast('Plano criado');
            router.replace('/plan');
          },
          onError: () =>
            Alert.alert('Não foi possível criar o plano', 'Verifique sua conexão e tente de novo.'),
        },
      );
    if (existing.data) {
      Alert.alert('Substituir o plano atual?', 'O progresso do plano atual será perdido.', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Substituir', style: 'destructive', onPress: run },
      ]);
    } else {
      run();
    }
  }

  return (
    <ScrollView
      className="flex-1 bg-ink-900"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-8 px-6 pb-12 pt-4"
    >
      <View className="gap-1">
        <Label>Meta</Label>
        <Text className="font-display text-[26px] leading-[31px] tracking-[-0.5px] text-ink-50">
          {goalTitle}
        </Text>
        <Text className="text-sm text-ink-400">Para mudar a meta, edite seu perfil.</Text>
      </View>
      <View className="gap-2.5">
        <Label>Duração</Label>
        <SegmentedControl
          accessibilityLabel="Duração do plano"
          options={WEEK_OPTIONS}
          value={weeks}
          onChange={setWeeks}
        />
      </View>
      <View className="gap-2.5">
        <Label>Treinos por semana</Label>
        <SegmentedControl
          accessibilityLabel="Treinos por semana"
          options={SESSION_OPTIONS}
          value={sessions}
          onChange={setSessions}
        />
      </View>
      <View className="gap-2.5">
        <Label>Nível</Label>
        <SegmentedControl
          accessibilityLabel="Nível"
          options={LEVEL_OPTIONS}
          value={level}
          onChange={setLevel}
        />
      </View>
      <Text className="text-sm leading-5 text-ink-400">
        Primeira semana: {sessions} treinos, cerca de {firstWeekMinutes} min no total. O volume
        cresce aos poucos, com uma semana leve a cada quatro.
      </Text>
      <Button label="Criar plano" onPress={submit} loading={create.isPending} />
    </ScrollView>
  );
}
