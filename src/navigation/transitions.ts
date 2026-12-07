/**
 * Screen transitions in one place. All of them are native (react-native-screens and the
 * tab navigator), so they run off the JS thread and keep the iOS back gesture.
 * With reduced motion every transition becomes a plain fade.
 */
import { duration } from '@/theme/motion';

/** Pushed screens slide in from the right and back out to the right (direction-aware). */
export function stackTransition(reduceMotion: boolean) {
  return {
    animation: reduceMotion ? ('fade' as const) : ('ios_from_right' as const),
    animationDuration: duration.slow,
  };
}

/** Modal screens rise from the bottom; dismissing reverses it. */
export function modalTransition(reduceMotion: boolean) {
  return {
    presentation: 'modal' as const,
    animation: reduceMotion ? ('fade' as const) : ('slide_from_bottom' as const),
  };
}

/** Switching tabs: a short fade with a slight shift towards the chosen side. */
export function tabTransition(reduceMotion: boolean) {
  return {
    animation: reduceMotion ? ('fade' as const) : ('shift' as const),
    transitionSpec: {
      animation: 'timing' as const,
      config: { duration: duration.base },
    },
  };
}

/** The post-run summary covers the whole screen and rises from the bottom. */
export function summaryTransition(reduceMotion: boolean) {
  return {
    presentation: 'fullScreenModal' as const,
    animation: reduceMotion ? ('fade' as const) : ('slide_from_bottom' as const),
    animationDuration: duration.slow,
    gestureEnabled: false,
  };
}
