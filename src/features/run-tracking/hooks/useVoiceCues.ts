import { useEffect, useRef } from 'react';

import {
  type CueState,
  type CueStep,
  initialCueState,
  nextCues,
} from '@/domain/run-session/voice-cues';
import { spokenCue } from '@/lib/format';
import { speak, stopSpeaking } from '@/services/speech/speech';

import { useVoiceSettings } from '../store/voice-settings.store';
import type { LiveMetrics } from './useLiveMetrics';

/**
 * Speaks a cue at each finished kilometer and, for a started workout, at each step
 * change. Pausing keeps the progress; a new run starts over; a resumed run (app
 * reopened mid-run) catches up silently.
 */
export function useVoiceCues(
  metrics: Pick<LiveMetrics, 'activeTimeS' | 'lapPacesSPerKm'>,
  status: 'idle' | 'running' | 'paused',
  steps: readonly CueStep[],
): void {
  const enabled = useVoiceSettings((s) => s.enabled);
  const state = useRef<CueState | null>(null);
  const { activeTimeS, lapPacesSPerKm } = metrics;

  useEffect(() => {
    if (status === 'idle') {
      state.current = null;
      return;
    }
    if (status !== 'running') return;
    const input = { activeTimeS, lapPacesSPerKm };
    state.current ??= initialCueState(input, steps);
    const { cues, state: next } = nextCues(state.current, input, steps);
    state.current = next;
    if (enabled) cues.forEach((cue) => speak(spokenCue(cue)));
  }, [status, activeTimeS, lapPacesSPerKm, steps, enabled]);

  useEffect(() => {
    if (!enabled) stopSpeaking();
  }, [enabled]);
}
