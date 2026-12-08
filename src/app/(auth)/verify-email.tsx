import { Redirect, useLocalSearchParams } from 'expo-router';

import { VerifyEmailForm } from '@/features/auth';

export default function VerifyEmailScreen() {
  const { email } = useLocalSearchParams<{ email?: string }>();
  if (typeof email !== 'string' || !email) return <Redirect href="/sign-in" />;
  return <VerifyEmailForm email={email} />;
}
