import { create } from 'zustand';

import type { Position } from '@/domain/geo/geojson';
import type { RunSummary } from '@/domain/types/run';

export type UploadStatus = 'uploading' | 'uploaded' | 'pending';

/**
 * The run that was just finished, kept in memory so the summary screen opens instantly
 * from data on the device while the upload runs in the background.
 */
export type FinishedRun = {
  /** Local session id (the upload's client_id). */
  localId: string;
  title: string;
  summary: RunSummary;
  /** Simplified [lon, lat] route, empty without GPS. */
  route: Position[];
  upload: UploadStatus;
  /** Server id once uploaded. */
  runId: string | null;
};

type FinishedRunState = {
  run: FinishedRun | null;
  set: (run: FinishedRun) => void;
  /** Updates the upload of the given run (ignored if another run replaced it). */
  setUpload: (localId: string, upload: UploadStatus, runId?: string) => void;
  clear: () => void;
};

export const useFinishedRunStore = create<FinishedRunState>((set) => ({
  run: null,
  set: (run) => set({ run }),
  setUpload: (localId, upload, runId) =>
    set((state) =>
      state.run?.localId === localId
        ? { run: { ...state.run, upload, runId: runId ?? state.run.runId } }
        : state,
    ),
  clear: () => set({ run: null }),
}));
