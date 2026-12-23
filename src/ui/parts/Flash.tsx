import { useEffect, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';

import { RED } from '../theme';

/** A brief red flash around whatever holds it. `onDone` must stay the same function between renders. */
export function Flash({ id, onDone }: { id: string; onDone: () => void }) {
  const [opacity] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const fade = (toValue: number, duration: number) => Animated.timing(opacity, { toValue, duration, useNativeDriver: true });
    // The first pause lets the scroll arrive.
    const flash = Animated.sequence([Animated.delay(200), fade(1, 120), Animated.delay(450), fade(0, 500)]);
    flash.start(({ finished }) => {
      if (finished) onDone();
    });
    return () => flash.stop();
  }, [opacity, onDone]);
  return <Animated.View testID={`flash ${id}`} pointerEvents="none" style={[styles.flash, { opacity }]} />;
}

const styles = StyleSheet.create({
  flash: { position: 'absolute', top: -2, bottom: -2, left: -2, right: -2, borderWidth: 5, borderColor: RED },
});
