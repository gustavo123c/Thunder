import { router } from 'expo-router';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useMemo, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Alert, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RouteMap } from '@/components/map/RouteMap';
import { haptic } from '@/components/ui/PressableScale';
import { FormMessage } from '@/components/ui/FormMessage';
import { LightningFlash } from '@/components/ui/LightningFlash';
import { samplesToMultiLineString } from '@/domain/geo/geojson';
import { isActive } from '@/domain/run-session/run-session';
import { hasRecordedDistance } from '@/domain/metrics/recorded-distance';
import type { CueStep } from '@/domain/run-session/voice-cues';
import type { RunStep } from '@/domain/run-session/workout-steps';
import { isExpoGo } from '@/lib/runtime';
import { useThemeColors } from '@/theme/theme';

import { useLiveMetrics } from '../hooks/useLiveMetrics';
import { useLockScreenProgress } from '../hooks/useLockScreenProgress';
import { useLocationPermission, useRunControls } from '../hooks/useRunTracking';
import { useVoiceCues } from '../hooks/useVoiceCues';
import { useWorkoutSteps } from '../hooks/useWorkoutSteps';
import { useRunSessionStore } from '../store/run-session.store';
import { useVoiceSettings } from '../store/voice-settings.store';
import { LiveStats } from './LiveStats';
import { PermissionNotice } from './PermissionNotice';
import { RunControls } from './RunControls';
import { WorkoutStepBanner } from './WorkoutStepBanner';

/** Runs shorter than this are probably accidental; offer to discard instead of saving. */

type RecordViewProps = {
  userId: string;
  weightKg: number | null;
  /** Steps of the workout started from the Treino tab, followed on screen and by voice. */
  workoutSteps?: readonly RunStep[];
};

const NO_STEPS: readonly RunStep[] = [];
/** Step changes are announced by useWorkoutSteps; voice cues only speak the laps. */
const NO_CUE_STEPS: readonly CueStep[] = [];

export function RecordView({ userId, weightKg, workoutSteps = NO_STEPS }: RecordViewProps) {
  const theme = useThemeColors();
  const run = useRunSessionStore((s) => s.run);
  const samples = useRunSessionStore((s) => s.samples);
  const ready = useRunSessionStore((s) => s.ready);
  const metrics = useLiveMetrics(weightKg);
  const controls = useRunControls({ userId, weightKg });
  const { permission, request } = useLocationPermission();

  const route = useMemo(() => samplesToMultiLineString(samples), [samples]);
  const active = isActive(run?.session);
  const status = run?.session.status ?? null;
  const liveStatus = active ? (status === 'paused' ? 'paused' : 'running') : 'idle';
  useVoiceCues(metrics, liveStatus, NO_CUE_STEPS);
  const stepState = useWorkoutSteps(workoutSteps, metrics, liveStatus);
  useLockScreenProgress(metrics, liveStatus, stepState);
  const voiceOn = useVoiceSettings((s) => s.enabled);
  const toggleVoice = useVoiceSettings((s) => s.toggle);

  // Expo Go records only while the app is open: keep the screen on during a run.
  useEffect(() => {
    if (!isExpoGo || !active) return;
    const tag = 'thunder-run';
    void activateKeepAwakeAsync(tag);
    return () => {
      void deactivateKeepAwake(tag);
    };
  }, [active]);

  const [flash, setFlash] = useState(0);

  async function handleStart() {
    const current = permission === 'denied' || permission === null ? await request() : permission;
    if (current === 'denied') return;
    // Storm flash when the run actually starts (the start haptic already fired).
    if (await controls.start()) setFlash((n) => n + 1);
  }

  async function finishAndNavigate() {
    // Closes the run on the device only; the summary opens at once and uploads by itself.
    if (!(await controls.finish())) return;
    haptic('success');
    router.push('/run/finished');
  }

  function confirmFinish() {
    if (!hasRecordedDistance(metrics.distanceM)) {
      // Nothing was recorded: discarding is the suggested (emphasized) choice.
      Alert.alert(
        'Nenhuma distância registrada',
        'O GPS registrou menos de 50 m. Descartar esta corrida?',
        [
          { text: 'Continuar correndo', style: 'cancel' },
          { text: 'Salvar mesmo assim', onPress: () => void finishAndNavigate() },
          {
            text: 'Descartar',
            style: 'destructive',
            isPreferred: true,
            onPress: () => void controls.discard(),
          },
        ],
      );
      return;
    }
    Alert.alert('Finalizar corrida?', 'Você poderá ver o resumo em seguida.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => confirmDiscard() },
      { text: 'Finalizar', onPress: () => void finishAndNavigate() },
    ]);
  }

  function confirmDiscard() {
    Alert.alert('Descartar corrida?', 'Os dados desta corrida serão apagados.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => void controls.discard() },
    ]);
  }

  if (!ready) return null;

  return (
    <View className="flex-1 bg-ink-900">
      <View className="flex-[0.8]">
        <RouteMap route={active ? route : null} followUser />
        <SafeAreaView
          edges={['top']}
          pointerEvents="box-none"
          className="absolute left-0 right-0 top-0 gap-2 px-4"
        >
          {isExpoGo ? (
            <View className="mt-2 flex-row items-center gap-1.5 self-center rounded-full bg-ink-800/90 px-3 py-1.5">
              <Ionicons name="flask-outline" size={12} color={theme.ink[400]} />
              <Text className="text-[11px] text-ink-300">
                Modo de teste · mantenha o app aberto durante a corrida
              </Text>
            </View>
          ) : null}
          {stepState ? (
            <View className={isExpoGo ? '' : 'mt-2'}>
              <WorkoutStepBanner steps={workoutSteps} state={stepState} />
            </View>
          ) : null}
        </SafeAreaView>
      </View>

      <View className="gap-8 bg-ink-900 px-6 pb-8 pt-12">
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel="Avisos de voz"
          accessibilityState={{ checked: voiceOn }}
          hitSlop={10}
          onPress={toggleVoice}
          className="absolute right-4 top-3 z-10 h-9 w-9 items-center justify-center rounded-full bg-ink-700 active:opacity-70"
        >
          <Ionicons
            name={voiceOn ? 'volume-high-outline' : 'volume-mute-outline'}
            size={18}
            color={voiceOn ? theme.ink[100] : theme.ink[400]}
          />
        </Pressable>
        <LiveStats metrics={metrics} status={liveStatus} />
        {!active ? (
          <PermissionNotice permission={permission} onRequest={() => void request()} />
        ) : null}
        <FormMessage message={controls.error} />
        <RunControls
          status={status}
          pending={controls.pending}
          onStart={() => void handleStart()}
          onPause={() => void controls.pause()}
          onResume={() => void controls.resume()}
          onFinish={confirmFinish}
        />
      </View>
      <LightningFlash trigger={flash} haptic={false} />
    </View>
  );
}
