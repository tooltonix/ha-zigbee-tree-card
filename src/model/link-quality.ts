export type LinkLevel = 'good' | 'weak' | 'poor' | 'unknown';

export interface Thresholds {
  good: number;
  weak: number;
}

export const DEFAULT_THRESHOLDS: Thresholds = { good: 100, weak: 30 };

const STRONG = 150;

const isKnown = (lqi: number | null): lqi is number =>
  lqi !== null && Number.isFinite(lqi) && lqi > 0;

export function linkLevel(lqi: number | null, thresholds = DEFAULT_THRESHOLDS): LinkLevel {
  if (!isKnown(lqi)) return 'unknown';
  if (lqi >= thresholds.good) return 'good';
  return lqi >= thresholds.weak ? 'weak' : 'poor';
}

/** Number of filled signal bars, 0 to 4. */
export function linkBars(lqi: number | null, thresholds = DEFAULT_THRESHOLDS): number {
  const level = linkLevel(lqi, thresholds);
  if (level === 'unknown') return 0;
  if (level === 'poor') return 1;
  if (level === 'weak') return 2;
  return (lqi as number) >= Math.max(STRONG, thresholds.good) ? 4 : 3;
}

/**
 * Cost of a link from 1 (strong) to 7 (poor), modelled on Zigbee's own link cost.
 * Even steps: with a cliff at one value, the tree changed between scans of an unchanged mesh.
 */
export function linkCost(lqi: number | null): number {
  if (!isKnown(lqi)) return 7;
  if (lqi >= 200) return 1;
  if (lqi >= 165) return 2;
  if (lqi >= 130) return 3;
  if (lqi >= 95) return 4;
  if (lqi >= 60) return 5;
  if (lqi >= 30) return 6;
  return 7;
}
