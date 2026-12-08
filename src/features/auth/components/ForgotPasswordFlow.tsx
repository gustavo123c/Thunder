import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Text, type TextInputInstance, View } from 'react-native';

import { AuthScreenLayout } from '@/components/ui/AuthScreenLayout';
import { Button } from '@/components/ui/Button';
import { FormMessage } from '@/components/ui/FormMessage';
import { TextField } from '@/components/ui/TextField';

import { cancelRecovery } from '../api/auth.api';
import { getAuthErrorMessage } from '../auth-errors';
import {
  type CredentialErrors,
  hasErrors,
  MIN_PASSWORD_LENGTH,
  normalizeEmail,
  validateCode,
  validateEmail,
  validateNewPassword,
  withoutError,
} from '../credentials';
import {
  useRequestPasswordReset,
  useUpdatePassword,
  useVerifyRecoveryCode,
} from '../hooks/useAuthMutations';
import { useCooldown } from '../hooks/useCooldown';
import { CodeField, ResendCodeLink, TextLink } from './auth-parts';
import { RESEND_COOLDOWN_S } from './VerifyEmailForm';

type Step = 'email' | 'code' | 'password';

export const CODE_SENT_MESSAGE =
  'Se existir uma conta com esse e-mail, enviamos um código de 6 números. Ele vale por 1 hora.';

/**
 * Password recovery in three steps on one screen, all with 6-digit codes (no links, so it
 * works in Expo Go and without deep links):
 * 1. e-mail → `resetPasswordForEmail` (same answer whether or not the account exists);
 * 2. code → `verifyOtp` type recovery (signs in, held back from the app meanwhile);
 * 3. new password → `updateUser`, then the app opens.
 */
export function ForgotPasswordFlow({ initialEmail = '' }: { initialEmail?: string }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [fieldErrors, setFieldErrors] = useState<CredentialErrors>({});
  const confirmationRef = useRef<TextInputInstance>(null);

  const request = useRequestPasswordReset();
  const verify = useVerifyRecoveryCode();
  const update = useUpdatePassword();
  const cooldown = useCooldown(RESEND_COOLDOWN_S);

  // Leaving the screen halfway (back gesture, Android back) must not leave a hidden session.
  useEffect(() => () => void cancelRecovery(), []);

  function resetMessages() {
    if (request.isError || request.isSuccess) request.reset();
    if (verify.isError) verify.reset();
    if (update.isError) update.reset();
  }

  function edit(field: keyof CredentialErrors, setValue: (value: string) => void) {
    return (value: string) => {
      setValue(value);
      setFieldErrors((errors) => withoutError(errors, field));
      resetMessages();
    };
  }

  function goTo(next: Step) {
    setFieldErrors({});
    resetMessages();
    setStep(next);
  }

  function sendCode() {
    const errors = validateEmail(email);
    setFieldErrors(errors);
    if (hasErrors(errors)) return;
    request.mutate(normalizeEmail(email), {
      onSuccess: () => {
        request.reset(); // "Enviamos um novo código" is only for resends
        cooldown.start();
        setCode('');
        setStep('code');
      },
    });
  }

  function resendCode() {
    resetMessages();
    request.mutate(normalizeEmail(email), { onSuccess: cooldown.start });
  }

  function checkCode() {
    const errors = validateCode(code);
    setFieldErrors(errors);
    if (hasErrors(errors)) return;
    verify.mutate({ email, code }, { onSuccess: () => goTo('password') });
  }

  function savePassword() {
    const errors = validateNewPassword(password, passwordConfirmation);
    setFieldErrors(errors);
    if (hasErrors(errors)) return;
    // On success the session is released and the navigation gate opens the app.
    update.mutate(password);
  }

  function goBack() {
    if (step === 'code') return goTo('email');
    if (step === 'password') void cancelRecovery();
    if (router.canGoBack()) router.back();
    else router.replace('/sign-in');
  }

  const error = request.error ?? verify.error ?? update.error;
  const message = error ? getAuthErrorMessage(error) : null;

  if (step === 'email') {
    return (
      <AuthScreenLayout
        title="Esqueci minha senha"
        subtitle="Digite o e-mail da sua conta. Vamos enviar um código para você criar uma senha nova."
        onBack={goBack}
        footer={
          <>
            <FormMessage message={message} />
            <Button
              label="Enviar código"
              onPress={sendCode}
              loading={request.isPending}
              testID="forgot-submit"
            />
          </>
        }
      >
        <TextField
          label="E-mail"
          testID="forgot-email"
          value={email}
          onChangeText={edit('email', setEmail)}
          error={fieldErrors.email}
          placeholder="voce@email.com"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
          textContentType="username"
          returnKeyType="send"
          onSubmitEditing={sendCode}
        />
      </AuthScreenLayout>
    );
  }

  if (step === 'code') {
    return (
      <AuthScreenLayout
        title="Digite o código"
        subtitle={CODE_SENT_MESSAGE}
        onBack={goBack}
        footer={
          <>
            <FormMessage message={message} />
            {!message && request.isSuccess ? (
              <FormMessage tone="info" message="Enviamos um novo código." />
            ) : null}
            <Button
              label="Continuar"
              onPress={checkCode}
              loading={verify.isPending}
              testID="forgot-code-submit"
            />
            <ResendCodeLink
              remaining={cooldown.remaining}
              sending={request.isPending}
              onPress={resendCode}
              testID="forgot-resend"
            />
          </>
        }
      >
        <View className="gap-4">
          <CodeField
            value={code}
            onChangeText={edit('code', setCode)}
            error={fieldErrors.code}
            testID="forgot-code"
            onSubmitEditing={checkCode}
          />
          <Text className="text-sm leading-5 text-ink-400">
            Enviado para {normalizeEmail(email)}. Não chegou? Confira a caixa de spam.
          </Text>
          <TextLink
            label="Usar outro e-mail"
            align="left"
            testID="forgot-change-email"
            onPress={() => goTo('email')}
          />
        </View>
      </AuthScreenLayout>
    );
  }

  return (
    <AuthScreenLayout
      title="Crie uma senha nova"
      subtitle="Depois de salvar, você entra direto no app."
      onBack={goBack}
      footer={
        <>
          <FormMessage message={message} />
          <Button
            label="Salvar e entrar"
            onPress={savePassword}
            loading={update.isPending}
            testID="forgot-password-submit"
          />
        </>
      }
    >
      <View className="gap-4">
        <TextField
          label="Nova senha"
          testID="forgot-password"
          value={password}
          onChangeText={edit('password', setPassword)}
          error={fieldErrors.password}
          hint={`Mínimo de ${MIN_PASSWORD_LENGTH} caracteres.`}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          textContentType="newPassword"
          passwordRules={`minlength: ${MIN_PASSWORD_LENGTH};`}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => confirmationRef.current?.focus()}
        />
        <TextField
          ref={confirmationRef}
          label="Confirmar nova senha"
          testID="forgot-password-confirm"
          value={passwordConfirmation}
          onChangeText={edit('passwordConfirmation', setPasswordConfirmation)}
          error={fieldErrors.passwordConfirmation}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={savePassword}
        />
      </View>
    </AuthScreenLayout>
  );
}
