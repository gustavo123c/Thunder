import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { PressableScale } from '@/components/ui/PressableScale';

import { RouteThumbnail } from '@/components/map/RouteThumbnail';
import { hasRecordedDistance } from '@/domain/metrics/recorded-distance';
import type { RunRecord } from '@/domain/types/run';
import { formatDecimal, formatDuration, formatPaceTrack, formatRunDate } from '@/lib/format';
import { useThemeColors } from '@/theme/theme';

type RunCardProps = {
  run: Pick<
    RunRecord,
    'title' | 'startedAt' | 'distanceM' | 'movingTimeS' | 'avgPaceSPerKm' | 'route'
  >;
  onPress?: () => void;
  /** e.g. author row in the feed */
  header?: ReactNode;
  /** e.g. kudos/comments in the feed */
  footer?: ReactNode;
  /** Shows a delete button (own runs in the history). */
  onDelete?: () => void;
  /** e.g. photo/video strip */
  media?: ReactNode;
  /** Marks the run as a personal record (longest run or best pace). */
  record?: boolean;
};

const THUMB = 56;

function Metric({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <View className="gap-0.5">
      <View className="flex-row items-baseline gap-0.5">
        <Text
          className="font-mono text-[20px] tracking-[-0.4px] text-ink-50"
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {value}
        </Text>
        {unit ? <Text className="text-xs text-ink-400">{unit}</Text> : null}
      </View>
      <Text className="text-xs text-ink-400">{label}</Text>
    </View>
  );
}

/**
 * A run as an editorial list row, open on the page (no box): discreet date, title, the
 * three key numbers and the route thumbnail on the right. Lists separate rows with hairlines.
 */
export function RunCard({
  run,
  onPress,
  header,
  footer,
  onDelete,
  media,
  record = false,
}: RunCardProps) {
  const theme = useThemeColors();
  const recorded = hasRecordedDistance(run.distanceM);
  const distance = formatDecimal(run.distanceM / 1000, 2);
  const deleteButton = onDelete ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Apagar corrida ${run.title}`}
      hitSlop={10}
      onPress={onDelete}
      className="h-8 w-8 items-center justify-center rounded-full active:bg-ink-700"
    >
      <Ionicons name="trash-outline" size={17} color={theme.ink[500]} />
    </Pressable>
  ) : null;

  return (
    <View className="gap-4 py-5">
      {header}
      <PressableScale
        scaleTo={0.985}
        testID="run-card"
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={`${run.title}, ${formatRunDate(run.startedAt)}, ${
          recorded ? `${distance} km` : 'sem distância registrada'
        }${record ? ', recorde' : ''}`}
        onPress={onPress}
        disabled={!onPress}
        className="gap-4 active:opacity-70"
      >
        <View className="flex-row items-start gap-4">
          <View className="flex-1 gap-1.5">
            <View className="flex-row items-center gap-2">
              <Text className="text-xs text-ink-400">{formatRunDate(run.startedAt)}</Text>
              {record ? (
                <Text className="font-mono-medium text-[10.5px] uppercase tracking-[0.8px] text-accent">
                  Recorde
                </Text>
              ) : null}
            </View>
            <Text className="text-[17px] font-semibold text-ink-50" numberOfLines={2}>
              {run.title}
            </Text>
          </View>
          <RouteThumbnail positions={run.route} width={THUMB} height={THUMB} radius={12} />
        </View>
        {recorded ? (
          <View className="flex-row items-end">
            <View className="flex-1 flex-row gap-7">
              <Metric label="Distância" value={distance} unit="km" />
              <Metric label="Pace" value={formatPaceTrack(run.avgPaceSPerKm)} unit="/km" />
              <Metric label="Tempo" value={formatDuration(run.movingTimeS)} />
            </View>
            {deleteButton}
          </View>
        ) : (
          // GPS recorded nothing: time is the only reliable number.
          <View className="flex-row items-end gap-4">
            <View className="flex-1 gap-2">
              <Metric label="Tempo" value={formatDuration(run.movingTimeS)} />
              <View className="flex-row items-center gap-1.5">
                <Ionicons name="alert-circle-outline" size={13} color={theme.ink[400]} />
                <Text className="flex-1 text-xs text-ink-400">
                  O GPS não registrou o trajeto. Você pode apagar esta corrida.
                </Text>
              </View>
            </View>
            {deleteButton}
          </View>
        )}
        {media}
      </PressableScale>
      {footer}
    </View>
  );
}
