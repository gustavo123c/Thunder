/**
 * Apple Health (iOS) / Health Connect (Android). The native libraries are required only
 * here, lazily, so Expo Go (which does not have them) and the web never load them.
 */
import { Platform } from 'react-native';

import { isExpoGo } from '@/lib/runtime';

import type { HealthAdapter } from './types';

export type { HealthAdapter, HealthPlatform, HealthWorkout } from './types';

let cached: HealthAdapter | null | undefined;

export function getHealthAdapter(): HealthAdapter | null {
  if (cached !== undefined) return cached;
  cached = null;
  if (isExpoGo) return cached;
  try {
    if (Platform.OS === 'ios') {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      cached = (require('./healthkit') as typeof import('./healthkit')).healthKitAdapter;
    } else if (Platform.OS === 'android') {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      cached = (require('./health-connect') as typeof import('./health-connect'))
        .healthConnectAdapter;
    }
  } catch {
    cached = null; // native code missing (a build made before the integration)
  }
  return cached;
}

/** Name of the health app as the runner knows it. */
export function healthAppName(platform: HealthAdapter['platform']): string {
  return platform === 'apple_health' ? 'Apple Saúde' : 'Health Connect';
}

/** For tests. */
export function resetHealthAdapter(): void {
  cached = undefined;
}
