import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { useUserId } from '@/features/auth';
import { GOAL_COPY, useProfile } from '@/features/profile';
import { CreatePlanForm } from '@/features/workouts';

export default function NewPlanScreen() {
  const userId = useUserId();
  const { data: profile } = useProfile(userId);
  if (!profile) return null;

  const goal = profile.mainGoal;
  if (!goal) {
    return (
      <View className="flex-1 justify-center gap-4 bg-ink-900 px-6">
        <Text className="text-center text-[15px] text-ink-300">
          Escolha uma meta no seu perfil para montar o plano.
        </Text>
        <Button label="Editar perfil" onPress={() => router.push('/profile/edit')} />
      </View>
    );
  }

  return (
    <CreatePlanForm
      userId={userId}
      goal={goal}
      goalTitle={GOAL_COPY[goal].title}
      defaultLevel={profile.level ?? 'beginner'}
    />
  );
}
