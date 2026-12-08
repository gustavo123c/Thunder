import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import type { GoalSuggestion } from '@/domain/training/goal-suggestions';
import { planToday } from '@/domain/training/plan-today';
import { dayOffset, type PlanSession, sessionDate } from '@/domain/training/training-plan';
import type { RunWorkoutType } from '@/domain/training/workout-generator';
import type { Workout } from '@/domain/training/workout-model';
import { formatRelativeDay, formatWorkoutDescription } from '@/lib/format';
import { useThemeColors } from '@/theme/theme';

import { usePlan } from '../../hooks/usePlan';
import { sessionMinutes, sessionTitle } from '../../plan-session';
import { SessionGuideSheet } from '../SessionGuideSheet';
import { SESSIONS } from './session-copy';

type TodayHeroProps = {
  userId: string;
  /** Recent average pace (s/km), for the length of sessions with written steps. */
  basePace: number | null;
  /** A workout is being built: the start button waits. */
  busy: boolean;
  /** Highlighted when there is no active plan. */
  suggestion: GoalSuggestion;
  onStartSession: (session: PlanSession) => void;
  onStartSuggestion: (suggestion: GoalSuggestion) => void;
};

type Guide = { type: RunWorkoutType; workout: Workout | null };

/**
 * The one raised card of the training tab: today's plan session (or the next one, a rest
 * day, the end of the plan) or, without a plan, the first suggestion for the goal.
 */
export function TodayHero({
  userId,
  basePace,
  busy,
  suggestion,
  onStartSession,
  onStartSuggestion,
}: TodayHeroProps) {
  const { data: saved, isPending } = usePlan(userId);
  const [today] = useState(() => new Date());
  const [guide, setGuide] = useState<Guide | null>(null);

  if (isPending) {
    return (
      <Card>
        <View accessibilityLabel="Carregando o treino de hoje" className="gap-3">
          <Skeleton width="30%" height={10} radius={5} />
          <Skeleton width="70%" height={28} radius={8} />
          <Skeleton width="90%" height={12} radius={6} />
          <Skeleton height={56} radius={28} />
        </View>
      </Card>
    );
  }

  const sheet = (
    <SessionGuideSheet
      type={guide?.type ?? null}
      workout={guide?.workout ?? null}
      onClose={() => setGuide(null)}
    />
  );

  if (!saved) {
    const copy = SESSIONS[suggestion.type];
    return (
      <View className="gap-3">
        <Card>
          <HeroBody
            eyebrow="Sugestão para hoje"
            title={copy.label}
            minutes={suggestion.durationMin}
            summary={suggestion.reason}
          >
            <StartRow
              testID={`suggestion-${suggestion.type}`}
              busy={busy}
              onStart={() => onStartSuggestion(suggestion)}
              onDetails={() => setGuide({ type: suggestion.type, workout: null })}
            />
          </HeroBody>
        </Card>
        <TextLink label="Criar um plano até sua meta" onPress={() => router.push('/plans')} />
        {sheet}
      </View>
    );
  }

  const offset = dayOffset(saved.startDate, today);
  const state = planToday(saved.plan, offset, new Set(saved.completed));

  if (state.kind === 'over') {
    return (
      <Card>
        <HeroBody eyebrow="Seu plano" title="Plano concluído">
          <TextLink label="Criar novo plano" onPress={() => router.push('/plans')} />
        </HeroBody>
      </Card>
    );
  }

  if (state.kind === 'rest') {
    const next = state.next;
    const day = formatRelativeDay(sessionDate(saved.startDate, next.dayOffset), today);
    return (
      <Card>
        <HeroBody
          eyebrow="Seu plano"
          title="Hoje é descanso"
          summary={`Próximo: ${sessionTitle(next)} · ${day}`}
        >
          <TextLink label="Ver plano" onPress={() => router.push('/plan')} />
        </HeroBody>
      </Card>
    );
  }

  const session = state.session;
  const eyebrow =
    state.kind === 'today'
      ? 'Hoje'
      : `Próximo treino · ${formatRelativeDay(sessionDate(saved.startDate, session.dayOffset), today)}`;
  return (
    <Card>
      <HeroBody
        eyebrow={eyebrow}
        title={sessionTitle(session)}
        minutes={sessionMinutes(session, basePace)}
        summary={
          session.workout ? formatWorkoutDescription(session.workout) : SESSIONS[session.type].hint
        }
      >
        <StartRow
          testID="plan-session"
          busy={busy}
          onStart={() => onStartSession(session)}
          onDetails={() => setGuide({ type: session.type, workout: session.workout ?? null })}
        />
      </HeroBody>
      {sheet}
    </Card>
  );
}

function HeroBody({
  eyebrow,
  title,
  minutes,
  summary,
  children,
}: {
  eyebrow: string;
  title: string;
  minutes?: number;
  summary?: string;
  children: ReactNode;
}) {
  return (
    <View testID="today-hero" className="gap-4">
      <View className="gap-1.5">
        <Text className="font-mono-medium text-[11px] uppercase tracking-[1.2px] text-ink-400">
          {eyebrow}
        </Text>
        <View className="flex-row items-baseline gap-2.5">
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            className="shrink font-display text-[28px] leading-[34px] tracking-[-0.6px] text-ink-50"
          >
            {title}
          </Text>
          {minutes !== undefined ? (
            <Text
              className="font-mono text-[17px] text-ink-400"
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {minutes} min
            </Text>
          ) : null}
        </View>
        {summary ? (
          <Text numberOfLines={2} className="text-[15px] leading-[21px] text-ink-300">
            {summary}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function StartRow({
  testID,
  busy,
  onStart,
  onDetails,
}: {
  testID: string;
  busy: boolean;
  onStart: () => void;
  onDetails: () => void;
}) {
  return (
    <View className="flex-row items-center gap-5">
      <View className="flex-1">
        <Button label="Iniciar" icon="play" testID={testID} loading={busy} onPress={onStart} />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Explica o que é este treino e como fazer"
        hitSlop={8}
        onPress={onDetails}
        className="min-h-[44px] flex-row items-center gap-0.5 active:opacity-60"
      >
        <Text className="text-[15px] font-semibold text-accent">Detalhes</Text>
        <Chevron />
      </Pressable>
    </View>
  );
}

function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={8}
      onPress={onPress}
      className="min-h-[44px] flex-row items-center gap-0.5 self-start active:opacity-60"
    >
      <Text className="text-[15px] font-semibold text-accent">{label}</Text>
      <Chevron />
    </Pressable>
  );
}

function Chevron() {
  const theme = useThemeColors();
  return <Ionicons name="chevron-forward" size={15} color={theme.accent} />;
}
