import { Pressable, Text, View } from 'react-native';

import { useThemeColors } from '@/theme/theme';

import { useSoftShadow } from './Card';

type SegmentedControlProps<T extends string | number> = {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** "radio" for form choices, "tab" for switching views. */
  role?: 'radio' | 'tab';
  accessibilityLabel?: string;
  /** `underline`: editorial text tabs with a thin indicator (switching views). */
  variant?: 'segmented' | 'underline';
};

/** iOS-style segmented control: grey track, the selected segment lifts in white. */
export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  role = 'radio',
  accessibilityLabel,
  variant = 'segmented',
}: SegmentedControlProps<T>) {
  const shadow = useSoftShadow();
  // Dark mode: the selected segment must be lighter than the track, not darker.
  const selectedBg = useThemeColors().isDark ? 'bg-ink-600' : 'bg-ink-800';
  if (variant === 'underline') {
    return (
      <View
        accessibilityRole={role === 'radio' ? 'radiogroup' : 'tablist'}
        accessibilityLabel={accessibilityLabel}
        className="flex-row gap-6 border-b border-hairline"
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={String(option.value)}
              accessibilityRole={role}
              accessibilityState={role === 'radio' ? { checked: selected } : { selected }}
              accessibilityLabel={option.label}
              onPress={() => onChange(option.value)}
              className={`-mb-px border-b-2 pb-3 ${selected ? 'border-ink-50' : 'border-transparent'}`}
            >
              <Text
                className={`text-[15px] ${selected ? 'font-semibold text-ink-50' : 'font-medium text-ink-400'}`}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    );
  }
  return (
    <View
      accessibilityRole={role === 'radio' ? 'radiogroup' : 'tablist'}
      accessibilityLabel={accessibilityLabel}
      className="flex-row rounded-xl bg-ink-700 p-1"
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            accessibilityRole={role}
            accessibilityState={role === 'radio' ? { checked: selected } : { selected }}
            accessibilityLabel={option.label}
            onPress={() => onChange(option.value)}
            className={`flex-1 items-center rounded-[9px] py-2 ${selected ? selectedBg : 'active:opacity-70'}`}
            style={selected ? shadow : undefined}
          >
            <Text
              className={`text-sm ${selected ? 'font-semibold text-ink-50' : 'font-medium text-ink-400'}`}
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
