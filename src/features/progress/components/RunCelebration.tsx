import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { FadeIn, Keyframe } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Polyline } from 'react-native-svg';

import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { LightningFlash } from '@/components/ui/LightningFlash';
import { haptic } from '@/components/ui/PressableScale';
import { Skeleton } from '@/components/ui/Skeleton';
import type { Highlight } from '@/domain/insights/celebration';
import { type Position, projectToBox } from '@/domain/geo/geojson';
import { hasRecordedDistance } from '@/domain/metrics/recorded-distance';
import { formatDecimal, formatDuration, formatPaceTrack, formatRunStamp } from '@/lib/format';
import { duration, easing, STAGGER_MS, useReduceMotion } from '@/theme/motion';
import { useThemeColors } from '@/theme/theme';
import { colors } from '@/theme/tokens';

import { ACHIEVEMENT_COPY, recordBadges, remainingToMedal } from '../achievements-copy';
import { useUnlockAchievements } from '../hooks/useAchievements';
import { type CelebratedRun, useRunCelebration } from '../hooks/useRunCelebration';

type IconName = keyof typeof Ionicons.glyphMap;

/** Non-record highlights, technical and calm. */
function describeHighlight(highlight: Highlight): { icon: IconName; text: string } | null {
  switch (highlight.kind) {
    case 'pace_vs_week':
      return {
        icon: 'trending-up',
        text: `Pace ${highlight.percentFaster}% abaixo da sua média da semana.`,
      };
    case 'next_medal':
      return {
        icon: 'medal-outline',
        text: remainingToMedal(highlight.achievement, highlight.remaining),
      };
    default:
      return null; // records are shown as badges
  }
}

const HERO_GRADIENT = ['#FF7A2E', colors.brand, '#C93A00'] as const;

type RunCelebrationProps = {
  userId: string;
  run: CelebratedRun & { route: readonly Position[] };
  /** All-time totals for cumulative medals (profile stats), when available. */
  allTime?: { runs: number; distanceM: number };
  /** Main action under the summary (e.g. "Compartilhar"). */
  primaryAction?: ReactNode;
  /** Text of the closing link ("Ver detalhes da corrida", "Concluir"). */
  closeLabel: string;
  onClose: () => void;
  /** Shown while the upload is still running, e.g. "Salvando no servidor…". */
  status?: string | null;
  /** Records and medals, handed to the share card. */
  onBadges?: (badges: string[]) => void;
  /** Extra content, e.g. the post-workout check-in. */
  children?: ReactNode;
};

/**
 * Post-run summary. Opens instantly with the data recorded on the device (distance, time,
 * pace, route) in a brand hero; records and medals come from the cached history and pop
 * in as badges; anything that needs the server shows a placeholder until it arrives.
 */
export function RunCelebration({
  userId,
  run,
  allTime,
  primaryAction,
  closeLabel,
  onClose,
  status,
  onBadges,
  children,
}: RunCelebrationProps) {
  const theme = useThemeColors();
  const reduceMotion = useReduceMotion();
  const { ready, medals, highlights } = useRunCelebration(userId, run, allTime);
  const unlock = useUnlockAchievements(userId);
  const [flash, setFlash] = useState(0);

  const recorded = hasRecordedDistance(run.distanceM);
  const pace = recorded && run.movingTimeS > 0 ? run.movingTimeS / (run.distanceM / 1000) : null;
  const records = useMemo(() => recordBadges(highlights, formatDuration), [highlights]);
  const notes = highlights.map(describeHighlight).filter((n) => n !== null);
  const badges = useMemo(
    () => [...records, ...medals.map((id) => `Medalha: ${ACHIEVEMENT_COPY[id].title}`)],
    [records, medals],
  );

  // One flash when the bolt lands (skipped with reduced motion by LightningFlash).
  useEffect(() => {
    const id = setTimeout(() => setFlash(1), reduceMotion ? 0 : duration.slow);
    return () => clearTimeout(id);
  }, [reduceMotion]);

  // A record or medal deserves a second, lighter cue.
  const celebrated = useRef(false);
  useEffect(() => {
    if (celebrated.current || badges.length === 0) return;
    celebrated.current = true;
    haptic('success');
  }, [badges.length]);

  useEffect(() => {
    onBadges?.(badges);
  }, [badges, onBadges]);

  // Medals are stored once the run exists on the server.
  const savedMedals = useRef(false);
  const { mutate } = unlock;
  useEffect(() => {
    if (savedMedals.current || !run.id || medals.length === 0) return;
    savedMedals.current = true;
    mutate({ ids: medals, runId: run.id });
  }, [medals, mutate, run.id]);

  const boltDrop = new Keyframe({
    0: { opacity: 0, transform: [{ translateY: -60 }, { rotate: '-10deg' }] },
    100: {
      opacity: 1,
      transform: [{ translateY: 0 }, { rotate: '-10deg' }],
      easing: easing.out,
    },
  }).duration(duration.slow);

  return (
    <View className="flex-1 bg-ink-900">
      <ScrollView contentContainerClassName="pb-12" showsVerticalScrollIndicator={false}>
        <LinearGradient colors={HERO_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
          <SafeAreaView edges={['top']}>
            <View testID="celebration-hero" className="gap-6 px-6 pb-8 pt-6">
              <View className="flex-row items-start justify-between">
                <View className="gap-1">
                  <Text className="font-mono-medium text-[11px] uppercase tracking-[1.6px] text-white/80">
                    Corrida concluída
                  </Text>
                  <Text className="text-[13px] text-white/80">{formatRunStamp(run.startedAt)}</Text>
                </View>
                <Animated.View entering={reduceMotion ? undefined : boltDrop}>
                  <Ionicons name="flash" size={44} color="#FFFFFF" />
                </Animated.View>
              </View>

              <View className="flex-row items-end justify-between gap-4">
                <View className="flex-1">
                  <View className="flex-row items-baseline gap-2">
                    <AnimatedNumber
                      testID="celebration-distance"
                      value={recorded ? run.distanceM / 1000 : 0}
                      format={(km) => formatDecimal(km, 2)}
                      className="font-mono-heavy text-[72px] leading-[76px] tracking-[-3px] text-white"
                    />
                    <Text className="font-mono text-[22px] text-white/85">km</Text>
                  </View>
                </View>
                {run.route.length > 1 ? <HeroRoute positions={run.route} /> : null}
              </View>

              <View className="flex-row gap-8">
                <HeroStat label="Tempo" value={formatDuration(run.movingTimeS)} />
                <HeroStat label="Pace médio" value={`${formatPaceTrack(pace)} /km`} />
              </View>
            </View>
          </SafeAreaView>
        </LinearGradient>

        <View className="gap-8 px-6 pt-7">
          {!recorded ? (
            <Text className="text-[15px] leading-[22px] text-ink-300">
              O GPS não registrou distância nesta corrida. O tempo ficou salvo.
            </Text>
          ) : null}

          {ready ? (
            badges.length > 0 ? (
              <View testID="celebration-badges" className="gap-2.5">
                {badges.map((badge, index) => (
                  <RecordBadge key={badge} text={badge} index={index} />
                ))}
              </View>
            ) : null
          ) : (
            <View testID="celebration-loading" className="gap-2.5">
              <Skeleton height={52} radius={16} />
              <Skeleton width="70%" height={14} radius={6} />
            </View>
          )}

          {notes.length > 0 ? (
            <View className="gap-3">
              {notes.map((note) => (
                <Animated.View key={note.text} entering={reduceMotion ? undefined : FadeIn}>
                  <View className="flex-row items-center gap-3">
                    <Ionicons name={note.icon} size={18} color={theme.ink[300]} />
                    <Text className="flex-1 text-[15px] leading-[21px] text-ink-100">
                      {note.text}
                    </Text>
                  </View>
                </Animated.View>
              ))}
            </View>
          ) : null}

          {children}

          <View className="gap-4">
            {primaryAction}
            {status ? (
              <View className="flex-row items-center justify-center gap-2">
                <Ionicons name="cloud-upload-outline" size={14} color={theme.ink[400]} />
                <Text className="text-[13px] text-ink-400">{status}</Text>
              </View>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={onClose}
              hitSlop={8}
              className="self-center py-2 active:opacity-60"
            >
              <Text className="text-[15px] font-semibold text-accent">{closeLabel}</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
      <LightningFlash trigger={flash} haptic={false} />
    </View>
  );
}

function HeroStat({ label, value }: { label: string; value: string }) {
  return (
    <View className="gap-0.5">
      <Text
        className="font-mono text-[24px] tracking-[-0.5px] text-white"
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {value}
      </Text>
      <Text className="text-xs text-white/80">{label}</Text>
    </View>
  );
}

/** The route as a white line on the hero (SVG, no map tiles). */
function HeroRoute({ positions }: { positions: readonly Position[] }) {
  const size = 96;
  const points = useMemo(() => projectToBox(positions, size, size, 6), [positions]);
  const last = points[points.length - 1];
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size}>
        <Polyline
          points={points.map(([x, y]) => `${x},${y}`).join(' ')}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {last ? <Circle cx={last[0]} cy={last[1]} r={4} fill="#FFFFFF" /> : null}
      </Svg>
    </View>
  );
}

/** A record or medal: pops in with a spring, staggered. */
function RecordBadge({ text, index }: { text: string; index: number }) {
  const reduceMotion = useReduceMotion();
  const pop = new Keyframe({
    0: { opacity: 0, transform: [{ scale: 0.85 }] },
    60: { opacity: 1, transform: [{ scale: 1.04 }] },
    100: { opacity: 1, transform: [{ scale: 1 }] },
  })
    .duration(duration.slow + 100)
    .delay(duration.slow + index * STAGGER_MS * 3);
  return (
    <Animated.View entering={reduceMotion ? undefined : pop}>
      <View className="flex-row items-center gap-3 rounded-2xl bg-bolt-500/10 px-4 py-3.5">
        <View className="h-8 w-8 items-center justify-center rounded-full bg-bolt-500">
          <Ionicons
            name={text.startsWith('Medalha') ? 'medal' : 'trophy'}
            size={16}
            color={colors.onBolt}
          />
        </View>
        <Text className="flex-1 text-[15px] font-semibold text-ink-50">{text}</Text>
      </View>
    </Animated.View>
  );
}
