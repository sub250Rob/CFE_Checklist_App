import type { ReactNode, Ref } from 'react';
import { createContext, useCallback, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import type { HostInstance, ScrollViewInstance } from 'react-native';
import { Keyboard, ScrollView, StyleSheet, View } from 'react-native';

import type { Span } from '../scrolling';
import { scrollToRow, scrollToShow } from '../scrolling';

/** How a field tells its page where typing happens. */
export interface Typing {
  start(field: HostInstance | null): void;
  stop(): void;
  /** The field changed size, as a note does when it gets longer. */
  moved(): void;
}

export const TypingContext = createContext<Typing>({ start() {}, stop() {}, moved() {} });

export interface PageHandle {
  showRow(top: number): void;
}

/** A tab's scrolling page. It keeps the field being typed in above the keyboard. */
export function Page({ children, ref }: { children: ReactNode; ref?: Ref<PageHandle> }) {
  const scroller = useRef<ScrollViewInstance>(null);
  const content = useRef<HostInstance>(null);
  const field = useRef<HostInstance | null>(null);
  const inView = useRef<Span>({ top: 0, height: 0 });
  /** How much of the page the keyboard covers. Always 0 on Android, where the page gets shorter instead. */
  const covered = useRef(0);

  const showField = useCallback(() => {
    if (field.current === null || content.current === null) return;
    field.current.measureLayout(content.current, (_x, top, _width, height) => {
      const y = scrollToShow({ top, height }, { top: inView.current.top, height: inView.current.height - covered.current });
      if (y !== null) scroller.current?.scrollTo({ y });
    });
  }, []);

  // Only the iPhone sends these two events.
  useEffect(() => {
    const opens = Keyboard.addListener('keyboardWillShow', ({ endCoordinates }) => {
      scroller.current?.measureInWindow((_x, top, _width, height) => {
        covered.current = Math.max(0, top + height - endCoordinates.screenY);
        showField();
      });
    });
    const closes = Keyboard.addListener('keyboardWillHide', () => void (covered.current = 0));
    return () => {
      opens.remove();
      closes.remove();
    };
  }, [showField]);

  const typing = useMemo<Typing>(
    () => ({
      start(started) {
        field.current = started;
        showField();
      },
      stop: () => void (field.current = null),
      moved: showField,
    }),
    [showField],
  );
  useImperativeHandle(ref, () => ({ showRow: (top) => scroller.current?.scrollTo({ y: scrollToRow(top) }) }), []);

  return (
    <TypingContext.Provider value={typing}>
      <ScrollView
        testID="page"
        ref={scroller}
        // The iPhone makes room for the keyboard itself. If the page got shorter instead, as on Android,
        // React Native would stop the scroll at the old end of the page and leave a low field covered.
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        scrollEventThrottle={16}
        onScroll={(event) => void (inView.current.top = event.nativeEvent.contentOffset.y)}
        // On Android the page gets shorter when the keyboard opens.
        onLayout={(event) => {
          inView.current.height = event.nativeEvent.layout.height;
          showField();
        }}
      >
        <View ref={content} style={styles.content}>
          {children}
        </View>
      </ScrollView>
    </TypingContext.Provider>
  );
}

const styles = StyleSheet.create({ content: { padding: 16, gap: 8 } });
