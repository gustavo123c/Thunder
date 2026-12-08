import { Stack } from 'expo-router';

import { stackTransition } from '@/navigation/transitions';
import { useReduceMotion } from '@/theme/motion';

export default function AuthLayout() {
  const reduceMotion = useReduceMotion();
  const push = stackTransition(reduceMotion);
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="sign-up" />
      <Stack.Screen name="forgot-password" options={push} />
      <Stack.Screen name="verify-email" options={{ ...push, gestureEnabled: false }} />
    </Stack>
  );
}
