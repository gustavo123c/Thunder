import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { Easing } from 'react-native-reanimated';

/**
 * Motion tokens: every animation in the app takes its timing from here. Animate only
 * transform and opacity, on the UI thread (Reanimated or the native stack).
 */
export const duration = {
  /** Press feedback, small state changes. */
  fast: 150,
  /** Most enter/exit animations. */
  base: 250,
  /** Screen-level and sheet animations. */
  slow: 350,
} as const;

export const easing = {
  /** Decelerating: things arriving. */
  out: Easing.bezier(0.22, 1, 0.36, 1),
  /** Symmetric: things moving between two states. */
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
} as const;

/** Spring presets (Reanimated withSpring configs). */
export const spring = {
  /** Sheets and large surfaces: settles without overshoot. */
  gentle: { damping: 22, stiffness: 180, mass: 1 },
  /** Press feedback: quick and firm. */
  snappy: { damping: 18, stiffness: 380, mass: 0.6 },
  /** Celebrations and small badges: a little bounce. */
  bouncy: { damping: 11, stiffness: 240, mass: 0.8 },
} as const;

/** Scale of a pressed card or button. */
export const PRESS_SCALE = 0.97;
/** Delay between items of a staggered list, and how many items get it. */
export const STAGGER_MS = 45;
export const STAGGER_MAX_ITEMS = 8;
/** Distance (px) an entering element travels while fading in. */
export const ENTER_OFFSET = 12;

/** True when the OS asks for reduced motion: animations fall back to plain fades. */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => mounted && setReduce(value))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);
  return reduce;
}
