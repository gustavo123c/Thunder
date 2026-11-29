import { Text } from 'react-native';

/** "Thunder" wordmark as the editorial title of the tab screens that have no other title. */
export function BrandHeader() {
  return (
    <Text
      accessibilityRole="header"
      className="font-display text-[30px] leading-[36px] tracking-[-0.8px] text-ink-50"
    >
      Thunder
    </Text>
  );
}
