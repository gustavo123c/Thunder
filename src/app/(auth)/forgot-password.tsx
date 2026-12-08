import { useLocalSearchParams } from 'expo-router';

import { ForgotPasswordFlow } from '@/features/auth';

export default function ForgotPasswordScreen() {
  const { email } = useLocalSearchParams<{ email?: string }>();
  return <ForgotPasswordFlow initialEmail={typeof email === 'string' ? email : ''} />;
}
