import { View } from 'react-native';

/** A single hairline section divider. */
export function Lanes({ className = '' }: { className?: string }) {
  return <View className={`h-px bg-hairline ${className}`} accessibilityElementsHidden />;
}

/** Minimal progress bar: a thin grey track with the covered part in the brand color. */
export function LaneProgress({ value, label }: { value: number; label?: string }) {
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: percent }}
    >
      <View className="h-1 overflow-hidden rounded-full bg-ink-700">
        <View
          className="h-1 rounded-full bg-bolt-500"
          style={{ width: `${Math.max(percent, 2)}%` }}
        />
      </View>
    </View>
  );
}
