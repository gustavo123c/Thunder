import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { type TextInputInstance, View } from 'react-native';

import { AuthScreenLayout } from '@/components/ui/AuthScreenLayout';
import { Button } from '@/components/ui/Button';
import { FormMessage } from '@/components/ui/FormMessage';
import { TextField } from '@/components/ui/TextField';

import { authErrorCode, getAuthErrorMessage } from '../auth-errors';
import {
  type CredentialErrors,
  hasErrors,
  normalizeEmail,
  validateSignIn,
  withoutError,
} from '../credentials';
import { useResendSignupCode, useSignIn } from '../hooks/useAuthMutations';
import { useAuthSessionStore } from '../store/auth-session.store';
import { SwitchAuthRow, TextLink } from './auth-parts';

const EXPIRED_MESSAGE = 'Sua sessão terminou. Entre de novo para continuar.';

export function SignInForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<CredentialErrors>({});
  const passwordRef = useRef<TextInputInstance>(null);
  const signIn = useSignIn();
  const resend = useResendSignupCode();
  const signedOutReason = useAuthSessionStore((state) => state.signedOutReason);
  const clearSignedOutReason = useAuthSessionStore((state) => state.clearSignedOutReason);

  /** Any edit clears that field's error and the server message: they described old input. */
  function edit(field: keyof CredentialErrors, setValue: (value: string) => void) {
    return (value: string) => {
      setValue(value);
      setFieldErrors((errors) => withoutError(errors, field));
      if (signIn.isError) signIn.reset();
      if (resend.isError) resend.reset();
      if (signedOutReason) clearSignedOutReason();
    };
  }

  function handleSubmit() {
    const errors = validateSignIn(email, password);
    setFieldErrors(errors);
    if (hasErrors(errors)) return;
    clearSignedOutReason();
    signIn.mutate({ email, password });
  }

  const needsConfirmation = authErrorCode(signIn.error) === 'email_not_confirmed';

  function confirmEmail() {
    const address = normalizeEmail(email);
    resend.mutate(address, {
      onSuccess: () => router.push({ pathname: '/verify-email', params: { email: address } }),
    });
  }

  const message = resend.isError
    ? getAuthErrorMessage(resend.error)
    : signIn.isError
      ? getAuthErrorMessage(signIn.error)
      : null;

  return (
    <AuthScreenLayout
      title="Entrar"
      subtitle="Bom te ver de novo. Bora correr?"
      footer={
        <>
          <FormMessage message={message} />
          {!message && signedOutReason === 'expired' ? (
            <FormMessage tone="info" message={EXPIRED_MESSAGE} />
          ) : null}
          {needsConfirmation ? (
            <Button
              label="Enviar novo código"
              onPress={confirmEmail}
              loading={resend.isPending}
              testID="sign-in-resend-confirmation"
            />
          ) : (
            <Button
              label="Entrar"
              onPress={handleSubmit}
              loading={signIn.isPending}
              testID="sign-in-submit"
            />
          )}
          <SwitchAuthRow
            question="Ainda não tem conta?"
            label="Criar conta"
            onPress={() => router.replace('/sign-up')}
            testID="sign-in-to-sign-up"
          />
        </>
      }
    >
      <View className="gap-4">
        <TextField
          label="E-mail"
          testID="sign-in-email"
          value={email}
          onChangeText={edit('email', setEmail)}
          error={fieldErrors.email}
          placeholder="voce@email.com"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
          textContentType="username"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <TextField
          ref={passwordRef}
          label="Senha"
          testID="sign-in-password"
          value={password}
          onChangeText={edit('password', setPassword)}
          error={fieldErrors.password}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={handleSubmit}
        />
        <TextLink
          label="Esqueci minha senha"
          align="right"
          testID="sign-in-forgot"
          onPress={() =>
            router.push({ pathname: '/forgot-password', params: { email: email.trim() } })
          }
        />
      </View>
    </AuthScreenLayout>
  );
}
