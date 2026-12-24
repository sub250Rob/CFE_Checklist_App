import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { View } from 'react-native';

/** Holds a drawing. It is decoration, so screen readers skip it and taps go through it. */
export function Drawing({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={style}>
      {children}
    </View>
  );
}
