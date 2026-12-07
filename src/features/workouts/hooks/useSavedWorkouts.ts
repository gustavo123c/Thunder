import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { showToast } from '@/components/ui/Toast';
import type { Workout } from '@/domain/training/workout-model';

import { fetchSavedWorkouts, type SavedWorkoutEntry } from '../api/saved-workouts.api';
import { useTrainingOutbox } from '../store/training-outbox.store';
import { flushTrainingOutbox, mergeSavedWorkouts } from '../sync';

const savedKey = (userId: string) => ['saved-workouts', userId] as const;

let offlineNoticeShown = false;
function noticeOffline() {
  if (offlineNoticeShown) return;
  offlineNoticeShown = true;
  showToast('Sem conexão: o treino fica no aparelho e é enviado depois.');
}

/** The runner's own workouts, favorites first. */
export function useSavedWorkouts(userId: string) {
  return useQuery({
    queryKey: savedKey(userId),
    queryFn: async () => {
      await flushTrainingOutbox(userId).catch(() => undefined);
      return mergeSavedWorkouts(await fetchSavedWorkouts(userId), userId);
    },
  });
}

/** Saves (creates or updates) and deletes workouts: on screen at once, sent in the background. */
export function useSavedWorkoutActions(userId: string) {
  const queryClient = useQueryClient();
  const queue = useTrainingOutbox((s) => s.queueWorkout);

  const refresh = useCallback(() => {
    queryClient.setQueryData<SavedWorkoutEntry[]>(savedKey(userId), (list) =>
      mergeSavedWorkouts(list ?? [], userId),
    );
    flushTrainingOutbox(userId).catch(noticeOffline);
  }, [queryClient, userId]);

  const save = useCallback(
    (workout: Workout, favorite: boolean) => {
      queue(workout.id, { userId, op: 'save', workout, favorite, at: Date.now() });
      refresh();
    },
    [queue, refresh, userId],
  );

  const remove = useCallback(
    (id: string) => {
      queue(id, { userId, op: 'delete', at: Date.now() });
      queryClient.setQueryData<SavedWorkoutEntry[]>(savedKey(userId), (list) =>
        list?.filter((entry) => entry.id !== id),
      );
      flushTrainingOutbox(userId).catch(noticeOffline);
    },
    [queryClient, queue, userId],
  );

  return { save, remove };
}
