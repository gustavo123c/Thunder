import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { DEFAULT_REMINDER_TIME, type ReminderTime } from '@/domain/training/reminders';

type ReminderSettings = {
  /** Daily reminder on plan days. Off until the runner turns it on (and grants permission). */
  enabled: boolean;
  time: ReminderTime;
  setEnabled: (enabled: boolean) => void;
  setTime: (time: ReminderTime) => void;
};

/** Kept on this device: the reminders are local notifications. */
export const useReminderSettings = create<ReminderSettings>()(
  persist(
    (set) => ({
      enabled: false,
      time: DEFAULT_REMINDER_TIME,
      setEnabled: (enabled) => set({ enabled }),
      setTime: (time) => set({ time }),
    }),
    { name: 'thunder.workout-reminder', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
