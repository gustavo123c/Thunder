import { create } from 'zustand';

import type { Position } from '@/domain/geo/geojson';

/** What the share card shows. Filled by the screen that opens the composer. */
export type ShareCardData = {
  startedAt: string; // ISO
  distanceM: number;
  movingTimeS: number;
  /** [lon, lat] positions, already simplified. */
  route: readonly Position[];
  /** "6× 400 m", "Rodagem leve"; null for a free run. */
  workoutLabel: string | null;
  /** Records and medals of this run ("Novo recorde nos 5 km · 24:10"). */
  badges: readonly string[];
};

type ShareCardState = {
  card: ShareCardData | null;
  set: (card: ShareCardData) => void;
  clear: () => void;
};

/** Hands the run to the share screen without putting the route in the URL. */
export const useShareCardStore = create<ShareCardState>()((set) => ({
  card: null,
  set: (card) => set({ card }),
  clear: () => set({ card: null }),
}));
