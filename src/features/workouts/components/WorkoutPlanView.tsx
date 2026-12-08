import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { HealthDisclaimer } from '@/components/ui/HealthDisclaimer';
import { Reveal } from '@/components/ui/Reveal';
import type { WorkoutBlock, WorkoutItem, WorkoutPlan } from '@/domain/training/workout-generator';
import { formatRest } from '@/lib/format';
import { useThemeColors } from '@/theme/theme';

import { InfoSheet } from './InfoSheet';
import { SessionGuideSheet } from './SessionGuideSheet';
import { Divider } from '@/components/ui/Divider';

function itemMeta(item: WorkoutItem): string {
  const parts: string[] = [];
  if (item.sets && item.reps) parts.push(`${item.sets} × ${item.reps}`);
  else if (item.reps) parts.push(item.reps);
  if (item.durationMin) parts.push(`${item.durationMin} min`);
  if (item.restS) parts.push(`descanso ${formatRest(item.restS)}`);
  return parts.join(' · ');
}

/** One-line gist of a block: "Trote leve + Educativos", "6 × 400 m + Rodagem leve". */
function blockGist(block: WorkoutBlock): string {
  return block.items
    .map((item) =>
      block.phase === 'main' && item.sets && item.reps ? `${item.sets} × ${item.reps}` : item.name,
    )
    .join(' + ');
}

function adaptationLabel(plan: WorkoutPlan): string {
  const reduction = plan.loadReductionPct ?? 0;
  if (plan.sessionType === 'rest') return 'Adaptado: corrida suspensa hoje';
  return reduction > 0 ? `Adaptado · −${reduction}% de volume` : 'Adaptado para você';
}

type Sheet =
  | { kind: 'adaptation' }
  | { kind: 'notes' }
  | { kind: 'guide' }
  | { kind: 'block'; block: WorkoutBlock };

/**
 * Scannable workout sheet: title and duration, one adaptation pill, a vertical timeline of
 * two-line steps (details in a sheet) and a single footnote line.
 */
export function WorkoutPlanView({
  plan,
  withPain = false,
}: {
  plan: WorkoutPlan;
  withPain?: boolean;
}) {
  const theme = useThemeColors();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const mainMinutes = plan.blocks.find((block) => block.phase === 'main')?.minutes ?? 0;
  const close = () => setSheet(null);

  return (
    <View testID="workout-plan" className="gap-8">
      <View className="gap-3">
        <Text
          accessibilityRole="header"
          className="font-display text-[28px] leading-[34px] tracking-[-0.6px] text-ink-50"
        >
          {plan.title}
        </Text>
        <View className="flex-row items-baseline gap-5">
          <Fact value={String(plan.totalMinutes)} unit="min" label="total" />
          {mainMinutes > 0 && mainMinutes !== plan.totalMinutes ? (
            <Fact value={String(mainMinutes)} unit="min" label="principal" />
          ) : null}
        </View>
        {plan.sessionType && plan.sessionType !== 'rest' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Explica o que é este treino e como fazer"
            onPress={() => setSheet({ kind: 'guide' })}
            className="flex-row items-center gap-1 self-start active:opacity-60"
          >
            <Text className="text-[15px] font-semibold text-accent">Entenda este treino</Text>
            <Ionicons name="chevron-forward" size={15} color={theme.accent} />
          </Pressable>
        ) : null}
        {plan.adaptations.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Mostra o que foi ajustado neste treino"
            onPress={() => setSheet({ kind: 'adaptation' })}
            className="flex-row items-center gap-1.5 self-start rounded-full bg-ink-700 px-3 py-1.5 active:opacity-70"
          >
            <Ionicons name="shield-checkmark-outline" size={14} color={theme.ink[200]} />
            <Text className="text-[13px] font-medium text-ink-100">{adaptationLabel(plan)}</Text>
            <Ionicons name="chevron-forward" size={13} color={theme.ink[400]} />
          </Pressable>
        ) : null}
      </View>

      {plan.blocks.length > 0 ? (
        <View>
          {plan.blocks.map((block, index) => (
            <Reveal key={block.phase} index={index + 1}>
              <TimelineStep
                block={block}
                last={index === plan.blocks.length - 1}
                onInfo={() => setSheet({ kind: 'block', block })}
              />
            </Reveal>
          ))}
        </View>
      ) : (
        <Text className="text-[15px] text-ink-300">{plan.summary}</Text>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Aviso importante sobre sua saúde"
        accessibilityHint="Mostra os cuidados e a base científica"
        onPress={() => setSheet({ kind: 'notes' })}
        className="flex-row items-center gap-1.5 active:opacity-60"
      >
        <Ionicons name="information-circle-outline" size={15} color={theme.ink[400]} />
        <Text className="flex-1 text-xs text-ink-400">
          Gerado automaticamente por regras · não substitui avaliação médica
        </Text>
      </Pressable>

      <InfoSheet visible={sheet?.kind === 'adaptation'} title="Adaptado para você" onClose={close}>
        {plan.adaptations.map((text) => (
          <Text key={text} className="text-[15px] leading-6 text-ink-200">
            {text}
          </Text>
        ))}
      </InfoSheet>

      <InfoSheet
        visible={sheet?.kind === 'block'}
        title={sheet?.kind === 'block' ? sheet.block.title : ''}
        onClose={close}
      >
        {sheet?.kind === 'block'
          ? sheet.block.items.map((item) => <ItemDetail key={item.name} item={item} />)
          : null}
      </InfoSheet>

      <SessionGuideSheet
        type={
          sheet?.kind === 'guide' && plan.sessionType && plan.sessionType !== 'rest'
            ? plan.sessionType
            : null
        }
        onClose={close}
      />

      <InfoSheet visible={sheet?.kind === 'notes'} title="Antes de treinar" onClose={close}>
        {plan.safetyNotes.map((note) => (
          <Text key={note} className="text-sm leading-5 text-ink-300">
            {note}
          </Text>
        ))}
        <HealthDisclaimer variant="full" withPain={withPain} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Base científica e fontes"
          onPress={() => {
            close();
            router.push('/sources');
          }}
          className="flex-row items-center gap-1 self-start active:opacity-60"
        >
          <Text className="text-[15px] font-semibold text-accent">Base científica e fontes</Text>
          <Ionicons name="chevron-forward" size={15} color={theme.accent} />
        </Pressable>
      </InfoSheet>
    </View>
  );
}

function Fact({ value, unit, label }: { value: string; unit: string; label: string }) {
  return (
    <View className="flex-row items-baseline gap-1">
      <Text
        className="font-mono text-[22px] tracking-[-0.4px] text-ink-50"
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {value}
      </Text>
      <Text className="text-sm text-ink-400">
        {unit} {label}
      </Text>
    </View>
  );
}

function TimelineStep({
  block,
  last,
  onInfo,
}: {
  block: WorkoutBlock;
  last: boolean;
  onInfo: () => void;
}) {
  const theme = useThemeColors();
  const main = block.phase === 'main';
  return (
    <View testID={`step-${block.phase}`} className="flex-row gap-4">
      {/* Rail: a dot per step joined by a thin line; the main set's dot is filled. */}
      <View className="w-3 items-center">
        <View
          className={`mt-[7px] h-3 w-3 rounded-full ${main ? 'bg-bolt-500' : 'border-2 border-ink-500 bg-ink-900'}`}
        />
        {last ? null : <View className="w-px flex-1 bg-ink-600" />}
      </View>
      <View className={`flex-1 gap-1.5 ${last ? '' : 'pb-7'}`}>
        <View className="flex-row items-center gap-2">
          <Text className="text-[17px] font-semibold text-ink-50">{block.title}</Text>
          <Text
            className="font-mono text-[15px] text-ink-400"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            · {block.minutes} min
          </Text>
          <View className="flex-1" />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Detalhes: ${block.title}`}
            hitSlop={10}
            onPress={onInfo}
            className="active:opacity-60"
          >
            <Ionicons name="information-circle-outline" size={20} color={theme.ink[400]} />
          </Pressable>
        </View>
        <View className="flex-row items-center gap-2">
          <Text className="flex-1 text-sm text-ink-400" numberOfLines={1}>
            {blockGist(block)}
          </Text>
          {block.effort ? (
            <Text className="font-mono-medium text-[11px] uppercase tracking-[0.6px] text-ink-300">
              Esforço {block.effort}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

function ItemDetail({ item }: { item: WorkoutItem }) {
  const meta = itemMeta(item);
  return (
    <View className="gap-1 pb-4">
      <View className="flex-row items-baseline justify-between gap-2">
        <Text className="flex-1 text-base font-semibold text-ink-50">{item.name}</Text>
        {meta ? (
          <Text
            className="font-mono text-sm text-ink-300"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {meta}
          </Text>
        ) : null}
      </View>
      <Text className="text-sm leading-5 text-ink-300">{item.detail}</Text>
      {item.target ? <Text className="text-sm text-ink-100">{item.target}</Text> : null}
      <Divider edge="bottom" />
    </View>
  );
}
