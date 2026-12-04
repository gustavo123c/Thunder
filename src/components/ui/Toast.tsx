import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { spring, useReduceMotion } from '@/theme/motion';
import { useThemeColors } from '@/theme/theme';

const TOAST_MS = 2400;

type ToastState = {
  toast: { id: number; message: string } | null;
  show: (message: string) => void;
  hide: (id: number) => void;
};

const useToastStore = create<ToastState>((set) => ({
  toast: null,
  show: (message) => set({ toast: { id: Date.now(), message } }),
  hide: (id) => set((state) => (state.toast?.id === id ? { toast: null } : state)),
}));

/** Shows a short, calm confirmation ("Plano criado") above the tab bar. */
export function showToast(message: string): void {
  useToastStore.getState().show(message);
}

/** Renders the current toast; mounted once at the app root. */
export function ToastHost() {
  const toast = useToastStore((s) => s.toast);
  const hide = useToastStore((s) => s.hide);
  const reduceMotion = useReduceMotion();
  const theme = useThemeColors();
  const { bottom } = useSafeAreaInsets();

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => hide(toast.id), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast, hide]);

  if (!toast) return null;

  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', left: 24, right: 24, bottom: bottom + 84 }}
      className="items-center"
    >
      <Animated.View
        key={toast.id}
        entering={reduceMotion ? FadeIn : FadeInDown.springify().damping(spring.gentle.damping)}
        exiting={reduceMotion ? FadeOut : FadeOutDown}
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        style={{
          borderRadius: 999,
          backgroundColor: theme.ink[50],
          paddingHorizontal: 16,
          paddingVertical: 10,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <Ionicons name="checkmark-circle" size={16} color={theme.ink[800]} />
        <Text style={{ color: theme.ink[800], fontSize: 14, fontWeight: '600' }}>
          {toast.message}
        </Text>
      </Animated.View>
    </View>
  );
}
