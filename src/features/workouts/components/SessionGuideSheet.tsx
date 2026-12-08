import { Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Label } from '@/components/ui/Typography';
import { SESSION_GUIDE } from '@/domain/training/session-guide';
import { type RunWorkoutType, SESSION_TITLES } from '@/domain/training/workout-generator';
import type { Workout } from '@/domain/training/workout-model';
import { formatWorkoutDescription } from '@/lib/format';

import { InfoSheet } from './InfoSheet';

type SessionGuideSheetProps = {
  /** Session to explain; null keeps the sheet closed. */
  type: RunWorkoutType | null;
  /**
   * Steps written by the runner: they are summarised first ("Aqueça 10 min, depois…"),
   * followed by the standard guide when the session type is known.
   */
  workout?: Workout | null;
  /** One action shown above the explanation (e.g. "Marcar como feito" on the plan). */
  action?: { label: string; onPress: () => void; testID?: string; loading?: boolean } | null;
  onClose: () => void;
};

/** Beginner explanation of a session type: what it is, how to do it, why, and a tip. */
export function SessionGuideSheet({
  type,
  workout = null,
  action = null,
  onClose,
}: SessionGuideSheetProps) {
  const guide = type ? SESSION_GUIDE[type] : null;
  const summary = workout ? formatWorkoutDescription(workout) : '';
  const title = workout?.title ?? (type ? SESSION_TITLES[type] : '');
  return (
    <InfoSheet visible={type !== null || workout !== null} title={title} onClose={onClose}>
      {action ? (
        <Button
          label={action.label}
          variant="secondary"
          testID={action.testID}
          loading={action.loading}
          onPress={action.onPress}
        />
      ) : null}
      {summary ? (
        <View testID="workout-summary" className="gap-1.5">
          <Label>Seu treino</Label>
          <Text className="text-[16px] leading-6 text-ink-100">{summary}</Text>
        </View>
      ) : null}
      {guide ? (
        <View testID="session-guide" className="gap-6">
          {summary ? <Label>{`Sobre ${SESSION_TITLES[type!].toLowerCase()}`}</Label> : null}
          <Text className="text-[16px] leading-6 text-ink-100">{guide.what}</Text>

          <View className="gap-3">
            <Label>Como fazer</Label>
            {guide.how.map((step, index) => (
              <View key={step} className="flex-row gap-3">
                <Text
                  className="w-5 font-mono text-[15px] text-accent"
                  style={{ fontVariant: ['tabular-nums'] }}
                >
                  {index + 1}
                </Text>
                <Text className="flex-1 text-[15px] leading-[22px] text-ink-100">{step}</Text>
              </View>
            ))}
          </View>

          <View className="gap-1.5">
            <Label>Para que serve</Label>
            <Text className="text-[15px] leading-[22px] text-ink-100">{guide.why}</Text>
          </View>

          <View className="gap-1.5 rounded-2xl bg-ink-700 px-4 py-3.5">
            <Label>Dica para iniciantes</Label>
            <Text className="text-[15px] leading-[22px] text-ink-50">{guide.tip}</Text>
          </View>
        </View>
      ) : null}
    </InfoSheet>
  );
}
