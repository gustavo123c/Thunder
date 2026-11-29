import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, Text } from 'react-native';

import { Screen } from '@/components/ui/Screen';
import { useUserId } from '@/features/auth';
import { RunHistoryList } from '@/features/run-history';
import { PendingRunsBanner } from '@/features/run-tracking';
import { useThemeColors } from '@/theme/theme';

function RetrospectiveButton() {
  const theme = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Retrospectiva"
      accessibilityHint="Abre sua sequência de treinos e o desempenho por período"
      hitSlop={8}
      onPress={() => router.push('/retrospective')}
      className="flex-row items-center gap-1 active:opacity-60"
    >
      <Text className="text-[15px] font-semibold text-accent">Retrospectiva</Text>
      <Ionicons name="chevron-forward" size={15} color={theme.accent} />
    </Pressable>
  );
}

export default function HistoryScreen() {
  const userId = useUserId();

  return (
    <Screen padded={false}>
      <RunHistoryList
        userId={userId}
        titleAction={<RetrospectiveButton />}
        header={<PendingRunsBanner userId={userId} />}
      />
    </Screen>
  );
}
