import Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactNode, useCallback, useMemo, useState } from 'react';
import { PanResponder, View } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { Divider } from '@/components/ui/Divider';
import { haptic } from '@/components/ui/PressableScale';
import { duration as motionDuration, useReduceMotion } from '@/theme/motion';
import { useThemeColors } from '@/theme/theme';

/** Every row has this height, so the drop position is the finger offset in rows. */
export const ROW_HEIGHT = 60;

type DraggableListProps<T> = {
  items: readonly T[];
  keyOf: (item: T) => string;
  /** Shows the drag handles. */
  enabled: boolean;
  renderRow: (item: T, index: number) => ReactNode;
  /** Label read for each handle ("Rodagem, ter 9"). */
  labelOf: (item: T) => string;
  onReorder: (from: number, to: number) => void;
  /** True while a row is held: the parent scroll view should stop scrolling. */
  onDragging?: (dragging: boolean) => void;
};

type Drag = { from: number; to: number };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * A list whose rows are reordered by dragging the handle on the right (or with the screen
 * reader's "move up/down" actions). Rows in between slide to make room.
 */
export function DraggableList<T>({
  items,
  keyOf,
  enabled,
  renderRow,
  labelOf,
  onReorder,
  onDragging,
}: DraggableListProps<T>) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const dy = useSharedValue(0);
  const count = items.length;

  const start = useCallback(
    (index: number) => {
      dy.set(0);
      setDrag({ from: index, to: index });
      onDragging?.(true);
      haptic('light');
    },
    [dy, onDragging],
  );

  const move = useCallback(
    (index: number, offset: number) => {
      dy.set(offset);
      const to = clamp(index + Math.round(offset / ROW_HEIGHT), 0, count - 1);
      setDrag((prev) => {
        if (!prev || prev.to === to) return prev;
        haptic('selection');
        return { ...prev, to };
      });
    },
    [count, dy],
  );

  const end = useCallback(
    (index: number, offset: number) => {
      const to = clamp(index + Math.round(offset / ROW_HEIGHT), 0, count - 1);
      dy.set(0);
      setDrag(null);
      onDragging?.(false);
      if (to !== index) onReorder(index, to);
    },
    [count, dy, onDragging, onReorder],
  );

  return (
    <View>
      {items.map((item, index) => {
        let shift = 0;
        if (drag && index !== drag.from) {
          if (drag.from < drag.to && index > drag.from && index <= drag.to) shift = -ROW_HEIGHT;
          if (drag.from > drag.to && index >= drag.to && index < drag.from) shift = ROW_HEIGHT;
        }
        return (
          <DraggableRow
            key={keyOf(item)}
            index={index}
            count={count}
            held={drag?.from === index}
            shift={shift}
            dy={dy}
            enabled={enabled}
            label={labelOf(item)}
            onStart={start}
            onMove={move}
            onEnd={end}
            onStep={(delta) => onReorder(index, index + delta)}
          >
            {renderRow(item, index)}
          </DraggableRow>
        );
      })}
    </View>
  );
}

function DraggableRow({
  index,
  count,
  held,
  shift,
  dy,
  enabled,
  label,
  onStart,
  onMove,
  onEnd,
  onStep,
  children,
}: {
  index: number;
  count: number;
  held: boolean;
  shift: number;
  dy: SharedValue<number>;
  enabled: boolean;
  label: string;
  onStart: (index: number) => void;
  onMove: (index: number, offset: number) => void;
  onEnd: (index: number, offset: number) => void;
  onStep: (delta: -1 | 1) => void;
  children: ReactNode;
}) {
  const theme = useThemeColors();
  const reduceMotion = useReduceMotion();
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => onStart(index),
        onPanResponderMove: (_, gesture) => onMove(index, gesture.dy),
        onPanResponderRelease: (_, gesture) => onEnd(index, gesture.dy),
        onPanResponderTerminate: (_, gesture) => onEnd(index, gesture.dy),
      }),
    [index, onStart, onMove, onEnd],
  );

  const style = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: held
          ? dy.get()
          : reduceMotion
            ? shift
            : withTiming(shift, { duration: motionDuration.fast }),
      },
    ],
    zIndex: held ? 10 : 0,
  }));

  const actions = [
    ...(index > 0 ? [{ name: 'moveUp', label: 'Mover para cima' }] : []),
    ...(index < count - 1 ? [{ name: 'moveDown', label: 'Mover para baixo' }] : []),
  ];

  return (
    <Animated.View style={[style, held ? { elevation: 6 } : null]}>
      <View
        className={`flex-row items-center ${held ? 'rounded-xl bg-ink-800' : ''}`}
        style={[
          { height: ROW_HEIGHT },
          held
            ? {
                shadowColor: '#000',
                shadowOpacity: 0.12,
                shadowRadius: 12,
                shadowOffset: { width: 0, height: 4 },
              }
            : null,
        ]}
      >
        <View className="flex-1">{children}</View>
        {enabled ? (
          <View
            {...responder.panHandlers}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={`Reordenar ${label}`}
            accessibilityHint="Arraste para mudar a ordem da semana"
            accessibilityActions={actions}
            onAccessibilityAction={(event) =>
              onStep(event.nativeEvent.actionName === 'moveUp' ? -1 : 1)
            }
            testID={`drag-${index}`}
            className="h-full w-12 items-center justify-center"
          >
            <Ionicons name="reorder-three" size={24} color={theme.ink[400]} />
          </View>
        ) : null}
        {held ? null : <Divider edge="bottom" />}
      </View>
    </Animated.View>
  );
}
