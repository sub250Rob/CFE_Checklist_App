import { StyleSheet } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { GOLD } from '../theme';
import { Drawing } from './Drawing';

/** From the launch pad, up and down the survey passes, and back to the pad. */
const ROUTE = 'M31 65 L62 16 H296 Q306 16 306 25 T296 34 H88 Q78 34 78 43 T88 52 H296 Q306 52 306 61 T296 70 H40';

/** The dashed flight path above the timer. */
export function FlightPath() {
  return (
    <Drawing style={styles.path}>
      <Svg testID="flight path" width="100%" height="100%" viewBox="0 0 320 92" fill="none" stroke={GOLD} strokeWidth={1.5}>
        <Path d={ROUTE} strokeDasharray="7 5" />
        <Circle cx={24} cy={76} r={12} />
        <Path d="M20 71V81M28 71V81M20 76H28" />
      </Svg>
    </Drawing>
  );
}

const styles = StyleSheet.create({ path: { width: '100%', aspectRatio: 320 / 92 } });
