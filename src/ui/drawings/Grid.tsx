import { StyleSheet } from 'react-native';
import Svg, { Defs, Path, Pattern, Rect } from 'react-native-svg';

import { CREAM } from '../theme';
import { Drawing } from './Drawing';

const STEP = 24;

/** The faint grid behind every tab. */
export function Grid() {
  return (
    <Drawing style={StyleSheet.absoluteFill}>
      <Svg testID="grid" width="100%" height="100%" opacity={0.06}>
        <Defs>
          <Pattern id="square" width={STEP} height={STEP} patternUnits="userSpaceOnUse">
            <Path d={`M${STEP} 0H0V${STEP}`} stroke={CREAM} strokeWidth={1} fill="none" />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#square)" />
      </Svg>
    </Drawing>
  );
}
