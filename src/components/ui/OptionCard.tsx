import Ionicons from '@expo/vector-icons/Ionicons';
import { Text, View } from 'react-native';

import { PressableScale } from '@/components/ui/PressableScale';

import { useThemeColors } from '@/theme/theme';
import { Divider } from '@/components/ui/Divider';

type OptionCardProps = {
  title: string;
  description?: string;
  selected: boolean;
  onPress: () => void;
};

/** Single-choice row (level, goal…): open on the page, hairline below, check when chosen. */
export function OptionCard({ title, description, selected, onPress }: OptionCardProps) {
  const theme = useThemeColors();
  return (
    <PressableScale
      haptics="selection"
      scaleTo={0.985}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={description ? `${title}. ${description}` : title}
      onPress={onPress}
      className="flex-row items-center gap-3 py-4 active:opacity-60"
    >
      <View className="flex-1 gap-0.5">
        <Text className={`text-base ${selected ? 'font-semibold text-ink-50' : 'text-ink-100'}`}>
          {title}
        </Text>
        {description ? <Text className="text-sm text-ink-400">{description}</Text> : null}
      </View>
      {selected ? (
        <Ionicons name="checkmark-circle" size={22} color={theme.accent} />
      ) : (
        <Ionicons name="ellipse-outline" size={22} color={theme.ink[500]} />
      )}
      <Divider edge="bottom" />
    </PressableScale>
  );
}
