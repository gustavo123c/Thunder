import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, Linking, Pressable, Switch, Text, View } from 'react-native';

import { showToast } from '@/components/ui/Toast';
import { REMINDER_TIMES, type ReminderTime } from '@/domain/training/reminders';
import { formatClockTime } from '@/lib/format';
import {
  getNotificationPermission,
  requestNotificationPermission,
} from '@/services/notifications/notifications';
import { useThemeColors } from '@/theme/theme';
import { colors } from '@/theme/tokens';

import { InfoSheet } from '../components/InfoSheet';
import { useReminderSettings } from '../store/reminder-settings.store';
import { Divider } from '@/components/ui/Divider';

const sameTime = (a: ReminderTime, b: ReminderTime) => a.hour === b.hour && a.minute === b.minute;

function TimeSheet({
  visible,
  value,
  onPick,
  onClose,
}: {
  visible: boolean;
  value: ReminderTime;
  onPick: (time: ReminderTime) => void;
  onClose: () => void;
}) {
  return (
    <InfoSheet visible={visible} title="Horário do lembrete" onClose={onClose}>
      <View className="flex-row flex-wrap gap-2">
        {REMINDER_TIMES.map((time) => {
          const label = formatClockTime(time);
          const selected = sameTime(time, value);
          return (
            <Pressable
              key={label}
              testID={`reminder-time-${label}`}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={label}
              onPress={() => onPick(time)}
              className={`w-[22%] items-center rounded-full py-2.5 active:opacity-70 ${
                selected ? 'bg-bolt-500' : 'bg-ink-700'
              }`}
            >
              <Text
                className={`font-mono text-[15px] ${selected ? 'text-onbolt' : 'text-ink-50'}`}
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </InfoSheet>
  );
}

/**
 * Settings rows for the daily workout reminder: on/off and the time. Permission is only
 * asked when the runner turns it on.
 */
export function ReminderSettings() {
  const theme = useThemeColors();
  const enabled = useReminderSettings((s) => s.enabled);
  const time = useReminderSettings((s) => s.time);
  const setEnabled = useReminderSettings((s) => s.setEnabled);
  const setTime = useReminderSettings((s) => s.setTime);
  const [picking, setPicking] = useState(false);
  const [asking, setAsking] = useState(false);
  // Permission can be revoked in the system settings while the reminder stays on here.
  const permission = useQuery({
    queryKey: ['notification-permission'],
    queryFn: getNotificationPermission,
    enabled,
  });
  const blocked = enabled && permission.data === 'denied';

  async function toggle(next: boolean) {
    if (!next) {
      setEnabled(false);
      return;
    }
    setAsking(true);
    const granted = await requestNotificationPermission();
    setAsking(false);
    if (!granted) {
      Alert.alert(
        'Notificações desativadas',
        'Para receber o lembrete, permita as notificações do Thunder nos ajustes do celular.',
        [
          { text: 'Agora não', style: 'cancel' },
          { text: 'Abrir ajustes', onPress: () => Linking.openSettings().catch(() => undefined) },
        ],
      );
      return;
    }
    setEnabled(true);
    await permission.refetch();
    showToast(`Lembrete às ${formatClockTime(time)} nos dias de treino`);
  }

  return (
    <>
      <View className="flex-row items-center gap-3 py-3">
        <Ionicons name="notifications-outline" size={20} color={theme.ink[300]} />
        <View className="flex-1">
          <Text className="text-base text-ink-50">Lembrete de treino</Text>
          <Text className="text-xs text-ink-400">
            {blocked
              ? 'Notificações bloqueadas nos ajustes do celular'
              : 'Só nos dias com treino no plano ativo'}
          </Text>
        </View>
        <Switch
          testID="reminder-toggle"
          accessibilityLabel="Lembrete de treino"
          value={enabled}
          disabled={asking}
          onValueChange={(next) => void toggle(next)}
          trackColor={{ true: colors.brand, false: theme.ink[600] }}
        />
        <Divider edge="bottom" />
      </View>
      {enabled ? (
        <Pressable
          testID="reminder-time"
          accessibilityRole="button"
          accessibilityLabel={`Horário do lembrete, ${formatClockTime(time)}`}
          onPress={() => setPicking(true)}
          className="flex-row items-center gap-3 py-3.5 active:opacity-60"
        >
          <Ionicons name="time-outline" size={20} color={theme.ink[300]} />
          <Text className="flex-1 text-base text-ink-50">Horário</Text>
          <Text
            className="font-mono text-sm text-ink-400"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {formatClockTime(time)}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={theme.ink[500]} />
          <Divider edge="bottom" />
        </Pressable>
      ) : null}
      <TimeSheet
        visible={picking}
        value={time}
        onClose={() => setPicking(false)}
        onPick={(next) => {
          setTime(next);
          setPicking(false);
        }}
      />
    </>
  );
}
