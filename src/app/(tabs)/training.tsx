import { router } from 'expo-router';
import { useMemo } from 'react';
import { KeyboardAvoidingView, Text, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { recurringPains } from '@/domain/health/pain-history';
import { recentAveragePace } from '@/domain/insights/activity';
import { useUserId } from '@/features/auth';
import {
  AnamnesePrompt,
  PainMapSection,
  PainStatusRow,
  useOpenPains,
  usePainHistory,
} from '@/features/health';
import { useHealthConsent, useProfile } from '@/features/profile';
import { useActivity } from '@/features/progress';
import { WorkoutBuilder } from '@/features/workouts';

/**
 * Treino: opens straight on today's workout; the body check-up is the "Corpo" tab (and the
 * /checkup screen, opened from the status line).
 */
export default function TrainingScreen() {
  const userId = useUserId();
  const { data: profile } = useProfile(userId);
  const pains = useOpenPains(userId);
  const painHistory = usePainHistory(userId);
  const activity = useActivity(userId);
  const consent = useHealthConsent(userId);
  const { height } = useWindowDimensions();
  const bodyHeight = Math.round(Math.min(420, Math.max(260, height * 0.45)));

  const recurring = useMemo(
    () => (painHistory.data ? recurringPains(painHistory.data, new Date()) : []),
    [painHistory.data],
  );

  const recentPace = useMemo(
    () => (activity.data ? recentAveragePace(activity.data) : null),
    [activity.data],
  );

  if (!profile) return null;

  // Without health data consent there are no pains: workouts are not adapted.
  const consented = Boolean(profile.healthConsentAt);
  const openPains = consented ? (pains.data ?? []) : [];

  return (
    <Screen>
      <KeyboardAvoidingView className="flex-1">
        <WorkoutBuilder
          userId={userId}
          defaultLevel={profile.level ?? 'beginner'}
          pains={openPains}
          recentPaceSPerKm={recentPace}
          goal={profile.mainGoal}
          recurring={consented ? recurring : []}
          body={
            consented ? (
              <PainMapSection userId={userId} sex={profile.sex} bodyHeight={bodyHeight} />
            ) : (
              <View className="gap-4 pt-1">
                <Text className="text-base leading-6 text-ink-400">
                  Autorize o uso de dados de saúde para marcar dores no corpo e adaptar os treinos.
                </Text>
                <Button
                  label="Ativar"
                  onPress={consent.askToGrant}
                  loading={consent.pending}
                  testID="body-tab-grant"
                />
              </View>
            )
          }
          status={(returning) => (
            <>
              <PainStatusRow
                consented={consented}
                pains={openPains}
                returning={returning}
                onRepeat={returning?.onRepeat}
                onCheckup={() => router.push('/checkup')}
                onGrant={consent.askToGrant}
                granting={consent.pending}
              />
              {consented ? <AnamnesePrompt userId={userId} /> : null}
            </>
          )}
        />
      </KeyboardAvoidingView>
    </Screen>
  );
}
