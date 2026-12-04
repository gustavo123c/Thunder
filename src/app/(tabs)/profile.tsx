import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Reveal } from '@/components/ui/Reveal';
import { Screen } from '@/components/ui/Screen';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useUserId } from '@/features/auth';
import { AvatarEditor } from '@/features/media';
import { BodyStatsGrid, GOAL_COPY, ProfileHeader, useProfile } from '@/features/profile';
import {
  AchievementsGrid,
  GoalProgressCard,
  PersonalRecords,
  WinStreakCard,
} from '@/features/progress';
import { ProfileStatsRow, useProfileStats } from '@/features/social';

type ProfileTab = 'summary' | 'records' | 'achievements';

const TABS = [
  { value: 'summary', label: 'Resumo' },
  { value: 'records', label: 'Recordes' },
  { value: 'achievements', label: 'Conquistas' },
] as const satisfies readonly { value: ProfileTab; label: string }[];

export default function ProfileScreen() {
  const userId = useUserId();
  const { data: profile } = useProfile(userId);
  const { data: stats } = useProfileStats(userId);
  const [tab, setTab] = useState<ProfileTab>('summary');

  if (!profile) return null;

  const goal = profile.mainGoal;

  return (
    <Screen>
      <ScrollView contentContainerClassName="gap-8 pb-12 pt-2" showsVerticalScrollIndicator={false}>
        <ProfileHeader
          profile={profile}
          avatarSlot={
            <AvatarEditor
              userId={userId}
              name={profile.fullName ?? profile.username}
              avatarUrl={profile.avatarUrl}
              size={80}
              showLabel={false}
            />
          }
        />
        <ProfileStatsRow userId={userId} viewerId={userId} />

        <SegmentedControl
          role="tab"
          variant="underline"
          accessibilityLabel="Seções do perfil"
          options={TABS}
          value={tab}
          onChange={setTab}
        />

        {tab === 'summary' ? (
          <View className="gap-7">
            <Reveal index={0}>
              <WinStreakCard userId={userId} />
            </Reveal>
            {goal ? <View className="h-px bg-hairline" /> : null}
            {goal ? (
              <GoalProgressCard
                userId={userId}
                goal={goal}
                goalTitle={GOAL_COPY[goal].title}
                goalDescription={GOAL_COPY[goal].description}
                targetPaceSPerKm={profile.goalTargetPaceSPerKm}
              />
            ) : null}
            <View className="h-px bg-hairline" />
            <Reveal index={2}>
              <BodyStatsGrid profile={profile} />
            </Reveal>
          </View>
        ) : null}

        {tab === 'records' ? <PersonalRecords userId={userId} /> : null}

        {tab === 'achievements' ? (
          <AchievementsGrid
            userId={userId}
            totals={stats ? { runs: stats.runsCount, distanceM: stats.totalDistanceM } : undefined}
          />
        ) : null}
      </ScrollView>
    </Screen>
  );
}
