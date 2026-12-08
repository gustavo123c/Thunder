import { router } from 'expo-router';
import { useMemo } from 'react';
import { KeyboardAvoidingView } from 'react-native';

import { Screen } from '@/components/ui/Screen';
import { recurringPains } from '@/domain/health/pain-history';
import { recentAveragePace } from '@/domain/insights/activity';
import { useUserId } from '@/features/auth';
import { AnamnesePrompt, PainStatusRow, useOpenPains, usePainHistory } from '@/features/health';
import { useHealthConsent, useProfile } from '@/features/profile';
import { useActivity } from '@/features/progress';
import { WorkoutBuilder } from '@/features/workouts';

/** Treino: opens straight on today's workout; the body check-up is its own screen. */
export default function TrainingScreen() {
  const userId = useUserId();
  const { data: profile } = useProfile(userId);
  const pains = useOpenPains(userId);
  const painHistory = usePainHistory(userId);
  const activity = useActivity(userId);
  const consent = useHealthConsent(userId);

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
