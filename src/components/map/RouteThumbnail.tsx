import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';

import { type Position, projectToBox } from '@/domain/geo/geojson';
import { useThemeColors } from '@/theme/theme';
import { mapColors } from '@/theme/tokens';

type RouteThumbnailProps = {
  positions: readonly Position[];
  width: number;
  height: number;
  /** Corner radius (default 16). */
  radius?: number;
};

/**
 * Route drawn as SVG — no map tiles, no network. Cheap enough for long lists (feed,
 * history) where one native map per row would be far too heavy.
 */
export function RouteThumbnail({ positions, width, height, radius = 16 }: RouteThumbnailProps) {
  const theme = useThemeColors();
  const small = width < 120;
  const points = useMemo(
    () => projectToBox(positions, width, height, small ? 8 : 12),
    [positions, width, height, small],
  );

  const first = points[0];
  const last = points[points.length - 1];

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="items-center justify-center overflow-hidden bg-ink-700"
      style={{ width, height, borderRadius: radius }}
    >
      <Svg width={width} height={height} style={{ position: 'absolute' }}>
        {points.length >= 2 && first && last ? (
          <>
            <Polyline
              points={points.map(([x, y]) => `${x},${y}`).join(' ')}
              fill="none"
              stroke={mapColors.route}
              strokeWidth={small ? 2.5 : 3.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Circle cx={first[0]} cy={first[1]} r={small ? 3 : 4.5} fill={mapColors.start} />
            <Circle cx={last[0]} cy={last[1]} r={small ? 3 : 4.5} fill={mapColors.finish} />
          </>
        ) : null}
      </Svg>
      {points.length >= 2 ? null : (
        // No GPS track: a crossed-out pin keeps every card the same shape.
        <View className="items-center justify-center">
          <Ionicons name="location-outline" size={small ? 22 : 30} color={theme.ink[500]} />
          <View
            className="absolute h-[2px] bg-ink-500"
            style={{ width: small ? 30 : 42, transform: [{ rotate: '-45deg' }] }}
          />
        </View>
      )}
    </View>
  );
}
