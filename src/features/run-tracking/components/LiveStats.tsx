import { Text, View } from 'react-native';

import { Lanes } from '@/components/ui/Lanes';
import {
  formatDistanceKm,
  formatDuration,
  formatPaceDiffTrack,
  formatPaceTrack,
} from '@/lib/format';

import type { LiveMetrics } from '../hooks/useLiveMetrics';

type LiveStatsProps = {
  metrics: LiveMetrics;
  /** 'idle' shows the ready indicators (00:00 · 0,00 km · --'--). */
  status: 'idle' | 'running' | 'paused';
};

/** The last completed laps ("voltas") with the difference to the lap before. */
function Laps({ paces }: { paces: readonly number[] }) {
  const recent = paces
    .map((pace, index) => ({
      lap: index + 1,
      pace,
      diff: index > 0 ? pace - paces[index - 1]! : null,
    }))
    .slice(-2)
    .reverse();
  if (recent.length === 0) return null;
  return (
    <View className="gap-2">
      <Lanes />
      {recent.map(({ lap, pace, diff }, i) => (
        <View
          key={lap}
          accessible
          accessibilityLabel={`Volta ${lap}: ${formatPaceTrack(pace)} por quilômetro`}
          className="flex-row items-center justify-between"
        >
          <Text className={`text-[13px] ${i === 0 ? 'text-ink-200' : 'text-ink-400'}`}>
            Volta {lap}
          </Text>
          <Text
            className={`font-mono-medium text-[13px] ${i === 0 ? 'text-ink-50' : 'text-ink-400'}`}
          >
            {formatPaceTrack(pace)}
          </Text>
          <Text
            className={`w-20 text-right font-mono-medium text-[13px] ${
              diff !== null && diff < 0 && i === 0 ? 'text-success' : 'text-ink-400'
            }`}
          >
            {diff === null ? '—' : formatPaceDiffTrack(diff)}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Big({
  label,
  value,
  unit,
  size,
  accent = false,
}: {
  label: string;
  value: string;
  unit?: string;
  size: 'hero' | 'large';
  accent?: boolean;
}) {
  const hero = size === 'hero';
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}${unit ? ` ${unit}` : ''}`}
      className="items-center gap-1"
    >
      <View className="flex-row items-baseline gap-1">
        <Text
          className={`${hero ? 'font-mono-heavy text-[76px] leading-[80px] tracking-[-2px]' : 'font-mono text-[40px] leading-[44px] tracking-[-1px]'} ${accent ? 'text-accent' : 'text-ink-50'}`}
          // Inter joins "--" into a dash; keep the empty pace "--'--" as typed.
          style={{ fontVariant: ['tabular-nums', 'no-common-ligatures'] }}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {value}
        </Text>
        {unit ? <Text className="text-base text-ink-400">{unit}</Text> : null}
      </View>
      <Text className="font-mono-medium text-[11px] uppercase tracking-[0.8px] text-ink-400">
        {label}
      </Text>
    </View>
  );
}

/** Focused run panel: huge time, large distance and pace, then the quieter details. */
export function LiveStats({ metrics, status }: LiveStatsProps) {
  const distance = formatDistanceKm(metrics.distanceM).replace(' km', '');
  const idle = status === 'idle';

  return (
    <View className="gap-7">
      <View className="items-center gap-2">
        {status === 'paused' ? (
          <Text className="font-mono-medium text-[11px] uppercase tracking-[0.8px] text-accent">
            Pausado
          </Text>
        ) : null}
        <Big
          size="hero"
          label="Tempo"
          value={idle ? '00:00' : formatDuration(metrics.activeTimeS)}
        />
      </View>

      <View className="flex-row justify-around">
        <Big size="large" label="Distância" value={distance} unit="km" />
        <Big
          size="large"
          label={idle ? 'Pace' : 'Pace atual'}
          value={formatPaceTrack(idle ? null : metrics.currentPaceSPerKm)}
        />
      </View>

      {idle ? null : (
        <View className="gap-4">
          <Text className="text-center text-sm text-ink-400">
            Pace médio {formatPaceTrack(metrics.avgPaceSPerKm)} ·{' '}
            {metrics.caloriesKcal === null
              ? 'informe seu peso para estimar calorias'
              : `${Math.round(metrics.caloriesKcal)} kcal`}
          </Text>
          <Laps paces={metrics.lapPacesSPerKm} />
        </View>
      )}
    </View>
  );
}
