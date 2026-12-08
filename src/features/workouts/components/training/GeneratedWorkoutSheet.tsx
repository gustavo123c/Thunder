import { Pressable, ScrollView, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import type { WorkoutPlan } from '@/domain/training/workout-generator';

import { WorkoutPlanView } from '../WorkoutPlanView';

type GeneratedWorkoutSheetProps = {
  plan: WorkoutPlan;
  withPain: boolean;
  /** Why this workout was suggested (full text; the list shows one line). */
  reason?: string | null;
  /** "Ritmo de referência 6'30" /km · poupando o joelho esquerdo". */
  context: string;
  onSave: () => void;
  onBack: () => void;
  onStart: () => void;
  /** Present for a generated workout opened from "Recentes". */
  onDelete?: () => void;
};

/** The workout built for today: why, the context it used, the steps and the start button. */
export function GeneratedWorkoutSheet({
  plan,
  withPain,
  reason = null,
  context,
  onSave,
  onBack,
  onStart,
  onDelete,
}: GeneratedWorkoutSheetProps) {
  const canStart = plan.sessionType !== 'rest';
  return (
    <View className="flex-1">
      <ScrollView
        className="flex-1"
        contentContainerClassName={`gap-4 pt-4 ${canStart ? 'pb-28' : 'pb-12'}`}
        showsVerticalScrollIndicator={false}
      >
        <View className="flex-row justify-between">
          {canStart ? (
            <Pressable
              accessibilityRole="button"
              testID="save-generated"
              hitSlop={8}
              onPress={onSave}
              className="active:opacity-60"
            >
              <Text className="text-[15px] font-semibold text-accent">Salvar em Meus treinos</Text>
            </Pressable>
          ) : (
            <View />
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Montar outro treino"
            hitSlop={8}
            onPress={onBack}
            className="active:opacity-60"
          >
            <Text className="text-[15px] font-semibold text-accent">Montar outro treino</Text>
          </Pressable>
        </View>
        <View className="gap-1">
          {reason ? (
            <Text testID="workout-reason" className="text-[15px] leading-[21px] text-ink-200">
              {reason}
            </Text>
          ) : null}
          <Text testID="workout-context" className="text-[13px] leading-[18px] text-ink-400">
            {context}
          </Text>
        </View>
        <WorkoutPlanView plan={plan} withPain={withPain} />
        {onDelete ? (
          <Pressable
            accessibilityRole="button"
            testID="delete-generated"
            onPress={onDelete}
            className="min-h-[44px] justify-center self-start active:opacity-60"
          >
            <Text className="text-[15px] font-semibold text-danger">Apagar este treino</Text>
          </Pressable>
        ) : null}
      </ScrollView>
      {canStart ? (
        // Sticky: the start button stays above the tab bar while the sheet scrolls.
        <View className="absolute bottom-0 left-0 right-0 bg-ink-900 pb-4 pt-3">
          <Button label="Iniciar este treino" icon="play" onPress={onStart} />
        </View>
      ) : null}
    </View>
  );
}
