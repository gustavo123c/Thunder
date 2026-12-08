import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { AuthScreenLayout } from '@/components/ui/AuthScreenLayout';
import { Button } from '@/components/ui/Button';
import { FormMessage } from '@/components/ui/FormMessage';

import { getAuthErrorMessage } from '../auth-errors';
import { type CredentialErrors, hasErrors, validateCode } from '../credentials';
import { useCooldown } from '../hooks/useCooldown';
import { useResendSignupCode, useVerifySignupCode } from '../hooks/useAuthMutations';
import { CodeField, ResendCodeLink, TextLink } from './auth-parts';

/** Seconds before another code can be requested (Supabase allows one e-mail per 60 s). */
export const RESEND_COOLDOWN_S = 60;

/**
 * Confirms a new account with the 6-digit code from the e-mail. Reached right after sign up
 * (when the project asks for confirmation) and from the sign-in screen (e-mail not confirmed).
 * A valid code signs the user in, and the navigation gate moves on to the terms.
 */
export function VerifyEmailForm({ email }: { email: string }) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [fieldErrors, setFieldErrors] = useState<CredentialErrors>({});
  const verify = useVerifySignupCode();
  const resend = useResendSignupCode();
  const cooldown = useCooldown(RESEND_COOLDOWN_S);
  const startCooldown = cooldown.start;

  // A code was just sent by the previous screen.
  useEffect(() => {
    startCooldown();
  }, [startCooldown]);

  function handleCode(value: string) {
    setCode(value);
    setFieldErrors({});
    if (verify.isError) verify.reset();
    if (resend.isError || resend.isSuccess) resend.reset();
  }

  function handleSubmit() {
    const errors = validateCode(code);
    setFieldErrors(errors);
    if (hasErrors(errors)) return;
    verify.mutate({ email, code });
  }

  function handleResend() {
    if (verify.isError) verify.reset();
    resend.mutate(email, { onSuccess: startCooldown });
  }

  const error = verify.isError ? verify.error : resend.isError ? resend.error : null;

  return (
    <AuthScreenLayout
      title="Confirme seu e-mail"
      subtitle={`Digite o código de 6 números que enviamos para ${email}. Ele vale por 1 hora.`}
      onBack={() => router.replace('/sign-in')}
      footer={
        <>
          <FormMessage message={error ? getAuthErrorMessage(error) : null} />
          {!error && resend.isSuccess ? (
            <FormMessage tone="info" message="Enviamos um novo código." />
          ) : null}
          <Button
            label="Confirmar"
            onPress={handleSubmit}
            loading={verify.isPending}
            testID="verify-submit"
          />
          <ResendCodeLink
            remaining={cooldown.remaining}
            sending={resend.isPending}
            onPress={handleResend}
            testID="verify-resend"
          />
        </>
      }
    >
      <View className="gap-4">
        <CodeField
          value={code}
          onChangeText={handleCode}
          error={fieldErrors.code}
          testID="verify-code"
          onSubmitEditing={handleSubmit}
        />
        <Text className="text-sm leading-5 text-ink-400">
          Não chegou? Confira a caixa de spam ou promoções.
        </Text>
        <TextLink
          label="Usar outro e-mail"
          align="left"
          testID="verify-other-email"
          onPress={() => router.replace('/sign-up')}
        />
      </View>
    </AuthScreenLayout>
  );
}
