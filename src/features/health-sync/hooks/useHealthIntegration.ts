import { useEffect, useState } from 'react';

import { getHealthAdapter, healthAppName } from '@/services/health';

import { useHealthSyncStore } from '../store/health-sync.store';

export type EnableResult = 'enabled' | 'unavailable' | 'denied';

/** The settings switch: permissions are asked only when the runner turns it on. */
export function useHealthIntegration() {
  const adapter = getHealthAdapter();
  const enabled = useHealthSyncStore((s) => s.enabled);
  const setEnabled = useHealthSyncStore((s) => s.setEnabled);
  const [asking, setAsking] = useState(false);

  async function enable(): Promise<EnableResult> {
    if (!adapter) return 'unavailable';
    setAsking(true);
    try {
      if (!(await adapter.isAvailable())) return 'unavailable';
      if (!(await adapter.requestPermissions())) return 'denied';
      setEnabled(true);
      return 'enabled';
    } catch {
      return 'denied';
    } finally {
      setAsking(false);
    }
  }

  return {
    supported: adapter !== null,
    appName: adapter ? healthAppName(adapter.platform) : null,
    enabled: adapter !== null && enabled,
    asking,
    enable,
    disable: () => setEnabled(false),
  };
}

/**
 * Turns the integration off when the health-data consent is revoked (`allowed` false once
 * the profile is known), so granting it again later does not silently resume it.
 */
export function useHealthSyncConsent(allowed: boolean | undefined) {
  const enabled = useHealthSyncStore((s) => s.enabled);
  const setEnabled = useHealthSyncStore((s) => s.setEnabled);
  useEffect(() => {
    if (allowed === false && enabled) setEnabled(false);
  }, [allowed, enabled, setEnabled]);
}
