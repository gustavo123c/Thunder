import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { BrandHeader } from '@/components/ui/BrandHeader';
import { Screen } from '@/components/ui/Screen';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useUserId } from '@/features/auth';
import { FeedList, GroupsPanel } from '@/features/social';
import { useThemeColors } from '@/theme/theme';

type FeedTab = 'feed' | 'groups';

const TABS = [
  { value: 'feed', label: 'Feed' },
  { value: 'groups', label: 'Grupos' },
] as const satisfies readonly { value: FeedTab; label: string }[];

export default function FeedScreen() {
  const viewerId = useUserId();
  const theme = useThemeColors();
  const [tab, setTab] = useState<FeedTab>('feed');

  // Wordmark title, then the Feed | Grupos switch as underline tabs.
  const header = (
    <View className="gap-5 pb-1">
      <View className="flex-row items-center justify-between">
        <BrandHeader />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Encontrar corredores"
          hitSlop={8}
          onPress={() => router.push('/people')}
          className="h-10 w-10 items-center justify-center rounded-full active:bg-ink-700"
        >
          <Ionicons name="person-add-outline" size={22} color={theme.ink[50]} />
        </Pressable>
      </View>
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
    <Screen padded={false}>
      {tab === 'feed' ? (
        <FeedList viewerId={viewerId} header={header} />
      ) : (
        <GroupsPanel header={header} />
      )}
    </Screen>
  );
}
