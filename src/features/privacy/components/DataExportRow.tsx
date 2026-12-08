import Ionicons from '@expo/vector-icons/Ionicons';
import { Alert, Pressable, Text, View } from 'react-native';

import { showToast } from '@/components/ui/Toast';
import { useThemeColors } from '@/theme/theme';

import { useDataExport } from '../hooks/useDataExport';
import { Divider } from '@/components/ui/Divider';

/** Settings → Privacidade: "Exportar meus dados" (LGPD portability). */
export function DataExportRow({ userId }: { userId: string | null | undefined }) {
  const theme = useThemeColors();
  const { state, start } = useDataExport(userId);
  const working = state.status === 'working';

  let detail: string | undefined;
  if (working) {
    const p = state.progress;
    detail = p && p.total > 0 ? `${p.done} de ${p.total} corridas` : 'Preparando…';
  }

  async function onPress() {
    const outcome = await start();
    if (outcome === 'unavailable') {
      Alert.alert(
        'Não foi possível compartilhar',
        'Este aparelho não oferece o menu de compartilhar arquivos.',
      );
    } else if (outcome === 'error') {
      Alert.alert(
        'Não foi possível exportar',
        'Verifique sua conexão e tente de novo. Seus dados continuam salvos.',
      );
    } else if (outcome === 'shared') {
      showToast('Arquivo pronto');
    }
  }

  return (
    <View className="py-3.5">
      <Pressable
        testID="data-export"
        accessibilityRole="button"
        accessibilityLabel="Exportar meus dados"
        accessibilityState={{ busy: working, disabled: working || !userId }}
        disabled={working || !userId}
        onPress={() => void onPress()}
        className="flex-row items-center gap-3 active:opacity-60"
      >
        <Ionicons name="download-outline" size={20} color={theme.ink[300]} />
        <Text className="flex-1 text-base text-ink-50">
          {working ? 'Exportando…' : 'Exportar meus dados'}
        </Text>
        {detail ? (
          <Text
            testID="data-export-progress"
            className="text-sm text-ink-400"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {detail}
          </Text>
        ) : (
          <Ionicons name="chevron-forward" size={18} color={theme.ink[500]} />
        )}
      </Pressable>
      <Text className="mt-1.5 pl-8 text-xs leading-4 text-ink-400">
        Um arquivo .zip com suas corridas em GPX e seus dados em JSON (perfil, planos e treinos;
        dores e questionário só se você autorizou o uso de dados de saúde). Gerado neste aparelho.
      </Text>
      <Divider edge="bottom" />
    </View>
  );
}
