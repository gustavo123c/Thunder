import { Linking, Platform, Pressable, Text, View } from 'react-native';

import type { LocationPermission } from '../types';

type PermissionNoticeProps = {
  permission: LocationPermission | null;
  onRequest: () => void;
};

/** Explains why location is needed; links to Settings once the OS stops asking. */
export function PermissionNotice({ permission, onRequest }: PermissionNoticeProps) {
  if (permission === 'granted' || permission === null) return null;

  if (permission === 'foreground_only') {
    return (
      <View className="items-center gap-2">
        <Text className="text-center text-sm font-semibold text-ink-50">
          {Platform.OS === 'android'
            ? 'Permita a localização "o tempo todo"'
            : 'Permita a localização "sempre"'}
        </Text>
        <Text className="text-center text-sm text-ink-400">
          Sem ela, a gravação pode parar quando a tela bloquear ou você trocar de app.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => void Linking.openSettings()}
          hitSlop={8}
          className="active:opacity-60"
        >
          <Text className="text-[15px] font-semibold text-accent">Abrir configurações</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View className="items-center gap-2">
      <Text className="text-center text-sm leading-5 text-ink-400">
        O GPS mede trajeto, distância e pace. A localização só é registrada durante a corrida.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={onRequest}
        hitSlop={8}
        className="active:opacity-60"
      >
        <Text className="text-[15px] font-semibold text-accent">Permitir localização</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => void Linking.openSettings()}
        hitSlop={8}
        className="active:opacity-60"
      >
        <Text className="text-[13px] text-ink-400">Abrir configurações</Text>
      </Pressable>
    </View>
  );
}
