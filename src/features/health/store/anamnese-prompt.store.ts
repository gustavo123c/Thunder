import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type AnamnesePromptState = {
  /** The runner said "agora não" to the health questionnaire line (kept on the device). */
  dismissed: boolean;
  dismiss: () => void;
};

export const useAnamnesePromptStore = create<AnamnesePromptState>()(
  persist(
    (set) => ({
      dismissed: false,
      dismiss: () => set({ dismissed: true }),
    }),
    { name: 'thunder.anamnese-prompt', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
