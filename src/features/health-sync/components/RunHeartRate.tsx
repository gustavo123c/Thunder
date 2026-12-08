import { Pressable, Text, View } from 'react-native';

import { LaneProgress } from '@/components/ui/Lanes';
import { Skeleton } from '@/components/ui/Skeleton';
import { HEART_RATE_ZONES, type HeartRateZoneId } from '@/domain/health/heart-rate';
import { formatBpm, formatDuration } from '@/lib/format';
import type { HealthWorkout } from '@/services/health';

import { useRunHealth } from '../hooks/useRunHealth';

const ZONE_LABELS: Record<HeartRateZoneId, string> = {
  1: 'Recuperação',
  2: 'Leve',
  3: 'Moderado',
  4: 'Forte',
  5: 'Máximo',
};

type RunHeartRateProps = {
  run: HealthWorkout;
  /** Health-data consent: heart rate is health data. */
  allowed: boolean;
  birthDate: string | null;
};

/**
 * Post-run summary: saves the run to Apple Saúde / Health Connect and shows the heart rate
 * a watch recorded (average, peak, time per zone). Nothing without the integration on.
 */
export function RunHeartRate({ run, allowed, birthDate }: RunHeartRateProps) {
  const { active, heartRate } = useRunHealth(run, { allowed, birthDate });
  if (!active) return null;

  const summary = heartRate.data;
  const zones = summary?.zones ?? null;
  const zoneTotal = zones ? Object.values(zones).reduce((a, b) => a + b, 0) : 0;

  return (
    <View testID="run-heart-rate" className="gap-4">
      <Text className="font-mono-medium text-[11px] uppercase tracking-[1.4px] text-ink-400">
        Frequência cardíaca
      </Text>

      {heartRate.isPending ? (
        <View className="gap-2.5">
          <Skeleton height={40} radius={10} />
          <Skeleton width="60%" height={14} radius={6} />
        </View>
      ) : !summary ? (
        <View className="gap-2">
          <Text className="text-[15px] leading-[22px] text-ink-300">
            {heartRate.isError
              ? 'Não foi possível ler a frequência cardíaca agora.'
              : 'Nenhuma frequência cardíaca de relógio nesta corrida. O relógio pode levar alguns minutos para sincronizar.'}
          </Text>
          <Pressable
            testID="heart-rate-refresh"
            accessibilityRole="button"
            onPress={() => void heartRate.refetch()}
            hitSlop={8}
            className="self-start py-1 active:opacity-60"
          >
            <Text className="text-[15px] font-semibold text-accent">Atualizar</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View className="flex-row gap-8">
            <HeartStat testID="heart-rate-avg" label="Média" value={formatBpm(summary.avgBpm)} />
            <HeartStat testID="heart-rate-max" label="Máxima" value={formatBpm(summary.maxBpm)} />
          </View>
          {zones && zoneTotal > 0 ? (
            <View className="gap-3">
              {[...HEART_RATE_ZONES].reverse().map(({ id }) => (
                <View key={id} testID={`heart-rate-zone-${id}`} className="gap-1.5">
                  <View className="flex-row items-baseline justify-between">
                    <Text className="text-[14px] text-ink-100">
                      <Text className="font-mono">Z{id}</Text> {ZONE_LABELS[id]}
                    </Text>
                    <Text
                      className="font-mono text-[13px] text-ink-400"
                      style={{ fontVariant: ['tabular-nums'] }}
                    >
                      {formatDuration(Math.round(zones[id]))}
                    </Text>
                  </View>
                  <LaneProgress
                    value={zones[id] / zoneTotal}
                    label={`Zona ${id}, ${ZONE_LABELS[id]}`}
                  />
                </View>
              ))}
              <Text className="text-xs leading-4 text-ink-400">
                Zonas pela frequência máxima estimada pela idade ({summary.maxHr} bpm). É uma
                estimativa, não um exame.
              </Text>
            </View>
          ) : !zones ? (
            <Text className="text-[13px] leading-[19px] text-ink-400">
              Adicione sua data de nascimento no perfil para ver o tempo em cada zona.
            </Text>
          ) : null}
        </>
      )}
    </View>
  );
}

function HeartStat({ label, value, testID }: { label: string; value: string; testID: string }) {
  return (
    <View className="gap-0.5">
      <Text
        testID={testID}
        className="font-mono text-[24px] tracking-[-0.5px] text-ink-50"
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {value}
      </Text>
      <Text className="text-xs text-ink-400">{label}</Text>
    </View>
  );
}
