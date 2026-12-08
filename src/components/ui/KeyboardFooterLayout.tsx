import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  Keyboard,
  type KeyboardEvent,
  LayoutAnimation,
  Platform,
  ScrollView,
  type ScrollViewInstance,
  TextInput,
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
/** Space kept around a focused field when it is scrolled into view. */
const FIELD_MARGIN = 16;
/** Wait for the keyboard animation / layout before measuring the focused field. */
const SETTLE_MS = Platform.OS === 'ios' ? 280 : 80;

export type Measurable = {
  measureInWindow?: (
    callback: (x: number, y: number, width: number, height: number) => void,
  ) => void;
};

type EnsureVisible = (box?: Measurable | null) => void;

/** Lets fields inside the layout ask to be scrolled into view when focused. */
const EnsureVisibleContext = createContext<EnsureVisible | null>(null);

function noop() {}

/**
 * Called by `TextField` on focus with its whole box (input, border, hint); a no-op outside
 * `KeyboardFooterLayout`.
 */
export function useEnsureFocusedVisible(): EnsureVisible {
  return useContext(EnsureVisibleContext) ?? noop;
}

/**
 * Screen body with a footer that is never hidden: it sits above the home indicator and, while
 * the keyboard is open, right above the keyboard; the focused field is scrolled into the space
 * left. Taps outside the fields close the keyboard.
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
  const viewport = useRef<ViewInstance>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const content = useRef<ViewInstance>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusedBox = useRef<Measurable | null>(null);
  const [covered, setCovered] = useState(0);

  const ensureFocusedVisible = useCallback((box?: Measurable | null) => {
    if (box !== undefined) focusedBox.current = box;
    if (settleTimer.current) clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => {
      // react-native-web only has the older `currentlyFocusedField`.
      const state = TextInput.State as {
        currentlyFocusedInput?: () => unknown;
        currentlyFocusedField?: () => unknown;
      };
      // The field's whole box (label, border, hint) when it reported one, else the input.
      const field =
        focusedBox.current ??
        ((state.currentlyFocusedInput?.() ?? state.currentlyFocusedField?.()) as
          Measurable | null | undefined);
      const area = viewport.current;
      const inner = content.current;
      if (!field?.measureInWindow || !area || !inner) return;
      area.measureInWindow((_ax, areaY, _aw, areaHeight) => {
        // The current offset is read from the layout, not from scroll events (which can lag).
        inner.measureInWindow((_cx, contentY) => {
          field.measureInWindow?.((_fx, fieldY, _fw, fieldHeight) => {
            const below = fieldY + fieldHeight + FIELD_MARGIN - (areaY + areaHeight);
            const above = areaY + FIELD_MARGIN - fieldY;
            const delta = below > 0 ? below : above > 0 ? -above : 0;
            if (delta === 0) return;
            const offset = areaY - contentY;
            scroll.current?.scrollTo({ y: Math.max(0, offset + delta), animated: true });
          });
        });
      });
    }, SETTLE_MS);
  }, []);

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
        ensureFocusedVisible();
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
      if (settleTimer.current) clearTimeout(settleTimer.current);
    };
  }, [ensureFocusedVisible]);

  const bottom = covered > 0 ? covered + FOOTER_GAP : insets.bottom + FOOTER_GAP + 4;

  return (
    <EnsureVisibleContext.Provider value={ensureFocusedVisible}>
      <View ref={root} className="flex-1" style={{ paddingBottom: bottom }}>
        <View ref={viewport} className="flex-1">
          <ScrollView
            ref={scroll}
            className="flex-1"
            contentContainerClassName="flex-grow"
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            showsVerticalScrollIndicator={false}
          >
            <View ref={content} className={`flex-grow ${contentClassName}`}>
              {children}
            </View>
          </ScrollView>
        </View>
        <View testID="keyboard-footer" className="gap-3 pt-3">
          {footer}
        </View>
      </View>
    </EnsureVisibleContext.Provider>
  );
}
