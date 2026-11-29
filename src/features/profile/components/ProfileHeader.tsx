import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Avatar } from '@/components/ui/Avatar';
import type { Profile } from '@/domain/types/profile';
import { useThemeColors } from '@/theme/theme';

import { LEVEL_COPY } from '../labels';

type IconName = keyof typeof Ionicons.glyphMap;

function IconButton({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  const theme = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      className="h-10 w-10 items-center justify-center rounded-full active:bg-ink-700"
    >
      <Ionicons name={icon} size={22} color={theme.ink[50]} />
    </Pressable>
  );
}

type ProfileHeaderProps = {
  profile: Profile;
  /** Replaces the plain avatar (e.g. an editable avatar). */
  avatarSlot?: ReactNode;
};

/** Open athlete header: quiet top actions, avatar beside a large name, edit link. */
export function ProfileHeader({ profile, avatarSlot }: ProfileHeaderProps) {
  const name = profile.fullName ?? profile.username;

  return (
    <View className="gap-6">
      <View className="flex-row items-center justify-end gap-1">
        <IconButton icon="help-circle-outline" label="Ajuda" onPress={() => router.push('/help')} />
        <IconButton
          icon="settings-outline"
          label="Configurações"
          onPress={() => router.push('/settings')}
        />
      </View>

      <View className="flex-row items-center gap-5">
        {avatarSlot ?? <Avatar name={name} imageUrl={profile.avatarUrl} size={80} />}
        <View className="flex-1 gap-1">
          <Text
            className="font-display text-[26px] leading-[31px] tracking-[-0.5px] text-ink-50"
            numberOfLines={2}
          >
            {name}
          </Text>
          <Text className="text-sm text-ink-400" numberOfLines={1}>
            {[
              profile.username ? `@${profile.username}` : null,
              profile.level ? LEVEL_COPY[profile.level].title : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Editar perfil"
            hitSlop={8}
            onPress={() => router.push('/profile/edit')}
            className="mt-1 self-start active:opacity-60"
          >
            <Text className="text-sm font-semibold text-accent">Editar perfil</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
