import { Text, View } from 'react-native';

import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { formatDecimal } from '@/lib/format';

import { useProfileStats } from '../hooks/useSocial';
import { FollowButton } from './FollowButton';

type ProfileStatsRowProps = {
  userId: string;
  viewerId: string;
};

const kmText = (km: number) => formatDecimal(km);

function Stat({
  label,
  value,
  format,
}: {
  label: string;
  value: number | null;
  format?: (value: number) => string;
}) {
  const className = 'font-mono text-[24px] tracking-[-0.5px] text-ink-50';
  return (
    <View className="gap-0.5">
      {value === null ? (
        <Text className={className}>–</Text>
      ) : (
        <AnimatedNumber value={value} format={format} className={className} numberOfLines={1} />
      )}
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
        <Stat label="Seguidores" value={stats ? stats.followersCount : null} />
        <Stat label="Seguindo" value={stats ? stats.followingCount : null} />
        <Stat
          label="Km totais"
          value={stats ? stats.totalDistanceM / 1000 : null}
          format={kmText}
        />
      </View>
      {!isViewer && stats ? (
        <View className="items-start">
          <FollowButton viewerId={viewerId} targetId={userId} isFollowing={stats.isFollowing} />
        </View>
      ) : null}
    </View>
  );
}
