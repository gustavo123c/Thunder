import Ionicons from '@expo/vector-icons/Ionicons';
import { Platform, Switch, Text, View } from 'react-native';

import { useThemeColors } from '@/theme/theme';
import { colors } from '@/theme/tokens';

import { useLockScreenSettings } from '../store/lock-screen.store';

/** Settings → Treinos: run progress on the lock screen while recording. */
export function LockScreenSetting() {
  const theme = useThemeColors();
  const enabled = useLockScreenSettings((s) => s.enabled);
  const setEnabled = useLockScreenSettings((s) => s.setEnabled);
  return (
    <View className="flex-row items-center gap-3 border-b border-hairline py-3">
      <Ionicons name="phone-portrait-outline" size={20} color={theme.ink[300]} />
      <View className="flex-1">
        <Text className="text-base text-ink-50">Progresso na tela de bloqueio</Text>
        <Text className="text-xs leading-4 text-ink-400">
          {Platform.OS === 'ios'
            ? 'Etapa, tempo que falta e ritmo numa Atividade ao Vivo.'
            : 'Etapa, tempo que falta e ritmo numa notificação fixa.'}
        </Text>
      </View>
      <Switch
        testID="lock-screen-toggle"
        accessibilityLabel="Progresso na tela de bloqueio"
        value={enabled}
        onValueChange={setEnabled}
        trackColor={{ true: colors.brand, false: theme.ink[600] }}
      />
    </View>
  );
}
