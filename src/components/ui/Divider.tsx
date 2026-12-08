import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { View } from 'react-native';

/**
 * The 1 px hairline between rows and sections, drawn as a filled view.
 *
 * Lists never use one-sided borders (`border-b border-hairline`): `border-hairline` sets the
 * color of all four sides and iOS draws partial borders from a stretched image, which showed
 * faint side edges around list rows. A plain 1 px view has no sides to leak.
 */
export function Divider({
  edge,
  className = '',
}: {
  /** Pins the line to the top or bottom edge of its parent, outside the flow (and its gap). */
  edge?: 'top' | 'bottom';
  className?: string;
}) {
  const position =
    edge === 'top'
      ? 'absolute left-0 right-0 top-0'
      : edge === 'bottom'
        ? 'absolute bottom-0 left-0 right-0'
        : '';
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      className={`h-px bg-hairline ${position} ${className}`}
    />
  );
}

/** Rows separated by hairlines, with a hairline above the first and below the last. */
export function DividedList({
  children,
  top = true,
  bottom = true,
  className,
}: {
  children: ReactNode;
  top?: boolean;
  bottom?: boolean;
  className?: string;
}) {
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View className={className}>
      {top && rows.length > 0 ? <Divider /> : null}
      {rows.map((row, index) => (
        <Fragment key={row.key ?? index}>
          {index > 0 ? <Divider /> : null}
          {row}
        </Fragment>
      ))}
      {bottom && rows.length > 0 ? <Divider /> : null}
    </View>
  );
}
