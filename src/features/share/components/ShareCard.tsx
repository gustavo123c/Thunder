import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { type ComponentRef, forwardRef, useMemo } from 'react';
import { Image, StyleSheet, Text, type TextStyle, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';

import { projectToBox } from '@/domain/geo/geojson';
import { hasRecordedDistance } from '@/domain/metrics/recorded-distance';
import { FINAL_FRAME, truncatePolyline, type VideoFrame } from '@/domain/share/route-video';
import { formatDecimal, formatDuration, formatPaceTrack, formatRunStamp } from '@/lib/format';

import type { ShareCardData } from '../share-card.store';
import { CARD_SIZE, type ShareFormat, type ShareTheme } from '../themes';

/** The captured view (for react-native-view-shot). */
export type ShareCardHandle = ComponentRef<typeof View>;

type ShareCardProps = {
  card: ShareCardData;
  format: ShareFormat;
  theme: ShareTheme;
  /** Background photo for the photo theme. */
  photoUri?: string | null;
  /** Animation state for the route video; the still card is the final frame. */
  frame?: VideoFrame;
};

const SHADOW: TextStyle = {
  textShadowColor: 'rgba(0,0,0,0.45)',
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 8,
};
const TABULAR: TextStyle = { fontVariant: ['tabular-nums'] };
const ROUTE_BOX = {
  story: { width: 304, height: 250 },
  feed: { width: 132, height: 132 },
} as const;

/**
 * The image that gets shared: distance, time, pace, route and the workout, with the
 * Thunder mark. Laid out at 360 pt wide and exported at 1080 px (3×), so every size here
 * is a third of the final pixels. Fixed colors: it must look the same in any app theme.
 */
export const ShareCard = forwardRef<ShareCardHandle, ShareCardProps>(function ShareCard(
  { card, format, theme, photoUri, frame = FINAL_FRAME },
  ref,
) {
  const size = CARD_SIZE[format];
  const story = format === 'story';
  const shadow = theme.shadow ? SHADOW : undefined;
  const recorded = hasRecordedDistance(card.distanceM);
  const pace = recorded && card.movingTimeS > 0 ? card.movingTimeS / (card.distanceM / 1000) : null;
  const routeBox = ROUTE_BOX[format];
  const showRoute = card.route.length > 1;

  return (
    <View
      ref={ref}
      collapsable={false}
      testID="share-card"
      style={{ width: size.width, height: size.height, overflow: 'hidden' }}
    >
      <Background theme={theme} photoUri={photoUri} />

      {/* The bolt as a large watermark: brand without words. */}
      {theme.gradient ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            right: -70,
            top: story ? 120 : 40,
            opacity: theme.id === 'light' ? 0.06 : 0.1,
            transform: [{ rotate: '-12deg' }],
          }}
        >
          <Ionicons
            name="flash"
            size={story ? 380 : 300}
            color={theme.id === 'night' ? '#FC4C02' : theme.text}
          />
        </View>
      ) : null}

      <View style={{ flex: 1, padding: 26, justifyContent: 'space-between' }}>
        <View style={{ gap: 14 }}>
          <View
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
          >
            <Wordmark theme={theme} />
            <Text
              className="font-mono-medium"
              style={[{ fontSize: 10, letterSpacing: 1, color: theme.muted }, shadow]}
            >
              {formatRunStamp(card.startedAt).toUpperCase()}
            </Text>
          </View>
          {card.workoutLabel ? (
            <View
              style={{
                alignSelf: 'flex-start',
                backgroundColor: theme.pill,
                borderRadius: 999,
                paddingHorizontal: 12,
                paddingVertical: 6,
              }}
            >
              <Text
                className="font-mono"
                style={[{ fontSize: 13, color: theme.text }, shadow]}
                numberOfLines={1}
              >
                {card.workoutLabel}
              </Text>
            </View>
          ) : null}
        </View>

        {story && showRoute ? (
          <View style={{ alignItems: 'center' }}>
            <RouteLine
              route={card.route}
              box={routeBox}
              color={theme.accent}
              progress={frame.route}
            />
          </View>
        ) : null}

        <View style={{ gap: 14 }}>
          {card.badges.slice(0, 2).map((badge) => (
            <View
              key={badge}
              style={{
                alignSelf: 'flex-start',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: theme.pill,
                borderRadius: 999,
                paddingHorizontal: 10,
                paddingVertical: 5,
              }}
            >
              <Ionicons
                name={badge.startsWith('Medalha') ? 'medal' : 'trophy'}
                size={12}
                color={theme.id === 'storm' ? theme.text : '#FC4C02'}
              />
              <Text style={[{ fontSize: 12, fontWeight: '600', color: theme.text }, shadow]}>
                {badge}
              </Text>
            </View>
          ))}

          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                <Text
                  testID="share-card-distance"
                  className="font-mono-heavy"
                  style={[
                    {
                      fontSize: story ? 88 : 72,
                      lineHeight: story ? 92 : 76,
                      letterSpacing: -4,
                      color: theme.text,
                    },
                    TABULAR,
                    shadow,
                  ]}
                >
                  {formatDecimal(recorded ? (card.distanceM / 1000) * frame.distance : 0, 2)}
                </Text>
                <Text className="font-mono" style={[{ fontSize: 22, color: theme.text }, shadow]}>
                  km
                </Text>
              </View>
            </View>
            {!story && showRoute ? (
              <RouteLine
                route={card.route}
                box={routeBox}
                color={theme.accent}
                progress={frame.route}
              />
            ) : null}
          </View>

          <View
            style={{
              flexDirection: 'row',
              gap: 28,
              paddingTop: 14,
              borderTopWidth: StyleSheet.hairlineWidth * 2,
              borderTopColor:
                theme.id === 'light' ? 'rgba(18,18,18,0.12)' : 'rgba(255,255,255,0.3)',
            }}
          >
            <Stat
              label="Tempo"
              value={formatDuration(Math.round(card.movingTimeS * frame.time))}
              theme={theme}
            />
            <Stat
              label="Pace médio"
              value={`${formatPaceTrack(pace)} /km`}
              theme={theme}
              opacity={frame.pace}
            />
          </View>
        </View>
      </View>
    </View>
  );
});

function Background({ theme, photoUri }: { theme: ShareTheme; photoUri?: string | null }) {
  if (theme.gradient) {
    return (
      <LinearGradient
        colors={theme.gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
    );
  }
  if (theme.id !== 'photo') return null; // sticker: transparent
  return (
    <>
      {photoUri ? (
        <Image
          testID="share-card-photo"
          source={{ uri: photoUri }}
          resizeMode="cover"
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <LinearGradient colors={['#3A3D45', '#16171B']} style={StyleSheet.absoluteFill} />
      )}
      {/* Darkens the top and bottom so the numbers stay readable on any photo. */}
      <LinearGradient
        colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.05)', 'rgba(0,0,0,0.7)']}
        locations={[0, 0.25, 0.5, 1]}
        style={StyleSheet.absoluteFill}
      />
    </>
  );
}

function Wordmark({ theme }: { theme: ShareTheme }) {
  const onOrange = theme.id === 'storm' || theme.shadow;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
      <View
        style={{
          width: 26,
          height: 26,
          borderRadius: 13,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: onOrange ? '#FFFFFF' : '#FC4C02',
        }}
      >
        <Ionicons name="flash" size={15} color={onOrange ? '#FC4C02' : '#FFFFFF'} />
      </View>
      <Text
        className="font-display"
        style={[
          { fontSize: 16, letterSpacing: 2.4, color: theme.text },
          theme.shadow ? SHADOW : undefined,
        ]}
      >
        THUNDER
      </Text>
    </View>
  );
}

function Stat({
  label,
  value,
  theme,
  opacity = 1,
}: {
  label: string;
  value: string;
  theme: ShareTheme;
  opacity?: number;
}) {
  const shadow = theme.shadow ? SHADOW : undefined;
  return (
    <View style={{ gap: 2, opacity }}>
      <Text
        className="font-mono"
        style={[{ fontSize: 24, letterSpacing: -0.5, color: theme.text }, TABULAR, shadow]}
      >
        {value}
      </Text>
      <Text
        className="font-mono-medium"
        style={[{ fontSize: 10, letterSpacing: 1.2, color: theme.muted }, shadow]}
      >
        {label.toUpperCase()}
      </Text>
    </View>
  );
}

function RouteLine({
  route,
  box,
  color,
  progress,
}: {
  route: ShareCardData['route'];
  box: { width: number; height: number };
  color: string;
  /** Share of the route drawn (route video); 1 draws it all. */
  progress: number;
}) {
  const projected = useMemo(() => projectToBox(route, box.width, box.height, 8), [route, box]);
  const points = progress >= 1 ? projected : truncatePolyline(projected, progress);
  const first = points[0];
  const last = points[points.length - 1];
  return (
    <Svg width={box.width} height={box.height}>
      <Polyline
        points={points.map(([x, y]) => `${x},${y}`).join(' ')}
        fill="none"
        stroke={color}
        strokeWidth={box.width > 200 ? 5 : 3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {first ? <Circle cx={first[0]} cy={first[1]} r={4} fill={color} opacity={0.6} /> : null}
      {last ? <Circle cx={last[0]} cy={last[1]} r={5.5} fill={color} /> : null}
    </Svg>
  );
}
