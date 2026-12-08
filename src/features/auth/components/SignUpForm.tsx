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
  MIN_PASSWORD_LENGTH,
  normalizeEmail,
  validateSignUp,
  withoutError,
} from '../credentials';
import { useSignUp } from '../hooks/useAuthMutations';
import { SwitchAuthRow, TextLink } from './auth-parts';

export function SignUpForm() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [fieldErrors, setFieldErrors] = useState<CredentialErrors>({});
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const confirmationRef = useRef<TextInputInstance>(null);
  const signUp = useSignUp();

  function edit(field: keyof CredentialErrors | null, setValue: (value: string) => void) {
    return (value: string) => {
      setValue(value);
      if (field) setFieldErrors((errors) => withoutError(errors, field));
      if (signUp.isError) signUp.reset();
    };
  }

  function handleSubmit() {
    const errors = validateSignUp(email, password, passwordConfirmation);
    setFieldErrors(errors);
    if (hasErrors(errors)) return;
    const address = normalizeEmail(email);
    signUp.mutate(
      { email: address, password, fullName },
      {
        // With e-mail confirmation on, there is no session yet: the code screen comes next.
        // With it off, the session opens the terms screen on its own.
        onSuccess: ({ hasSession }) => {
          if (!hasSession)
            router.replace({ pathname: '/verify-email', params: { email: address } });
        },
      },
    );
  }

  const accountExists = ['user_already_exists', 'email_exists'].includes(
    authErrorCode(signUp.error) ?? '',
  );

  return (
    <AuthScreenLayout
      title="Criar conta"
      subtitle="Registre suas corridas, acompanhe sua evolução e corra com amigos."
      footer={
        <>
          <FormMessage message={signUp.isError ? getAuthErrorMessage(signUp.error) : null} />
          {accountExists ? (
            <TextLink
              label="Recuperar a senha"
              testID="sign-up-forgot"
              onPress={() =>
                router.push({ pathname: '/forgot-password', params: { email: email.trim() } })
              }
            />
          ) : null}
          <Button
            label="Criar conta"
            onPress={handleSubmit}
            loading={signUp.isPending}
            testID="sign-up-submit"
          />
          <SwitchAuthRow
            question="Já tem conta?"
            label="Entrar"
            onPress={() => router.replace('/sign-in')}
            testID="sign-up-to-sign-in"
          />
        </>
      }
    >
      <View className="gap-4">
        <TextField
          label="Nome"
          testID="sign-up-name"
          value={fullName}
          onChangeText={edit(null, setFullName)}
          placeholder="Como você quer ser chamado"
          autoComplete="name"
          textContentType="name"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => emailRef.current?.focus()}
        />
        <TextField
          ref={emailRef}
          label="E-mail"
          testID="sign-up-email"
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
          testID="sign-up-password"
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
          label="Confirmar senha"
          testID="sign-up-password-confirm"
          value={passwordConfirmation}
          onChangeText={edit('passwordConfirmation', setPasswordConfirmation)}
          error={fieldErrors.passwordConfirmation}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={handleSubmit}
        />
      </View>
    </AuthScreenLayout>
  );
}
