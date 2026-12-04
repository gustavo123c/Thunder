import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { ReactElement } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { useThemeColors } from '@/theme/theme';

import { useMyGroups } from '../hooks/useGroups';

/** "Grupos" tab of the feed: my running groups + create / join. */
export function GroupsPanel({ header = null }: { header?: ReactElement | null }) {
  const theme = useThemeColors();
  const groups = useMyGroups();

  return (
    <FlatList
      data={groups.data ?? []}
      keyExtractor={(group) => group.id}
      contentContainerClassName="px-6 pb-10 pt-4"
      ItemSeparatorComponent={() => <View className="h-px bg-hairline" />}
      ListHeaderComponent={
        <View className="gap-4 pb-3">
          {header}
          <Text className="text-sm text-ink-400">
            Corra com amigos: ranking semanal e feed só do grupo.
          </Text>
          <View className="flex-row gap-3">
            <View className="flex-1">
              <Button label="Criar grupo" icon="add" onPress={() => router.push('/group/new')} />
            </View>
            <View className="flex-1">
              <Button
                label="Usar código"
                icon="key-outline"
                variant="secondary"
                onPress={() => router.push('/group/join')}
              />
            </View>
          </View>
        </View>
      }
      ListEmptyComponent={
        groups.isPending ? (
          <ActivityIndicator color={theme.accent} />
        ) : groups.isError ? (
          <Text className="py-6 text-center text-sm text-danger">
            Não foi possível carregar seus grupos.
          </Text>
        ) : (
          <EmptyState
            compact
            icon="people-circle-outline"
            title="Você ainda não está em um grupo"
            description="Crie um grupo e mande o código para seus amigos, ou entre com o código de alguém."
          />
        )
      }
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Grupo ${item.name}, ${item.memberCount} membros`}
          onPress={() => router.push(`/group/${item.id}`)}
          className="flex-row items-center gap-4 py-4 active:opacity-60"
        >
          <View className="h-11 w-11 items-center justify-center rounded-full bg-ink-700">
            <Ionicons name="people-outline" size={20} color={theme.ink[200]} />
          </View>
          <View className="flex-1 gap-0.5">
            <Text className="text-base font-semibold text-ink-50" numberOfLines={1}>
              {item.name}
            </Text>
            <Text className="text-sm text-ink-400">
              {item.memberCount} {item.memberCount === 1 ? 'membro' : 'membros'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={theme.ink[400]} />
        </Pressable>
      )}
      refreshControl={
        <RefreshControl
          refreshing={groups.isRefetching}
          onRefresh={() => void groups.refetch()}
          tintColor={theme.accent}
        />
      }
    />
  );
}
