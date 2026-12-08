import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { DividedList } from '@/components/ui/Divider';
import { PressableScale } from '@/components/ui/PressableScale';
import { Reveal } from '@/components/ui/Reveal';
import { Label } from '@/components/ui/Typography';
import type { GoalSuggestion } from '@/domain/training/goal-suggestions';
import { useThemeColors } from '@/theme/theme';

import { SESSIONS } from './session-copy';

/** At most this many alternatives, so the list never competes with the highlight. */
export const MAX_ALTERNATIVES = 3;

type SuggestionsTabProps = {
  /** Suggestions other than the highlighted one. */
  suggestions: readonly GoalSuggestion[];
  /** With a plan the list is "alternatives for today" and starts closed. */
  planActive: boolean;
  disabled: boolean;
  onPick: (suggestion: GoalSuggestion) => void;
};

export function SuggestionsTab({ suggestions, planActive, disabled, onPick }: SuggestionsTabProps) {
  const theme = useThemeColors();
  const [open, setOpen] = useState(!planActive);
  const items = suggestions.slice(0, MAX_ALTERNATIVES);

  if (items.length === 0) {
    return (
      <Text className="py-4 text-[14px] leading-5 text-ink-400">
        Sem outras sugestões para a sua meta agora. Em Montar, você escolhe o tipo e o tempo.
      </Text>
    );
  }

  return (
    <View className="gap-2">
      {planActive ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          testID="alternatives-toggle"
          onPress={() => setOpen((v) => !v)}
          className="min-h-[44px] flex-row items-center justify-between active:opacity-60"
        >
          <Text className="text-[15px] font-semibold text-ink-50">Alternativas para hoje</Text>
          <View className="flex-row items-center gap-0.5">
            <Text className="text-[15px] font-semibold text-accent">
              {open ? 'Ocultar' : 'Ver alternativas'}
            </Text>
            <Ionicons
              name={open ? 'chevron-up' : 'chevron-forward'}
              size={15}
              color={theme.accent}
            />
          </View>
        </Pressable>
      ) : (
        <Label>Outras sugestões</Label>
      )}
      {open ? (
        <DividedList>
          {items.map((suggestion, index) => (
            <Reveal key={suggestion.type} index={index}>
              <SuggestionRow
                suggestion={suggestion}
                disabled={disabled}
                onPress={() => onPick(suggestion)}
              />
            </Reveal>
          ))}
        </DividedList>
      ) : null}
    </View>
  );
}

function SuggestionRow({
  suggestion,
  disabled,
  onPress,
}: {
  suggestion: GoalSuggestion;
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useThemeColors();
  const session = SESSIONS[suggestion.type];
  return (
    <PressableScale
      scaleTo={0.985}
      accessibilityRole="button"
      accessibilityLabel={`${session.label}, ${suggestion.durationMin} minutos. ${suggestion.reason}`}
      accessibilityHint="Gera este treino"
      disabled={disabled}
      onPress={onPress}
      testID={`suggestion-${suggestion.type}`}
      className="flex-row items-center gap-3 py-3.5 active:opacity-60"
    >
      <View className="flex-1 gap-0.5">
        <Text className="text-[16px] font-semibold text-ink-50" numberOfLines={1}>
          {session.label}
          <Text
            className="font-mono text-[14px] text-ink-400"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {' '}
            · {suggestion.durationMin} min
          </Text>
        </Text>
        <Text numberOfLines={1} className="text-[13px] text-ink-400">
          {suggestion.reason}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.ink[400]} />
    </PressableScale>
  );
}
