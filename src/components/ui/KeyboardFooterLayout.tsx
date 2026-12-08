import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  type KeyboardEvent,
  LayoutAnimation,
  Platform,
  ScrollView,
  View,
  type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type KeyboardFooterLayoutProps = {
  /** Scrollable content (fields, text). */
  children: ReactNode;
  /** Always visible under the content: the main button, a form message, a link. */
  footer: ReactNode;
  /** Classes for the scroll content (gap, padding). */
  contentClassName?: string;
};

/** Space kept between the footer and the keyboard or the bottom edge. */
const FOOTER_GAP = 12;

/**
 * Screen body with a footer that is never hidden: it sits above the home indicator and, while
 * the keyboard is open, right above the keyboard. Taps outside the fields close the keyboard.
 *
 * It measures how much of this view the keyboard covers instead of relying on
 * KeyboardAvoidingView, which does nothing on Android (behavior undefined) and, with
 * edge-to-edge, the window is no longer resized for the keyboard, so footers ended up behind it.
 */
export function KeyboardFooterLayout({
  children,
  footer,
  contentClassName = 'gap-8 py-8',
}: KeyboardFooterLayoutProps) {
  const insets = useSafeAreaInsets();
  const root = useRef<ViewInstance>(null);
  const [covered, setCovered] = useState(0);

  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const animate = (event?: KeyboardEvent) => {
      if (!ios) return;
      LayoutAnimation.configureNext({
        duration: event?.duration || 250,
        update: { type: LayoutAnimation.Types.keyboard },
      });
    };
    const onShow = (event: KeyboardEvent) => {
      const keyboardTop = event.endCoordinates.screenY;
      const node = root.current;
      if (!node) return;
      node.measureInWindow((_x, y, _width, height) => {
        animate(event);
        setCovered(Math.max(0, y + height - keyboardTop));
      });
    };
    const onHide = (event: KeyboardEvent) => {
      animate(event);
      setCovered(0);
    };
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', onShow);
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', onHide);
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const bottom = covered > 0 ? covered + FOOTER_GAP : insets.bottom + FOOTER_GAP + 4;

  return (
    <View ref={root} className="flex-1" style={{ paddingBottom: bottom }}>
      <ScrollView
        className="flex-1"
        contentContainerClassName={`flex-grow ${contentClassName}`}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
      <View testID="keyboard-footer" className="gap-3 pt-3">
        {footer}
      </View>
    </View>
  );
}
