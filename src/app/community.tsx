import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useUserId } from '@/features/auth';
import { FeedList, GroupsPanel } from '@/features/social';
import { useThemeColors } from '@/theme/theme';

type CommunityTab = 'feed' | 'groups';

const TABS = [
  { value: 'feed', label: 'Feed' },
  { value: 'groups', label: 'Grupos' },
] as const satisfies readonly { value: CommunityTab; label: string }[];

/** Comunidade (opened from Início): the feed of people you follow and your groups. */
export default function CommunityScreen() {
  const viewerId = useUserId();
  const theme = useThemeColors();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<CommunityTab>(params.tab === 'groups' ? 'groups' : 'feed');

  const header = (
    <View className="pb-1">
      <SegmentedControl
        role="tab"
        variant="underline"
        accessibilityLabel="Feed ou grupos"
        options={TABS}
        value={tab}
        onChange={setTab}
      />
    </View>
  );

  return (
    <View className="flex-1 bg-ink-900">
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Encontrar corredores"
              hitSlop={8}
              onPress={() => router.push('/people')}
              className="h-9 w-9 items-center justify-center rounded-full active:opacity-60"
            >
              <Ionicons name="person-add-outline" size={21} color={theme.ink[50]} />
            </Pressable>
          ),
        }}
      />
      {tab === 'feed' ? (
        <FeedList viewerId={viewerId} header={header} />
      ) : (
        <GroupsPanel header={header} />
      )}
    </View>
  );
}
