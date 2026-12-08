import Ionicons from '@expo/vector-icons/Ionicons';
import { forwardRef, useRef, useState } from 'react';
import {
  Pressable,
  Text,
  TextInput,
  type TextInputInstance,
  type TextInputProps,
  View,
  type ViewInstance,
} from 'react-native';

import { useThemeColors } from '@/theme/theme';

import { useEnsureFocusedVisible } from './KeyboardFooterLayout';

type TextFieldProps = Omit<TextInputProps, 'className'> & {
  label: string;
  error?: string | null;
  hint?: string;
  suffix?: string;
};

/**
 * Labeled input. Password fields (`secureTextEntry`) get an eye button that shows or hides
 * what was typed.
 */
export const TextField = forwardRef<TextInputInstance, TextFieldProps>(function TextField(
  { label, error, hint, suffix, secureTextEntry, testID, onFocus, ...inputProps },
  ref,
) {
  const theme = useThemeColors();
  const [revealed, setRevealed] = useState(false);
  const ensureVisible = useEnsureFocusedVisible();
  const box = useRef<ViewInstance>(null);
  const borderClass = error ? 'border-danger' : 'border-hairline focus:border-bolt-500';

  return (
    <View ref={box} className="gap-1.5">
      <Text className="text-sm font-medium text-ink-200">{label}</Text>
      <View
        className={`h-14 flex-row items-center rounded-2xl border bg-ink-800 px-4 ${borderClass}`}
      >
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={theme.ink[300]}
          className="flex-1 text-base text-ink-50"
          testID={testID}
          secureTextEntry={secureTextEntry && !revealed}
          onFocus={(event) => {
            ensureVisible(box.current);
            onFocus?.(event);
          }}
          {...inputProps}
        />
        {suffix ? <Text className="ml-2 text-base text-ink-400">{suffix}</Text> : null}
        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? 'Ocultar senha' : 'Mostrar senha'}
            testID={testID ? `${testID}-reveal` : undefined}
            hitSlop={10}
            onPress={() => setRevealed((value) => !value)}
            className="-mr-1 ml-2 h-10 w-10 items-center justify-center active:opacity-60"
          >
            <Ionicons
              name={revealed ? 'eye-off-outline' : 'eye-outline'}
              size={21}
              color={theme.ink[400]}
            />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" className="text-sm text-danger">
          {error}
        </Text>
      ) : hint ? (
        <Text className="text-sm text-ink-400">{hint}</Text>
      ) : null}
    </View>
  );
});
