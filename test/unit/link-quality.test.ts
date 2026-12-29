import { describe, expect, it } from 'vitest';
import { linkBars, linkCost, linkLevel } from '../../src/model/link-quality';

describe('link quality', () => {
  it.each([
    [255, 'good', 4],
    [150, 'good', 4],
    [149, 'good', 3],
    [100, 'good', 3],
    [99, 'weak', 2],
    [30, 'weak', 2],
    [29, 'poor', 1],
    [1, 'poor', 1],
    [0, 'unknown', 0],
    [null, 'unknown', 0],
    [Number.NaN, 'unknown', 0],
  ] as const)('ROW-1, ROW-3: %s is %s with %s bars', (lqi, level, bars) => {
    expect(linkLevel(lqi)).toBe(level);
    expect(linkBars(lqi)).toBe(bars);
  });

  it('uses custom thresholds, also for the fourth bar', () => {
    const thresholds = { good: 180, weak: 60 };
    expect(linkLevel(170, thresholds)).toBe('weak');
    expect(linkBars(180, thresholds)).toBe(4);
  });

  it('never gets cheaper as the link gets worse', () => {
    const costs = [255, 200, 199, 165, 164, 130, 129, 95, 94, 60, 59, 30, 29, null].map(linkCost);
    expect(costs).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7]);
  });
});
