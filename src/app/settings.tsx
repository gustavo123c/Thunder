import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { HealthDisclaimer } from '@/components/ui/HealthDisclaimer';
import { showToast } from '@/components/ui/Toast';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useAuth, useDeleteAccount, useSignOut, useUserId } from '@/features/auth';
import { HealthIntegrationRow, useHealthSyncConsent } from '@/features/health-sync';
import { DataExportRow } from '@/features/privacy';
import { useHealthConsent, useProfile } from '@/features/profile';
import { LockScreenSetting } from '@/features/run-tracking';
import { ReminderSettings, useDeleteAllWorkouts, useRecentWorkouts } from '@/features/workouts';
import { useThemePreference } from '@/theme/AppThemeProvider';
import { type ThemePreference, useThemeColors } from '@/theme/theme';
import { colors } from '@/theme/tokens';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-1">
      <Text className="font-mono-medium text-[11px] uppercase tracking-[0.8px] text-ink-400">
        {title}
      </Text>
      <View className="border-t border-hairline">{children}</View>
    </View>
  );
}

function Row({
  icon,
  label,
  detail,
  onPress,
  destructive = false,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  detail?: string;
  onPress?: () => void;
  destructive?: boolean;
}) {
  const theme = useThemeColors();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={label}
      disabled={!onPress}
      onPress={onPress}
      className="flex-row items-center gap-3 border-b border-hairline py-3.5 active:opacity-60"
    >
      <Ionicons name={icon} size={20} color={destructive ? colors.danger : theme.ink[300]} />
      <Text className={`flex-1 text-base ${destructive ? 'text-danger' : 'text-ink-50'}`}>
        {label}
      </Text>
      {detail ? <Text className="text-sm text-ink-400">{detail}</Text> : null}
      {onPress && !destructive ? (
        <Ionicons name="chevron-forward" size={18} color={theme.ink[500]} />
      ) : null}
    </Pressable>
  );
}

const APPEARANCE_OPTIONS = [
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
  { value: 'system', label: 'Automático' },
] as const satisfies readonly { value: ThemePreference; label: string }[];

function AppearancePicker() {
  const { preference, setPreference } = useThemePreference();
  return (
    <View className="gap-2 border-b border-hairline py-3">
      <SegmentedControl
        accessibilityLabel="Aparência"
        options={APPEARANCE_OPTIONS}
        value={preference}
        onChange={setPreference}
      />
      <Text className="px-1 text-xs text-ink-400">
        {preference === 'system'
          ? 'Segue o modo claro ou escuro do seu celular.'
          : 'Salvo neste aparelho.'}
      </Text>
    </View>
  );
}

export default function SettingsScreen() {
  const { session } = useAuth();
  const signOut = useSignOut();
  const userId = useUserId();
  const deleteAccount = useDeleteAccount(userId);
  const savedWorkouts = useRecentWorkouts(userId);
  const deleteAll = useDeleteAllWorkouts(userId);
  const savedCount = savedWorkouts.data?.length ?? 0;
  const { data: profile } = useProfile(userId);
  const consent = useHealthConsent(userId);
  const healthAllowed = Boolean(profile?.healthConsentAt);
  useHealthSyncConsent(profile ? healthAllowed : undefined);
  const version = Constants.expoConfig?.version ?? '—';

  function confirmSignOut() {
    Alert.alert('Sair da conta?', undefined, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: () => signOut.mutate() },
    ]);
  }

  function confirmDeleteAccount() {
    Alert.alert(
      'Excluir sua conta?',
      'Vamos apagar seu perfil, corridas, fotos e vídeos, dores, questionário de saúde, treinos, grupos que você criou, comentários e curtidas. Essa ação não pode ser desfeita.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Continuar',
          style: 'destructive',
          onPress: () =>
            Alert.alert('Excluir definitivamente?', 'Você será desconectado em seguida.', [
              { text: 'Cancelar', style: 'cancel' },
              {
                text: 'Excluir conta',
                style: 'destructive',
                onPress: () =>
                  deleteAccount.mutate(undefined, {
                    onError: () =>
                      Alert.alert(
                        'Não foi possível excluir a conta',
                        'Verifique sua conexão e tente de novo. Se o problema continuar, fale com a gente pelo e-mail de contato dos Termos de Uso.',
                      ),
                  }),
              },
            ]),
        },
      ],
    );
  }

  function confirmDeleteAll() {
    Alert.alert(
      'Apagar todos os treinos salvos?',
      'Os treinos montados na aba Treino e os check-ins deles serão apagados. Suas corridas continuam no Histórico. Essa ação não pode ser desfeita.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar todos',
          style: 'destructive',
          onPress: () =>
            deleteAll.mutate(undefined, {
              onSuccess: () => showToast('Treinos apagados'),
              onError: () =>
                Alert.alert('Não foi possível apagar', 'Verifique sua conexão e tente de novo.'),
            }),
        },
      ],
    );
  }

  return (
    <ScrollView
      testID="settings-scroll"
      className="flex-1 bg-ink-900"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-8 px-6 pb-12 pt-4"
    >
      <Section title="Aparência">
        <AppearancePicker />
      </Section>

      <Section title="Conta">
        <Row icon="mail-outline" label="E-mail" detail={session?.user.email ?? ''} />
        <Row
          icon="create-outline"
          label="Editar perfil"
          onPress={() => router.push('/profile/edit')}
        />
        <Row icon="log-out-outline" label="Sair" onPress={confirmSignOut} destructive />
        <Row
          icon="person-remove-outline"
          label={deleteAccount.isPending ? 'Excluindo conta…' : 'Excluir conta'}
          onPress={deleteAccount.isPending ? undefined : confirmDeleteAccount}
          destructive
        />
      </Section>

      <Section title="Privacidade">
        <DataExportRow userId={userId} />
      </Section>

      <Section title="Dados de saúde">
        <Row
          icon="shield-checkmark-outline"
          label="Uso de dados de saúde"
          detail={healthAllowed ? 'Autorizado' : 'Não autorizado'}
        />
        {healthAllowed ? (
          <>
            <Row
              icon="medical-outline"
              label="Questionário de saúde"
              onPress={() => router.push('/anamnese')}
            />
            <HealthIntegrationRow />
            <Row
              icon="close-circle-outline"
              label="Revogar e apagar dados de saúde"
              onPress={consent.pending ? undefined : consent.askToRevoke}
              destructive
            />
          </>
        ) : (
          <Row
            icon="checkmark-circle-outline"
            label="Autorizar uso de dados de saúde"
            onPress={consent.pending ? undefined : consent.askToGrant}
          />
        )}
      </Section>

      <Section title="Treinos">
        <ReminderSettings />
        <LockScreenSetting />
        <Row
          icon="trash-outline"
          label="Apagar todos os treinos salvos"
          detail={savedCount === 0 ? 'Nenhum treino salvo' : undefined}
          onPress={savedCount > 0 && !deleteAll.isPending ? confirmDeleteAll : undefined}
          destructive={savedCount > 0}
        />
      </Section>

      <Section title="Ajuda">
        <Row
          icon="help-circle-outline"
          label="Central de ajuda"
          onPress={() => router.push('/help')}
        />
        <Row
          icon="library-outline"
          label="Base científica e fontes"
          onPress={() => router.push('/sources')}
        />
      </Section>

      <Section title="Saúde">
        <View className="border-b border-hairline py-3">
          <HealthDisclaimer variant="full" />
        </View>
      </Section>

      <Section title="Sobre">
        <Row icon="flash-outline" label="Thunder" detail={`versão ${version}`} />
        <Row
          icon="document-text-outline"
          label="Termos de Uso"
          onPress={() => router.push('/terms')}
        />
        <View className="gap-2 border-b border-hairline py-3">
          <Text className="font-mono-medium text-xs uppercase tracking-wider text-ink-400">
            Créditos e licenças
          </Text>
          <Text className="text-sm leading-5 text-ink-300">
            Ilustração anatômica do mapa corporal: react-native-body-highlighter, © HichamELBSI,
            licença MIT.
          </Text>
          <Text className="text-sm leading-5 text-ink-300">
            Mapas: © Mapbox, © OpenStreetMap. Ícones: Ionicons (licença MIT).
          </Text>
        </View>
      </Section>
    </ScrollView>
  );
}
