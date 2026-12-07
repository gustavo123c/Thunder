import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { useThemeColors } from '@/theme/theme';

type NumberFieldProps = {
  label: string;
  value: number;
  /** Called with the typed whole number (0 when the field is empty). */
  onChange: (value: number) => void;
  suffix: string;
  testID?: string;
  maxLength?: number;
};

/**
 * Compact numeric input ("10 min", "400 m"). Keeps what is typed (an empty field stays
 * empty) and reports a whole number; validation happens on the whole workout.
 */
export function NumberField({
  label,
  value,
  onChange,
  suffix,
  testID,
  maxLength = 5,
}: NumberFieldProps) {
  const theme = useThemeColors();
  const [text, setText] = useState(value > 0 ? String(value) : '');
  const [last, setLast] = useState(value);
  // A preset chip changed the value from outside: show it.
  if (value !== last) {
    setLast(value);
    if (Number(text || 0) !== value) setText(value > 0 ? String(value) : '');
  }

  return (
    <View className="flex-1 gap-1">
      <Text className="text-xs text-ink-400">{label}</Text>
      <View className="h-12 flex-row items-center rounded-xl bg-ink-700 px-3">
        <TextInput
          testID={testID}
          accessibilityLabel={label}
          value={text}
          onChangeText={(raw) => {
            const digits = raw.replace(/\D/g, '');
            setText(digits);
            const next = digits ? Number(digits) : 0;
            setLast(next);
            onChange(next);
          }}
          keyboardType="number-pad"
          maxLength={maxLength}
          placeholder="0"
          placeholderTextColor={theme.ink[400]}
          className="flex-1 font-mono text-[18px] text-ink-50"
          style={{ fontVariant: ['tabular-nums'] }}
        />
        <Text className="text-[15px] text-ink-400">{suffix}</Text>
      </View>
    </View>
  );
}
