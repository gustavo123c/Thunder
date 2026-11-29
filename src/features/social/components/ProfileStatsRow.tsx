import { Text, View } from 'react-native';

import { formatDecimal } from '@/lib/format';

import { useProfileStats } from '../hooks/useSocial';
import { FollowButton } from './FollowButton';

type ProfileStatsRowProps = {
  userId: string;
  viewerId: string;
};

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View className="gap-0.5">
      <Text
        className="font-mono text-[24px] tracking-[-0.5px] text-ink-50"
        style={{ fontVariant: ['tabular-nums'] }}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
      <Text className="text-[13px] text-ink-400">{label}</Text>
    </View>
  );
}

/** Followers / following / total km in one open row, plus a follow button for others. */
export function ProfileStatsRow({ userId, viewerId }: ProfileStatsRowProps) {
  const { data: stats } = useProfileStats(userId);
  const isViewer = userId === viewerId;

  return (
    <View className="gap-4">
      <View className="flex-row gap-10">
        <Stat label="Seguidores" value={stats ? String(stats.followersCount) : '–'} />
        <Stat label="Seguindo" value={stats ? String(stats.followingCount) : '–'} />
        <Stat label="Km totais" value={stats ? formatDecimal(stats.totalDistanceM / 1000) : '–'} />
      </View>
      {!isViewer && stats ? (
        <View className="items-start">
          <FollowButton viewerId={viewerId} targetId={userId} isFollowing={stats.isFollowing} />
        </View>
      ) : null}
    </View>
  );
}
