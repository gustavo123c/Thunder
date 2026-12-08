import '../../global.css';
// Registers the background location task at global scope (required by TaskManager).
import '@/features/run-tracking';

import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { type ReactNode, useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ErrorState } from '@/components/ui/ErrorState';
import { ToastHost } from '@/components/ui/Toast';
import { AuthProvider, useAuth, useSignOut } from '@/features/auth';
import { cancelWorkoutReminders, clearWorkoutDeviceState } from '@/features/workouts';
import { queryClient } from '@/lib/query-client';
import { modalTransition, stackTransition, summaryTransition } from '@/navigation/transitions';
import { useAppGate } from '@/navigation/useAppGate';
import { initMapbox } from '@/services/mapbox/init';
import { initMonitoring, wrapRoot } from '@/services/monitoring';
import { AppThemeProvider } from '@/theme/AppThemeProvider';
import { useBrandFonts } from '@/theme/fonts';
import { useReduceMotion } from '@/theme/motion';
import { useThemeColors } from '@/theme/theme';

initMonitoring();
void SplashScreen.preventAutoHideAsync();
initMapbox();

function RootNavigator() {
  const { gate, profileQuery, termsQuery } = useAppGate();
  const { restoreStalled, retryRestore, signOutLocally } = useAuth();
  const signOut = useSignOut();
  const reduceMotion = useReduceMotion();
  const modal = modalTransition(reduceMotion);

  useEffect(() => {
    if (gate !== 'loading' || restoreStalled) SplashScreen.hide();
    if (gate === 'signed_out') {
      // Reminders and the started workout belong to the account: none after signing out.
      void cancelWorkoutReminders();
      clearWorkoutDeviceState();
    }
  }, [gate, restoreStalled]);

  if (gate === 'loading' && restoreStalled) {
    return (
      <ErrorState
        title="Não conseguimos abrir sua sessão"
        description="Verifique sua conexão e tente de novo. Se preferir, entre de novo com seu e-mail."
        primaryAction={{ label: 'Tentar de novo', onPress: retryRestore }}
        secondaryAction={{ label: 'Entrar de novo', onPress: signOutLocally }}
      />
    );
  }

  if (gate === 'loading') return null; // splash screen stays visible

  if (gate === 'error') {
    return (
      <ErrorState
        title="Não conseguimos carregar seu perfil"
        description={
          __DEV__ && profileQuery.error
            ? `Verifique sua conexão e tente novamente.\n\n[dev] ${profileQuery.error.message}`
            : 'Verifique sua conexão e tente novamente.'
        }
        primaryAction={{
          label: 'Tentar novamente',
          onPress: () => {
            void profileQuery.refetch();
            void termsQuery.refetch();
          },
          loading: profileQuery.isFetching || termsQuery.isFetching,
        }}
        secondaryAction={{ label: 'Sair', onPress: () => signOut.mutate() }}
      />
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false, ...stackTransition(reduceMotion) }}>
      <Stack.Protected guard={gate === 'signed_out'}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>

      <Stack.Protected guard={gate === 'terms'}>
        <Stack.Screen name="accept-terms" options={{ gestureEnabled: false }} />
      </Stack.Protected>

      <Stack.Protected guard={gate === 'onboarding'}>
        <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
      </Stack.Protected>

      <Stack.Protected guard={gate === 'ready'}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="community"
          options={{ headerShown: true, title: 'Comunidade', headerBackTitle: 'Início' }}
        />
        <Stack.Screen name="run/finished" options={summaryTransition(reduceMotion)} />
        <Stack.Screen
          name="share"
          options={{ headerShown: true, title: 'Compartilhar', ...modal }}
        />
        <Stack.Screen
          name="run/[id]/index"
          options={{ headerShown: true, title: 'Corrida', headerBackTitle: 'Voltar' }}
        />
        <Stack.Screen
          name="run/[id]/comments"
          options={{ headerShown: true, title: 'Comentários', headerBackTitle: 'Voltar' }}
        />
        <Stack.Screen
          name="user/[id]"
          options={{ headerShown: true, title: 'Atleta', headerBackTitle: 'Voltar' }}
        />
        <Stack.Screen
          name="retrospective"
          options={{ headerShown: true, title: 'Retrospectiva', headerBackTitle: 'Histórico' }}
        />
        <Stack.Screen
          name="checkup"
          options={{ headerShown: true, title: 'Check-up', headerBackTitle: 'Treino' }}
        />
        <Stack.Screen
          name="pain-history"
          options={{ headerShown: true, title: 'Histórico de dores', headerBackTitle: 'Treino' }}
        />
        <Stack.Screen
          name="group/[id]"
          options={{ headerShown: true, title: 'Grupo', headerBackTitle: 'Voltar' }}
        />
        <Stack.Screen
          name="group/new"
          options={{ headerShown: true, title: 'Novo grupo', ...modal }}
        />
        <Stack.Screen
          name="group/join"
          options={{ headerShown: true, title: 'Entrar em um grupo', ...modal }}
        />
        <Stack.Screen
          name="help"
          options={{ headerShown: true, title: 'Ajuda', headerBackTitle: 'Voltar' }}
        />
        <Stack.Screen
          name="sources"
          options={{ headerShown: true, title: 'Base científica', headerBackTitle: 'Voltar' }}
        />
        <Stack.Screen
          name="plan/index"
          options={{ headerShown: true, title: 'Seu plano', headerBackTitle: 'Voltar' }}
        />
        <Stack.Screen
          name="plan/new"
          options={{ headerShown: true, title: 'Novo plano', ...modal }}
        />
        <Stack.Screen
          name="plan/manual"
          options={{ headerShown: true, title: 'Plano do zero', ...modal }}
        />
        <Stack.Screen
          name="plans"
          options={{ headerShown: true, title: 'Seus planos', headerBackTitle: 'Voltar' }}
        />
        <Stack.Screen
          name="workout/edit"
          options={{ headerShown: true, title: 'Editar treino', ...modal }}
        />
        <Stack.Screen
          name="terms"
          options={{ headerShown: true, title: 'Termos de Uso', headerBackTitle: 'Voltar' }}
        />
        <Stack.Screen
          name="settings"
          options={{ headerShown: true, title: 'Configurações', headerBackTitle: 'Perfil' }}
        />
        <Stack.Screen
          name="people"
          options={{ headerShown: true, title: 'Encontrar corredores', ...modal }}
        />
        <Stack.Screen
          name="profile/edit"
          options={{ headerShown: true, title: 'Editar perfil', ...modal }}
        />
        <Stack.Screen
          name="anamnese"
          options={{ headerShown: true, title: 'Questionário de saúde', headerBackTitle: 'Voltar' }}
        />
      </Stack.Protected>
    </Stack>
  );
}

/** Navigation chrome (headers, screen backgrounds) and status bar for the active theme. */
function ThemedNavigation({ children }: { children: ReactNode }) {
  const theme = useThemeColors();
  const base = theme.isDark ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: theme.accent,
      background: theme.ink[900],
      card: theme.ink[900],
      text: theme.ink[50],
      border: theme.hairline,
    },
  };
  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      {children}
    </ThemeProvider>
  );
}

function RootLayout() {
  // Keep the splash screen until the brand fonts are ready.
  const fontsReady = useBrandFonts();
  if (!fontsReady) return null;

  return (
    <SafeAreaProvider>
      <AppThemeProvider>
        <ThemedNavigation>
          <QueryClientProvider client={queryClient}>
            <AuthProvider>
              <RootNavigator />
              <ToastHost />
            </AuthProvider>
          </QueryClientProvider>
        </ThemedNavigation>
      </AppThemeProvider>
    </SafeAreaProvider>
  );
}

export default wrapRoot(RootLayout);
