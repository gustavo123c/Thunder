import Ionicons from '@expo/vector-icons/Ionicons';
import { Text, View } from 'react-native';
import Animated, { FadeOut, Keyframe } from 'react-native-reanimated';

import type { RunStep } from '@/domain/run-session/workout-steps';
import {
  formatStepGoal,
  formatStepRemaining,
  formatStepSummary,
  formatStepTitle,
} from '@/lib/format';
import { duration, easing, useReduceMotion } from '@/theme/motion';
import { colors } from '@/theme/tokens';

import type { WorkoutStepsState } from '../hooks/useWorkoutSteps';

/** Fixed high-contrast colors: the panel sits over the map in both themes, read on the run. */
const PANEL = '#121212';
const TEXT = '#FFFFFF';
const MUTED = 'rgba(255,255,255,0.72)';
const TRACK = 'rgba(255,255,255,0.18)';

const enter = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: 14 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }], easing: easing.out },
}).duration(duration.base);

/** Orange wash that fades out when a new step starts. */
const pulse = new Keyframe({
  0: { opacity: 0.85 },
  100: { opacity: 0, easing: easing.out },
}).duration(duration.slow * 2);

type WorkoutStepBannerProps = {
  steps: readonly RunStep[];
  state: WorkoutStepsState;
};

/**
 * The current workout step on the record screen: what it is, a big countdown of what is
 * left, the target and the next step, over a progress bar split by step.
 */
export function WorkoutStepBanner({ steps, state }: WorkoutStepBannerProps) {
  const reduceMotion = useReduceMotion();
  const { step, next, remaining, index, preview, done } = state;
  const work = step?.kind === 'work';

  const label = done
    ? 'Treino concluído'
    : step
      ? `${preview ? 'Primeira etapa: ' : ''}${formatStepTitle(step)}`
      : '';
  const big = done
    ? 'Continue no seu ritmo ou finalize'
    : preview && step
      ? formatStepGoal(step.goal)
      : remaining
        ? formatStepRemaining(remaining)
        : '';

  return (
    <View
      testID="workout-step-banner"
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={
        done
          ? 'Treino concluído'
          : `${label}. ${preview ? '' : 'Faltam '}${big}.${next ? ` Próximo: ${formatStepSummary(next)}.` : ''}`
      }
      className="overflow-hidden rounded-3xl px-5 pb-4 pt-4"
      style={{ backgroundColor: PANEL }}
    >
      {!preview && !reduceMotion ? (
        <Animated.View
          key={`pulse-${index}`}
          entering={pulse}
          exiting={FadeOut}
          pointerEvents="none"
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: work ? colors.brand : '#2A2A2A',
            opacity: 0,
          }}
        />
      ) : null}

      <StepBar steps={steps} index={index} fraction={state.stepFraction} />

      <Animated.View key={`step-${index}`} entering={reduceMotion || preview ? undefined : enter}>
        <View className="mt-3 flex-row items-center justify-between gap-3">
          <Text
            numberOfLines={1}
            className="flex-1 font-mono-medium text-[14px] uppercase tracking-[1px]"
            style={{ color: work ? colors.brand : MUTED }}
          >
            {label}
          </Text>
          {!done ? (
            <Text
              className="font-mono-medium text-[13px]"
              style={{ color: MUTED, fontVariant: ['tabular-nums'] }}
            >
              {index + 1}/{steps.length}
            </Text>
          ) : (
            <Ionicons name="checkmark-circle" size={20} color={colors.brand} />
          )}
        </View>

        <View className="mt-1 flex-row items-baseline gap-2">
          <Text
            testID="workout-step-remaining"
            numberOfLines={1}
            adjustsFontSizeToFit
            className={
              done
                ? 'text-[22px] font-semibold'
                : 'font-mono-heavy text-[52px] leading-[58px] tracking-[-1.5px]'
            }
            style={{ color: TEXT, fontVariant: ['tabular-nums'] }}
          >
            {big}
          </Text>
          {!done && !preview ? (
            <Text className="text-[15px]" style={{ color: MUTED }}>
              {remaining?.type === 'distance' ? 'restantes' : 'restante'}
            </Text>
          ) : null}
        </View>

        {step?.target && !done ? (
          <Text numberOfLines={1} className="text-[15px]" style={{ color: MUTED }}>
            {step.how ? `${step.how} · ` : ''}
            {step.target}
          </Text>
        ) : null}

        {next && !done ? (
          <View
            className="mt-3 flex-row items-center gap-2 border-t pt-3"
            style={{ borderColor: TRACK }}
          >
            <Text className="text-[13px] uppercase tracking-[0.8px]" style={{ color: MUTED }}>
              Próximo
            </Text>
            <Text
              numberOfLines={1}
              className="flex-1 text-[16px] font-semibold"
              style={{ color: TEXT }}
            >
              {formatStepSummary(next)}
            </Text>
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

/** The whole workout as one bar split by step (width ∝ expected duration). */
function StepBar({
  steps,
  index,
  fraction,
}: {
  steps: readonly RunStep[];
  index: number;
  fraction: number;
}) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Progresso do treino"
      className="h-2 flex-row gap-[3px]"
    >
      {steps.map((step, i) => {
        const fill = i < index ? 1 : i === index ? fraction : 0;
        const color = step.kind === 'work' ? colors.brand : TEXT;
        return (
          <View
            key={i}
            className="h-2 overflow-hidden rounded-full"
            style={{ flex: Math.max(step.estimateS, 1), backgroundColor: TRACK }}
          >
            <View
              className="h-2 rounded-full"
              style={{ width: `${Math.round(fill * 100)}%`, backgroundColor: color }}
            />
          </View>
        );
      })}
    </View>
  );
}
