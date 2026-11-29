import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemeScope } from '@/theme/AppThemeProvider';

type InfoSheetProps = {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
};

/** Bottom sheet for details kept off the main workout sheet (instructions, adaptations, notes). */
export function InfoSheet({ visible, title, onClose, children }: InfoSheetProps) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <ThemeScope>
        <Pressable accessibilityLabel="Fechar" className="flex-1 bg-black/40" onPress={onClose} />
        <SafeAreaView edges={['bottom']} className="max-h-[75%] rounded-t-[28px] bg-ink-800">
          <View className="mt-2.5 h-1 w-10 self-center rounded-full bg-ink-600" />
          <View className="flex-row items-center justify-between px-6 pb-2 pt-4">
            <Text accessibilityRole="header" className="flex-1 text-lg font-semibold text-ink-50">
              {title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fechar"
              hitSlop={10}
              onPress={onClose}
              className="active:opacity-60"
            >
              <Text className="text-[15px] font-semibold text-accent">Fechar</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerClassName="gap-4 px-6 pb-6 pt-2">{children}</ScrollView>
        </SafeAreaView>
      </ThemeScope>
    </Modal>
  );
}
