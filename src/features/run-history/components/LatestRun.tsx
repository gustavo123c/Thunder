import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { RunCard } from '@/components/run/RunCard';
import { Button } from '@/components/ui/Button';
import { RunListSkeleton } from '@/components/ui/Skeleton';
import { Label } from '@/components/ui/Typography';
import { useThemeColors } from '@/theme/theme';

import { useUserRuns } from '../hooks/useRuns';

/** "Última corrida" on the home screen, or an invitation to record the first one. */
export function LatestRun({ userId }: { userId: string }) {
  const theme = useThemeColors();
  const query = useUserRuns(userId);
  const latest = query.data?.pages[0]?.[0];

  if (query.isError) return null;

  return (
    <View className="gap-1">
      <View className="flex-row items-baseline justify-between">
        <Label>Última corrida</Label>
        {latest ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ver histórico"
            hitSlop={8}
            onPress={() => router.navigate('/history')}
            className="flex-row items-center gap-0.5 active:opacity-60"
          >
            <Text className="text-sm font-semibold text-accent">Histórico</Text>
            <Ionicons name="chevron-forward" size={14} color={theme.accent} />
          </Pressable>
        ) : null}
      </View>
      {query.isPending ? (
        <RunListSkeleton rows={1} />
      ) : latest ? (
        <RunCard run={latest} onPress={() => router.push(`/run/${latest.id}`)} />
      ) : (
        <View className="gap-4 pt-3">
          <Text className="text-[15px] leading-[22px] text-ink-300">
            Sua primeira corrida aparece aqui, com mapa, pace e tempo.
          </Text>
          <View className="self-start">
            <Button
              label="Começar a correr"
              icon="play"
              onPress={() => router.navigate('/record')}
            />
          </View>
        </View>
      )}
    </View>
  );
}
