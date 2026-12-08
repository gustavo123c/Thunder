import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Label } from '@/components/ui/Typography';
import { weekDays } from '@/domain/training/plan-edits';
import { type PlanSession, planWeekAt, sessionDate } from '@/domain/training/training-plan';
import {
  RUN_WORKOUT_TYPES,
  type RunWorkoutType,
  SESSION_TITLES,
  WORKOUT_DURATIONS,
  type WorkoutDuration,
} from '@/domain/training/workout-generator';
import { formatPlanDayShort } from '@/lib/format';
import { useThemeColors } from '@/theme/theme';
import { colors } from '@/theme/tokens';

import { Chip } from '../editor/Chip';
import { InfoSheet } from '../InfoSheet';
import { Divider } from '@/components/ui/Divider';

type IconName = keyof typeof Ionicons.glyphMap;

function SheetAction({
  label,
  icon,
  onPress,
  danger = false,
  testID,
}: {
  label: string;
  icon: IconName;
  onPress: () => void;
  danger?: boolean;
  testID?: string;
}) {
  const theme = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      testID={testID}
      onPress={onPress}
      className="min-h-[52px] flex-row items-center gap-3 active:opacity-60"
    >
      <Ionicons name={icon} size={20} color={danger ? colors.danger : theme.ink[100]} />
      <Text className={`flex-1 text-[16px] ${danger ? 'text-danger' : 'text-ink-50'}`}>
        {label}
      </Text>
      <Divider edge="bottom" />
    </Pressable>
  );
}

/** The seven days of a plan week as chips. */
function DayPicker({
  startDate,
  week,
  value,
  onChange,
}: {
  startDate: string;
  week: number;
  value: number;
  onChange: (dayOffset: number) => void;
}) {
  const { first } = weekDays(week);
  return (
    <View className="flex-row flex-wrap gap-2">
      {Array.from({ length: 7 }, (_, i) => first + i).map((offset) => (
        <Chip
          key={offset}
          label={formatPlanDayShort(sessionDate(startDate, offset))}
          selected={offset === value}
          onPress={() => onChange(offset)}
          testID={`day-${offset}`}
        />
      ))}
    </View>
  );
}

function WeekStepper({
  week,
  weeks,
  onChange,
}: {
  week: number;
  weeks: number;
  onChange: (week: number) => void;
}) {
  const theme = useThemeColors();
  const arrow = (delta: -1 | 1) => {
    const disabled = delta < 0 ? week <= 1 : week >= weeks;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={delta < 0 ? 'Semana anterior' : 'Semana seguinte'}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => onChange(week + delta)}
        className={`h-11 w-11 items-center justify-center rounded-full bg-ink-700 active:opacity-70 ${
          disabled ? 'opacity-40' : ''
        }`}
      >
        <Ionicons
          name={delta < 0 ? 'chevron-back' : 'chevron-forward'}
          size={18}
          color={theme.ink[50]}
        />
      </Pressable>
    );
  };
  return (
    <View className="flex-row items-center gap-3">
      {arrow(-1)}
      <Text className="min-w-[96px] text-center text-[15px] font-semibold text-ink-50">
        Semana {week}
      </Text>
      {arrow(1)}
    </View>
  );
}

type SessionSheetProps = {
  session: PlanSession | null;
  title: string;
  startDate: string;
  weeks: number;
  onClose: () => void;
  onEditWorkout: () => void;
  onMove: (dayOffset: number) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  /** Back to the workout generated on the day (only for sessions with written steps). */
  onUseGenerated: () => void;
};

/** Actions on one plan session while the plan is being edited. */
export function SessionSheet({
  session,
  title,
  startDate,
  weeks,
  onClose,
  onEditWorkout,
  onMove,
  onDuplicate,
  onRemove,
  onUseGenerated,
}: SessionSheetProps) {
  const [moving, setMoving] = useState<{ key: string; week: number } | null>(null);
  const week = session ? planWeekAt(session.dayOffset) : 1;
  const shownWeek = moving && session && moving.key === session.key ? moving.week : week;
  const pickingDay = moving !== null && session !== null && moving.key === session.key;

  function close() {
    setMoving(null);
    onClose();
  }

  return (
    <InfoSheet visible={session !== null} title={title} onClose={close}>
      {session ? (
        pickingDay ? (
          <View className="gap-4">
            <Label>Novo dia</Label>
            <WeekStepper
              week={shownWeek}
              weeks={weeks}
              onChange={(w) => setMoving({ key: session.key, week: w })}
            />
            <DayPicker
              startDate={startDate}
              week={shownWeek}
              value={session.dayOffset}
              onChange={(offset) => {
                setMoving(null);
                onMove(offset);
              }}
            />
            <Button label="Cancelar" variant="ghost" onPress={() => setMoving(null)} />
          </View>
        ) : (
          <View>
            <Divider edge="top" />
            <SheetAction
              label="Editar treino"
              icon="create-outline"
              onPress={onEditWorkout}
              testID="session-edit-workout"
            />
            <SheetAction
              label="Mudar o dia"
              icon="calendar-outline"
              onPress={() => setMoving({ key: session.key, week })}
              testID="session-move"
            />
            <SheetAction
              label="Duplicar"
              icon="copy-outline"
              onPress={onDuplicate}
              testID="session-duplicate"
            />
            {session.workout ? (
              <SheetAction
                label="Voltar ao treino gerado no dia"
                icon="refresh"
                onPress={onUseGenerated}
                testID="session-use-generated"
              />
            ) : null}
            <SheetAction
              label="Remover do plano"
              icon="trash-outline"
              onPress={onRemove}
              danger
              testID="session-remove"
            />
          </View>
        )
      ) : null}
    </InfoSheet>
  );
}

const DURATION_CHOICES = WORKOUT_DURATIONS;

type AddSessionSheetProps = {
  /** Week the session goes to; null keeps the sheet closed. */
  week: number | null;
  startDate: string;
  /** Days that already have a session (the first free one is preselected). */
  busyDays: readonly number[];
  /** Today's day offset: a free day from today on is preferred. */
  fromDay: number;
  onClose: () => void;
  onAdd: (session: {
    dayOffset: number;
    type: RunWorkoutType;
    durationMin: WorkoutDuration;
  }) => void;
};

/** Adds a session to a plan week: day, kind and duration, with simple defaults. */
export function AddSessionSheet({
  week,
  startDate,
  busyDays,
  fromDay,
  onClose,
  onAdd,
}: AddSessionSheetProps) {
  const [choice, setChoice] = useState<{
    week: number;
    day: number | null;
    type: RunWorkoutType;
    duration: WorkoutDuration;
  }>({ week: 0, day: null, type: 'easy', duration: 30 });
  // Fresh defaults every time the sheet opens for another week.
  if (week !== null && choice.week !== week) {
    setChoice({ week, day: null, type: 'easy', duration: 30 });
  }
  const { first } = weekDays(week ?? 1);
  const days = Array.from({ length: 7 }, (_, i) => first + i);
  const free = days.filter((d) => !busyDays.includes(d));
  const freeDay = free.find((d) => d >= fromDay) ?? free[0] ?? first;
  const day = choice.day ?? freeDay;

  return (
    <InfoSheet visible={week !== null} title={`Adicionar à semana ${week ?? ''}`} onClose={onClose}>
      {week !== null ? (
        <View className="gap-6">
          <View className="gap-2.5">
            <Label>Dia</Label>
            <DayPicker
              startDate={startDate}
              week={week}
              value={day}
              onChange={(d) => setChoice({ ...choice, day: d })}
            />
          </View>
          <View className="gap-2.5">
            <Label>Tipo</Label>
            <View className="flex-row flex-wrap gap-2">
              {RUN_WORKOUT_TYPES.map((type) => (
                <Chip
                  key={type}
                  label={SESSION_TITLES[type]}
                  selected={type === choice.type}
                  onPress={() => setChoice({ ...choice, type })}
                  testID={`add-type-${type}`}
                />
              ))}
            </View>
          </View>
          <View className="gap-2.5">
            <Label>Duração</Label>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View className="flex-row gap-2">
                {DURATION_CHOICES.map((d) => (
                  <Chip
                    key={d}
                    label={`${d} min`}
                    selected={d === choice.duration}
                    onPress={() => setChoice({ ...choice, duration: d })}
                  />
                ))}
              </View>
            </ScrollView>
          </View>
          <Button
            label="Adicionar treino"
            testID="add-session-confirm"
            onPress={() =>
              onAdd({ dayOffset: day, type: choice.type, durationMin: choice.duration })
            }
          />
        </View>
      ) : null}
    </InfoSheet>
  );
}
