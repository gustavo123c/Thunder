import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ComponentProps } from 'react';
import {
  type AccessibilityState,
  type ColorValue,
  type GestureResponderEvent,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import { haptic } from '@/components/ui/PressableScale';
import { useUserId } from '@/features/auth';
import { useRunTrackingBootstrap } from '@/features/run-tracking';
import { useWorkoutReminders } from '@/features/workouts';
import { tabTransition } from '@/navigation/transitions';
import { useReduceMotion } from '@/theme/motion';
import { useThemeColors } from '@/theme/theme';
import { colors } from '@/theme/tokens';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Thin outline icons; the active tab only changes color. */
function tabIcon(name: IconName) {
  function Icon({ color }: { color: ColorValue }) {
    return (
      <Ionicons
        name={name}
        size={22}
        // Tab tint colors are always hex strings (see screenOptions below).
        color={typeof color === 'string' ? color : undefined}
      />
    );
  }
  return Icon;
}

type TabButtonProps = {
  onPress?: ((event: GestureResponderEvent) => void) | null;
  onLongPress?: ((event: GestureResponderEvent) => void) | null;
  accessibilityState?: AccessibilityState;
};

/** Central "Correr" tab: a flat charcoal circle, level with the other tabs, no glow. */
function RecordTabButton({ onPress, onLongPress, accessibilityState }: TabButtonProps) {
  const theme = useThemeColors();
  const selected = accessibilityState?.selected ?? false;
  return (
    <View className="flex-1 items-center justify-center">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Correr"
        accessibilityState={{ selected }}
        onPress={(event) => {
          haptic('medium');
          onPress?.(event);
        }}
        onLongPress={onLongPress ?? undefined}
        hitSlop={6}
        className="h-11 w-11 items-center justify-center rounded-full active:opacity-80"
        style={{ backgroundColor: selected ? colors.brand : theme.ink[50] }}
      >
        <Ionicons
          name="play"
          size={20}
          color={selected ? colors.onBolt : theme.ink[800]}
          style={{ marginLeft: 2 }}
        />
      </Pressable>
    </View>
  );
}

export default function TabsLayout() {
  const theme = useThemeColors();
  const userId = useUserId();
  const reduceMotion = useReduceMotion();
  // Restores an interrupted run and uploads runs saved while offline.
  useRunTrackingBootstrap(userId);
  // Daily reminders follow the active plan (edits, restore, another plan made active).
  useWorkoutReminders(userId);
  // Android 3-button navigation and the iPhone home indicator both need room below the tabs.
  const { bottom } = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        ...tabTransition(reduceMotion),
        tabBarActiveTintColor: theme.accent,
        tabBarInactiveTintColor: theme.ink[400],
        tabBarLabelStyle: { fontSize: 10.5, fontWeight: '500' },
        tabBarStyle: {
          backgroundColor: theme.ink[800],
          borderTopColor: theme.hairline,
          borderTopWidth: StyleSheet.hairlineWidth,
          elevation: 0,
          shadowOpacity: 0,
          height: 56 + Math.max(bottom, 8),
          paddingTop: 6,
        },
      }}
    >
      <Tabs.Screen name="home" options={{ title: 'Início', tabBarIcon: tabIcon('home-outline') }} />
      <Tabs.Screen
        name="training"
        options={{ title: 'Treino', tabBarIcon: tabIcon('stopwatch-outline') }}
      />
      <Tabs.Screen
        name="record"
        options={{
          title: 'Correr',
          tabBarButton: (props) => (
            <RecordTabButton
              onPress={props.onPress}
              onLongPress={props.onLongPress}
              accessibilityState={props.accessibilityState}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{ title: 'Histórico', tabBarIcon: tabIcon('stats-chart-outline') }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: 'Perfil', tabBarIcon: tabIcon('person-outline') }}
      />
    </Tabs>
  );
}
