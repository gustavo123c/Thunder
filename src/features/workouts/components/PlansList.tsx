import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { Skeleton } from '@/components/ui/Skeleton';
import { showToast } from '@/components/ui/Toast';
import { Label } from '@/components/ui/Typography';
import { sessionDate } from '@/domain/training/training-plan';
import type { RunnerGoal } from '@/domain/types/profile';
import { formatPlanDay } from '@/lib/format';
import { useThemeColors } from '@/theme/theme';

import type { SavedPlan } from '../api/plans.api';
import { useActivatePlan, usePlans } from '../hooks/usePlan';
import { Divider } from '@/components/ui/Divider';

type PlansListProps = {
  userId: string;
  /** Goal titles, for plans saved before plans had names. */
  goalTitle: (goal: RunnerGoal) => string;
};

function planName(plan: SavedPlan, goalTitle: (goal: RunnerGoal) => string): string {
  return plan.name ?? plan.plan.name ?? goalTitle(plan.goal);
}

/** Every plan of the runner (one active) and the two ways to start a new one. */
export function PlansList({ userId, goalTitle }: PlansListProps) {
  const theme = useThemeColors();
  const plans = usePlans(userId);
  const activate = useActivatePlan(userId);

  function makeActive(plan: SavedPlan) {
    activate.mutate(plan.id, {
      onSuccess: () => showToast(`${planName(plan, goalTitle)} é o seu plano agora`),
      onError: () =>
        Alert.alert('Não foi possível ativar', 'Verifique sua conexão e tente de novo.'),
    });
  }

  return (
    <ScrollView
      className="flex-1 bg-ink-900"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-8 px-6 pb-12 pt-4"
    >
      <View className="gap-2">
        <Label>Planos</Label>
        {plans.isPending ? (
          <View className="gap-3">
            <Skeleton height={56} radius={10} />
            <Skeleton height={56} radius={10} />
          </View>
        ) : (plans.data ?? []).length === 0 ? (
          <Text className="py-2 text-[15px] text-ink-400">Você ainda não tem um plano.</Text>
        ) : (
          <View>
            <Divider edge="top" />
            {(plans.data ?? []).map((plan) => {
              const keys = new Set(plan.plan.weeks.flatMap((w) => w.sessions.map((s) => s.key)));
              const done = plan.completed.filter((k) => keys.has(k)).length;
              const name = planName(plan, goalTitle);
              return (
                <View key={plan.id} className="flex-row items-center">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${name}${plan.isActive ? ', plano ativo' : ''}`}
                    testID={`plan-row-${plan.id}`}
                    onPress={() => router.push({ pathname: '/plan', params: { id: plan.id } })}
                    className="flex-1 gap-0.5 py-3.5 active:opacity-60"
                  >
                    <View className="flex-row items-center gap-2">
                      <Text
                        numberOfLines={1}
                        className="shrink text-[16px] font-semibold text-ink-50"
                      >
                        {name}
                      </Text>
                      {plan.isActive ? (
                        <Text className="font-mono-medium text-[10px] uppercase tracking-[1px] text-accent">
                          Ativo
                        </Text>
                      ) : null}
                    </View>
                    <Text className="text-[13px] text-ink-400">
                      {plan.plan.weeks.length} semanas · {done} de {keys.size} feitos · início{' '}
                      {formatPlanDay(sessionDate(plan.startDate, 0))}
                    </Text>
                  </Pressable>
                  {plan.isActive ? (
                    <Ionicons name="chevron-forward" size={18} color={theme.ink[400]} />
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Usar o plano ${name}`}
                      testID={`plan-activate-${plan.id}`}
                      disabled={activate.isPending}
                      onPress={() => makeActive(plan)}
                      className="min-h-[44px] justify-center pl-3 active:opacity-60"
                    >
                      <Text className="text-[15px] font-semibold text-accent">Usar</Text>
                    </Pressable>
                  )}
                  <Divider edge="bottom" />
                </View>
              );
            })}
          </View>
        )}
      </View>

      <View className="gap-2">
        <Label>Novo plano</Label>
        <View>
          <Divider edge="top" />
          <NewPlanRow
            title="Gerar para a minha meta"
            hint="Semanas com progressão e descanso, montadas por regras."
            icon="flash-outline"
            onPress={() => router.push('/plan/new')}
          />
          <NewPlanRow
            title="Montar do zero"
            hint="Escolha os dias e ajuste cada treino do seu jeito."
            icon="create-outline"
            onPress={() => router.push('/plan/manual')}
          />
        </View>
      </View>
    </ScrollView>
  );
}

function NewPlanRow({
  title,
  hint,
  icon,
  onPress,
}: {
  title: string;
  hint: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  const theme = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={hint}
      onPress={onPress}
      className="flex-row items-center gap-3 py-4 active:opacity-60"
    >
      <Ionicons name={icon} size={20} color={theme.ink[100]} />
      <View className="flex-1 gap-0.5">
        <Text className="text-[16px] font-semibold text-ink-50">{title}</Text>
        <Text className="text-[13px] text-ink-400">{hint}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.ink[400]} />
      <Divider edge="bottom" />
    </Pressable>
  );
}
