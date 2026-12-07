import { Text, View } from 'react-native';

import { Label } from '@/components/ui/Typography';
import { SESSION_GUIDE } from '@/domain/training/session-guide';
import { type RunWorkoutType, SESSION_TITLES } from '@/domain/training/workout-generator';

import { InfoSheet } from './InfoSheet';

type SessionGuideSheetProps = {
  /** Session to explain; null keeps the sheet closed. */
  type: RunWorkoutType | null;
  onClose: () => void;
};

/** Beginner explanation of a session type: what it is, how to do it, why, and a tip. */
export function SessionGuideSheet({ type, onClose }: SessionGuideSheetProps) {
  const guide = type ? SESSION_GUIDE[type] : null;
  return (
    <InfoSheet visible={type !== null} title={type ? SESSION_TITLES[type] : ''} onClose={onClose}>
      {guide ? (
        <View testID="session-guide" className="gap-6">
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
