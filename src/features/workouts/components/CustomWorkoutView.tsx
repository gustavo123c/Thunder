import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Label } from '@/components/ui/Typography';
import {
  DEFAULT_BASE_PACE,
  estimateWorkout,
  isRepeat,
  STEP_NAMES,
  type Workout,
  type WorkoutStep,
} from '@/domain/training/workout-model';
import {
  formatStepGoal,
  formatStepTarget,
  formatWorkoutDescription,
  formatWorkoutEstimate,
} from '@/lib/format';
import { useThemeColors } from '@/theme/theme';
import { colors } from '@/theme/tokens';
import { Divider } from '@/components/ui/Divider';

type IconName = keyof typeof Ionicons.glyphMap;
export type WorkoutAction = {
  label: string;
  icon: IconName;
  onPress: () => void;
  danger?: boolean;
  testID?: string;
};

type CustomWorkoutViewProps = {
  workout: Workout;
  basePace: number | null;
  /** Small line above the title, e.g. "Do seu plano" or "Seus treinos". */
  eyebrow: string;
  onBack: () => void;
  onStart: () => void;
  actions?: WorkoutAction[];
};

/** A workout written step by step, ready to start: summary, steps and actions. */
export function CustomWorkoutView({
  workout,
  basePace,
  eyebrow,
  onBack,
  onStart,
  actions = [],
}: CustomWorkoutViewProps) {
  const theme = useThemeColors();
  const estimate = estimateWorkout(workout, basePace ?? DEFAULT_BASE_PACE);
  return (
    <View className="flex-1">
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-7 pb-28 pt-4"
        showsVerticalScrollIndicator={false}
      >
        <View className="flex-row justify-end">
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={onBack}
            className="active:opacity-60"
          >
            <Text className="text-[15px] font-semibold text-accent">Montar outro treino</Text>
          </Pressable>
        </View>

        <View className="gap-1.5">
          <Label>{eyebrow}</Label>
          <Text
            accessibilityRole="header"
            className="font-display text-[28px] leading-[33px] tracking-[-0.5px] text-ink-50"
          >
            {workout.title}
          </Text>
          <Text
            className="font-mono text-[17px] text-ink-400"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {formatWorkoutEstimate(estimate)}
          </Text>
          <Text className="pt-1 text-[15px] leading-[22px] text-ink-100">
            {formatWorkoutDescription(workout)}
          </Text>
        </View>

        <View className="gap-2">
          <Label>Etapas</Label>
          <View>
            <Divider edge="top" />
            {workout.nodes.map((node) =>
              isRepeat(node) ? (
                <View key={node.id} className="py-3">
                  <View className="flex-row items-center gap-2 pb-1">
                    <Ionicons name="repeat" size={16} color={colors.brand} />
                    <Text className="text-[15px] font-semibold text-ink-50">
                      Repetir {node.count}×
                    </Text>
                  </View>
                  <View className="ml-2 border-l-2 pl-3" style={{ borderColor: colors.brand }}>
                    {node.steps.map((step) => (
                      <StepLine key={step.id} step={step} />
                    ))}
                  </View>
                  <Divider edge="bottom" />
                </View>
              ) : (
                <View key={node.id}>
                  <StepLine step={node} />
                  <Divider edge="bottom" />
                </View>
              ),
            )}
          </View>
        </View>

        {actions.length > 0 ? (
          <View className="flex-row flex-wrap gap-x-6 gap-y-1">
            {actions.map((action) => (
              <Pressable
                key={action.label}
                accessibilityRole="button"
                testID={action.testID}
                onPress={action.onPress}
                className="min-h-[44px] flex-row items-center gap-1.5 active:opacity-60"
              >
                <Ionicons
                  name={action.icon}
                  size={16}
                  color={action.danger ? colors.danger : theme.accent}
                />
                <Text
                  className={`text-[15px] font-semibold ${action.danger ? 'text-danger' : 'text-accent'}`}
                >
                  {action.label}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </ScrollView>
      <View className="absolute bottom-0 left-0 right-0 bg-ink-900 pb-4 pt-3">
        <Button label="Iniciar este treino" icon="play" onPress={onStart} />
      </View>
    </View>
  );
}

function StepLine({ step }: { step: WorkoutStep }) {
  const detail = [formatStepGoal(step.duration), step.target ? formatStepTarget(step.target) : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <View className="flex-row items-baseline gap-3 py-2.5">
      <Text className="flex-1 text-[15px] text-ink-50">{step.label ?? STEP_NAMES[step.kind]}</Text>
      <Text className="text-[14px] text-ink-400" style={{ fontVariant: ['tabular-nums'] }}>
        {detail}
      </Text>
    </View>
  );
}
