import * as Sentry from '@sentry/react-native';
import type { ComponentType } from 'react';

import { isExpoGo } from '@/lib/runtime';

import { scrubBreadcrumb, scrubEvent } from './scrub';

/**
 * Crash and error reporting (Sentry).
 *
 * - Off in Expo Go and when `EXPO_PUBLIC_SENTRY_DSN` is not set (local dev, tests).
 * - Captures native crashes, uncaught JS errors and unhandled promise rejections
 *   (SDK defaults). The SDK tags each event with the app release and, through
 *   expo-updates, the EAS update id / channel / runtime version.
 * - Every event and breadcrumb goes through `scrubEvent`/`scrubBreadcrumb`: only
 *   the anonymous user id is kept; no names, e-mails, health data or locations.
 * - No performance tracing, screenshots or view hierarchy.
 */

let enabled = false;

export function initMonitoring(): boolean {
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
  if (isExpoGo || !dsn) return false;

  // Read lazily so Expo Go and tests never touch the native updates module.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Updates = require('expo-updates') as typeof import('expo-updates');

  Sentry.init({
    dsn,
    environment: Updates.channel ?? (__DEV__ ? 'development' : 'production'),
    sendDefaultPii: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    reportAccessibilityIdentifier: false,
    enableCaptureFailedRequests: false,
    maxBreadcrumbs: 50,
    beforeSend: (event) => scrubEvent(event),
    beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
  });
  enabled = true;
  return true;
}

export function isMonitoringEnabled(): boolean {
  return enabled;
}

/** Anonymous user id only (the Supabase auth uuid); `null` on sign-out. */
export function setMonitoringUser(userId: string | null): void {
  if (!enabled) return;
  Sentry.setUser(userId ? { id: userId } : null);
}

/**
 * Records a handled problem worth knowing about (e.g. a feature falling back).
 * `tags` must be short, non-personal values.
 */
export function reportIssue(
  message: string,
  tags: Record<string, string> = {},
  error?: unknown,
): void {
  if (!enabled) return;
  Sentry.withScope((scope) => {
    scope.setLevel('warning');
    scope.setTags(tags);
    if (error instanceof Error) {
      scope.setContext('monitoring', { cause: `${error.name}: ${error.message}` });
    }
    Sentry.captureMessage(message);
  });
}

/** Wraps the root layout (error boundary + touch breadcrumbs) once monitoring is on. */
export function wrapRoot<P extends Record<string, unknown>>(
  Root: ComponentType<P>,
): ComponentType<P> {
  return enabled ? Sentry.wrap(Root) : Root;
}
