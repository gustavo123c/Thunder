import { Pressable, Text } from 'react-native';

import { haptic } from '@/components/ui/PressableScale';

type ChipProps = {
  label: string;
  selected?: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
  testID?: string;
  role?: 'radio' | 'button' | 'checkbox';
};

/** Small pill choice (step kind, preset, effort, weekday). 44 pt tall for easy taps. */
export function Chip({
  label,
  selected = false,
  onPress,
  accessibilityLabel,
  testID,
  role = 'radio',
}: ChipProps) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole={role}
      accessibilityState={role === 'button' ? undefined : { checked: selected }}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={() => {
        haptic('selection');
        onPress();
      }}
      className={`min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-4 active:opacity-70 ${
        selected ? 'bg-bolt-500' : 'bg-ink-700'
      }`}
    >
      <Text className={`text-[14px] font-semibold ${selected ? 'text-onbolt' : 'text-ink-100'}`}>
        {label}
      </Text>
    </Pressable>
  );
}
