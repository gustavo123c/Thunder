import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useUserId } from '@/features/auth';
import { useProfile } from '@/features/profile';
import { RunMediaSection } from '@/features/media';
import { RunDetailView } from '@/features/run-history';
import { useShareCardStore } from '@/features/share';
import { CommentsPreview, SocialBar } from '@/features/social';
import { PostWorkoutFeedback } from '@/features/workouts';
import type { RunDetail } from '@/services/supabase/run-json';
import { useThemeColors } from '@/theme/theme';

export default function RunDetailScreen() {
  // ?feedback=1 when coming from the post-run summary: ask how the run felt.
  const { id, feedback } = useLocalSearchParams<{ id: string; feedback?: string }>();
  const userId = useUserId();
  const theme = useThemeColors();
  const [showFeedback, setShowFeedback] = useState(feedback === '1');
  const { data: profile } = useProfile(userId);
  // Post-run feedback is health data: only with consent.
  const healthConsent = Boolean(profile?.healthConsentAt);
  const setShareCard = useShareCardStore((s) => s.set);

  function share(detail: RunDetail) {
    setShareCard({
      startedAt: detail.startedAt,
      distanceM: detail.distanceM,
      movingTimeS: detail.movingTimeS,
      route: detail.route,
      workoutLabel: null,
      badges: [],
    });
    router.push('/share');
  }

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
            {detail.userId === userId ? (
              <Pressable
                testID="share-run"
                accessibilityRole="button"
                onPress={() => share(detail)}
                hitSlop={8}
                className="min-h-[44px] flex-row items-center gap-2 self-start active:opacity-60"
              >
                <Ionicons name="share-social" size={18} color={theme.accent} />
                <Text className="text-[15px] font-semibold text-accent">
                  Compartilhar imagem da corrida
                </Text>
              </Pressable>
            ) : null}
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
