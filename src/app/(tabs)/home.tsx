import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';

import { Reveal } from '@/components/ui/Reveal';
import { Screen } from '@/components/ui/Screen';
import { Label, ScreenTitle } from '@/components/ui/Typography';
import { useUserId } from '@/features/auth';
import { useOpenPains } from '@/features/health';
import { useProfile } from '@/features/profile';
import { WeekSummary } from '@/features/progress';
import { LatestRun } from '@/features/run-history';
import { PendingRunsBanner } from '@/features/run-tracking';
import { CommunityPreview } from '@/features/social';
import { PlanCard, PlanSuggestionCard } from '@/features/workouts';
import { formatGreeting, formatLongDay } from '@/lib/format';
import { useThemeColors } from '@/theme/theme';

/** Início: today's plan, the week at a glance, the latest run and the community. */
export default function HomeScreen() {
  const userId = useUserId();
  const theme = useThemeColors();
  const queryClient = useQueryClient();
  const { data: profile } = useProfile(userId);
  const pains = useOpenPains(userId);
  const [now] = useState(() => new Date());
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['runs'] }),
      queryClient.invalidateQueries({ queryKey: ['groups'] }),
      queryClient.invalidateQueries({ queryKey: ['plan'] }),
      queryClient.invalidateQueries({ queryKey: ['pains', userId] }),
      queryClient.invalidateQueries({ queryKey: ['run-feedback', userId] }),
    ]);
    setRefreshing(false);
  };

  return (
    <Screen>
      <ScrollView
        testID="home-screen"
        contentContainerClassName="gap-9 pb-12 pt-3"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refresh()}
            tintColor={theme.accent}
          />
        }
      >
        <Reveal index={0}>
          <View className="gap-1.5">
            <Label>{formatLongDay(now)}</Label>
            <ScreenTitle>{formatGreeting(now, profile?.fullName)}</ScreenTitle>
          </View>
        </Reveal>
        <PendingRunsBanner userId={userId} />
        <Reveal index={1}>
          <PlanCard
            userId={userId}
            busy={false}
            sessionHint="Abre a aba Treino para montar o treino de hoje"
            onStartSession={() => router.navigate('/training')}
          />
        </Reveal>
        <Reveal index={2}>
          <PlanSuggestionCard
            userId={userId}
            pains={pains.data}
            healthAllowed={Boolean(profile?.healthConsentAt)}
          />
        </Reveal>
        <Reveal index={3}>
          <WeekSummary userId={userId} />
        </Reveal>
        <Reveal index={4}>
          <LatestRun userId={userId} />
        </Reveal>
        <Reveal index={5}>
          <CommunityPreview viewerId={userId} />
        </Reveal>
      </ScrollView>
    </Screen>
  );
}
