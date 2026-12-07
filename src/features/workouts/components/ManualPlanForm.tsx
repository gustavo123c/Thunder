import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { haptic } from '@/components/ui/PressableScale';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { showToast } from '@/components/ui/Toast';
import { TextField } from '@/components/ui/TextField';
import { Label } from '@/components/ui/Typography';
import {
  MANUAL_PLAN_WEEKS,
  MANUAL_SESSION_MINUTES,
  manualTrainingPlan,
} from '@/domain/training/plan-edits';
import { localIsoDate } from '@/domain/training/training-plan';
import type { TrainingLevel } from '@/domain/training/workout-generator';
import { WORKOUT_LIMITS } from '@/domain/training/workout-model';
import { RUNNER_GOALS, type RunnerGoal } from '@/domain/types/profile';
import { formatPlanDay, WEEKDAY_LABELS } from '@/lib/format';
import { useThemeColors } from '@/theme/theme';

import { useCreatePlan } from '../hooks/usePlan';
import { Chip } from './editor/Chip';

type StartChoice = 'today' | 'tomorrow' | 'monday';

const START_OPTIONS = [
  { value: 'today', label: 'Hoje' },
  { value: 'tomorrow', label: 'Amanhã' },
  { value: 'monday', label: 'Segunda' },
] as const satisfies readonly { value: StartChoice; label: string }[];

/** Tuesday, Thursday and Saturday: a common rhythm with a rest day between runs. */
const DEFAULT_WEEKDAYS = [2, 4, 6];

function startDateFor(choice: StartChoice, today: Date): Date {
  const date = new Date(today);
  if (choice === 'tomorrow') date.setDate(date.getDate() + 1);
  if (choice === 'monday') date.setDate(date.getDate() + ((8 - date.getDay()) % 7 || 7));
  return date;
}

type ManualPlanFormProps = {
  userId: string;
  defaultGoal: RunnerGoal | null;
  defaultLevel: TrainingLevel;
  goalTitle: (goal: RunnerGoal) => string;
};

/**
 * A plan from scratch: name, goal, start, length and training days. It starts as easy
 * 30-minute runs that the runner then edits session by session.
 */
export function ManualPlanForm({
  userId,
  defaultGoal,
  defaultLevel,
  goalTitle,
}: ManualPlanFormProps) {
  const theme = useThemeColors();
  const create = useCreatePlan(userId);
  const [today] = useState(() => new Date());
  const [name, setName] = useState('Meu plano');
  const [goal, setGoal] = useState<RunnerGoal>(defaultGoal ?? 'complete_5k');
  const [start, setStart] = useState<StartChoice>('today');
  const [weeks, setWeeks] = useState(8);
  const [weekdays, setWeekdays] = useState<number[]>(DEFAULT_WEEKDAYS);
  const [tried, setTried] = useState(false);

  const startDate = startDateFor(start, today);
  const nameError = name.trim().length === 0 ? 'Dê um nome ao plano.' : null;
  const daysError = weekdays.length === 0 ? 'Escolha pelo menos um dia.' : null;

  function toggleDay(day: number) {
    setWeekdays((days) =>
      days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort(),
    );
  }

  function submit() {
    if (nameError || daysError) {
      setTried(true);
      haptic('medium');
      return;
    }
    const plan = manualTrainingPlan({
      name,
      goal,
      level: defaultLevel,
      weeks,
      weekdays,
      startWeekday: startDate.getDay(),
    });
    create.mutate(
      {
        name: plan.name ?? name.trim(),
        goal,
        level: defaultLevel,
        startDate: localIsoDate(startDate),
        plan,
        keepOriginal: false,
      },
      {
        onSuccess: (id) => {
          haptic('success');
          showToast('Plano criado. Toque em Editar para ajustar cada treino.');
          router.replace({ pathname: '/plan', params: { id } });
        },
        onError: () =>
          Alert.alert('Não foi possível criar o plano', 'Verifique sua conexão e tente de novo.'),
      },
    );
  }

  const stepper = (delta: -1 | 1) => {
    const disabled = delta < 0 ? weeks <= MANUAL_PLAN_WEEKS.min : weeks >= MANUAL_PLAN_WEEKS.max;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={delta < 0 ? 'Uma semana a menos' : 'Uma semana a mais'}
        accessibilityState={{ disabled }}
        disabled={disabled}
        testID={delta < 0 ? 'weeks-minus' : 'weeks-plus'}
        onPress={() => {
          haptic('selection');
          setWeeks((w) => w + delta);
        }}
        className={`h-11 w-11 items-center justify-center rounded-full bg-ink-700 active:opacity-70 ${
          disabled ? 'opacity-40' : ''
        }`}
      >
        <Ionicons name={delta < 0 ? 'remove' : 'add'} size={18} color={theme.ink[50]} />
      </Pressable>
    );
  };

  return (
    <ScrollView
      className="flex-1 bg-ink-900"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-8 px-6 pb-12 pt-4"
      keyboardShouldPersistTaps="handled"
    >
      <TextField
        label="Nome do plano"
        value={name}
        onChangeText={setName}
        maxLength={WORKOUT_LIMITS.title.max}
        returnKeyType="done"
        error={tried ? nameError : null}
      />

      <View className="gap-2.5">
        <Label>Meta</Label>
        <View className="flex-row flex-wrap gap-2">
          {RUNNER_GOALS.map((g) => (
            <Chip
              key={g}
              label={goalTitle(g)}
              selected={g === goal}
              onPress={() => setGoal(g)}
              testID={`goal-${g}`}
            />
          ))}
        </View>
      </View>

      <View className="gap-2.5">
        <Label>Início</Label>
        <SegmentedControl
          accessibilityLabel="Início do plano"
          options={START_OPTIONS}
          value={start}
          onChange={setStart}
        />
        <Text className="text-[13px] text-ink-400">Começa {formatPlanDay(startDate)}</Text>
      </View>

      <View className="gap-2.5">
        <Label>Duração</Label>
        <View className="flex-row items-center gap-4">
          {stepper(-1)}
          <Text
            testID="weeks-value"
            className="min-w-[110px] text-center font-mono text-[22px] text-ink-50"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {weeks} {weeks === 1 ? 'semana' : 'semanas'}
          </Text>
          {stepper(1)}
        </View>
      </View>

      <View className="gap-2.5">
        <Label>Dias de treino</Label>
        <View className="flex-row flex-wrap gap-2">
          {WEEKDAY_LABELS.map((label, day) => (
            <Chip
              key={label}
              role="checkbox"
              label={label}
              selected={weekdays.includes(day)}
              onPress={() => toggleDay(day)}
              testID={`weekday-${day}`}
            />
          ))}
        </View>
        {tried && daysError ? <Text className="text-sm text-danger">{daysError}</Text> : null}
        <Text className="text-[13px] leading-5 text-ink-400">
          Cada dia começa como uma rodagem leve de {MANUAL_SESSION_MINUTES} min. Depois, toque em
          Editar no plano para trocar o tipo, o dia ou montar as etapas.
        </Text>
      </View>

      <Button label="Criar plano" onPress={submit} loading={create.isPending} />
    </ScrollView>
  );
}
