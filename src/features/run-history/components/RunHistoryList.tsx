import { router } from 'expo-router';
import { type ReactElement, useMemo } from 'react';
import { ActivityIndicator, Alert, RefreshControl, SectionList, Text, View } from 'react-native';

import { RunCard } from '@/components/run/RunCard';
import { Reveal } from '@/components/ui/Reveal';
import { RunListSkeleton } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { formatDistanceKm } from '@/lib/format';
import { useThemeColors } from '@/theme/theme';
import { ScreenTitle } from '@/components/ui/Typography';
import { computePersonalRecords } from '@/domain/insights/records';

import { confirmDeleteRun } from '../confirm-delete';
import { groupRunsByMonth } from '../group-by-month';
import { useDeleteRun, useUserRuns } from '../hooks/useRuns';
import { Divider } from '@/components/ui/Divider';

type RunHistoryListProps = {
  userId: string;
  /** Rendered above the list (e.g. pending uploads banner, athlete header). */
  header?: ReactElement | null;
  /** Own history shows a title, the weekly summary and a call to action. */
  variant?: 'own' | 'athlete';
  /** Rendered next to the title of the own history (e.g. the retrospective button). */
  titleAction?: ReactElement | null;
};

export function RunHistoryList({
  userId,
  header = null,
  variant = 'own',
  titleAction = null,
}: RunHistoryListProps) {
  const theme = useThemeColors();
  const isOwn = variant === 'own';
  const query = useUserRuns(userId);
  const deleteRun = useDeleteRun();
  const pages = query.data?.pages;
  const sections = useMemo(() => groupRunsByMonth(pages?.flat() ?? []), [pages]);
  // "Recorde" badge: longest run and best pace among the loaded runs.
  const recordIds = useMemo(() => {
    const runs = pages?.flat() ?? [];
    if (runs.length < 2) return new Set<string>();
    const records = computePersonalRecords(runs);
    return new Set([records.longestRun?.runId, records.bestPace?.runId].filter(Boolean));
  }, [pages]);

  if (query.isPending) {
    return (
      <View className="flex-1 px-6 pt-20">
        <RunListSkeleton />
      </View>
    );
  }

  if (query.isError) {
    return (
      <ErrorState
        title="Não foi possível carregar seu histórico"
        description="Verifique sua conexão e tente novamente."
        primaryAction={{ label: 'Tentar novamente', onPress: () => void query.refetch() }}
      />
    );
  }

  return (
    <SectionList
      // Under a stack header (athlete page) iOS must inset the list below the bar.
      contentInsetAdjustmentBehavior={isOwn ? 'never' : 'automatic'}
      sections={sections}
      keyExtractor={(run) => run.id}
      stickySectionHeadersEnabled={false}
      // SectionList ignores contentContainerClassName: style it directly.
      contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 16, paddingBottom: 40 }}
      ItemSeparatorComponent={() => <View className="h-px bg-hairline" />}
      ListHeaderComponent={
        <View className="gap-6 pb-2">
          {isOwn ? (
            <View className="flex-row items-center justify-between gap-3">
              <ScreenTitle>Histórico</ScreenTitle>
              {titleAction}
            </View>
          ) : null}
          {header}
        </View>
      }
      renderSectionHeader={({ section }) => (
        <View
          accessibilityRole="header"
          className="flex-row items-baseline justify-between pb-2 pt-8"
        >
          <Text className="font-mono-medium text-[11px] uppercase tracking-[0.8px] text-ink-400">
            {section.title}
          </Text>
          <Text className="text-xs text-ink-400" style={{ fontVariant: ['tabular-nums'] }}>
            {section.data.length} {section.data.length === 1 ? 'corrida' : 'corridas'} ·{' '}
            {formatDistanceKm(section.totalDistanceM)}
          </Text>
          <Divider edge="bottom" />
        </View>
      )}
      ListEmptyComponent={
        <EmptyState
          icon={isOwn ? 'walk-outline' : 'eye-off-outline'}
          illustration={isOwn ? 'route' : undefined}
          title={isOwn ? 'Sua primeira rota começa aqui' : 'Nenhuma corrida visível'}
          description={
            isOwn
              ? 'Grave uma corrida e ela aparece aqui com mapa, ritmo, parciais e sua evolução.'
              : 'Este atleta ainda não tem corridas que você possa ver.'
          }
          action={
            isOwn ? (
              <Button
                label="Fazer minha primeira corrida"
                icon="play"
                onPress={() => router.navigate('/record')}
              />
            ) : undefined
          }
        />
      }
      renderItem={({ item, index }) => (
        <Reveal index={index}>
          <RunCard
            run={item}
            record={isOwn && recordIds.has(item.id)}
            onPress={() => router.push(`/run/${item.id}`)}
            onDelete={
              isOwn
                ? () =>
                    confirmDeleteRun(() =>
                      deleteRun.mutate(item.id, {
                        onError: () => Alert.alert('Não foi possível apagar', 'Tente novamente.'),
                      }),
                    )
                : undefined
            }
          />
        </Reveal>
      )}
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
      }}
      ListFooterComponent={
        query.isFetchingNextPage ? <ActivityIndicator color={theme.accent} /> : undefined
      }
      refreshControl={
        <RefreshControl
          refreshing={query.isRefetching && !query.isFetchingNextPage}
          onRefresh={() => void query.refetch()}
          tintColor={theme.accent}
        />
      }
    />
  );
}
