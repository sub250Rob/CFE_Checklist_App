import type { ReactNode, Ref } from 'react';
import { createContext, useCallback, useImperativeHandle, useMemo, useRef } from 'react';
import type { HostInstance, ScrollViewInstance } from 'react-native';
import { ScrollView, StyleSheet, View } from 'react-native';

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

  const showField = useCallback(() => {
    if (field.current === null || content.current === null) return;
    field.current.measureLayout(content.current, (_x, top, _width, height) => {
      const y = scrollToShow({ top, height }, inView.current);
      if (y !== null) scroller.current?.scrollTo({ y });
    });
  }, []);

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
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        scrollEventThrottle={16}
        onScroll={(event) => void (inView.current.top = event.nativeEvent.contentOffset.y)}
        // The page gets shorter when the keyboard opens.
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
