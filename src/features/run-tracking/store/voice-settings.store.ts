import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type VoiceSettings = {
  /** Spoken cues during a run (km splits, workout steps). On by default. */
  enabled: boolean;
  toggle: () => void;
};

export const useVoiceSettings = create<VoiceSettings>()(
  persist(
    (set) => ({
      enabled: true,
      toggle: () => set((state) => ({ enabled: !state.enabled })),
    }),
    { name: 'thunder.voice-cues', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
