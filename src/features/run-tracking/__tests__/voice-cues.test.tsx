import { act, renderHook } from '@testing-library/react-native';
import * as Speech from 'expo-speech';

import { useVoiceCues } from '../hooks/useVoiceCues';
import { useVoiceSettings } from '../store/voice-settings.store';

const steps = [
  { title: 'Aquecimento', minutes: 5 },
  { title: 'Tiros de 400 m', minutes: 20 },
];

type Props = {
  activeTimeS: number;
  lapPacesSPerKm: number[];
  status: 'idle' | 'running' | 'paused';
};

beforeEach(() => {
  jest.mocked(Speech.speak).mockClear();
  useVoiceSettings.setState({ enabled: true });
});

const spoken = () => jest.mocked(Speech.speak).mock.calls.map(([text]) => text);

it('speaks the workout steps and each finished kilometer', async () => {
  const { rerender } = await renderHook(
    ({ activeTimeS, lapPacesSPerKm, status }: Props) =>
      useVoiceCues({ activeTimeS, lapPacesSPerKm }, status, steps),
    { initialProps: { activeTimeS: 0, lapPacesSPerKm: [], status: 'running' } },
  );
  expect(spoken()).toEqual(['Aquecimento, 5 minutos.']);

  await act(() => rerender({ activeTimeS: 310, lapPacesSPerKm: [310], status: 'running' }));
  expect(spoken().slice(1)).toEqual([
    '1 quilômetro. Tempo 5 minutos e 10 segundos. Ritmo 5 minutos e 10 segundos por quilômetro.',
    'Agora: Tiros de 400 metros, 20 minutos.',
  ]);
});

it('stays silent when voice cues are off', async () => {
  useVoiceSettings.setState({ enabled: false });
  await renderHook(() => useVoiceCues({ activeTimeS: 320, lapPacesSPerKm: [320] }, 'running', []));
  expect(Speech.speak).not.toHaveBeenCalled();
});
