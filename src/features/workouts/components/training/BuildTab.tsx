import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { PressableScale } from '@/components/ui/PressableScale';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { TextField } from '@/components/ui/TextField';
import { Label } from '@/components/ui/Typography';
import { CUSTOM_GOAL_MAX_LENGTH } from '@/domain/training/custom-goal';
import type { TrainingLevel, WorkoutDuration } from '@/domain/training/workout-generator';
import { colors } from '@/theme/tokens';
import { useThemeColors } from '@/theme/theme';

import {
  DURATION_OPTIONS,
  LEVEL_OPTIONS,
  LONG_RUN_MIN,
  SESSION_CHOICES,
  type SessionChoice,
  SESSIONS,
} from './session-copy';

type BuildTabProps = {
  type: SessionChoice;
  onTypeChange: (type: SessionChoice) => void;
  customGoal: string;
  onCustomGoalChange: (text: string) => void;
  level: TrainingLevel;
  onLevelChange: (level: TrainingLevel) => void;
  duration: WorkoutDuration;
  onDurationChange: (duration: WorkoutDuration) => void;
  generating: boolean;
  onGenerate: () => void;
};

/** "Montar": session type as a 3×3 grid, level from the profile, time, generate. */
export function BuildTab({
  type,
  onTypeChange,
  customGoal,
  onCustomGoalChange,
  level,
  onLevelChange,
  duration,
  onDurationChange,
  generating,
  onGenerate,
}: BuildTabProps) {
  const theme = useThemeColors();
  const [levelOpen, setLevelOpen] = useState(false);
  const customMissing = type === 'custom' && customGoal.trim().length < 3;
  const levelLabel = LEVEL_OPTIONS.find((o) => o.value === level)?.label ?? '';

  return (
    <View className="gap-7">
      <View className="gap-3">
        <View accessibilityRole="radiogroup" className="flex-row flex-wrap justify-between gap-y-2">
          {SESSION_CHOICES.map((choice) => (
            <TypeChip
              key={choice}
              type={choice}
              selected={choice === type}
              onPress={() => {
                onTypeChange(choice);
                if (choice === 'long' && duration < LONG_RUN_MIN) onDurationChange(LONG_RUN_MIN);
              }}
            />
          ))}
        </View>
        <Text numberOfLines={1} className="text-[14px] text-ink-400">
          {SESSIONS[type].hint}
        </Text>
        {type === 'custom' ? (
          <View className="gap-1.5">
            <TextField
              label="O que você busca?"
              value={customGoal}
              onChangeText={onCustomGoalChange}
              placeholder="Ex.: preparação para 10 km em 45 min"
              maxLength={CUSTOM_GOAL_MAX_LENGTH}
              returnKeyType="done"
            />
            <Text className="text-xs leading-4 text-ink-400">
              Entendemos palavras como tiros, fartlek, limiar, subida, longão, regenerativo e metas
              como “5 km em 25 min”.
            </Text>
          </View>
        ) : null}
      </View>

      <View className="gap-2.5">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Nível: ${levelLabel}. Alterar`}
          accessibilityState={{ expanded: levelOpen }}
          testID="level-change"
          onPress={() => setLevelOpen((v) => !v)}
          className="min-h-[44px] flex-row items-center gap-1 self-start active:opacity-60"
        >
          <Text className="text-[15px] text-ink-200">
            Nível: <Text className="font-semibold text-ink-50">{levelLabel}</Text>
            <Text className="text-ink-400"> · </Text>
            <Text className="font-semibold text-accent">{levelOpen ? 'Fechar' : 'Alterar'}</Text>
          </Text>
          <Ionicons
            name={levelOpen ? 'chevron-up' : 'chevron-forward'}
            size={15}
            color={theme.accent}
          />
        </Pressable>
        {levelOpen ? (
          <SegmentedControl
            accessibilityLabel="Nível"
            options={LEVEL_OPTIONS}
            value={level}
            onChange={onLevelChange}
          />
        ) : null}
        {level === 'advanced' ? (
          <Text className="text-xs leading-4 text-ink-400">
            Inclui tiros de VO2máx, tempo run e zonas de frequência cardíaca (Z1–Z5).
          </Text>
        ) : null}
      </View>

      <View className="gap-2.5">
        <Label>Tempo disponível</Label>
        <SegmentedControl
          accessibilityLabel="Tempo disponível"
          options={DURATION_OPTIONS}
          value={duration}
          onChange={onDurationChange}
        />
        {type === 'long' && duration < 45 ? (
          <Text className="text-xs text-ink-400">
            Com menos de 45 min, o longão vira uma rodagem leve.
          </Text>
        ) : null}
      </View>

      <View className="gap-3">
        <Button
          label="Gerar treino"
          icon="flash"
          onPress={onGenerate}
          loading={generating}
          disabled={customMissing}
        />
        {customMissing ? (
          <Text className="text-center text-xs text-ink-400">
            Descreva seu objetivo para gerar o treino.
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          testID="write-workout"
          onPress={() => router.push('/workout/edit')}
          className="min-h-[44px] flex-row items-center justify-center gap-0.5 active:opacity-60"
        >
          <Text className="text-[15px] font-semibold text-accent">Escrever por etapas</Text>
          <Ionicons name="chevron-forward" size={15} color={theme.accent} />
        </Pressable>
      </View>
    </View>
  );
}

function TypeChip({
  type,
  selected,
  onPress,
}: {
  type: SessionChoice;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useThemeColors();
  const copy = SESSIONS[type];
  return (
    <PressableScale
      haptics="selection"
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={copy.label}
      accessibilityHint={copy.hint}
      testID={`type-${type}`}
      onPress={onPress}
      containerStyle={{ width: '32%' }}
      className={`h-[68px] items-center justify-center gap-1 rounded-2xl ${
        selected ? 'bg-bolt-500' : 'bg-ink-700 active:opacity-70'
      }`}
    >
      <Ionicons name={copy.icon} size={19} color={selected ? colors.onBolt : theme.ink[200]} />
      <Text
        numberOfLines={1}
        className={`text-[13px] font-semibold ${selected ? 'text-onbolt' : 'text-ink-100'}`}
      >
        {copy.label}
      </Text>
    </PressableScale>
  );
}
