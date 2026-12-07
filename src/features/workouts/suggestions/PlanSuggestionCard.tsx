import { Pressable, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { showToast } from '@/components/ui/Toast';
import { Label } from '@/components/ui/Typography';
import { describeRegion } from '@/domain/health/body-regions';
import type {
  AdjustmentReason,
  SessionChange,
  SessionShape,
} from '@/domain/training/plan-adjustment';
import { sessionDate } from '@/domain/training/training-plan';
import { SESSION_TITLES } from '@/domain/training/workout-generator';
import { formatPlanDay } from '@/lib/format';

import { type PlanSuggestionInput, usePlanSuggestion } from './usePlanSuggestion';

function reasonText(reason: AdjustmentReason): string {
  switch (reason.kind) {
    case 'missed':
      return `Faltaram ${reason.count} treinos nos últimos 7 dias.`;
    case 'fatigue':
      return 'Seus últimos treinos pareceram pesados.';
    case 'pain':
      return reason.pains.length > 0
        ? `Você marcou dor: ${reason.pains.map((p) => describeRegion(p.region, p.side).toLowerCase()).join(', ')}.`
        : 'Um treino recente terminou com dor.';
  }
}

const sessionText = (s: SessionShape) => `${SESSION_TITLES[s.type]} · ${s.durationMin} min`;

function ChangeRow({ change, startDate }: { change: SessionChange; startDate: string }) {
  const { before, after } = change;
  const from = formatPlanDay(sessionDate(startDate, before.dayOffset));
  const to = formatPlanDay(sessionDate(startDate, after.dayOffset));
  const moved = before.dayOffset !== after.dayOffset;
  return (
    <View
      testID={`suggestion-change-${change.key}`}
      accessible
      accessibilityLabel={`${from}: ${sessionText(before)}, passa para ${sessionText(after)}${moved ? `, em ${to}` : ''}`}
      className="flex-row gap-3 border-b border-hairline py-3"
    >
      <Text className="w-[84px] text-[13px] text-ink-400">{from}</Text>
      <View className="flex-1 gap-0.5">
        <Text className="text-[13px] text-ink-400 line-through">{sessionText(before)}</Text>
        <Text className="text-[15px] text-ink-50">
          {sessionText(after)}
          {moved ? <Text className="text-ink-400"> · {to}</Text> : null}
        </Text>
      </View>
    </View>
  );
}

/**
 * Início: "Sugerimos aliviar esta semana", with each change before → after. Nothing changes
 * until the runner taps "Aplicar ajustes"; "Ignorar" hides it for a week.
 */
export function PlanSuggestionCard({ userId, ...input }: { userId: string } & PlanSuggestionInput) {
  const { adjustment, startDate, canRestore, accept, ignore } = usePlanSuggestion(userId, input);
  if (!adjustment || !startDate) return null;

  return (
    <View testID="plan-suggestion" className="gap-3">
      <Label>Sugestão para o seu plano</Label>
      <View className="gap-1">
        <Text accessibilityRole="header" className="text-lg font-semibold text-ink-50">
          Sugerimos aliviar esta semana
        </Text>
        {adjustment.reasons.map((reason) => (
          <Text key={reason.kind} className="text-sm leading-5 text-ink-300">
            {reasonText(reason)}
          </Text>
        ))}
      </View>
      <View className="border-t border-hairline">
        {adjustment.changes.map((change) => (
          <ChangeRow key={change.key} change={change} startDate={startDate} />
        ))}
      </View>
      <Text className="text-xs leading-4 text-ink-400">
        {canRestore
          ? 'Treinos que você editou não mudam. Dá para voltar ao plano original em Ver plano.'
          : 'Treinos que você editou não mudam.'}
      </Text>
      <View className="flex-row items-center gap-5">
        <Button
          testID="suggestion-accept"
          label="Aplicar ajustes"
          onPress={() => {
            accept();
            showToast('Plano ajustado');
          }}
          className="flex-1"
        />
        <Pressable
          testID="suggestion-ignore"
          accessibilityRole="button"
          hitSlop={10}
          onPress={ignore}
          className="active:opacity-60"
        >
          <Text className="text-[15px] font-semibold text-accent">Ignorar</Text>
        </Pressable>
      </View>
    </View>
  );
}
