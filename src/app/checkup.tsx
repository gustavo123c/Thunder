import { router } from 'expo-router';
import { ScrollView, useWindowDimensions } from 'react-native';

import { Button } from '@/components/ui/Button';
import { useUserId } from '@/features/auth';
import { PainMapSection } from '@/features/health';
import { useProfile } from '@/features/profile';

/** Body check-up (pains on the 3D body), opened from the training tab's status line. */
export default function CheckupScreen() {
  const userId = useUserId();
  const { data: profile } = useProfile(userId);
  const { height } = useWindowDimensions();
  // Leaves room for the header and the "Concluir" button on one screen.
  const bodyHeight = Math.round(Math.min(420, Math.max(260, height * 0.45)));

  return (
    <ScrollView
      className="flex-1 bg-ink-900"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-8 px-6 pb-12 pt-4"
      showsVerticalScrollIndicator={false}
    >
      <PainMapSection userId={userId} sex={profile?.sex ?? null} bodyHeight={bodyHeight} />
      <Button label="Concluir" testID="checkup-done" onPress={() => router.back()} />
    </ScrollView>
  );
}
