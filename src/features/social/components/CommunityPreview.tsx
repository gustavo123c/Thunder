import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { RunListSkeleton } from '@/components/ui/Skeleton';
import { Label } from '@/components/ui/Typography';
import { hasRecordedDistance } from '@/domain/metrics/recorded-distance';
import { useThemeColors } from '@/theme/theme';

import { useMyGroups } from '../hooks/useGroups';
import { useFeed } from '../hooks/useSocial';
import { FeedRunCard } from './FeedRunCard';
import { Divider } from '@/components/ui/Divider';

const PREVIEW_COUNT = 2;

/** "Comunidade" on the home screen: the latest runs of other people and a row for the groups. */
export function CommunityPreview({ viewerId }: { viewerId: string }) {
  const theme = useThemeColors();
  const feed = useFeed();
  const groups = useMyGroups();
  const items = (feed.data?.pages.flat() ?? [])
    .filter((item) => item.userId !== viewerId && hasRecordedDistance(item.distanceM))
    .slice(0, PREVIEW_COUNT);
  const groupCount = groups.data?.length ?? 0;

  return (
    <View className="gap-1">
      <View className="flex-row items-baseline justify-between">
        <Label>Comunidade</Label>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ver feed da comunidade"
          hitSlop={8}
          onPress={() => router.push('/community')}
          className="flex-row items-center gap-0.5 active:opacity-60"
        >
          <Text className="text-sm font-semibold text-accent">Ver feed</Text>
          <Ionicons name="chevron-forward" size={14} color={theme.accent} />
        </Pressable>
      </View>

      {feed.isPending ? (
        <RunListSkeleton rows={1} />
      ) : items.length > 0 ? (
        items.map((item, index) => (
          <View key={item.id} className={index > 0 ? '' : ''}>
            <Divider edge="top" />
            <FeedRunCard item={item} viewerId={viewerId} />
          </View>
        ))
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/people')}
          className="flex-row items-center gap-3 py-4 active:opacity-60"
        >
          <View className="flex-1 gap-0.5">
            <Text className="text-base font-semibold text-ink-50">Encontrar corredores</Text>
            <Text className="text-sm text-ink-400">
              Siga pessoas para ver as corridas delas aqui.
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={theme.ink[400]} />
        </Pressable>
      )}

      <Pressable
        accessibilityRole="button"
        onPress={() => router.push({ pathname: '/community', params: { tab: 'groups' } })}
        className="flex-row items-center gap-3 py-4 active:opacity-60"
      >
        <Divider edge="top" />
        <Ionicons name="people-outline" size={20} color={theme.ink[300]} />
        <View className="flex-1 gap-0.5">
          <Text className="text-base font-semibold text-ink-50">Grupos</Text>
          <Text className="text-sm text-ink-400">
            {groupCount === 0
              ? 'Crie um grupo ou entre com um código.'
              : groupCount === 1
                ? '1 grupo · ranking da semana'
                : `${groupCount} grupos · ranking da semana`}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.ink[400]} />
      </Pressable>
    </View>
  );
}
