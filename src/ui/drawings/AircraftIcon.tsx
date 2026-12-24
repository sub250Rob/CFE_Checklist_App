import type { ReactNode } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import type { VehicleId } from '../../core/types';
import { Drawing } from './Drawing';

const SIZE = 44;

/** Circles the size of the propellers. */
function Props({ at, r }: { at: [number, number][]; r: number }) {
  return at.map(([cx, cy]) => <Circle key={`${cx} ${cy}`} cx={cx} cy={cy} r={r} />);
}

/** Line drawings from above, nose up, in a 48 by 48 space. The two planes follow Rob's photos (O18). */
const SHAPES: Record<VehicleId, ReactNode> = {
  // Slim body, arms in an X, two batteries at the back, camera at the front.
  m300: (
    <>
      <Rect x={19} y={15} width={10} height={18} rx={3} />
      <Path d="M19 18L10 10M29 18L38 10M19 30L10 38M29 30L38 38" />
      <Props at={[[10, 10], [38, 10], [10, 38], [38, 38]]} r={8} />
      <Rect x={20} y={33} width={3.5} height={6} />
      <Rect x={24.5} y={33} width={3.5} height={6} />
      <Circle cx={24} cy={12} r={2.5} />
    </>
  ),
  // Nose propeller, straight wing, lift propellers on two short booms, tail on the body.
  striver_mini: (
    <>
      <Path d="M18 5H30" />
      <Path d="M24 5Q27 7 27 13V16H42Q44 16 44 19V23H27L25.5 38H33Q34 38 34 40V44H14V40Q14 38 15 38H22.5L21 23H4V19Q4 16 6 16H21V13Q21 7 24 5Z" />
      <Path d="M24 37V44M14 16V10M14 23V28M34 16V10M34 23V28" />
      <Props at={[[14, 7], [34, 7], [14, 31], [34, 31]]} r={3.5} />
    </>
  ),
  // Long tapered wing, short body with a propeller behind it, two booms that carry the wide tail.
  e400: (
    <>
      <Path d="M24 6Q27 7 27 12V16L47 18V21L27 23V27Q26 30 24 30Q22 30 21 27V23L1 21V18L21 16V12Q21 7 24 6Z" />
      <Path d="M20 31.5H28" />
      <Path d="M15 16.6V12M33 16.6V12M15 22.4V38M33 22.4V38" />
      <Path d="M11 38H37L35 43H13Z" />
      <Props at={[[15, 9], [33, 9], [15, 29], [33, 29]]} r={3.2} />
    </>
  ),
  // A plain X frame with a square centre plate.
  custom: (
    <>
      <Rect x={18} y={18} width={12} height={12} />
      <Path d="M18 18L10 10M30 18L38 10M18 30L10 38M30 30L38 38" />
      <Props at={[[10, 10], [38, 10], [10, 38], [38, 38]]} r={7} />
    </>
  ),
};

export function AircraftIcon({ id, color }: { id: VehicleId; color: string }) {
  return (
    <Drawing>
      <Svg testID={`icon ${id}`} width={SIZE} height={SIZE} viewBox="0 0 48 48" fill="none" stroke={color} strokeWidth={1.3}>
        {SHAPES[id]}
      </Svg>
    </Drawing>
  );
}
