import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useUserId } from '@/features/auth';
import { useProfile } from '@/features/profile';
import { RunMediaSection } from '@/features/media';
import { RunDetailView } from '@/features/run-history';
import { CommentsPreview, SocialBar } from '@/features/social';
import { PostWorkoutFeedback } from '@/features/workouts';

export default function RunDetailScreen() {
  // ?feedback=1 when coming from the post-run summary: ask how the run felt.
  const { id, feedback } = useLocalSearchParams<{ id: string; feedback?: string }>();
  const userId = useUserId();
  const [showFeedback, setShowFeedback] = useState(feedback === '1');
  const { data: profile } = useProfile(userId);
  // Post-run feedback is health data: only with consent.
  const healthConsent = Boolean(profile?.healthConsentAt);

  function closeFeedback() {
    setShowFeedback(false);
    router.setParams({ feedback: undefined });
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
      <PostWorkoutFeedback
        visible={showFeedback && healthConsent}
        runId={id}
        userId={userId}
        recentPaceSPerKm={null}
        onClose={closeFeedback}
      />
    </>
  );
}
