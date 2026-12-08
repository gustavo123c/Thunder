/* global jest */
// Official in-memory AsyncStorage mock (native module is absent under Jest).
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Safe area insets are zero without the native module (the library's own Jest mock).
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

// expo-crypto needs native code; Node's crypto gives real UUIDs in tests.
// Reanimated's own Jest mock: animations resolve instantly, entering/exiting are no-ops.
jest.mock('react-native-worklets', () => require('react-native-worklets/lib/module/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/lib/module/mock'));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn(() => Promise.resolve()) }));
jest.mock('expo-crypto', () => ({
  ...jest.requireActual('expo-crypto'),
  randomUUID: () => require('node:crypto').randomUUID(),
}));

// The Sentry SDK ships ESM and native code; monitoring is off in tests anyway (no DSN).
// src/services/monitoring/__tests__ mocks it with assertions of its own.
jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  setUser: jest.fn(),
  wrap: (root) => root,
  withScope: jest.fn(),
  captureMessage: jest.fn(),
}));

jest.mock('@/features/health/components/body3d/availability', () => ({ hasGL: () => true }));

// The 3D body needs a GL context (expo-gl); tests get a stand-in with the same props.
jest.mock('@/features/health/components/body3d/Body3D', () => {
  const { Pressable, Text } = require('react-native');
  return {
    Body3D: ({ onSelect }) => (
      <Pressable testID="body-3d" onPress={() => onSelect({ region: 'knee', side: 'left' })}>
        <Text>Corpo 3D</Text>
      </Pressable>
    ),
  };
});
