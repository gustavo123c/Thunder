import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, Text, View } from 'react-native';

import { type BodyRegion, type BodySide, describeRegion } from '@/domain/health/body-regions';
import { formatList, formatRegion } from '@/lib/format';
import { useThemeColors } from '@/theme/theme';

type Region = { region: BodyRegion; side: BodySide };

type PainStatusRowProps = {
  /** Health data consent: without it workouts don't adapt to pains. */
  consented: boolean;
  pains: readonly Region[];
  /** A recurring pain that already had an adapted workout (offered again). */
  returning?: (Region & { count: number }) | null;
  onCheckup: () => void;
  onRepeat?: () => void;
  onGrant: () => void;
  granting?: boolean;
};

type Status = {
  text: string;
  action: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  disabled?: boolean;
};

/** "Poupando o joelho direito", "Poupando 3 regiões". */
export function sparingText(pains: readonly Region[]): string {
  if (pains.length > 2) return `Poupando ${pains.length} regiões`;
  return `Poupando ${formatList(pains.map((p) => formatRegion(p.region, p.side)))}`;
}

/**
 * One open line at the top of the training tab: how pains shape today's workouts and the
 * one thing to do about it (check-up, review, repeat the adapted workout, or turn it on).
 */
export function PainStatusRow({
  consented,
  pains,
  returning = null,
  onCheckup,
  onRepeat,
  onGrant,
  granting = false,
}: PainStatusRowProps) {
  const theme = useThemeColors();
  let status: Status;
  if (!consented) {
    status = {
      text: 'Treinos adaptados a dores desligados',
      action: 'Ativar',
      icon: 'body-outline',
      onPress: onGrant,
      disabled: granting,
    };
  } else if (returning && onRepeat) {
    status = {
      text: `${describeRegion(returning.region, returning.side)} voltou ${returning.count}× em 30 dias`,
      action: 'Repetir treino adaptado',
      icon: 'repeat',
      onPress: onRepeat,
    };
  } else if (pains.length > 0) {
    status = { text: sparingText(pains), action: 'Revisar', icon: 'body', onPress: onCheckup };
  } else {
    status = {
      text: 'Sem dores',
      action: 'Fazer check-up',
      icon: 'body-outline',
      onPress: onCheckup,
    };
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${status.text}. ${status.action}`}
      testID="pain-status"
      disabled={status.disabled}
      onPress={status.onPress}
      className="min-h-[44px] flex-row items-center gap-2.5 active:opacity-60"
    >
      <Ionicons name={status.icon} size={17} color={theme.ink[400]} />
      <View className="flex-1 flex-row items-center">
        <Text numberOfLines={1} className="shrink text-[14px] text-ink-200">
          {status.text}
          <Text className="text-ink-400"> · </Text>
          <Text className="font-semibold text-accent">{status.action}</Text>
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={15} color={theme.accent} />
    </Pressable>
  );
}
