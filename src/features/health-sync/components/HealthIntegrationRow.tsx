import Ionicons from '@expo/vector-icons/Ionicons';
import { Alert, Switch, Text, View } from 'react-native';

import { showToast } from '@/components/ui/Toast';
import { useThemeColors } from '@/theme/theme';
import { colors } from '@/theme/tokens';

import { useHealthIntegration } from '../hooks/useHealthIntegration';

/**
 * Settings → Dados de saúde: Apple Saúde (iOS) / Health Connect (Android). Shown only with
 * the health-data consent; heart rate is health data.
 */
export function HealthIntegrationRow() {
  const theme = useThemeColors();
  const health = useHealthIntegration();
  const name = health.appName ?? 'Apple Saúde / Health Connect';

  async function toggle(next: boolean) {
    if (!next) {
      health.disable();
      return;
    }
    const result = await health.enable();
    if (result === 'enabled') {
      showToast(`Corridas serão salvas no ${name}`);
    } else if (result === 'unavailable') {
      Alert.alert(
        `${name} indisponível`,
        health.appName === 'Health Connect'
          ? 'Instale ou atualize o Health Connect pela Play Store e tente de novo.'
          : 'Este aparelho não oferece o app Saúde.',
      );
    } else {
      Alert.alert(
        'Permissão não concedida',
        `Para usar a integração, permita o acesso do Thunder nos ajustes do ${name}.`,
      );
    }
  }

  return (
    <View className="flex-row items-center gap-3 border-b border-hairline py-3">
      <Ionicons name="heart-outline" size={20} color={theme.ink[300]} />
      <View className="flex-1">
        <Text className="text-base text-ink-50">{name}</Text>
        <Text className="text-xs leading-4 text-ink-400">
          {health.supported
            ? 'Salva suas corridas como treino e lê a frequência cardíaca do relógio.'
            : 'Disponível na versão instalada do app (não no Expo Go).'}
        </Text>
      </View>
      <Switch
        testID="health-sync-toggle"
        accessibilityLabel={name}
        accessibilityState={{ disabled: !health.supported || health.asking }}
        value={health.enabled}
        disabled={!health.supported || health.asking}
        onValueChange={(next) => void toggle(next)}
        trackColor={{ true: colors.brand, false: theme.ink[600] }}
      />
    </View>
  );
}
