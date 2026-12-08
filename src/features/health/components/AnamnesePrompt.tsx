import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { useThemeColors } from '@/theme/theme';

import { useAnamnese } from '../hooks/useAnamnese';
import { useAnamnesePromptStore } from '../store/anamnese-prompt.store';

/**
 * One dismissible line inviting the runner to answer the health questionnaire. Shown until
 * it is answered or dismissed; the dismissal is kept on the device.
 */
export function AnamnesePrompt({ userId }: { userId: string }) {
  const theme = useThemeColors();
  const anamnese = useAnamnese(userId);
  const dismissed = useAnamnesePromptStore((s) => s.dismissed);
  const dismiss = useAnamnesePromptStore((s) => s.dismiss);
  if (dismissed || anamnese.data !== null) return null;

  // The row and the close button are siblings: a button inside a button can't be reached by
  // screen readers.
  return (
    <View className="flex-row items-center gap-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Questionário de saúde. Deixa os treinos mais seguros."
        testID="anamnese-prompt"
        onPress={() => router.push('/anamnese')}
        className="min-h-[44px] flex-1 flex-row items-center gap-2.5 active:opacity-60"
      >
        <Ionicons name="medical-outline" size={17} color={theme.ink[400]} />
        <Text numberOfLines={1} className="flex-1 text-[14px] text-ink-200">
          Questionário de saúde
          <Text className="text-ink-400"> · </Text>
          <Text className="font-semibold text-accent">Responder</Text>
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Agora não"
        testID="anamnese-dismiss"
        hitSlop={10}
        onPress={dismiss}
        className="h-8 w-8 items-center justify-center rounded-full active:bg-ink-700"
      >
        <Ionicons name="close" size={16} color={theme.ink[400]} />
      </Pressable>
    </View>
  );
}
