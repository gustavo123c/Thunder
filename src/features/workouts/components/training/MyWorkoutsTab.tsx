import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { DividedList } from '@/components/ui/Divider';
import { Reveal } from '@/components/ui/Reveal';
import { Label } from '@/components/ui/Typography';
import { DEFAULT_BASE_PACE, estimateWorkout } from '@/domain/training/workout-model';
import { formatRunDate, formatWorkoutEstimate } from '@/lib/format';
import { useThemeColors } from '@/theme/theme';

import type { SavedWorkoutEntry } from '../../api/saved-workouts.api';
import type { SavedWorkout } from '../../api/workouts.api';
import { FEEDBACK_LABEL } from './session-copy';

/** Recent generated workouts shown before "Ver todos". */
export const RECENT_LIMIT = 5;

type MyWorkoutsTabProps = {
  /** Workouts the runner wrote or saved, favorites first. */
  saved: readonly SavedWorkoutEntry[];
  /** Generated workouts, newest first. */
  recent: readonly SavedWorkout[];
  basePace: number | null;
  onOpenSaved: (entry: SavedWorkoutEntry) => void;
  onOpenRecent: (workout: SavedWorkout) => void;
  /** Asks to delete a generated workout (long press); the caller confirms. */
  onDeleteRecent: (workout: SavedWorkout) => void;
};

/** "Meus treinos": saved workouts, then the last generated ones. */
export function MyWorkoutsTab({
  saved,
  recent,
  basePace,
  onOpenSaved,
  onOpenRecent,
  onDeleteRecent,
}: MyWorkoutsTabProps) {
  const [showAll, setShowAll] = useState(false);
  const visibleRecent = showAll ? recent : recent.slice(0, RECENT_LIMIT);

  return (
    <View className="gap-8">
      <View className="gap-2">
        <SectionHeader
          title="Salvos"
          action={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Criar treino"
              testID="create-workout"
              hitSlop={8}
              onPress={() => router.push('/workout/edit')}
              className="active:opacity-60"
            >
              <Text className="text-sm font-semibold text-accent">Criar treino</Text>
            </Pressable>
          }
        />
        {saved.length === 0 ? (
          <Text className="py-3 text-sm leading-5 text-ink-400">
            Monte um treino por etapas ou salve um treino gerado para repetir quando quiser.
          </Text>
        ) : (
          <DividedList>
            {saved.map((entry, index) => (
              <Reveal key={entry.id} index={index}>
                <Row
                  title={entry.workout.title}
                  meta={formatWorkoutEstimate(
                    estimateWorkout(entry.workout, basePace ?? DEFAULT_BASE_PACE),
                  )}
                  favorite={entry.favorite}
                  accessibilityLabel={`${entry.workout.title}${entry.favorite ? ', favorito' : ''}`}
                  testID={`my-workout-${entry.id}`}
                  onPress={() => onOpenSaved(entry)}
                />
              </Reveal>
            ))}
          </DividedList>
        )}
      </View>

      {recent.length > 0 ? (
        <View className="gap-2">
          <SectionHeader
            title="Recentes"
            action={
              recent.length > RECENT_LIMIT ? (
                <Pressable
                  accessibilityRole="button"
                  testID="recent-show-all"
                  hitSlop={8}
                  onPress={() => setShowAll((v) => !v)}
                  className="active:opacity-60"
                >
                  <Text className="text-sm font-semibold text-accent">
                    {showAll ? 'Ver menos' : `Ver todos (${recent.length})`}
                  </Text>
                </Pressable>
              ) : null
            }
          />
          <DividedList>
            {visibleRecent.map((workout, index) => (
              <Reveal key={workout.id} index={index}>
                <Row
                  title={workout.plan.title}
                  meta={`${workout.plan.totalMinutes} min · ${formatRunDate(workout.createdAt)}${
                    workout.feedback ? ` · ${FEEDBACK_LABEL[workout.feedback]}` : ''
                  }`}
                  accessibilityLabel={`Abrir treino ${workout.plan.title}`}
                  accessibilityHint="Toque e segure para apagar"
                  testID={`recent-workout-${workout.id}`}
                  onPress={() => onOpenRecent(workout)}
                  onDelete={() => onDeleteRecent(workout)}
                />
              </Reveal>
            ))}
          </DividedList>
          <Text className="text-xs text-ink-400">Toque e segure um treino para apagar.</Text>
        </View>
      ) : null}
    </View>
  );
}

function SectionHeader({ title, action }: { title: string; action: ReactNode }) {
  return (
    <View className="flex-row items-baseline justify-between">
      <Label>{title}</Label>
      {action}
    </View>
  );
}

function Row({
  title,
  meta,
  favorite = false,
  accessibilityLabel,
  accessibilityHint,
  testID,
  onPress,
  onDelete,
}: {
  title: string;
  meta: string;
  favorite?: boolean;
  accessibilityLabel: string;
  accessibilityHint?: string;
  testID: string;
  onPress: () => void;
  onDelete?: () => void;
}) {
  const theme = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityActions={onDelete ? [{ name: 'delete', label: 'Apagar' }] : undefined}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'delete') onDelete?.();
      }}
      testID={testID}
      onPress={onPress}
      onLongPress={onDelete}
      className="flex-row items-center gap-3 py-3.5 active:opacity-60"
    >
      <View className="flex-1 gap-0.5">
        <Text numberOfLines={1} className="text-base font-semibold text-ink-50">
          {title}
        </Text>
        <Text
          numberOfLines={1}
          className="text-[13px] text-ink-400"
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {meta}
        </Text>
      </View>
      {favorite ? <Ionicons name="star" size={15} color={theme.ink[300]} /> : null}
      <Ionicons name="chevron-forward" size={18} color={theme.ink[400]} />
    </Pressable>
  );
}
