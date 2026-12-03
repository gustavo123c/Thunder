import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useUserId } from '@/features/auth';
import { useProfile } from '@/features/profile';
import { RunMediaSection } from '@/features/media';
import { RunCelebration } from '@/features/progress';
import { RunDetailView } from '@/features/run-history';
import { CommentsPreview, SocialBar } from '@/features/social';
import {
  currentActiveWorkout,
  PostWorkoutFeedback,
  useCompletePlanSession,
  useActiveWorkoutStore,
  WorkoutCheckIn,
} from '@/features/workouts';

export default function RunDetailScreen() {
  const { id, celebrate } = useLocalSearchParams<{ id: string; celebrate?: string }>();
  const userId = useUserId();
  const activeWorkout = currentActiveWorkout(useActiveWorkoutStore((s) => s.active));
  const clearWorkout = useActiveWorkoutStore((s) => s.clear);
  const completePlanSession = useCompletePlanSession(userId);
  const [showFeedback, setShowFeedback] = useState(false);
  const { data: profile } = useProfile(userId);
  // Post-run feedback and the pain check-in are health data: only with consent.
  const healthConsent = Boolean(profile?.healthConsentAt);

  // Shown once, right after finishing a run (RecordView navigates with ?celebrate=1).
  const celebrating = celebrate === '1';

  function closeCelebration() {
    // The run of a planned session counts for the plan.
    if (activeWorkout?.planSessionKey) completePlanSession.mutate(activeWorkout.planSessionKey);
    clearWorkout(); // the started workout is done
    router.setParams({ celebrate: undefined });
    setShowFeedback(true);
  }

  return (
    <>
      <RunDetailView
        runId={id}
        viewerId={userId}
        renderMedia={(detail) => (
          <RunMediaSection
            runId={detail.id}
            media={detail.media}
            ownerId={detail.userId === userId ? userId : null}
          />
        )}
        renderSocial={(detail) => (
          <View className="gap-6">
            <SocialBar run={detail} viewerId={userId} />
            <CommentsPreview runId={detail.id} viewerId={userId} />
          </View>
        )}
      />
      {celebrating ? (
        <RunCelebration userId={userId} runId={id} visible onClose={closeCelebration}>
          {activeWorkout?.forPain && healthConsent ? (
            <WorkoutCheckIn userId={userId} workoutId={activeWorkout.id} runId={id} />
          ) : null}
        </RunCelebration>
      ) : null}
      <PostWorkoutFeedback
        visible={showFeedback && healthConsent}
        runId={id}
        userId={userId}
        recentPaceSPerKm={null}
        onClose={() => setShowFeedback(false)}
      />
    </>
  );
}
