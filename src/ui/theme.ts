import { Platform } from 'react-native';

/** The only three colours in the app. Never put cream on gold: it is too hard to read. */
export const NAVY = '#0B1F3A';
export const CREAM = '#F5EDD8';
export const GOLD = '#C9A24B';

/** The one exception (D29): the flash on the first missing row after a refused Save. */
export const RED = '#FF3B30';

export const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

/** Disabled controls fade instead of changing colour. */
export const DIMMED = 0.45;

/** Big enough for gloves. */
export const TAP_HEIGHT = 56;
export const NOTE_WIDTH = 76;
