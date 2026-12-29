import { expect, it } from 'vitest';
import { batteryLevel } from '../../src/model/battery';

it.each([
  [100, 'good'],
  [51, 'good'],
  [50, 'weak'],
  [21, 'weak'],
  [20, 'poor'],
  [0, 'poor'],
] as const)('ROW-2: a battery at %s %% is %s', (percent, level) => {
  expect(batteryLevel(percent)).toBe(level);
});
