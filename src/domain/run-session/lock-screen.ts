/**
 * When to refresh the lock-screen progress (Live Activity on iOS, ongoing notification on
 * Android). Every update costs battery and the system rate-limits them, so the text is
 * pushed at most every few seconds, except when the step or the status changes.
 */

export const LOCK_SCREEN_MIN_INTERVAL_MS = 5000;

export type LockScreenPush = {
  /** Changes push at once: the step index and the status ("3:running"). */
  key: string;
  /** The rendered content; pushing the same text again is skipped. */
  text: string;
};

export type LockScreenLast = LockScreenPush & { at: number };

export function shouldPushLockScreen(
  last: LockScreenLast | null,
  next: LockScreenPush,
  nowMs: number,
  minIntervalMs: number = LOCK_SCREEN_MIN_INTERVAL_MS,
): boolean {
  if (!last) return true;
  if (last.key !== next.key) return true;
  if (last.text === next.text) return false;
  return nowMs - last.at >= minIntervalMs;
}
